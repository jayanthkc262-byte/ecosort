"""Recheck the saved model against the 505 test files in the original TrashNet ZIP."""
import csv
import hashlib
import json
from pathlib import Path
import sys
import zipfile
import numpy as np
from classifier import ROOT, LABELS, embeddings, engine, prepare


def evaluate(archive):
    if hashlib.sha256(archive.read_bytes()).hexdigest() != '0bf472790f8b20e5c950d5b5012a9d38af0d3392efd65f8ce171334fc16b07c2':
        raise ValueError('Use the unmodified dataset-resized.zip from TrashNet.')
    with (ROOT/'model/split.csv').open() as f:
        names = [r['file'] for r in csv.DictReader(f) if r['split']=='test']
    net = engine()
    matrix = np.zeros((len(LABELS),len(LABELS)),dtype=int)
    with zipfile.ZipFile(archive) as source, np.load(ROOT/'model/head.npz',allow_pickle=False) as head:
        for offset in range(0,len(names),12):
            group = names[offset:offset+12]
            x = embeddings(net,[prepare(source.read(name)) for name in group])
            scores = (x @ head['weights'].T + head['bias'])/head['temperature']
            for name,guess in zip(group,scores.argmax(axis=1)):
                matrix[LABELS.index(name.split('/')[1]),guess] += 1
    report = json.loads((ROOT/'model/evaluation.json').read_text())
    print(matrix)
    print(f'{matrix.trace()}/{matrix.sum()} correct, accuracy {matrix.trace()/matrix.sum():.2%}')
    if matrix.tolist()!=report['matrix']:
        raise RuntimeError('Results differ from the saved confusion matrix.')


if __name__=='__main__':
    evaluate(Path(sys.argv[1]) if len(sys.argv)>1 else ROOT/'training-cache/trashnet.zip')
