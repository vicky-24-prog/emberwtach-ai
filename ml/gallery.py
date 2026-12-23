"""Reproduce local Grad-CAM galleries from saved validation and probe decisions."""

import base64
import json
from pathlib import Path
from html import escape

import cv2
import pandas as pd
import torch

from ml.inference import Predictor


def main():
    torch.set_num_threads(2)
    root = Path("artifacts/error-gallery")
    root.mkdir(parents=True, exist_ok=True)
    selected = json.loads(Path("reports/probe-results.json").read_text())
    name = selected["selected"]
    model = Predictor(Path("checkpoints") / name)
    validation = json.loads(Path("reports/selection.json").read_text())["validation"][
        name
    ]
    page = [
        "<!doctype html><meta charset=utf-8><title>EmberWatch errors</title>",
        "<style>body{background:#071710;color:#eef8f1;font:16px system-ui;margin:4%}figure{display:inline-block;margin:8px}img{object-fit:contain;background:#10261b}</style>",
        f"<h1>{escape(name)} · GWFP error review</h1><p>Grad-CAM shows sensitivity to image regions. It cannot verify smoke location.</p>",
    ]
    for collection, report, rows in [
        ("data", validation["argmax"], validation["scores"]),
        ("probe", selected["probe"], selected["probe"]["examples"]),
    ]:
        df = pd.read_csv(f"artifacts/{collection}/manifest.csv")
        threshold = report["threshold"]
        for kind, actual in [("False positives", 0), ("False negatives", 1)]:
            errors = [
                x for x in rows if x["actual"] == actual and x["predicted"] != actual
            ]
            if len(errors) != report["matrix"][actual][1 - actual]:
                raise ValueError("Decision counts disagree with saved matrix")
            page.append(
                f"<h2>{collection} · {kind} ({len(errors)}) · cutoff {threshold:.2f}</h2>"
            )
            for x in errors:
                idx = x["index"]
                image = cv2.imread(df.loc[idx, "path"])
                result, _ = model.predict(image, threshold, True)
                if abs(result["score"] - x["score"]) > 0.0001:
                    raise ValueError("Stale scores or changed manifest")
                path = root / f"{collection}-{idx}.jpg"
                path.write_bytes(base64.b64decode(result["overlay"].split(",")[1]))
                label = escape(x["label"])
                page.append(
                    f'<figure><img width="248" height="186" alt="{label} overlay" src="{path.name}"><figcaption>#{idx} · {label} · {x["score"]:.1%}</figcaption></figure>'
                )
    (root / "index.html").write_text("\n".join(page), encoding="utf8")


if __name__ == "__main__":
    main()
