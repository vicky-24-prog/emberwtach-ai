"""Independent optional TorchMetrics cross-check of aggregate classification counts."""

import sys, json, torch
from pathlib import Path
from torchmetrics.classification import MulticlassF1Score, MulticlassAccuracy


def check(folder):
    data = json.loads((folder / "metrics.json").read_text())
    matrix = torch.tensor(data["matrix"])
    actual, predicted = torch.nonzero(matrix, as_tuple=True)
    support = matrix[actual, predicted]
    y = actual.repeat_interleave(support)
    p = predicted.repeat_interleave(support)
    n = len(matrix)
    for metric, reference in [
        (MulticlassAccuracy(num_classes=n, average="micro"), data["accuracy"]),
        (
            MulticlassF1Score(num_classes=n, average="macro"),
            data["report"]["macro avg"]["f1-score"],
        ),
    ]:
        score = float(metric(p, y))
        if abs(score - reference) > 1e-6:
            raise ValueError("Metric mismatch")
        print(metric.__class__.__name__, score)


if __name__ == "__main__":
    check(Path("checkpoints") / sys.argv[1])
