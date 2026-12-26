"""Independent evaluation using exported runtime assets, including review policy."""

from pathlib import Path
import sys, hashlib, csv, json, zipfile
from classifier import ROOT, engine, analyze, LABELS
from fit_upgrade import report
import numpy as np


def evaluate(folder):
    rows = list(csv.DictReader((ROOT / "model/manifest.csv").open()))
    net = engine()
    expected = json.loads((ROOT / "model/evaluation.json").read_text())
    result = {}
    for archive, metrics in [
        ("trashnet.zip", expected),
        ("real.zip", expected["realwaste"]),
    ]:
        y = []
        p = []
        review = []
        ood = flagged = 0
        with zipfile.ZipFile(folder / archive) as z:
            for row in rows:
                if row["source"] != archive or row["split"] != "test":
                    continue
                raw = z.read(row["file"])
                if hashlib.sha256(raw).hexdigest() != row["sha256"]:
                    raise ValueError(row["file"])
                out = analyze(net, raw)
                target = int(row["target"])
                if target >= 6:
                    ood += 1
                    flagged += int(out["decision"] == "pending")
                    continue
                y.append(target)
                p.append([out["scores"][label] for label in LABELS])
                review.append(out["decision"] == "pending")
        info = report(np.array(y), np.array(p), np.array(review))
        assert info["matrix"] == metrics["matrix"], archive
        result[archive] = dict(**info, out_of_scope=ood, flagged=flagged)
        print(
            archive,
            info["correct"],
            info["test"],
            info["accuracy"],
            info["accepted"],
            info["accepted_correct"],
            ood,
            flagged,
            flush=True,
        )
    (ROOT / "reports/exported.json").write_text(json.dumps(result, indent=2))


if __name__ == "__main__":
    evaluate(Path(sys.argv[1]))
