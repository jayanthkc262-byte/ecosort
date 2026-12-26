"""Compare browser WASM and CPU ONNX item boxes using identical pixels."""

from pathlib import Path
from tempfile import TemporaryDirectory
import subprocess, json, gzip, math, sys
import numpy as np
import onnxruntime as ort
from PIL import Image

ROOT = Path(__file__).resolve().parents[1]
FOLDER = ROOT / "docs/engine"


def match(a, b):
    w = max(0, min(a[0] + a[2], b[0] + b[2]) - max(a[0], b[0]))
    h = max(0, min(a[1] + a[3], b[1] + b[3]) - max(a[1], b[1]))
    return w * h / max(a[2] * a[3] + b[2] * b[3] - w * h, 1e-9)


def boxes(grid, threshold):
    scores = 1 / (1 + np.exp(-grid[0]))
    detections = []
    for j, i in zip(*np.where(scores >= threshold)):
        _, dx, dy, lw, lh = grid[:, j, i]
        cx = (i + 0.5 + dx) / 20
        cy = (j + 0.5 + dy) / 20
        w = 0.15 * math.exp(min(2, lw))
        h = 0.15 * math.exp(min(2, lh))
        u = max(0, cx - w)
        v = max(0, cy - h)
        r = [u, v, min(1, cx + w) - u, min(1, cy + h) - v, scores[j, i]]
        if min(r[2:4]) >= 0.035:
            detections.append(r)
    kept = []
    for b in sorted(detections, key=lambda x: -x[-1]):
        if all(match(b, c) <= 0.4 for c in kept):
            kept.append(b)
        if len(kept) == 8:
            break
    return kept


def main():
    options = ort.SessionOptions()
    options.intra_op_num_threads = 2
    net = ort.InferenceSession(
        gzip.decompress((FOLDER / "items.bin").read_bytes()),
        options,
        providers=["CPUExecutionProvider"],
    )
    threshold = json.loads((FOLDER / "items.json").read_text())["threshold"]
    cases = [
        ROOT / "docs/examples/bottles.jpg",
        *sorted((ROOT / "docs/images").glob("*.jpg")),
    ]
    if len(sys.argv) > 1:
        cases += sorted(Path(sys.argv[1]).glob("scene*.jpg"))
    with TemporaryDirectory() as tmp:
        inputs = []
        expected = []
        for i, p in enumerate(cases):
            with Image.open(p) as img:
                pixels = np.asarray(
                    img.convert("RGBA").resize((320, 320), Image.Resampling.BILINEAR)
                )
            path = Path(tmp) / str(i)
            path.write_bytes(pixels.tobytes())
            inputs.append(str(path))
            x = pixels[:, :, :3].transpose(2, 0, 1)[None].astype(np.float32) / 127.5 - 1
            y = net.run(["grid"], {"pixels": x})[0][0]
            expected.append(boxes(y, threshold))
        result = subprocess.run(
            ["node", "vision/verify_detector.mjs"],
            input=json.dumps(inputs),
            text=True,
            cwd=ROOT,
            check=True,
            capture_output=True,
        )
        actual = json.loads(result.stdout)
        assert len(actual) == len(cases)
        for p, a, e in zip(cases, actual, expected):
            np.testing.assert_allclose(a, e, rtol=0, atol=0.001, err_msg=p.name)
            print(p.name, len(e), "boxes")
        print(
            "Browser and CPU detections agree on",
            len(cases),
            "inputs, including",
            len(actual[0]),
            "boxes in the bottle demo.",
        )


if __name__ == "__main__":
    main()
