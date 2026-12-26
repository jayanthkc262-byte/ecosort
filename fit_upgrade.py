"""Train on fixed train rows, select using validation, score on held-out images."""

import argparse
import json
from pathlib import Path
import numpy as np
from scipy.optimize import minimize_scalar
from scipy.special import softmax, expit, log_softmax
from sklearn.metrics import classification_report, confusion_matrix
from sklearn.linear_model import LogisticRegression
from classifier import LABELS, ROOT


def report(y, p, reject=None):
    pred = p.argmax(1)
    conf = p.max(1)
    hit = pred == y
    bins = np.minimum((conf * 10).astype(int), 9)
    ece = sum(
        abs(float((hit[bins == i] - conf[bins == i]).sum())) for i in range(10)
    ) / len(y)
    safe = conf >= 0.80
    if reject is not None:
        safe &= ~reject
    return dict(
        test=len(y),
        correct=int(hit.sum()),
        accuracy=hit.mean(),
        top3=float((np.argsort(-p, axis=1)[:, :3] == y[:, None]).any(1).mean()),
        nll=-np.log(p[np.arange(len(y)), y]).mean(),
        ece10=ece,
        brier=((p - np.eye(6)[y]) ** 2).sum(1).mean(),
        accepted=int(safe.sum()),
        accepted_correct=int(hit[safe].sum()),
        matrix=confusion_matrix(y, pred).tolist(),
        metrics=classification_report(
            y, pred, target_names=LABELS, output_dict=True, zero_division=0
        ),
    )


def fit(cache, name):
    data = np.load(cache / (name + ".npz"))
    y, folds, domain = (data[k] for k in ("y", "split", "source"))
    a, b = data["x"]
    x = (a + b) * 0.5
    is_trash = domain == "trashnet.zip"
    tr = (folds == "train") & (y < 6)
    va = (folds == "validation") & (y < 6)
    te = (folds == "test") & (y < 6)
    # Equal weight for each domain during selection, mild inverse-frequency weighting for fitting.
    sw = np.ones(len(y))
    for group in (is_trash, ~is_trash):
        g = group & tr
        count = np.bincount(y[g])
        sw[g] = 1 / np.sqrt(count[y[g]])
        sw[g] *= tr.sum() / (2 * sw[g].sum())
    weight = np.where(
        is_trash[va], 0.5 / (va & is_trash).sum(), 0.5 / (va & ~is_trash).sum()
    )
    trials = []
    X = np.vstack([a[tr], b[tr]])
    for c in (0.01, 0.04, 0.16):
        clf = LogisticRegression(C=c, max_iter=600, tol=1e-5).fit(
            X, np.tile(y[tr], 2), sample_weight=np.tile(sw[tr] / 2, 2)
        )
        for views, features in ((1, a), (2, x)):
            z = clf.decision_function(features[va])

            def loss(temp):
                return -float(
                    weight @ log_softmax(z / temp, axis=1)[np.arange(len(z)), y[va]]
                )

            opt = minimize_scalar(loss, bounds=(0.2, 5.0), method="bounded")
            trials.append(
                (
                    dict(
                        C=c,
                        temperature=opt.x,
                        views=views,
                        nll=opt.fun,
                        accuracy=float(weight @ (z.argmax(1) == y[va])),
                    ),
                    clf,
                )
            )
    # Prefer one forward pass when close to the best validation log loss and accuracy.
    best = min(trials, key=lambda r: r[0]["nll"])[0]
    pars, clf = min(
        [
            r
            for r in trials
            if r[0]["nll"] <= best["nll"] + 0.035
            and r[0]["accuracy"] >= best["accuracy"] - 0.01
        ],
        key=lambda r: (r[0]["views"], r[0]["nll"]),
    )
    features = a if pars["views"] == 1 else x
    train = folds == "train"
    # Rejector only knows three extra RealWaste groups. It is not a universal novelty detector.
    gate = LogisticRegression(C=0.02, max_iter=400).fit(features[train], y[train] >= 6)
    reject = expit(gate.decision_function(features)) >= 0.5
    params = dict(
        weights=clf.coef_,
        bias=clf.intercept_,
        temperature=pars["temperature"],
        views=pars["views"],
        gate=gate.coef_[0],
        offset=gate.intercept_[0],
        labels=LABELS,
    )
    p = softmax(clf.decision_function(features) / pars["temperature"], axis=1)
    result = dict(
        backbone=name,
        validation=[r[0] for r in trials],
        selected=pars,
        labels=LABELS,
        gate=dict(
            train=int((train & (y >= 6)).sum()),
            test=int(((folds == "test") & (y >= 6)).sum()),
            detected=int((reject & (folds == "test") & (y >= 6)).sum()),
            false_reject=int((reject & te).sum()),
            known=int(te.sum()),
        ),
    )
    for label, mask in [("trashnet", is_trash), ("realwaste", ~is_trash)]:
        m = te & mask
        result[label] = dict(
            train=int((tr & mask).sum()),
            validation=int((va & mask).sum()),
            **report(y[m], p[m], reject[m]),
        )
        if name == "mobile":
            with np.load(ROOT / "model/legacy.npz") as legacy:
                old = softmax(
                    (x[m] @ legacy["weights"].T + legacy["bias"])
                    / legacy["temperature"],
                    axis=1,
                )
                result["previous_" + label] = report(y[m], old)
    print(name, pars, result["gate"], flush=True)
    for k in result:
        if k.endswith("waste") or k.endswith("net"):
            print(
                k,
                {i: v for i, v in result[k].items() if i not in ("metrics", "matrix")},
                flush=True,
            )
    out = ROOT / "reports" / (name + ".json")
    out.write_text(json.dumps(result, indent=2))
    np.savez(cache / (name + "-head.npz"), **params)


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("cache", type=Path)
    parser.add_argument("name")
    args = parser.parse_args()
    fit(args.cache, args.name)
