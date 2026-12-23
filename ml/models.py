"""Shared model and RGB transform definitions for training and serving."""

import cv2
import torch
from torch import nn
import numpy as np


def build(c, pretrained=False):
    """Construct a classifier with one unnormalized logit per ordered label."""
    n = len(c["classes"])
    if c["architecture"] == "cnn":
        layers = []
        channels = 3
        for width in [16, 32, 64]:
            # Convolution learns local patterns. ReLU adds nonlinearity.
            # Pooling halves spatial size while retaining strong activations.
            layers.extend(
                [
                    nn.Conv2d(channels, width, 3, padding=1),
                    nn.BatchNorm2d(width),
                    nn.ReLU(),
                    nn.MaxPool2d(2),
                ]
            )
            channels = width
        return nn.Sequential(
            *layers, nn.AdaptiveAvgPool2d(1), nn.Flatten(), nn.Linear(channels, n)
        )
    from torchvision import models

    name = c["architecture"]
    if name not in ("resnet18", "efficientnet_b0", "vit_b_16"):
        raise ValueError(name)
    model = getattr(models, name)(weights="DEFAULT" if pretrained else None)
    if name == "resnet18":
        model.fc = nn.Linear(model.fc.in_features, n)
    elif name == "efficientnet_b0":
        model.classifier[-1] = nn.Linear(model.classifier[-1].in_features, n)
    else:
        model.heads.head = nn.Linear(model.heads.head.in_features, n)
    return model


def tensor(bgr, size):
    """Convert OpenCV BGR to ImageNet-normalized CHW for all model families."""
    rgb = cv2.resize(bgr, (size, size))[:, :, ::-1].astype(np.float32) / 255
    return torch.from_numpy(
        ((rgb - [0.485, 0.456, 0.406]) / [0.229, 0.224, 0.225]).astype("float32")
    ).permute(2, 0, 1)


def augmentations(seed):
    """Conservative train-only transforms preserve most of the field of view."""
    import albumentations as A

    return A.Compose(
        [
            A.HorizontalFlip(),
            A.RandomBrightnessContrast(0.1, 0.1, p=0.4),
            A.Blur(blur_limit=3, p=0.1),
            A.ImageCompression(quality_range=(80, 100), p=0.2),
            A.HueSaturationValue(3, 6, 5, p=0.2),
            A.RandomCropFromBorders(0.025, 0.025, 0.025, 0.025, p=0.15),
        ],
        seed=seed,
    )
