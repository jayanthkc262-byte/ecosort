"""Fold the three ReLU layers into one ONNX projection sharing a single encoder pass."""

from pathlib import Path
import sys, json, shutil
import numpy as np
import onnx
from onnx import helper, numpy_helper
from classifier import ROOT, LABELS
from sync_web_model import main


def release(cache):
    model = ROOT / "model"
    r = json.loads((ROOT / "reports/readout.json").read_text())
    old = json.loads((ROOT / "reports/mobile.json").read_text())
    gate = json.loads((ROOT / "reports/mobilenet_v3_large.json").read_text())["gate"]
    h = np.load(cache / "mobilenet_v3_large-head.npz")
    nn = np.load(cache / "refined.npz")
    n = r["chosen"]["n"]
    assert n == 3 and r["chosen"]["linear"] == 0
    graph = onnx.load(cache / "mobilenet_v3_large-features.onnx")
    src = graph.graph.output[0].name
    concat = lambda suffix, axis=0: np.concatenate(
        [nn[str(i) + suffix] for i in range(n)], axis=axis
    )
    graph.graph.initializer.extend(
        [
            numpy_helper.from_array(concat("w").T, "mlp_w"),
            numpy_helper.from_array(concat("b"), "mlp_b"),
        ]
    )
    graph.graph.node.extend(
        [
            helper.make_node("Gemm", [src, "mlp_w", "mlp_b"], ["proj"]),
            helper.make_node("Relu", ["proj"], ["hidden"]),
            helper.make_node("Concat", [src, "hidden"], ["combined"], axis=1),
        ]
    )
    width = 960 + 192 * n
    graph.graph.output[0].CopyFrom(
        helper.make_tensor_value_info(
            "combined", onnx.TensorProto.FLOAT, ["batch", width]
        )
    )
    onnx.checker.check_model(graph)
    onnx.save(graph, model / "features.onnx")
    np.savez(
        model / "head.npz",
        weights=np.hstack((np.zeros((6, 960)), concat("v", 1))),
        bias=sum(nn[str(i) + "c"] for i in range(n)),
        views=1,
        labels=LABELS,
        gate=np.r_[h["gate"], np.zeros(192 * n)],
        offset=h["offset"],
        temperature=r["chosen"]["temperature"],
    )
    shutil.copyfile(cache / "manifest.csv", model / "manifest.csv")
    summary = dict(
        dataset="TrashNet resized",
        labels=LABELS,
        **r["trashnet"],
        realwaste=r["realwaste"],
        specialist=json.loads((ROOT / "reports/specialist.json").read_text()),
        baseline=old["previous_trashnet"],
        previous_realwaste=old["previous_realwaste"],
        gate=gate,
        backbone="MobileNetV3 Large",
        temperature=r["chosen"]["temperature"],
        views=1,
    )
    (model / "evaluation.json").write_text(json.dumps(summary, indent=2))
    shutil.copyfile(cache / "specialist.bin", ROOT / "docs/engine/specialist.bin")
    main()


if __name__ == "__main__":
    release(Path(sys.argv[1]))
