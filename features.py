"""Offline feature extraction. No test labels are used to fit the head."""

import sys
import time
from pathlib import Path
import zipfile
import numpy as np
import onnxruntime as ort
from datasets import partition, get
from classifier import ROOT, prepare


def backbone(cache, name):
    if name == "mobile":
        return ROOT / "model/legacy.onnx"
    if name.startswith("mobilenet"):
        return cache / (name + "-features.onnx")
    import onnx

    src = get(cache, name + ".onnx")
    net = onnx.load(src)
    layer = {"resnet": "flatten_170"}[name]
    while net.graph.node[-1].output[0] != layer:
        net.graph.node.pop()
    net.graph.output[0].CopyFrom(
        onnx.helper.make_tensor_value_info(
            layer, onnx.TensorProto.FLOAT, ["batch_size", 512]
        )
    )
    net.graph.input[0].type.tensor_type.shape.dim[0].dim_param = "batch_size"
    onnx.checker.check_model(net)
    path = cache / (name + "-features.onnx")
    onnx.save(net, path)
    return path


def extract(cache, name):
    rows = partition(cache)
    graph = backbone(cache, name)
    options = ort.SessionOptions()
    options.intra_op_num_threads = 2
    session = ort.InferenceSession(
        str(graph), options, providers=["CPUExecutionProvider"]
    )
    input_key = session.get_inputs()[0].name
    batches = []
    start = time.perf_counter()
    with (
        zipfile.ZipFile(cache / "trashnet.zip") as t,
        zipfile.ZipFile(cache / "real.zip") as r,
    ):
        for offset in range(0, len(rows), 12):
            chunk = rows[offset : offset + 12]
            batch = np.stack(
                [
                    prepare((t if source == "trashnet.zip" else r).read(path))
                    for source, path, *_ in chunk
                ]
            )
            inp = np.concatenate((batch, batch[:, :, :, ::-1]))
            e = session.run(None, {input_key: inp})[0].reshape(2, len(batch), -1)
            batches.append(e)
            if offset % 600 == 0:
                print(name, offset, round(time.perf_counter() - start, 1), flush=True)
    x = np.concatenate(batches, axis=1)
    np.savez(
        cache / (name + ".npz"),
        x=x,
        y=[i[2] for i in rows],
        split=[i[3] for i in rows],
        source=[i[0] for i in rows],
    )
    print(name, x.shape, flush=True)


if __name__ == "__main__":
    extract(Path(sys.argv[1]), sys.argv[2])
