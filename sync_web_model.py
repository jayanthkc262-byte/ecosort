"""Refresh the static demo after retraining. Does not deploy the site."""
import gzip
import json
from pathlib import Path
import shutil

import numpy as np
from classifier import LABELS, ROOT


def main():
    model = ROOT / 'model'
    site = ROOT / 'docs'
    engine = site / 'engine'
    metrics = json.loads((model / 'evaluation.json').read_text())
    previous = json.loads((site / 'evaluation.json').read_text())
    if metrics['labels'] != list(LABELS):
        raise ValueError('Unexpected class order')
    with np.load(model / 'head.npz', allow_pickle=False) as head:
        if head['weights'].shape != (6, 1280) or head['bias'].shape != (6,):
            raise ValueError('Unexpected model shape')
        params = np.concatenate([head[k].ravel() for k in ('weights', 'bias', 'temperature')])
        if params.size != 7687 or not np.isfinite(params).all() or params[-1] <= 0:
            raise ValueError('Check classifier parameters')
    params.astype('<f8').tofile(engine / 'head.bin')
    graph = (model / 'features.onnx').read_bytes()
    (engine / 'mobile.bin').write_bytes(gzip.compress(graph, compresslevel=6, mtime=0))
    for k in LABELS:
        shutil.copyfile(ROOT / 'samples' / (k+'.jpg'), site / 'images' / (k+'.jpg'))
    for path in (ROOT/'browser-ui.jsx',site/'app.js'):
        ui = path.read_text(encoding='utf-8')
        for old, new in [(f"{previous['accuracy']:.2%}", f"{metrics['accuracy']:.2%}"),
                         (f"{previous['correct']}/{previous['test']}",f"{metrics['correct']}/{metrics['test']}")]:
            ui = ui.replace(old, new)
        for key in ['correct','test']:
            ui = ui.replace(' '+str(previous[key])+' ', ' '+str(metrics[key])+' ')
        path.write_text(ui,encoding='utf-8')
    shutil.copyfile(model/'evaluation.json',site/'evaluation.json')
    print('Browser assets updated. Review the README figures before publishing.')


if __name__ == '__main__':
    main()
