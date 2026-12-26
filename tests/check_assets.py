import hashlib, json
from pathlib import Path
from PIL import Image
ROOT = Path(__file__).resolve().parents[1]
for name, expected in json.loads((ROOT / "reports/model-sha256.json").read_text()).items():
    assert hashlib.sha256((ROOT / name).read_bytes()).hexdigest() == expected, name
for path in (ROOT / "samples").glob("*.jpg"):
    with Image.open(path) as image:
        image.verify()
print("Asset checks passed")
