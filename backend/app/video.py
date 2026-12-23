"""Bounded sampled video analysis with H.264 playback and timestamped results."""

import logging, time
import cv2, imageio_ffmpeg
from ml.inference import jpeg


def process(path, job, o, model, lock, save, resize):
    """Run in the single background worker. Release upload and partial output on failure."""
    cap = cv2.VideoCapture(str(path))
    writer = None
    output = path.with_suffix(".annotated.mp4")
    try:
        fps = cap.get(cv2.CAP_PROP_FPS)
        total = int(cap.get(cv2.CAP_PROP_FRAME_COUNT))
        if not cap.isOpened() or not 0 < fps <= 240 or total <= 0:
            raise ValueError("Invalid video metadata")
        stride = max(1, round(fps / o.hz))
        frames = []
        filt = o.filter()
        job.update(state="running")
        start = time.perf_counter()
        i = 0
        while cap.grab():
            if job.get("cancel"):
                job.update(state="cancelled")
                return
            if i % stride == 0:
                if len(frames) >= 3600:
                    raise ValueError("Limit of 3600 samples exceeded")
                ok, img = cap.retrieve()
                if not ok:
                    raise ValueError("Cannot decode frame")
                img = resize(img)
                h, w = img.shape[:2]
                img = img[: h // 2 * 2, : w // 2 * 2]
                with lock:
                    r, frame = model.predict(img, o.threshold)
                r.update(t=i / fps, **filt.update(i / fps, r["score"]))
                if r["edge"] == "start" or not frames:
                    r["thumb"] = jpeg(cv2.resize(frame, (160, 90)))
                frames.append(r)
                if not writer:
                    writer = imageio_ffmpeg.write_frames(
                        str(output),
                        (frame.shape[1], frame.shape[0]),
                        fps=fps / stride,
                        codec="libx264",
                        macro_block_size=1,
                        pix_fmt_in="bgr24",
                    )
                    writer.send(None)
                writer.send(frame.tobytes())
                elapsed = time.perf_counter() - start
                job.update(
                    rate=round(len(frames) / elapsed, 2),
                    eta=round(elapsed * (total - i - 1) / (i + 1)),
                    progress=min(99, int((i + 1) / total * 100)),
                    latest=r,
                )
            i += 1
        if not frames or i + 1 < total:
            raise ValueError("Incomplete decoding")
        writer.close()
        writer = None
        check = cv2.VideoCapture(str(output))
        ok, _ = check.read()
        check.release()
        if not ok:
            raise ValueError("Encoding failed")
        result = dict(max(frames, key=lambda f: f["score"]))
        result.update(
            frames=frames,
            playback_fps=fps,
            sampled_fps=fps / stride,
            inference_fps=1000 * len(frames) / max(0.01, sum(f["ms"] for f in frames)),
            elapsed=time.perf_counter() - start,
            candidate=any(f["active"] for f in frames),
            review=any(f["review"] for f in frames),
            settings=o.model_dump(),
        )
        if job.get("cancel"):
            job.update(state="cancelled")
            return
        save(result, o, "video", job["id"])
        job.update(state="done", progress=100)
    except Exception as e:
        logging.exception("Video processing failed")
        job.update(
            state="failed",
            error=str(e) if isinstance(e, ValueError) else "Video processing failed",
        )
    finally:
        cap.release()
        path.unlink(missing_ok=True)
        if writer:
            writer.close()
        if job["state"] != "done":
            output.unlink(missing_ok=True)
