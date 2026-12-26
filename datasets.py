"""Build deterministic partitions, preserving the complete historical test split."""

import csv
import hashlib
import urllib.request
import zipfile
from pathlib import Path
from sklearn.model_selection import train_test_split
from classifier import ROOT, LABELS

SOURCES = {
    "trashnet.zip": (
        "https://raw.githubusercontent.com/garythung/trashnet/master/data/dataset-resized.zip",
        "0bf472790f8b20e5c950d5b5012a9d38af0d3392efd65f8ce171334fc16b07c2",
    ),
    "real.zip": (
        "https://archive.ics.uci.edu/static/public/908/realwaste.zip",
        "1ede08b32358ee62065bcc1c8cb47a2ece04e8dff5b1fb53342bb8750895b2f3",
    ),
    "resnet.onnx": (
        "https://media.githubusercontent.com/media/onnx/models/main/validated/vision/classification/resnet/model/resnet18-v1-7.onnx",
        "4e8f8653e7a2222b3904cc3fe8e304cd8b339ce1d05fd24688162f86fb6df52c",
    ),
}


def get(cache, name):
    url, expected = SOURCES[name]
    path = cache / name
    if not path.exists():
        print("Downloading", name, flush=True)
        urllib.request.urlretrieve(url, path)
    with path.open("rb") as f:
        if hashlib.file_digest(f, "sha256").hexdigest() != expected:
            raise ValueError(f"Unexpected checksum for {path}")
    return path


def partition(cache):
    cache.mkdir(parents=True, exist_ok=True)
    rows, seen = [], set()
    with (
        open(ROOT / "model/split.csv") as f,
        zipfile.ZipFile(get(cache, "trashnet.zip")) as archive,
    ):
        for row in csv.DictReader(f):
            name = row["file"]
            key = hashlib.sha256(archive.read(name)).hexdigest()
            if key in seen:
                raise ValueError("Duplicate across original split")
            seen.add(key)
            rows.append(
                (
                    "trashnet.zip",
                    name,
                    LABELS.index(name.split("/")[1]),
                    row["split"],
                    key,
                )
            )
        assert (
            len(rows) == 2524
            and sum(
                n.endswith(".jpg") and n.startswith("dataset-resized/")
                for n in archive.namelist()
            )
            == 2527
        )
    real, targets = [], []
    groups = [*LABELS, "food organics", "textile trash", "vegetation"]
    with zipfile.ZipFile(get(cache, "real.zip")) as archive:
        for name in sorted(archive.namelist()):
            if not name.endswith(".jpg"):
                continue
            key = hashlib.sha256(archive.read(name)).hexdigest()
            if key in seen:
                continue
            seen.add(key)
            cls = name.split("/")[-2].lower().replace("miscellaneous trash", "trash")
            real.append((name, key))
            targets.append(groups.index(cls))
    dev, test = train_test_split(
        range(len(real)), stratify=targets, test_size=0.2, random_state=271
    )
    train, val = train_test_split(
        dev, stratify=[targets[i] for i in dev], test_size=0.15, random_state=272
    )
    for tag, idx in [("train", train), ("validation", val), ("test", test)]:
        rows.extend(("real.zip", real[i][0], targets[i], tag, real[i][1]) for i in idx)
    with (cache / "manifest.csv").open("w", newline="") as f:
        writer = csv.writer(f)
        writer.writerow(["source", "file", "target", "split", "sha256"])
        writer.writerows(rows)
    return rows
