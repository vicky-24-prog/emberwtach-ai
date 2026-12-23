"""CPU inference from local safetensors snapshots. No checkpoint upload path."""

import base64, json, time, hashlib
from pathlib import Path
import cv2, numpy as np, torch
from safetensors.torch import load_file
from ml.models import build, tensor
from ml.data.prepare import POSITIVE


def jpeg(img):
    return (
        "data:image/jpeg;base64,"
        + base64.b64encode(cv2.imencode(".jpg", img)[1]).decode()
    )


class Predictor:
    def __init__(self, folder: Path):
        self.c = json.loads((folder / "config.json").read_text())
        self.model = build(self.c)
        file = folder / "model.safetensors"
        self.version = hashlib.sha256(file.read_bytes()).hexdigest()[:12]
        self.model.load_state_dict(load_file(file))
        self.model.eval()
        self.distance = None
        if (folder / "distance.json").exists():
            params = json.loads((folder / "distance.json").read_text())
            if params["version"] == self.version:
                self.distance = (torch.tensor(params["centers"]), params["limit"])
        self.detector = None
        if (folder / "detector.onnx").exists():
            from ml.detector import Detector

            self.detector = Detector(folder / "detector.onnx")

    def predict(self, img, threshold=0.7, explain=False, patches=False):
        """Return evidence sum, normalized entropy and optional class activation map."""
        start = time.perf_counter()
        c = self.c
        x = tensor(img, c["size"])[None]
        layer = {
            "cnn": lambda: self.model[11],
            "resnet18": lambda: self.model.layer4,
            "efficientnet_b0": lambda: self.model.features[-1],
        }.get(c["architecture"])
        maps = []
        hook = (
            layer().register_forward_hook(lambda _, inputs, out: maps.append(out))
            if explain and layer
            else None
        )
        descriptor = []
        feature_hook = None
        if self.distance:
            from ml.distance import head

            feature_hook = head(self.model).register_forward_pre_hook(
                lambda _, args: descriptor.append(args[0].detach())
            )
        try:
            with torch.set_grad_enabled(hook is not None):
                logits = self.model(x)
        finally:
            if feature_hook:
                feature_hook.remove()
            if hook:
                hook.remove()
        probs = (logits.detach()[0] / c["temperature"]).softmax(0)
        i = int(probs.argmax())
        distribution = dict(zip(c["classes"], probs.tolist()))
        score = sum(
            p for name, p in distribution.items() if name in POSITIVE | {"evidence"}
        )
        entropy = float(
            -(probs * probs.clamp_min(1e-9).log()).sum() / np.log(len(probs))
        )
        review = entropy > 0.85 or abs(score - threshold) < 0.1
        result = dict(
            model=c["name"],
            version=self.version,
            category=c["classes"][i],
            raw=float(logits.detach()[0].softmax(0)[i]),
            dimensions=f"{img.shape[1]}x{img.shape[0]}",
            probabilities=distribution,
            score=score,
            entropy=entropy,
            review=review,
            threshold=threshold,
            candidate=score >= threshold,
            boxes=[],
        )
        if self.distance:
            centers, limit = self.distance
            dist = 1 - float(
                (torch.nn.functional.normalize(descriptor[0]) @ centers.T).max()
            )
            result.update(
                distance=dist, outlier=dist > limit, review=review or dist > limit
            )
        annotated = img.copy()
        h, w = img.shape[:2]
        if maps:
            # Weight spatial feature maps by the mean gradient of the winning logit.
            grad = torch.autograd.grad(logits[0, i], maps[0])[0]
            cam = (
                (grad.mean((2, 3), keepdim=True) * maps[0])
                .sum(1)[0]
                .relu()
                .detach()
                .numpy()
            )
            heat = cv2.applyColorMap(
                cv2.resize(np.uint8(255 * cam / max(cam.max(), 1e-9)), (w, h)),
                cv2.COLORMAP_INFERNO,
            )
            result.update(
                heat=jpeg(heat), overlay=jpeg(cv2.addWeighted(img, 0.58, heat, 0.42, 0))
            )
        if self.detector:
            result["boxes"] = self.detector(img, threshold)
        if patches and min(w, h) >= 4:
            for y in [0, h // 4, h // 2]:
                for x0 in [0, w // 4, w // 2]:
                    crop = img[y : y + h // 2, x0 : x0 + w // 2]
                    with torch.no_grad():
                        p = (
                            self.model(tensor(crop, c["size"])[None])[0]
                            / c["temperature"]
                        ).softmax(0)
                    s = sum(
                        float(v)
                        for k, v in zip(c["classes"], p)
                        if k in POSITIVE | {"evidence"}
                    )
                    if s >= threshold:
                        result["boxes"].append(
                            dict(
                                label="approx. patch",
                                score=s,
                                xyxy=[x0, y, x0 + w // 2, y + h // 2],
                            )
                        )
        for box in result["boxes"]:
            a, b, d, e = box["xyxy"]
            cv2.rectangle(annotated, (a, b), (d, e), (0, 130, 255), 2)
            cv2.putText(annotated, box["label"], (a, b + 18), 0, 0.5, (0, 165, 255), 2)
        cv2.putText(annotated, f"Evidence {score:.1%}", (8, 26), 0, 0.65, (0, 0, 0), 4)
        cv2.putText(
            annotated, f"Evidence {score:.1%}", (8, 26), 0, 0.65, (255, 255, 255), 1
        )
        result["ms"] = round((time.perf_counter() - start) * 1000, 2)
        if explain:
            result["annotated"] = jpeg(annotated)
        return result, annotated
