"""Train small nonlinear readouts. Test rows are excluded from selection."""

import sys, json, time
from pathlib import Path
import numpy as np
import torch
from torch import nn
from scipy.optimize import minimize_scalar
from scipy.special import log_softmax, softmax
from fit_upgrade import report
from classifier import ROOT

torch.set_num_threads(2)
cache = Path(sys.argv[1])
data = np.load(cache / "mobilenet_v3_large.npz")
base = np.load(cache / "mobilenet_v3_large-head.npz")
a, b = data["x"]
y, folds, domain = [data[k] for k in ["y", "split", "source"]]
is_trash = domain == "trashnet.zip"
tr = (folds == "train") & (y < 6)
va = (folds == "validation") & (y < 6)
te = (folds == "test") & (y < 6)
sw = np.ones(len(y))
for group in (is_trash, ~is_trash):
    g = group & tr
    count = np.bincount(y[g])
    sw[g] = 1 / np.sqrt(count[y[g]])
    sw[g] *= tr.sum() / (2 * sw[g].sum())
weight = np.where(
    is_trash[va], 0.5 / (va & is_trash).sum(), 0.5 / (va & ~is_trash).sum()
)
X = torch.from_numpy(np.vstack([a[tr], b[tr]]))
V = torch.from_numpy(a[va])
Y = torch.tensor(np.tile(y[tr], 2))
W = torch.tensor(np.tile(sw[tr], 2), dtype=torch.float32)
logits = (a[va] @ base["weights"].T + base["bias"]) / base["temperature"]


def evaluate(z):
    def nll(t):
        return -float(weight @ log_softmax(z / t, axis=1)[np.arange(len(z)), y[va]])

    cal = minimize_scalar(nll, bounds=(0.1, 8), method="bounded")
    return dict(
        nll=cal.fun, temperature=cal.x, accuracy=float(weight @ (z.argmax(1) == y[va]))
    )


trials = []


def train(seed):
    torch.manual_seed(seed)
    net = nn.Sequential(
        nn.Dropout(0.3),
        nn.Linear(960, 192),
        nn.ReLU(),
        nn.Dropout(0.35),
        nn.Linear(192, 6),
    )
    optimizer = torch.optim.AdamW(net.parameters(), lr=0.002, weight_decay=0.03)
    sched = torch.optim.lr_scheduler.CosineAnnealingLR(optimizer, T_max=25)
    best = float("inf")
    for epoch in range(25):
        net.train()
        for ids in torch.randperm(len(X)).split(192):
            loss = (
                nn.functional.cross_entropy(net(X[ids]), Y[ids], reduction="none")
                * W[ids]
            ).mean()
            optimizer.zero_grad()
            loss.backward()
            optimizer.step()
        sched.step()
        net.eval()
        s = evaluate(net(V).detach().numpy())
        if s["nll"] < best:
            best = s["nll"]
            params = [w.detach().numpy().copy() for w in net.parameters()]
            val = net(V).detach().numpy() / s["temperature"]
            saved = dict(seed=seed, epoch=epoch + 1, **s)
    print(saved, flush=True)
    return val, saved, params


nets = [train(i) for i in (71, 72, 73)]
for n in [1, 3]:
    z = np.mean([m[0] for m in nets[:n]], axis=0)
    for blend in [0, 0.25, 0.5]:
        combined = z * (1 - blend) + logits * blend
        trials.append(dict(n=n, linear=blend, **evaluate(combined)))
chosen = min(trials, key=lambda r: r["nll"])
result = dict(
    candidates=trials,
    chosen=chosen,
    baseline=evaluate(logits),
    nets=[m[1] for m in nets],
)
print(json.dumps(result), flush=True)
if (
    chosen["nll"] < result["baseline"]["nll"]
    and chosen["accuracy"] >= result["baseline"]["accuracy"]
):
    z = a @ base["weights"].T + base["bias"]
    z *= chosen["linear"] / base["temperature"]
    weights = {}
    for i, (_, s, (w1, b1, w2, b2)) in enumerate(nets[: chosen["n"]]):
        scale = (1 - chosen["linear"]) / chosen["n"] / s["temperature"]
        z += scale * (np.maximum(0, a @ w1.T + b1) @ w2.T + b2)
        weights[str(i) + "w"] = w1
        weights[str(i) + "b"] = b1
        weights[str(i) + "v"] = w2 * scale
        weights[str(i) + "c"] = b2 * scale
    p = softmax(z / chosen["temperature"], axis=1)
    reject = a @ base["gate"] + base["offset"] >= 0
    for k, g in [("trashnet", is_trash), ("realwaste", ~is_trash)]:
        mask = te & g
        result[k] = dict(
            train=int((tr & g).sum()),
            validation=int((va & g).sum()),
            **report(y[mask], p[mask], reject[mask]),
        )
        print(k, result[k]["accuracy"], flush=True)
    np.savez(cache / "refined.npz", **weights)
(ROOT / "reports/readout.json").write_text(json.dumps(result, indent=2))
