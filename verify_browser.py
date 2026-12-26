"""Check the shipped WebAssembly implementation on the demo images using Node.js."""

import sys
import json
from pathlib import Path
import subprocess
from tempfile import TemporaryDirectory

import numpy as np
from PIL import Image
from classifier import LABELS, ROOT, engine, analyze


def main():
    network = engine()
    with TemporaryDirectory() as scratch:
        cases = []
        photos = (
            sorted((ROOT / "docs/images").glob("*.jpg"))
            + sorted((ROOT / "docs/examples").glob("*.jpg"))
            + [ROOT / "docs/images/studio.webp"]
        )
        if len(sys.argv) > 1:
            photos += sorted(Path(sys.argv[1]).glob("object*.jpg"))
        for photo in photos:
            expected = analyze(network, photo.read_bytes())
            with Image.open(photo) as im:
                raw = Path(scratch) / (photo.stem + ".rgba")
                raw.write_bytes(im.convert("RGBA").tobytes())
                cases.append(
                    dict(
                        path=str(raw),
                        name=photo.stem,
                        width=im.width,
                        height=im.height,
                        expected=expected,
                    )
                )
        if not {*LABELS, "bottle"}.issubset({case["name"] for case in cases}):
            raise RuntimeError("Missing sample photos")
        result = subprocess.run(
            ["node", "verify_browser.mjs"],
            cwd=ROOT,
            input=json.dumps(cases),
            capture_output=True,
            text=True,
        )
        if result.returncode != 0:
            raise RuntimeError(result.stderr[-1200:])
        outputs = json.loads(result.stdout)
        for case in cases:
            web = outputs[case["name"]]
            expected = case["expected"]
            top = expected["label"]
            probability = expected["score"]
            if (
                web["suggestion"] != expected["suggestion"]
                or web["label"] != top
                or (web["decision"] == "pending") != (expected["decision"] == "pending")
            ):
                raise AssertionError("Prediction mismatch for " + case["name"])
            np.testing.assert_allclose(
                [web["scores"][k] for k in LABELS],
                [expected["scores"][k] for k in LABELS],
                atol=0.002,
                rtol=0,
            )
            print(
                f"{case['name']:12} {top:12} Python {probability:7.2%}   Web {web['score']:7.2%}"
            )
        print(f"All {len(cases)} labels, suggestions and review decisions match.")


if __name__ == "__main__":
    main()
