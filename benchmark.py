"""Compare old and new local CPU performance on the same seven encoded samples."""

import json, platform, statistics, sys, time
import numpy as np
import onnxruntime
from fastapi.testclient import TestClient
from classifier import ROOT, prepare, engine, embeddings, analyze, head
import app


def now():
    return time.perf_counter() * 1000


def main():
    samples = [p.read_bytes() for p in sorted((ROOT / "docs/images").glob("*.jpg"))]
    stats = dict(
        python=sys.version.split()[0],
        runtime=onnxruntime.__version__,
        system=platform.platform(),
        photos=len(samples),
    )
    for legacy in (True, False):
        path = ROOT / "model" / ("legacy.onnx" if legacy else "features.onnx")
        start = now()
        net = engine(path, 3 if legacy else 2)
        if not legacy:
            head()
        startup = now() - start

        def one(raw):
            if not legacy:
                return analyze(net, raw)["inference_ms"]
            t = prepare(raw)
            begin = now()
            x = embeddings(net, [t])[0]
            with np.load(ROOT / "model/legacy.npz") as h:
                z = (h["weights"] @ x + h["bias"]) / h["temperature"]
            p = np.exp(z - z.max())
            dict(zip(range(6), p / p.sum()))
            return now() - begin

        one(samples[0])
        cold = now() - start
        ms = []
        total = []
        for raw in samples * 8:
            start = now()
            ms.append(one(raw))
            total.append(now() - start)
        stats["old" if legacy else "new"] = dict(
            graph_bytes=path.stat().st_size,
            load_ms=startup,
            cold_to_result_ms=cold,
            warm_inference_median_ms=statistics.median(ms),
            warm_total_median_ms=statistics.median(total),
            p95_total_ms=float(np.percentile(total, 95)),
            trials=len(ms),
        )
    with TestClient(app.app) as client:
        times = []
        for raw in samples * 4:
            start = now()
            res = client.post("/api/predict?save=false", content=raw)
            assert res.status_code == 200
            times.append(now() - start)
        stats["testclient"] = dict(
            cold_ms=times[0],
            warm_ms=statistics.median(times[1:]),
            trials=len(times) - 1,
        )
    (ROOT / "reports/latency.json").write_text(json.dumps(stats, indent=2))
    print(stats)


if __name__ == "__main__":
    main()
