"""Train EcoSort's class-agnostic item localizer. Run from the repository root.
python vision/train_detector.py CACHE    # requirements-vision.txt
The six-class material model is intentionally separate from the box network.
"""

import sys, hashlib, time, urllib.request, gzip, random, json, math
from pathlib import Path
import numpy as np
import cv2
import pyarrow.parquet as pq
import torch
from torch import nn
from torch.nn import functional as F
from torchvision.models.detection import ssdlite320_mobilenet_v3_large

ROOT = Path(__file__).resolve().parents[1]
CACHE = Path(sys.argv[1]) if __name__ == "__main__" else Path("training-cache")
CACHE.mkdir(exist_ok=True, parents=True)
base = "https://huggingface.co/datasets/dmedhi/garbage-image-classification-detection/resolve/main/data/"
files = {
    "train.parquet": (
        base + "train-00000-of-00001.parquet",
        "5be2f5af6ab2d5493782f4973a652cdfce4e7cef51c501513755f9d3c03d2491",
    ),
    "validation.parquet": (
        base + "validation-00000-of-00001.parquet",
        "c13f6880ed2d1e9d52c21cccc8ed02e95777cc16218ac8456fad104ba487bc12",
    ),
    "ssdlite.pth": (
        "https://download.pytorch.org/models/ssdlite320_mobilenet_v3_large_coco-a79551df.pth",
        "a79551df90c79834bcd3bb3845ef9d966b5449a3a9b2833ae8404778ca5d65d2",
    ),
}
cv2.setNumThreads(1)
torch.set_num_threads(5)
torch.manual_seed(1207)
random.seed(1207)
np.random.seed(1207)


def source(name):
    p = CACHE / name
    url, expected = files[name]
    if not p.exists():
        urllib.request.urlretrieve(url, p)
    with open(p, "rb") as f:
        assert hashlib.file_digest(f, "sha256").hexdigest() == expected
    return p


def data(name):
    table = pq.read_table(
        source(name + ".parquet"), columns=["image", "bbox"]
    ).to_pylist()
    out = []
    for row in table:
        img = row["image"]
        bb = []
        for x, y, w, h in row["bbox"]:
            b = np.clip([x, y, x + w, y + h], 0, 640) / 640
            if min(b[2:] - b[:2]) >= 0.012:
                bb.append(b)
        out.append(
            (
                img["bytes"],
                np.array(bb, dtype=np.float32).reshape(-1, 4),
                img["path"].split(".rf.")[0],
            )
        )
    return out


def make(scene):
    out = np.full((320, 320, 3), 114, dtype=np.uint8)
    targets = []
    if len(scene) == 1:
        parts = [(0, 0, 320, 320)]
    elif len(scene) == 2:
        parts = [(0, 0, 160, 320), (160, 0, 160, 320)]
    else:
        parts = [
            (0, 0, 160, 160),
            (160, 0, 160, 160),
            (0, 160, 160, 160),
            (160, 160, 160, 160),
        ]
    for (buf, labels, _), (x, y, w, h) in zip(scene, parts):
        tile = cv2.imdecode(np.frombuffer(buf, np.uint8), cv2.IMREAD_REDUCED_COLOR_2)
        if len(scene) > 1:
            tile = cv2.resize(tile, (w, h), interpolation=cv2.INTER_AREA)
        out[y : y + h, x : x + w] = tile
        for a, b, c, d in labels:
            targets.append(
                ((x + a * w) / 16, (y + b * h) / 16, (x + c * w) / 16, (y + d * h) / 16)
            )
    return out[:, :, ::-1].copy(), targets


class Encoder(nn.Module):
    def __init__(self):
        super().__init__()
        base = ssdlite320_mobilenet_v3_large(
            weights=None, weights_backbone=None, num_classes=91
        )
        base.load_state_dict(
            torch.load(source("ssdlite.pth"), weights_only=True, map_location="cpu")
        )
        self.low = base.backbone.features[0][:7]
        self.mid = base.backbone.features[0][7:13]
        self.high = nn.Sequential(
            base.backbone.features[0][13], *list(base.backbone.features[1])[:3]
        )

    def forward(self, x):
        a = self.low(x)
        b = self.mid(a)
        c = self.high(b)
        return torch.cat(
            [F.avg_pool2d(a, 2), b, F.interpolate(c, scale_factor=2, mode="nearest")], 1
        )


