"""Export comparable metrics and a compact timing report from actual records."""

import json, sqlite3
from pathlib import Path
from ml.temporal import Filter


def collect():
    root = Path("reports")
    for folder in Path("checkpoints").glob("*"):
        if not (folder / "metrics.json").exists():
            continue
        dst = root / folder.name
        dst.mkdir(exist_ok=True)
        for key in ("config", "history", "metrics", "external", "detector"):
            file = folder / (key + ".json")
            if file.exists():
                (dst / file.name).write_bytes(file.read_bytes())


def replay(record, output):
    """Report timing only. No ground truth is assumed from a source folder."""
    data = {
        k: record[k]
        for k in (
            "model",
            "version",
            "settings",
            "playback_fps",
            "sampled_fps",
            "inference_fps",
        )
    }
    data["samples"] = [{"t": f["t"], "score": f["score"]} for f in record["frames"]]
    for mode in ["single", "mean", "votes"]:
        f = Filter(
            mode=mode,
            **{k: record["settings"][k] for k in ["threshold", "m", "n", "cooldown"]},
        )
        data[mode] = [
            s["t"]
            for s in data["samples"]
            if f.update(s["t"], s["score"])["edge"] == "start"
        ]
    output.write_text(json.dumps(data, indent=2))


if __name__ == "__main__":
    import argparse

    parser = argparse.ArgumentParser()
    parser.add_argument("--video-id")
    args = parser.parse_args()
    collect()
    if args.video_id:
        with sqlite3.connect("artifacts/local/events.db") as db:
            row = db.execute(
                "SELECT data FROM records WHERE id=?", (args.video_id,)
            ).fetchone()
            replay(json.loads(row[0]), Path("reports/video-timing.json"))
