"""Run offline experiments sequentially. Use a disposable checkout for rebuilding."""

import argparse
import os
from pathlib import Path
import subprocess
import sys

ROOT = Path(__file__).resolve().parent

if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("cache", type=Path, nargs="?", default=ROOT / "training-cache")
    parser.add_argument(
        "--compare",
        action="store_true",
        help="Also benchmark ResNet and screen EfficientNetV2",
    )
    parser.add_argument(
        "--release", action="store_true", help="Overwrite runtime assets after training"
    )
    args = parser.parse_args()
    cache = args.cache.resolve()
    cache.mkdir(parents=True, exist_ok=True)

    def run(script, *options):
        subprocess.run(
            [sys.executable, script, str(cache), *options],
            check=True,
            cwd=ROOT,
            env={**os.environ, "OPENBLAS_NUM_THREADS": "2", "OMP_NUM_THREADS": "2"},
        )

    run("features.py", "mobile")
    run("fit_upgrade.py", "mobile")
    if args.compare:
        run("features.py", "resnet")
        run("fit_upgrade.py", "resnet")
        run("screen.py", "efficientnet_v2_s")
    run("screen.py", "mobilenet_v3_large")
    run("fit_upgrade.py", "mobilenet_v3_large")
    run("refine.py")
    run("specialist.py")
    if args.release:
        run("release.py")
        run("evaluate.py")