def block(cin, cout, ks=3, d=1):
    return nn.Sequential(
        nn.Conv2d(cin, cout, ks, padding=(ks // 2) * d, dilation=d, bias=False),
        nn.BatchNorm2d(cout),
        nn.SiLU(),
    )


def network():
    return nn.Sequential(
        nn.BatchNorm2d(232),
        block(232, 64, 1),
        block(64, 48),
        block(48, 48, d=2),
        block(48, 48),
        nn.Conv2d(48, 5, 1),
    )


def encode(targets):
    Y = np.zeros((5, 20, 20), np.float32)
    for l, t, r, b in targets:
        w, h = r - l, b - t
        if min(w, h) < 0.55:
            continue
        cx, cy = (l + r) / 2, (t + b) / 2
        for j in range(max(0, int(cy) - 2), min(20, int(cy) + 3)):
            for i in range(max(0, int(cx) - 2), min(20, int(cx) + 3)):
                dx, dy = cx - i - 0.5, cy - j - 0.5
                conf = math.exp(
                    -0.5
                    * (
                        (dx / max(0.6, min(w * 0.12, 1.1))) ** 2
                        + (dy / max(0.6, min(h * 0.12, 1.1))) ** 2
                    )
                )
                if int(cx) == i and int(cy) == j:
                    conf = 1.0
                if conf > Y[0, j, i]:
                    Y[:, j, i] = [conf, dx, dy, math.log(w / 6), math.log(h / 6)]
    return Y


def precompute(enc, scenes):
    x = torch.empty((len(scenes), 20, 20, 232), dtype=torch.float16)
    y = []
    truth = []
    with torch.no_grad():
        for i in range(0, len(scenes), 32):
            batch = []
            for parts in scenes[i : i + 32]:
                pixels, boxes = make(parts)
                batch.append(pixels)
                y.append(encode(boxes))
                truth.append(boxes)
            inp = (
                torch.from_numpy(np.stack(batch)).permute(0, 3, 1, 2).float() / 127.5
                - 1
            )
            x[i : i + len(batch)] = enc(inp).permute(0, 2, 3, 1)
            if i % 640 == 0:
                print("features", i, "/", len(scenes), time.ctime(), flush=True)
    return x, torch.from_numpy(np.stack(y)), truth


def loss(p, y):
    t = y[:, 0]
    logits = p[:, 0]
    # Soft-target focal heatmap and size/offset regression around each centre.
    fg = (t >= 0.99).float()
    score = logits.sigmoid()
    obj = -(
        fg * (1 - score) ** 2 * F.logsigmoid(logits)
        + (1 - fg) * (1 - t) ** 4 * score**2 * F.logsigmoid(-logits)
    ).sum() / fg.sum().clamp(min=1)
    err = F.smooth_l1_loss(p[:, 1:], y[:, 1:], reduction="none", beta=0.25)
    reg = (err.sum(1) * t).sum() / t.sum().clamp(min=1)
    return obj + 2.5 * reg


def decode(x, thresh):
    cand = []
    for j, i in zip(*np.where(x[0] >= thresh)):
        score, dx, dy, lw, lh = x[:, j, i]
        cx = i + 0.5 + dx
        cy = j + 0.5 + dy
        w = 3 * math.exp(min(2, lw))
        h = 3 * math.exp(min(2, lh))
        box = [max(0, cx - w), max(0, cy - h), min(20, cx + w), min(20, cy + h)]
        if min(box[2] - box[0], box[3] - box[1]) >= 0.7:
            cand.append((score, box))
    out = []
    for s, b in sorted(cand, key=lambda x: -x[0]):
        if not any(iou(b, c) > 0.40 for _, c in out):
            out.append((s, b))
        if len(out) >= 8:
            break
    return out


def iou(a, b):
    l, t, r, d = a
    x, y, w, h = b
    ix = max(0, min(r, w) - max(x, l)) * max(0, min(d, h) - max(t, y))
    return ix / max((r - l) * (d - t) + (w - x) * (h - y) - ix, 1e-6)


def metrics(preds, truth, thresh, onlymulti=False):
    tp = fp = gt = n = 0
    for x, bs in zip(preds, truth):
        if onlymulti and len(bs) < 2:
            continue
        n += 1
        gt += len(bs)
        b = list(bs)
        for s, c in decode(x, thresh):
            match = [iou(c, a) for a in b]
            if match and max(match) >= 0.5:
                tp += 1
                b.pop(int(np.argmax(match)))
            else:
                fp += 1
    return dict(
        photos=n,
        reference_boxes=gt,
        detections=tp + fp,
        matches=tp,
        precision=tp / max(tp + fp, 1),
        recall=tp / max(gt, 1),
        f1=2 * tp / max(tp + fp + gt, 1),
    )


def main():
    enc = Encoder().eval().to(memory_format=torch.channels_last)
    val = data("validation")
    names = {v[2] for v in val}
    seen = {hashlib.sha256(v[0]).digest() for v in val}
    train = []
    for d in data("train"):
        h = hashlib.sha256(d[0]).digest()
        if d[2] not in names and h not in seen:
            seen.add(h)
            train.append(d)
    mixed = [random.sample(train, random.choice([2, 4, 4])) for _ in range(2150)]
    scenes = [[d] for d in train] + mixed
    print(
        "fitting on",
        len(train),
        "photos +",
        len(mixed),
        "mosaics, val",
        len(val),
        flush=True,
    )
    x, y, _ = precompute(enc, scenes)
    vx, vy, truth = precompute(enc, [[d] for d in val])
    model = network().to(memory_format=torch.channels_last)
    opt = torch.optim.AdamW(model.parameters(), lr=0.003, weight_decay=0.01)
    schedule = torch.optim.lr_scheduler.CosineAnnealingLR(opt, 20, eta_min=0.0002)
    best = -1
    log = []
    for epoch in range(20):
        model.train()
        total = 0
        for idx in torch.randperm(len(x)).split(48):
            a, b = x[idx].float().permute(0, 3, 1, 2), y[idx]
            if random.random() < 0.5:
                a = a.flip(3)
                b = b.flip(3)
                b[:, 1] *= -1
            opt.zero_grad(set_to_none=True)
            p = model(a)
            cost = loss(p, b)
            cost.backward()
            torch.nn.utils.clip_grad_norm_(model.parameters(), 5.0)
            opt.step()
            total += float(cost.detach()) * len(idx)
        schedule.step()
        model.eval()
        with torch.no_grad():
            pred = torch.cat(
                [model(v.float().permute(0, 3, 1, 2)) for v in vx.split(64)]
            )
            pred[:, 0] = pred[:, 0].sigmoid()
            pred = pred.numpy()
        # Choose only on the first 100 validation images. Leave 297 untouched for final scoring.
        cand = [
            (metrics(pred[:100], truth[:100], t)["f1"], t)
            for t in (0.18, 0.24, 0.30, 0.36, 0.42, 0.48, 0.54, 0.6)
        ]
        f1, th = max(cand)
        log.append([epoch + 1, total / len(x), f1, th])
        print("epoch", log[-1], time.ctime(), flush=True)
        if f1 > best:
            best = f1
            bestth = th
            epochid = epoch + 1
            torch.save(model.state_dict(), CACHE / "item_head.pt")
    model.load_state_dict(torch.load(CACHE / "item_head.pt", weights_only=True))
    combined = nn.Sequential(enc, model).eval()
    with torch.no_grad():
        torch.onnx.export(
            combined,
            torch.zeros(1, 3, 320, 320),
            str(CACHE / "items.onnx"),
            opset_version=17,
            input_names=["pixels"],
            output_names=["grid"],
        )
    import onnxruntime as ort

    opts = ort.SessionOptions()
    opts.intra_op_num_threads = 2
    session = ort.InferenceSession(str(CACHE / "items.onnx"), opts)
    preds = []
    times = []
    for row in val[100:]:
        a, _ = make([row])
        a = a.transpose(2, 0, 1)[None].astype(np.float32) / 127.5 - 1
        now = time.perf_counter()
        x = session.run(None, {"pixels": a})[0][0]
        times.append(1000 * (time.perf_counter() - now))
        x[0] = 1 / (1 + np.exp(-x[0]))
        preds.append(x)
    report = dict(
        source_train=len(train),
        source_boxes=sum(len(d[1]) for d in train),
        mosaic=len(mixed),
        tuning=100,
        epoch=epochid,
        threshold=bestth,
        holdout=metrics(preds, truth[100:], bestth),
        multiple=metrics(preds, truth[100:], bestth, True),
        median_cpu_ms=float(np.median(times[1:])),
        learning=log,
    )
    print(report, flush=True)
    (ROOT / "reports/detection.json").write_text(json.dumps(report, indent=2))
    d = ROOT / "docs/engine"
    (d / "items.bin").write_bytes(
        gzip.compress((CACHE / "items.onnx").read_bytes(), compresslevel=6, mtime=0)
    )
    (d / "items.json").write_text(
        json.dumps({k: v for k, v in report.items() if k != "learning"}, indent=2)
    )


if __name__ == "__main__":
    main()
