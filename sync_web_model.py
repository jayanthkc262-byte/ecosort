"""Export matching Python and browser weights with an explicit dimension contract."""

import gzip
import json
import shutil
import numpy as np
from classifier import ROOT, LABELS, head


def main():
    model = ROOT / "model"
    dst = ROOT / "docs"
    web = dst / "engine"
    h = head()
    report = json.loads((model / "evaluation.json").read_text())
    if tuple(report["labels"]) != LABELS:
        raise ValueError("Unexpected class order")
    params = np.concatenate(
        [h[k].ravel() for k in ("weights", "bias", "temperature", "gate", "offset")]
    )
    params.astype("<f8").tofile(web / "head.bin")
    (web / "spec.json").write_text(
        json.dumps(
            dict(
                labels=LABELS,
                views=int(h["views"]),
                width=len(h["gate"]),
                version="4.0",
            )
        )
    )
    (web / "mobile.bin").write_bytes(
        gzip.compress((model / "features.onnx").read_bytes(), compresslevel=6, mtime=0)
    )
    shutil.copyfile(model / "evaluation.json", dst / "evaluation.json")
    for k in LABELS:
        shutil.copyfile(ROOT / "samples" / (k + ".jpg"), dst / "images" / (k + ".jpg"))


if __name__ == "__main__":
    main()
