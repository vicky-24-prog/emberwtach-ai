"""Compare binary models on validation, lock an operating point, then open held-out probes."""

from pathlib import Path
import json
import numpy as np
import pandas as pd
import cv2, torch
from sklearn.metrics import f1_score, confusion_matrix
from ml.inference import Predictor
from ml.models import tensor
from ml.data.prepare import POSITIVE


def screened(frame, dev):
    """Conservative content check. Missing source IDs prevent an independence guarantee."""
    hashes = [int(h, 16) for h in dev.dhash]
    overlap = (
        frame.sha.isin(dev.sha)
        | frame.source_group.isin(dev.source_group)
        | frame.dhash.map(
            lambda x: any((int(x, 16) ^ h).bit_count() <= 2 for h in hashes)
        )
    )
    # Drop the entire connected group when one member overlaps development.
    return frame[~frame.group.isin(frame.loc[overlap, "group"])]


@torch.no_grad()
def scores(clf, df):
    """Batched evidence scores in stable manifest order."""
    out = []
    for i in range(0, len(df), 8):
        images = torch.stack(
            [tensor(cv2.imread(p), clf.c["size"]) for p in df.path.iloc[i : i + 8]]
        )
        out.extend((clf.model(images) / clf.c["temperature"]).softmax(1)[:, 1].tolist())
    return np.asarray(out)


def summarize(df, p, t):
    real = df.label.isin(POSITIVE).to_numpy()
    hit = p >= t
    by_label = {}
    for label in sorted(df.label.unique()):
        mask = df.label.to_numpy() == label
        by_label[label] = dict(
            n=int(mask.sum()),
            errors=int((hit[mask] != real[mask]).sum()),
            mean_score=float(p[mask].mean()),
            positive_rate=float(hit[mask].mean()),
        )
    matrix = confusion_matrix(real, hit, labels=[False, True]).tolist()
    return dict(
        n=len(df),
        threshold=float(t),
        accuracy=float((real == hit).mean()),
        macro_f1=float(f1_score(real, hit, average="macro", zero_division=0))
        if len(set(real)) > 1
        else None,
        matrix=matrix,
        categories=by_label,
    )


def cases(df, p, threshold=0.5):
    return [
        dict(
            index=int(i),
            label=label,
            actual=int(label in POSITIVE),
            predicted=int(score >= threshold),
            score=float(score),
        )
        for (i, label), score in zip(df.label.items(), p)
    ]


def run():
    torch.set_num_threads(2)
    dev = pd.read_csv("artifacts/data/manifest.csv", dtype={"dhash": str})
    val = dev.query("split=='val'")
    comparisons = {}
    choice = None
    for name in [
        "cnn-dev",
        "efficient-dev",
        "resnet-dev",
        "resnet-frozen",
        "resnet-tuned",
    ]:
        folder = Path("checkpoints") / name
        if not (folder / "metrics.json").exists():
            raise RuntimeError("Missing completed run " + name)
        clf = Predictor(folder)
        p = scores(clf, val)
        report = summarize(val, p, 0.5)
        if (
            report["matrix"]
            != json.loads((folder / "metrics.json").read_text())["matrix"]
        ):
            raise RuntimeError("Unexpected manifest or checkpoint change")
        examples = cases(val, p)
        (folder / "cases.json").write_text(json.dumps(examples))
        comparisons[name] = dict(
            argmax=report, default=summarize(val, p, 0.7), scores=examples
        )
        for threshold in np.arange(20, 81, 2) / 100:
            r = summarize(val, p, threshold)
            # Give equal weight to smoke recall and balanced per-class F1.
            # Break ties by fewer misses, then proximity to the ordinary argmax cutoff.
            priority = (
                0.5 * (r["macro_f1"] + r["categories"]["smoke"]["positive_rate"]),
                -r["matrix"][1][0],
                -abs(threshold - 0.5),
            )
            if choice is None or priority > choice[0]:
                choice = (priority, name, r)
    _, name, selected = choice
    print("Chosen on validation only", name, selected, flush=True)
    report = dict(validation=comparisons, selected=name, operating_point=selected)
    Path("reports/selection.json").write_text(json.dumps(report, indent=2))
    clf = Predictor(Path("checkpoints") / name)
    for collection in ("probe", "pyro"):
        df = pd.read_csv(f"artifacts/{collection}/manifest.csv", dtype={"dhash": str})
        clean = screened(df, dev)
        p = scores(clf, clean)
        result = summarize(clean, p, selected["threshold"])
        result.update(
            excluded=len(df) - len(clean),
            examples=cases(clean, p, selected["threshold"]),
        )
        report[collection] = result
        print(collection, result["matrix"], result["categories"], flush=True)
    Path("reports/probe-results.json").write_text(
        json.dumps({k: v for k, v in report.items() if k != "validation"}, indent=2)
    )
    # Never publish derived dataset pixels in Git.
    dst = Path("artifacts/error-gallery")
    dst.mkdir(exist_ok=True)
    for name in {"resnet-dev", name}:
        clf = Predictor(Path("checkpoints") / name)
        for case in comparisons[name]["scores"]:
            if case["actual"] == case["predicted"]:
                continue
            img = cv2.imread(dev.loc[case["index"], "path"])
            result, _ = clf.predict(img, 0.5, True)
            import base64

            kind = "FN" if case["actual"] else "FP"
            (dst / f"{name}-{kind}-{case['index']}.jpg").write_bytes(
                base64.b64decode(result["overlay"].split(",")[1])
            )


if __name__ == "__main__":
    run()
