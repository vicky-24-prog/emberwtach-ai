"""Optional feature-distance review flag. Fit using training examples only."""

import sys, json
from pathlib import Path
import cv2, pandas as pd, torch
from torch.nn.functional import normalize
from ml.inference import Predictor
from ml.models import tensor
from ml.evaluate import target


def head(model):
    """Return the final linear layer. Its input is a compact scene descriptor."""
    return [m for m in model.modules() if isinstance(m, torch.nn.Linear)][-1]


@torch.no_grad()
def fit(folder):
    torch.set_num_threads(2)
    clf = Predictor(folder)
    data = pd.read_csv(folder / "sources.csv").query("split=='train'")
    if len(data) != clf.c["training_samples"]:
        raise ValueError("Use only the original training rows")
    descriptors = []
    hook = head(clf.model).register_forward_pre_hook(
        lambda _, args: descriptors.append(args[0])
    )
    for path in data.path:
        clf.model(tensor(cv2.imread(path), clf.c["size"])[None])
    hook.remove()
    x = normalize(torch.cat(descriptors))
    y = torch.tensor([target(label, clf.c) for label in data.label])
    centers = normalize(
        torch.stack([x[y == i].mean(0) for i in range(len(clf.c["classes"]))])
    )
    # Cosine distance ignores vector magnitude. This in-sample cutoff is exploratory.
    distances = 1 - (x @ centers.T).max(dim=1).values
    (folder / "distance.json").write_text(
        json.dumps(
            dict(
                version=clf.version,
                centers=centers.tolist(),
                limit=float(distances.quantile(0.99)),
            )
        )
    )


if __name__ == "__main__":
    fit(Path("checkpoints") / sys.argv[1])
