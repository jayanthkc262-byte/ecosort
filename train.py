"""Reproduce the classifier with public data. Run separately from the app."""
import json, hashlib, sys, urllib.request, zipfile
from pathlib import Path
import numpy as np
import onnx
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import accuracy_score, classification_report, confusion_matrix
from sklearn.model_selection import train_test_split
from scipy.special import softmax, logsumexp
from scipy.optimize import minimize_scalar
from classifier import ROOT, LABELS, engine, prepare, embeddings

CACHE = Path(sys.argv[1]) if len(sys.argv) > 1 else ROOT / 'training-cache'
CACHE.mkdir(parents=True, exist_ok=True)
MODEL = ROOT / 'model'
MODEL.mkdir(exist_ok=True)
(ROOT / 'samples').mkdir(exist_ok=True)


def fetch(name, url, expected):
    path = CACHE / name
    if not path.exists():
        urllib.request.urlretrieve(url, path)
    if hashlib.sha256(path.read_bytes()).hexdigest() != expected:
        raise RuntimeError('Unexpected data or model version. Check ' + str(path))
    return path


def main():
    source = fetch('mobilenet.onnx',
        'https://media.githubusercontent.com/media/onnx/models/main/validated/vision/classification/mobilenet/model/mobilenetv2-12.onnx',
        'c0c3f76d93fa3fd6580652a45618618a220fced18babf65774ed169de0432ad5')
    archive = fetch('trashnet.zip',
        'https://raw.githubusercontent.com/garythung/trashnet/master/data/dataset-resized.zip',
        '0bf472790f8b20e5c950d5b5012a9d38af0d3392efd65f8ce171334fc16b07c2')
    onnx.utils.extract_model(str(source), str(MODEL/'features.onnx'), ['input'], ['472'], check_model=False)
    # The source graph leaves the dimensions of this intermediate tensor unspecified.
    backbone = onnx.load(MODEL/'features.onnx')
    backbone.graph.output[0].CopyFrom(onnx.helper.make_tensor_value_info(
        '472', onnx.TensorProto.FLOAT, ['batch_size',1280]))
    onnx.checker.check_model(backbone)
    onnx.save(backbone, MODEL/'features.onnx')
    net = engine()
    files, labels, seen = [], [], set()
    with zipfile.ZipFile(archive) as z:
        for name in sorted(z.namelist()):
            if not (name.startswith('dataset-resized/') and name.endswith('.jpg')):
                continue
            digest = hashlib.sha256(z.read(name)).digest()
            if digest in seen:
                continue
            files.append(name)
            labels.append(LABELS.index(name.split('/')[1]))
            seen.add(digest)
        y = np.array(labels)
        dev, test = train_test_split(np.arange(len(y)), stratify=y, random_state=42, test_size=0.20)
        train, val = train_test_split(dev, stratify=y[dev], random_state=43, test_size=0.15)
        # One fixed demonstration photo per class, chosen before fitting.
        for i, label in enumerate(LABELS):
            sample = next(j for j in test if y[j] == i)
            (ROOT/'samples'/(label+'.jpg')).write_bytes(z.read(files[sample]))
        chunks = []
        print('Extracting',len(y),'unique images',flush=True)
        for start in range(0,len(y),12):
            chunks.append(embeddings(net, [prepare(z.read(f)) for f in files[start:start+12]]))
            if start % 300 == 0:
                print(start,flush=True)
    x = np.concatenate(chunks)
    candidates = []
    for reg in (0.01,0.1,1.0):
        clf = LogisticRegression(C=reg,max_iter=800,tol=1e-6).fit(x[train],y[train])
        scores = clf.decision_function(x[val])
        def nll(t):
            z = scores/t
            return (logsumexp(z,axis=1)-z[np.arange(len(val)),y[val]]).mean()
        cal = minimize_scalar(nll,bounds=(0.1,6.0),method='bounded')
        candidates.append((cal.fun,reg,cal.x,clf))
    loss,reg,temp,clf = min(candidates, key=lambda trial: trial[0])
    np.savez(MODEL/'head.npz', weights=clf.coef_, bias=clf.intercept_, temperature=temp)
    probs=softmax(clf.decision_function(x[test])/temp,axis=1)
    preds=probs.argmax(axis=1)
    report=dict(dataset='TrashNet resized',seed=42,train=len(train),validation=len(val),test=len(test),
                duplicates_removed=2527-len(y),C=reg,temperature=temp,correct=int((preds==y[test]).sum()),
                accuracy=accuracy_score(y[test],preds),labels=list(LABELS),
                matrix=confusion_matrix(y[test],preds).tolist(),
                metrics=classification_report(y[test],preds,target_names=LABELS,output_dict=True))
    (MODEL/'evaluation.json').write_text(json.dumps(report,indent=2))
    (MODEL/'split.csv').write_text('file,split\n'+''.join(f'{files[j]},{tag}\n' for tag,idx in
                                  [('train',train),('validation',val),('test',test)] for j in idx))
    print(json.dumps(report,indent=2))


if __name__ == '__main__':
    main()
