"""Fit additional review-only classes. Uses features.py's base feature cache."""

import sys, hashlib, urllib.request, zipfile, json, collections, csv, io
from PIL import Image, ImageOps
from pathlib import Path
import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from classifier import ROOT, engine, prepare
import torch
from torch.nn.functional import cross_entropy

torch.set_num_threads(2)
torch.manual_seed(206)
cache = Path(sys.argv[1])
main = np.load(Path(sys.argv[2]) / "mobilenet_v3_large.npz")
files = {
    "expanded.zip": (
        "mostafaabla/garbage-classification",
        "bf0255312ae3c7db71f38af7faf51b720a9279391c69c2d185b442012b93544d",
    ),
    "ewaste.zip": (
        "akshat103/e-waste-image-dataset",
        "1b0ab4530da8f2317ad6b435dadd1eeedf97f3d9ecc8e93942d270ea59c6db30",
    ),
}


def collect():
    seen = set()
    samples = []
    meta = []
    net = engine(threads=2)
    for key, (repo, expected) in files.items():
        f = cache / key
        if not f.exists():
            urllib.request.urlretrieve(
                "https://api.kaggle.com/v1/datasets/download/" + repo, f
            )
        assert hashlib.sha256(f.read_bytes()).hexdigest() == expected
        z = zipfile.ZipFile(f)
        for file in sorted(z.namelist()):
            folder = file.split("/")[-2].lower()
            if key == "expanded.zip" and folder not in ("battery", "shoes"):
                continue
            raw = z.read(file)
            h = hashlib.sha256(raw).hexdigest()
            if h in seen:
                continue
            label = {"battery": 1, "shoes": 2}.get(folder, 3)
            u = int(h[:8], 16) % 100
            part = (
                ("train" if u < 70 else "validation" if u < 82 else "test")
                if key == "expanded.zip"
                else file.split("/")[1]
            )
            if part in ("val", "valid"):
                part = "validation"
            assert part in ("train", "test", "validation")
            try:
                x = prepare(raw)
            except (ValueError, OSError):
                continue
            seen.add(h)
            samples.append(x)
            meta.append((label, part, h))
            if len(samples) == 16:
                yield (
                    net.run(None, {net.get_inputs()[0].name: np.stack(samples)})[0][
                        :, :960
                    ],
                    meta,
                )
                samples = []
                meta = []
                if len(seen) % 800 == 0:
                    print("Review examples", len(seen), flush=True)
    if samples:
        yield (
            net.run(None, {net.get_inputs()[0].name: np.stack(samples)})[0][:, :960],
            meta,
        )


path = cache / "review_features.npz"
if not path.exists():
    X = []
    M = []
    for x, m in collect():
        X.append(x)
        M += m
    np.savez(
        path,
        x=np.concatenate(X),
        y=[a for a, b, c in M],
        split=[b for a, b, c in M],
        keys=[c for a, b, c in M],
    )
ex = np.load(path)


# Add partial objects and plain borders from primary TRAIN images only.
# This counters the extra head's tendency to flag distorted crops as devices.
def augment():
    folder = Path(sys.argv[2])
    net = engine(threads=3)
    rng = np.random.default_rng(833)
    samples = []
    with (
        (folder / "manifest.csv").open() as f,
        zipfile.ZipFile(folder / "trashnet.zip") as z,
    ):
        rows = [
            r
            for r in csv.DictReader(f)
            if r["split"] == "train" and r["source"] == "trashnet.zip"
        ]
        for i, r in enumerate(rows):
            with Image.open(io.BytesIO(z.read(r["file"]))) as pic:
                pic = pic.convert("RGB")
                w, h = pic.size
                if rng.random() < 0.35:
                    pic = pic.transpose(Image.Transpose.ROTATE_90)
                    w, h = pic.size
                if rng.random() < 0.72:
                    width = round(w * rng.uniform(0.14, 0.65))
                    pos = round((w - width) * rng.uniform(0.25, 0.75))
                    pic = pic.crop((pos, 0, pos + width, h))
                if rng.random() < 0.75:
                    color = int(rng.integers(211, 256))
                    pic = ImageOps.pad(
                        pic,
                        (round(224 * rng.uniform(0.5, 1.1)), 224),
                        color=(color,) * 3,
                    )
                if rng.random() < 0.36:
                    pic = ImageOps.autocontrast(pic)
                if rng.random() < 0.3:
                    pic = pic.transpose(Image.Transpose.ROTATE_90)
                b = io.BytesIO()
                pic.save(b, "JPEG", quality=91)
                samples.append(prepare(b.getvalue()))
            if len(samples) == 16 or i + 1 == len(rows):
                yield net.run(None, {net.get_inputs()[0].name: np.stack(samples)})[0][
                    :, :960
                ]
                samples = []


augpath = cache / "crop_features.npy"
if not augpath.exists():
    np.save(augpath, np.concatenate(list(augment())))
aug = np.load(augpath)
x = torch.from_numpy(np.concatenate([main["x"][0], ex["x"], aug]))
y = torch.from_numpy(
    np.concatenate(
        [
            np.zeros(len(main["y"]), dtype=np.int64),
            ex["y"],
            np.zeros(len(aug), dtype=np.int64),
        ]
    )
)
part = np.concatenate([main["split"], ex["split"], np.full(len(aug), "train")])
a, b, c = [torch.tensor(part == t) for t in ("train", "validation", "test")]
print(collections.Counter(zip(part, y.tolist())), flush=True)
scale = x[a].std(0).clamp(min=0.1)
mu = x[a].mean(0)
model = torch.nn.Linear(960, 4)
opt = torch.optim.AdamW(model.parameters(), lr=0.004, weight_decay=0.06)
norm = (x - mu) / scale
best = 10
for i in range(36):
    for ix in torch.where(a)[0][torch.randperm(a.sum())].split(128):
        opt.zero_grad()
        logits = model(torch.nn.functional.dropout(norm[ix], 0.22, training=True))
        loss = cross_entropy(logits, y[ix], label_smoothing=0.035)
        loss.backward()
        opt.step()
    with torch.no_grad():
        v = float(cross_entropy(model(norm[b]), y[b]))
        if v < best:
            best = v
            w = model.weight.detach().clone() / scale
            bias = model.bias.detach().clone() - w @ mu
            epoch = i + 1
pred = (x @ w.T + bias).softmax(1)


def stats(mask, threshold):
    m = pred[mask]
    cls = torch.where(m.max(1).values >= threshold, m.argmax(1), 0)
    return torch.bincount(y[mask] * 4 + cls, minlength=16).reshape(4, 4).numpy()


threshold = next(
    (i / 100 for i in range(65, 99) if stats(b, i / 100)[0, 1:].sum() <= 3), 0.99
)
report = dict(
    labels=["other", "battery", "footwear", "electronics"],
    epoch=epoch,
    threshold=threshold,
    augmented_train=len(aug),
    auxiliary_examples=len(ex["x"]),
    train=int(a.sum()),
    validation=int(b.sum()),
    test=int(c.sum()),
    matrix=stats(c, threshold).tolist(),
    additional_checks=int(
        (
            torch.tensor(part[: len(main["y"])] == "test")
            & (pred[: len(main["y"]), 1:].max(1).values >= threshold)
        ).sum()
    ),
)
root = ROOT / "docs/engine"
np.concatenate([w.numpy().ravel(), bias.numpy(), [threshold]]).astype("<f4").tofile(
    root / "review.bin"
)
(ROOT / "reports/review-head.json").write_text(json.dumps(report, indent=2))
(root / "review.json").write_text(json.dumps(report, indent=2))
print(report)
