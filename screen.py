"""Speed screen of frozen TorchVision candidates at the deployment resolution."""

import time
import json
import sys
from pathlib import Path
import numpy as np
import torch
import torchvision.models as models
from classifier import prepare, ROOT
from features import extract

name = sys.argv[2]
cache = Path(sys.argv[1])
torch.set_num_threads(2)
net = getattr(models, name)(weights="DEFAULT").eval()
net.classifier = torch.nn.Identity()
with torch.no_grad():
    x = torch.from_numpy(prepare((ROOT / "samples/paper.jpg").read_bytes())).unsqueeze(
        0
    )
    for _ in range(4):
        net(x)
    times = []
    for _ in range(20):
        t = time.perf_counter()
        net(x)
        times.append((time.perf_counter() - t) * 1000)
result = dict(
    name=name,
    parameters=sum(p.numel() for p in net.parameters()),
    feature_size=net(x).shape[1],
    median_ms=float(np.median(times)),
    times=times,
)
print(result, flush=True)
(ROOT / "reports" / (name + "-screen.json")).write_text(json.dumps(result, indent=2))
if name.startswith("mobilenet"):
    torch.onnx.export(
        net,
        x,
        cache / (name + "-features.onnx"),
        input_names=["input"],
        output_names=["features"],
        opset_version=17,
        dynamic_axes={"input": {0: "batch"}, "features": {0: "batch"}},
    )
    extract(cache, name)
