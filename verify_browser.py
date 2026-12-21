"""Check the shipped WebAssembly implementation on the demo images using Node.js."""
import json
from pathlib import Path
import subprocess
from tempfile import TemporaryDirectory

import numpy as np
from PIL import Image
from classifier import LABELS, ROOT, engine, predict


def main():
    network = engine()
    with TemporaryDirectory() as scratch:
        cases = []
        for photo in sorted((ROOT/'docs/images').glob('*.jpg')):
            expected = predict(network, photo.read_bytes())
            with Image.open(photo) as im:
                raw = Path(scratch) / (photo.stem+'.rgba')
                raw.write_bytes(im.convert('RGBA').tobytes())
                cases.append(dict(path=str(raw),name=photo.stem,width=im.width,
                                  height=im.height,expected=expected))
        if set(case['name'] for case in cases) != {*LABELS, 'bottle'}:
            raise RuntimeError('Missing sample photos')
        result = subprocess.run(['node','verify_browser.mjs'],cwd=ROOT,
                                input=json.dumps(cases),capture_output=True,text=True)
        if result.returncode != 0:
            raise RuntimeError(result.stderr[-1200:])
        outputs = json.loads(result.stdout)
        for case in cases:
            web = outputs[case['name']]
            expected = case['expected']
            top = max(expected,key=expected.get)
            probability = expected[top]
            if web['label'] != top or (web['decision']=='pending') != (probability<0.8):
                raise AssertionError('Prediction mismatch for '+case['name'])
            np.testing.assert_allclose([web['scores'][k] for k in LABELS],
                                       [expected[k] for k in LABELS],atol=0.015,rtol=0)
            print(f"{case['name']:12} {top:12} Python {probability:7.2%}   Web {web['score']:7.2%}")
        print('All seven top labels and review decisions match.')


if __name__ == '__main__':
    main()
