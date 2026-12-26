"""Secondary three-way advisory model for rejected RealWaste categories."""

import sys, json
from pathlib import Path
import numpy as np
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import confusion_matrix, classification_report
from scipy.optimize import minimize_scalar
from scipy.special import log_softmax, softmax
from classifier import ROOT

cache = Path(sys.argv[1])
data = np.load(cache / "mobilenet_v3_large.npz")
gate = np.load(cache / "mobilenet_v3_large-head.npz")
y, folds = data["y"], data["split"]
a, b = data["x"]
tr = (folds == "train") & (y >= 6)
va = (folds == "validation") & (y >= 6)
te = (folds == "test") & (y >= 6)
names = ["food", "textile", "vegetation"]
candidates = []
for c in (0.01, 0.04, 0.16):
    model = LogisticRegression(max_iter=600, C=c, class_weight="balanced").fit(
        np.vstack([a[tr], b[tr]]), np.tile(y[tr] - 6, 2)
    )
    z = model.decision_function(a[va])

    def loss(t):
        return -log_softmax(z / t, axis=1)[np.arange(va.sum()), y[va] - 6].mean()

    cal = minimize_scalar(loss, bounds=(0.1, 6), method="bounded")
    candidates.append((cal.fun, cal.x, c, model))
nll, temp, c, m = min(candidates, key=lambda s: s[0])
p = softmax(m.decision_function(a) / temp, axis=1)
pred = p.argmax(1) + 6
advised = (
    (folds == "test") & (a @ gate["gate"] + gate["offset"] >= 0) & (p.max(1) >= 0.8)
)
result = dict(
    labels=names,
    train=int(tr.sum()),
    validation=int(va.sum()),
    test=int(te.sum()),
    nll_validation=nll,
    correct=int((pred[te] == y[te]).sum()),
    accuracy=float((pred[te] == y[te]).mean()),
    matrix=confusion_matrix(y[te], pred[te]).tolist(),
    metrics=classification_report(
        y[te], pred[te], target_names=names, output_dict=True
    ),
    gate_and_threshold_candidates=int(advised.sum()),
    correct_suggestions=int((advised & (pred == y)).sum()),
    temperature=temp,
    C=c,
)
print(result)
(ROOT / "reports/specialist.json").write_text(json.dumps(result, indent=2))
np.concatenate((m.coef_.ravel() / temp, m.intercept_ / temp)).astype("<f8").tofile(
    cache / "specialist.bin"
)
