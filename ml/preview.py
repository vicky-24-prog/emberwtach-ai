"""Render an original and augmented example from each training class."""

import cv2, pandas as pd, matplotlib.pyplot as plt
from ml.models import augmentations
from pathlib import Path


def preview():
    df = (
        pd.read_csv("artifacts/data/manifest.csv")
        .query("split=='train'")
        .groupby("label")
        .head(1)
    )
    aug = augmentations(42)
    fig, axes = plt.subplots(len(df), 2, squeeze=False, figsize=(8, len(df) * 3))
    for ax, r in zip(axes, df.itertuples()):
        img = cv2.imread(r.path)
        for a, title, image in zip(
            ax, ["Original", "Augmented"], [img, aug(image=img)["image"]]
        ):
            a.imshow(cv2.cvtColor(cv2.resize(image, (224, 224)), cv2.COLOR_BGR2RGB))
            a.set_title(r.label + " / " + title)
            a.axis("off")
    fig.tight_layout()
    fig.savefig(Path("artifacts/data/preview.png"))


if __name__ == "__main__":
    preview()
