"""Validate Pyro25 YOLO smoke annotations, train from YAML, export local ONNX."""

import argparse, json, shutil
from pathlib import Path
import cv2


def boxes(path):
    """Require explicit files, including empty ones for verified negatives."""
    rows = []
    for line in path.read_text().splitlines():
        cls, x, y, w, h = map(float, line.split())
        if cls != 0 or not (
            0 < w <= 1
            and 0 < h <= 1
            and w / 2 - 1e-5 <= x <= 1 - w / 2 + 1e-5
            and h / 2 - 1e-5 <= y <= 1 - h / 2 + 1e-5
        ):
            raise ValueError(f"Unexpected class or invalid bounds: {path}")
        rows.append((0, x, y, w, h))
    return rows


def validate(root, smoke_test=False):
    """Preserve the supplied image/label tree and write a single-class YOLO config."""
    import yaml

    seen = {}
    import hashlib

    splits = ["train", "val"] if smoke_test else ["train", "val", "test"]
    for split in splits:
        files = [
            p
            for p in (root / "images" / split).rglob("*")
            if p.suffix.lower() in [".png", ".jpg", ".jpeg"]
        ]
        if not files:
            raise ValueError(f"Missing {split} images")
        for img in files:
            decoded = cv2.imread(str(img))
            if decoded is None:
                raise ValueError(f"Unreadable image {img}")
            for key in [
                hashlib.sha256(decoded.tobytes()).hexdigest(),
                "_".join(img.stem.split("_")[:2]),
            ]:
                if seen.setdefault(key, split) != split:
                    raise ValueError(f"Cross-split image or camera prefix {img}")
            boxes(
                (root / "labels" / img.relative_to(root / "images")).with_suffix(".txt")
            )
    cfg = root / "ember.yaml"
    cfg.write_text(
        yaml.safe_dump(
            dict(
                path=str(root.resolve()),
                names=["smoke"],
                train="images/train",
                val="images/val",
                **({"test": "images/test"} if not smoke_test else {}),
            )
        )
    )
    return cfg


def train(args):
    """Start from architecture YAML. Use only weights produced by this training run."""
    from ultralytics import YOLO

    cfg = validate(args.root, args.smoke_test)
    model = YOLO("yolo11n.yaml")
    model.train(
        data=str(cfg),
        epochs=args.epochs,
        imgsz=160 if args.smoke_test else 640,
        device="cpu" if args.smoke_test else None,
        workers=0,
        amp=not args.smoke_test,
        plots=False,
        project="artifacts/yolo",
        name="smoke" if args.smoke_test else "training",
        batch=args.batch,
        seed=42,
        pretrained=False,
    )
    if args.smoke_test:
        # Exercise the full data loader, loss, optimizer, validation and inference.
        image = next((args.root / "images" / "val").glob("*.jpg"))
        prediction = model.predict(str(image), imgsz=160, device="cpu", verbose=False)[
            0
        ]
        Path("reports/yolo-smoke.json").write_text(
            json.dumps(
                dict(
                    epochs=args.epochs,
                    output_shape=list(prediction.boxes.data.shape),
                    classes=prediction.names,
                    deployable=False,
                )
            )
        )
        return
    metrics = model.val(data=str(cfg), split="test")
    out = Path("checkpoints") / args.classifier
    shutil.copyfile(
        model.export(format="onnx", imgsz=640, simplify=False), out / "detector.onnx"
    )
    (out / "detector.json").write_text(
        json.dumps(
            dict(
                precision=float(metrics.box.mp),
                recall=float(metrics.box.mr),
                map=float(metrics.box.map),
                map50=float(metrics.box.map50),
                per_class=metrics.box.maps.tolist(),
                ms=metrics.speed["inference"],
            )
        )
    )


class Detector:
    """Decode one-class YOLO11 output, undo square padding and suppress overlaps."""

    def __init__(self, file):
        import onnxruntime as ort

        self.session = ort.InferenceSession(
            str(file), providers=["CPUExecutionProvider"]
        )

    def __call__(self, img, threshold):
        h, w = img.shape[:2]
        side = max(h, w)
        padded = cv2.copyMakeBorder(
            img, 0, side - h, 0, side - w, cv2.BORDER_CONSTANT, value=(114, 114, 114)
        )
        blob = cv2.dnn.blobFromImage(padded, 1 / 255, (640, 640), swapRB=True)
        raw = self.session.run(None, {self.session.get_inputs()[0].name: blob})[0][0].T
        coords = []
        scores = []
        for x, y, bw, bh, s in raw:
            if s < threshold:
                continue
            coords.append(
                [round(float(v) * side / 640) for v in (x - bw / 2, y - bh / 2, bw, bh)]
            )
            scores.append(float(s))
        detections = []
        for i in cv2.dnn.NMSBoxes(coords, scores, threshold, 0.45):
            x, y, bw, bh = coords[i]
            box = [max(x, 0), max(y, 0), min(x + bw, w), min(y + bh, h)]
            if box[2] > box[0] and box[3] > box[1]:
                detections.append(dict(label="smoke", score=scores[i], xyxy=box))
        return detections


if __name__ == "__main__":
    p = argparse.ArgumentParser()
    p.add_argument("--smoke-test", action="store_true")
    p.add_argument("root", type=Path)
    p.add_argument("classifier")
    p.add_argument("--epochs", type=int, default=50)
    p.add_argument("--batch", type=int, default=8)
    train(p.parse_args())
