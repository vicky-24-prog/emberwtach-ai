"""Evaluate saved classifiers on manifests without refitting them."""

import json, time, argparse
from pathlib import Path
import cv2, numpy as np, pandas as pd, torch
from sklearn import metrics as m
from safetensors.torch import load_file
from ml.models import tensor, build
from ml.data.prepare import POSITIVE


def calibrate(logits, y):
    """Pick temperature minimizing validation negative log likelihood on a fixed grid."""
    return min(
        np.geomspace(0.25, 8, 81),
        key=lambda t: torch.nn.functional.cross_entropy(logits / t, y).item(),
    )


def metrics(y, p, classes, labels):
    """Compute multiclass and one-vs-rest measures. Undefined rates stay null."""
    y = np.asarray(y)
    pred = p.argmax(1)
    score = p.max(1)
    ok = pred == y
    ids = np.arange(len(classes))
    result = dict(
        accuracy=ok.mean(),
        balanced_accuracy=m.balanced_accuracy_score(y, pred),
        matrix=m.confusion_matrix(y, pred, labels=ids).tolist(),
        report=m.classification_report(
            y, pred, labels=ids, target_names=classes, output_dict=True, zero_division=0
        ),
        brier=float(((p - np.eye(len(ids))[y]) ** 2).sum(1).mean()),
        reliability=[],
        ece=0.0,
        curves={},
        coverage=[],
        categories={},
    )
    for b in range(10):
        mask = np.minimum((score * 10).astype(int), 9) == b
        if mask.any():
            conf = float(score[mask].mean())
            acc = ok[mask].mean()
            result["reliability"].append(
                dict(confidence=conf, accuracy=acc, count=int(mask.sum()))
            )
            result["ece"] += mask.mean() * abs(acc - conf)
    for t in [0.5, 0.7, 0.8, 0.9, 0.95]:
        keep = score >= t
        result["coverage"].append(
            dict(
                threshold=t,
                review=1 - keep.mean(),
                accuracy=ok[keep].mean() if keep.any() else None,
            )
        )
    for i, name in enumerate(classes):
        true = y == i
        if true.all() or not true.any():
            continue
        fpr, tpr, _ = m.roc_curve(true, p[:, i])
        precision, recall, _ = m.precision_recall_curve(true, p[:, i])
        result["curves"][name] = dict(
            roc_auc=m.auc(fpr, tpr),
            pr_auc=m.auc(recall, precision),
            roc=np.stack([fpr, tpr], 1).tolist(),
            pr=np.stack([recall, precision], 1).tolist(),
            fpr=(pred[~true] == i).mean(),
            fnr=(pred[true] != i).mean(),
        )
    for label in set(labels):
        mask = np.asarray(labels) == label
        result["categories"][label] = dict(n=int(mask.sum()), accuracy=ok[mask].mean())
    return result


def target(label, c):
    return int(label in POSITIVE) if c["binary"] else c["classes"].index(label)


def evaluate(folder, manifest, split, external=False):
    """Screen an external corpus against all saved development fingerprints."""
    torch.set_num_threads(2)
    c = json.loads((folder / "config.json").read_text())
    df = pd.read_csv(manifest, dtype={"dhash": str}).query("split==@split")
    excluded = 0
    if external:
        ref = pd.read_csv(folder / "sources.csv", dtype={"dhash": str})
        hashes = [int(x, 16) for x in ref.dhash]
        overlap = (
            df.sha.isin(ref.sha)
            | df.source_group.isin(ref.source_group)
            | df.dhash.map(
                lambda x: any((int(x, 16) ^ h).bit_count() <= 2 for h in hashes)
            )
        )
        excluded = int(overlap.sum())
        df = df[~overlap]
    if df.empty:
        raise ValueError("No independent examples in requested partition")
    model = build(c)
    file = folder / "model.safetensors"
    model.load_state_dict(load_file(file))
    model.eval()
    probs = []
    start = time.perf_counter()
    with torch.no_grad():
        for path in df.path:
            probs.append(
                (model(tensor(cv2.imread(path), c["size"])[None]) / c["temperature"])
                .softmax(1)[0]
                .tolist()
            )
    latency = 1000 * (time.perf_counter() - start) / len(df)
    result = metrics(
        [target(x, c) for x in df.label], np.array(probs), c["classes"], df.label
    )
    result.update(
        observed_classes=sorted(set(df.label)),
        split=split,
        n=len(df),
        excluded=excluded,
        ms=latency,
        bytes=file.stat().st_size,
        manifest=str(manifest),
    )
    (folder / ("external.json" if external else "metrics.json")).write_text(
        json.dumps(result, indent=2)
    )
    print(split, len(df), result["accuracy"])


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("name")
    parser.add_argument("--manifest", default="artifacts/data/manifest.csv")
    parser.add_argument("--split", default="val", choices=["val", "test"])
    parser.add_argument("--external", action="store_true")
    args = parser.parse_args()
    evaluate(Path("checkpoints") / args.name, args.manifest, args.split, args.external)
