"""Fit on a reviewed training manifest. Save best weights separately from resume state."""

from pathlib import Path
import random, json, argparse, os, time, platform, hashlib
import cv2, numpy as np, pandas as pd, torch
from torch.utils.data import Dataset, DataLoader
from safetensors.torch import save_file
from ml.models import build, tensor, augmentations
from ml.evaluate import evaluate, calibrate, target


class Images(Dataset):
    def __init__(self, df, c, train):
        self.paths = df.path.tolist()
        self.y = [target(x, c) for x in df.label]
        self.size = c["size"]
        self.aug = augmentations(c["seed"]) if train else None

    def __len__(self):
        return len(self.paths)

    def __getitem__(self, i):
        img = cv2.imread(self.paths[i])
        if self.aug:
            img = self.aug(image=img)["image"]
        return tensor(img, self.size), self.y[i]


def train(c, manifest, resume=False):
    """Optimize weighted CE or focal loss, and select by unweighted validation CE."""
    began = time.monotonic()
    c = dict(c, manifest_sha256=hashlib.sha256(Path(manifest).read_bytes()).hexdigest())
    seed = c["seed"]
    random.seed(seed)
    np.random.seed(seed)
    torch.manual_seed(seed)
    torch.set_num_threads(c["threads"])
    device = "cuda" if torch.cuda.is_available() else "cpu"
    df = pd.read_csv(manifest, dtype={"dhash": str})
    tr = df[df.split == "train"]
    val = df[df.split == "val"]
    if c["limit"]:
        tr = tr.sample(min(len(tr), c["limit"]), random_state=seed)
    if tr.empty or val.empty or set(tr.group) & set(val.group):
        raise ValueError("Check split sizes and group overlap")
    c["classes"] = (
        ["negative", "evidence"] if c["binary"] else sorted(tr.label.unique())
    )
    trainset = Images(tr, c, True)
    counts = np.bincount(trainset.y, minlength=len(c["classes"]))
    if len(counts) < 2 or not counts.all():
        raise ValueError("Missing training classes")
    weights = torch.tensor(
        len(tr) / counts / len(counts), dtype=torch.float32, device=device
    )
    sampler = None
    if c.get("balanced_sampler"):
        # Resample classes uniformly without double-counting weights in the loss.
        sampler = torch.utils.data.WeightedRandomSampler(
            weights.cpu()[trainset.y], len(tr)
        )
        weights = torch.ones_like(weights)
    trainloader = DataLoader(
        trainset, c["batch"], shuffle=sampler is None, sampler=sampler
    )
    valid = DataLoader(Images(val, c, False), c["batch"])
    out = Path("checkpoints") / c["name"]
    out.mkdir(parents=True, exist_ok=resume)
    pd.concat([tr, val]).to_csv(out / "sources.csv", index=False)
    model = build(c, c["pretrained"] and not resume).to(device)
    if c.get("freeze"):
        model.requires_grad_(False)
        model.fc.requires_grad_(True)
    opt = torch.optim.AdamW(
        [p for p in model.parameters() if p.requires_grad], lr=c["lr"]
    )
    scheduler = torch.optim.lr_scheduler.CosineAnnealingLR(opt, c["epochs"])
    scaler = torch.amp.GradScaler("cuda", enabled=device == "cuda")
    best = float("inf")
    history = []
    stale = 0
    if resume:
        state = torch.load(out / "resume.pt", map_location=device, weights_only=True)
        if state["config"] != c:
            raise ValueError("Resume configuration differs")
        for obj, key in [
            (model, "net"),
            (opt, "optimizer"),
            (scheduler, "schedule"),
            (scaler, "scaler"),
        ]:
            obj.load_state_dict(state[key])
        best, history, stale = state["best"], state["history"], state["stale"]
    for epoch in range(len(history), c["epochs"]):
        model.train()
        if c.get("freeze"):
            # Keep pretrained batch-normalization statistics fixed on tiny batches.
            model.eval()
            model.fc.train()
        total = 0
        for x, y in trainloader:
            x, y = x.to(device), y.to(device)
            opt.zero_grad(set_to_none=True)
            with torch.autocast(device, enabled=device == "cuda"):
                ce = torch.nn.functional.cross_entropy(model(x), y, reduction="none")
                # Downweight easy examples using their predicted true-class probability.
                loss = (ce * weights[y] * (1 - ce.neg().exp()).pow(c["focal"])).mean()
            scaler.scale(loss).backward()
            scaler.step(opt)
            scaler.update()
            total += loss.item() * len(y)
        scheduler.step()
        model.eval()
        with torch.no_grad():
            logits = torch.cat([model(x.to(device)).cpu() for x, _ in valid])
        y = torch.tensor(valid.dataset.y)
        v = torch.nn.functional.cross_entropy(logits, y).item()
        history.append(dict(epoch=epoch + 1, train=total / len(tr), validation=v))
        print(history[-1], flush=True)
        stale += 1
        if v < best:
            stale = 0
            best = v
            save_file(model.state_dict(), out / "model.safetensors")
            config = dict(
                c,
                temperature=float(calibrate(logits, y)),
                device=device,
                training_samples=len(tr),
            )
            (out / "config.json").write_text(json.dumps(config, indent=2))
        (out / "history.json").write_text(json.dumps(history, indent=2))
        torch.save(
            dict(
                net=model.state_dict(),
                optimizer=opt.state_dict(),
                schedule=scheduler.state_dict(),
                scaler=scaler.state_dict(),
                history=history,
                best=best,
                stale=stale,
                config=c,
            ),
            out / "resume.pt",
        )
        if stale >= c["patience"]:
            break
    saved = json.loads((out / "config.json").read_text())
    saved.update(
        duration_s=round(time.monotonic() - began, 2),
        hardware=torch.cuda.get_device_name(0)
        if device == "cuda"
        else platform.processor(),
        torch_version=str(torch.__version__),
    )
    (out / "config.json").write_text(json.dumps(saved, indent=2))
    evaluate(out, manifest, "val")
    if os.getenv("MLFLOW_TRACKING_URI"):
        import mlflow

        with mlflow.start_run(run_name=c["name"]):
            mlflow.log_params(c)
            for row in history:
                mlflow.log_metrics(row, step=row["epoch"])
            mlflow.log_artifact(str(out / "metrics.json"))


if __name__ == "__main__":
    p = argparse.ArgumentParser()
    p.add_argument("config")
    p.add_argument("--manifest", default="artifacts/data/manifest.csv")
    p.add_argument("--resume", action="store_true")
    a = p.parse_args()
    train(json.loads(Path(a.config).read_text()), a.manifest, a.resume)
