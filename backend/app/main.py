"""Single-worker research API. Run from the repository root."""

import os, json, logging, threading, time, uuid, csv
from functools import lru_cache
from datetime import datetime, timezone
from pathlib import Path
from concurrent.futures import ThreadPoolExecutor
from typing import Literal, Annotated

os.environ.setdefault("OPENCV_IO_MAX_IMAGE_PIXELS", "16000000")
import cv2, numpy as np, torch
from fastapi import (
    FastAPI,
    HTTPException,
    UploadFile,
    WebSocket,
    WebSocketDisconnect,
    Query,
)
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, Response, JSONResponse
from sqlalchemy.exc import SQLAlchemyError
from fastapi.concurrency import run_in_threadpool
from pydantic import BaseModel, Field, model_validator
from sqlalchemy import create_engine, Column, String, JSON, select
from sqlalchemy.orm import DeclarativeBase, Session
from ml.inference import Predictor, jpeg
from ml.temporal import Filter

torch.set_num_threads(2)
ROOT = Path("checkpoints")
STORE = Path(os.getenv("EMBER_STORE", "artifacts/local"))
STORE.mkdir(exist_ok=True, parents=True)
engine = create_engine(
    "sqlite:///" + str(STORE / "events.db"), connect_args={"check_same_thread": False}
)


class Base(DeclarativeBase):
    pass


class Record(Base):
    __tablename__ = "records"
    id = Column(String, primary_key=True)
    timestamp = Column(String, index=True)
    data = Column(JSON)


Base.metadata.create_all(engine)
origins = os.getenv("ORIGINS", "http://localhost:5173,http://127.0.0.1:5173").split(",")
app = FastAPI(title="EmberWatch AI", version="2.0")
app.add_middleware(
    CORSMiddleware,
    allow_origins=origins,
    allow_methods=["GET", "POST", "PATCH"],
    allow_headers=["Content-Type"],
)
pool = ThreadPoolExecutor(1)
lock = threading.Lock()
jobs = {}
cache = {}
log = logging.getLogger("uvicorn.error")


@app.exception_handler(SQLAlchemyError)
async def storage_unavailable(request, exc):
    # SQL parameters can include media. Never echo them in error responses or logs.
    log.error("Event storage failed (%s)", type(exc).__name__)
    return JSONResponse(
        status_code=503,
        content={
            "detail": "Event storage unavailable. Check disk space and database access."
        },
    )


class Options(BaseModel):
    model: str = Field(default="cnn-dev", pattern="^[a-zA-Z0-9_-]{1,64}$")
    threshold: float = Field(default=0.7, ge=0, le=1)
    mode: Literal["votes", "mean", "single"] = "votes"
    m: int = Field(default=3, ge=1, le=30)
    n: int = Field(default=5, ge=1, le=30)
    persistence: int = Field(default=1, ge=1, le=30)
    cooldown: float = Field(default=10, ge=0, le=3600)
    hz: float = Field(default=1, ge=0.1, le=10)
    lat: float | None = Field(default=None, ge=-90, le=90)
    lon: float | None = Field(default=None, ge=-180, le=180)
    patches: bool = False
    simulation: bool = False
    origin: Literal["camera", "sample", "upload", "window"] = "camera"

    @model_validator(mode="after")
    def check(self):
        if self.m > self.n or (self.lat is None) != (self.lon is None):
            raise ValueError("Check M of N and coordinates")
        return self

    def filter(self):
        return Filter(
            self.threshold, self.mode, self.m, self.n, self.cooldown, self.persistence
        )


class Review(BaseModel):
    correction: (
        Literal["negative", "smoke", "flame", "fog", "ember", "uncertain"] | None
    ) = None
    status: Literal["confirmed", "dismissed", "pending"]


class Summary(BaseModel):
    correction: str | None = None
    id: str
    timestamp: str
    source: str
    model: str
    version: str
    score: float
    status: str
    candidate: bool
    review: bool
    lat: float | None
    lon: float | None
    category: str
    ms: float


def read(path, default=None):
    return json.loads(path.read_text()) if path.is_file() else default


@app.get("/api/health")
def health():
    return dict(
        status="online",
        device="CPU",
        cuda=torch.cuda.is_available(),
        clip=Path("datasets/clip.mp4").exists(),
    )


@app.get("/api/models")
@app.get("/api/experiments")
def models():
    return [
        dict(
            id=p.name,
            cases=read(p / "cases.json", []),
            config=read(p / "config.json"),
            metrics=read(p / "metrics.json"),
            history=read(p / "history.json", []),
            external=read(p / "external.json"),
            detector=read(p / "detector.json"),
        )
        for p in ROOT.glob("*")
        if (p / "model.safetensors").is_file() and (p / "config.json").is_file()
    ]


@app.get("/api/models/{name}/metrics")
def metrics(name: str):
    for model in models():
        if model["id"] == name:
            return model
    raise HTTPException(404, "Experiment unavailable")


def load(o):
    """Only allow locally installed, named snapshots."""
    with lock:
        folder = ROOT / o.model
        if (
            not (folder / "model.safetensors").is_file()
            or not (folder / "config.json").is_file()
        ):
            raise HTTPException(503, "Install trained model weights first")
        if o.model not in cache:
            cache.clear()
            try:
                cache[o.model] = Predictor(folder)
            except Exception as e:
                raise HTTPException(503, "Invalid local model or configuration") from e
        return cache[o.model]


def image(data):
    if len(data) > 12 * 1024**2:
        raise HTTPException(413, "Maximum image size is 12 MiB")
    if not data.startswith((b"\xff\xd8\xff", b"\x89PNG", b"RIFF")):
        raise HTTPException(415, "Use JPEG, PNG or WebP")
    try:
        img = cv2.imdecode(np.frombuffer(data, np.uint8), cv2.IMREAD_COLOR)
    except cv2.error:
        img = None
    if img is None:
        raise HTTPException(422, "Invalid or oversized image")
    return resize(img)


def resize(img):
    scale = min(1, 1280 / max(img.shape[:2]))
    return cv2.resize(img, None, fx=scale, fy=scale) if scale < 1 else img


def save(result, o, source, key=None):
    key = key or uuid.uuid4().hex
    stamp = datetime.now(timezone.utc).isoformat()
    summary = Summary(
        **result,
        id=key,
        timestamp=stamp,
        source=source,
        status="pending" if result["candidate"] or result["review"] else "clear",
        lat=o.lat,
        lon=o.lon,
    )
    data = {**result, **summary.model_dump()}
    with Session(engine) as session:
        session.add(Record(id=key, timestamp=stamp, data=data))
        session.commit()
    log.info(json.dumps(dict(id=key, source=source, model=o.model)))
    return data


@app.post("/api/predict/image")
def predict(file: UploadFile, o: Annotated[Options, Query()]):
    img = image(file.file.read(12 * 1024**2 + 1))
    model = load(o)
    with lock:
        r, _ = model.predict(img, o.threshold, True, o.patches)
    if o.simulation:
        filt = o.filter()
        r["verification"] = [
            dict(t=i / o.hz, **filt.update(i / o.hz, r["score"])) for i in range(o.n)
        ]
        return r
    return save(r, o, "image")


@app.get("/api/events", response_model=list[Summary])
def events(
    offset: int = Query(default=0, ge=0),
    limit: int | None = Query(default=None, ge=1, le=500),
):
    with Session(engine) as s:
        return [
            Summary(**row.data)
            for row in s.scalars(
                select(Record)
                .order_by(Record.timestamp.desc())
                .offset(offset)
                .limit(limit)
            )
        ]


@app.get("/api/events/{key}")
@app.get("/api/reports/{key}")
def detail(key: str):
    with Session(engine) as s:
        row = s.get(Record, key)
        if row is None:
            raise HTTPException(404, "Record unavailable")
        return row.data


@app.patch("/api/events/{key}/review")
def review(key: str, body: Review):
    with Session(engine) as s:
        row = s.get(Record, key)
        if row is None:
            raise HTTPException(404, "Record unavailable")
        row.data = {**row.data, **body.model_dump(exclude_unset=True)}
        s.commit()
        return row.data


Collection = Literal["data", "pyro", "probe"]


@app.get("/api/dataset/stats")
def stats(collection: Collection = "data"):
    data = read(Path("artifacts") / collection / "stats.json", {})
    if data and data.get("dataset") == "gwfp":
        data["inventory"] = read(Path("reports/index.json"))
    return data


def rows(collection):
    file = Path("artifacts") / collection / "manifest.csv"
    if not file.exists():
        return []
    return read_rows(file, file.stat().st_mtime_ns)


@lru_cache(maxsize=2)
def read_rows(file, modified):
    """Read once per manifest revision instead of rescanning for each thumbnail."""
    with file.open(encoding="utf8") as f:
        return [
            {
                k: r[k]
                for k in ["path", "label", "source", "resolution", "split", "modality"]
            }
            for r in csv.DictReader(f)
        ]


@app.get("/api/dataset")
def dataset(collection: Collection = "data"):
    return [
        dict(
            index=i,
            **{k: r[k] for k in ["label", "source", "resolution", "split", "modality"]},
        )
        for i, r in enumerate(rows(collection))
    ]


@app.get("/api/dataset/{index}")
def sample(
    index: int,
    collection: Collection = "data",
    view: Literal["preview", "original", "resized"] = "preview",
):
    data = rows(collection)
    if not 0 <= index < len(data):
        raise HTTPException(404)
    p = Path(data[index]["path"]).resolve()
    if (
        not any(
            p.is_relative_to(Path(x).resolve())
            for x in ["datasets", "artifacts/data/frames"]
        )
        or not p.is_file()
    ):
        raise HTTPException(404)
    img = cv2.imread(str(p))
    if img is None:
        raise HTTPException(422, "Unreadable sample")
    return Response(
        cv2.imencode(
            ".jpg",
            img
            if view == "original"
            else cv2.resize(img, (224, 224 if view == "resized" else 160)),
        )[1].tobytes(),
        media_type="image/jpeg",
    )


from backend.app.video import process


@app.post("/api/predict/video", status_code=202)
def upload(file: UploadFile, o: Annotated[Options, Query()]):
    suffix = Path(file.filename or "").suffix.lower()
    if suffix not in (".mp4", ".mov", ".avi", ".webm"):
        raise HTTPException(415, "Unsupported video")
    header = file.file.read(12)
    file.file.seek(0)
    if not (header[4:8] == b"ftyp" or header.startswith((b"RIFF", b"\x1aE\xdf\xa3"))):
        raise HTTPException(415, "Invalid video signature")
    model = load(o)
    key = uuid.uuid4().hex
    path = STORE / (key + suffix)
    with path.open("wb") as f:
        while chunk := file.file.read(1024**2):
            if f.tell() + len(chunk) > 250 * 1024**2:
                break
            f.write(chunk)
    if chunk:
        path.unlink()
        raise HTTPException(413, "Maximum video size is 250 MiB")
    job = jobs[key] = dict(id=key, state="queued", progress=0)
    pool.submit(process, path, job, o, model, lock, save, resize)
    return dict(id=key)


@app.get("/api/jobs/{key}")
def job_status(key: str):
    if key not in jobs:
        raise HTTPException(404, "Unknown job")
    return jobs[key]


@app.post("/api/jobs/{key}/cancel")
def cancel(key: str):
    job = job_status(key)
    if job["state"] in ["running", "queued"]:
        job["cancel"] = True
    return job


@app.get("/api/video/{key}")
def video(key: str):
    if detail(key)["source"] != "video":
        raise HTTPException(404)
    return FileResponse(STORE / (key + ".annotated.mp4"), media_type="video/mp4")


@app.websocket("/ws/detection")
async def socket(ws: WebSocket):
    if ws.headers.get("origin") not in origins:
        await ws.close(code=1008)
        return
    await ws.accept()
    try:
        o = Options.model_validate(dict(ws.query_params))
        model = await run_in_threadpool(load, o)
        filt = o.filter()

        def analyze(data):
            img = image(data)
            with lock:
                r, frame = model.predict(img, o.threshold)
            r.update(filt.update(time.monotonic(), r["score"]))
            if r["edge"] == "start":
                r["candidate"] = True
                r["thumb"] = jpeg(cv2.resize(frame, (160, 90)))
                save(
                    r,
                    o,
                    {
                        "sample": "sample stream",
                        "upload": "file stream",
                        "window": "shared window",
                    }.get(o.origin, "live"),
                )
            return {**r, "annotated": jpeg(frame)}

        while True:
            data = await ws.receive_bytes()
            await ws.send_json(await run_in_threadpool(analyze, data))
    except SQLAlchemyError:
        await ws.close(code=1011, reason="Event storage unavailable")
    except WebSocketDisconnect:
        return
    except (ValueError, HTTPException):
        await ws.close(code=1008, reason="Check model, parameters and frame format")


@app.get("/api/storage")
def storage():
    """Sum local research data, weights and active store, excluding the backup."""
    return dict(
        root="datasets/",
        bytes=sum(
            f.stat().st_size
            for root in (Path("datasets"), ROOT, STORE)
            for f in root.rglob("*")
            if f.is_file()
        ),
    )


@app.get("/api/thumb/{key}")
def thumbnail(key: str):
    """Serve a compact preview from the existing analysis with no original upload retention."""
    import base64

    data = detail(key)
    src = (
        data.get("thumb")
        or data.get("annotated")
        or next((f["thumb"] for f in data.get("frames", []) if f.get("thumb")), None)
    )
    if not src:
        return (
            FileResponse("frontend/public/mark.svg")
            if Path("frontend/public/mark.svg").exists()
            else Response(status_code=204)
        )
    img = cv2.imdecode(np.frombuffer(base64.b64decode(src.split(",")[1]), np.uint8), 1)
    return Response(
        cv2.imencode(".jpg", cv2.resize(img, (160, 90)))[1].tobytes(),
        media_type="image/jpeg",
        headers={"Cache-Control": "private, max-age=120"},
    )


@app.get("/api/sample/video")
def sample_video():
    path = Path("datasets/clip.mp4")
    if not path.exists():
        raise HTTPException(404, "Download the GWFP clip first")
    return FileResponse(path, media_type="video/mp4")


@app.get("/api/sample/frame")
def sample_frame():
    cap = cv2.VideoCapture("datasets/clip.mp4")
    ok, img = cap.read()
    cap.release()
    if not ok:
        raise HTTPException(404, "Download the GWFP clip first")
    return Response(cv2.imencode(".jpg", img)[1].tobytes(), media_type="image/jpeg")


@app.get("/api/research/probes")
def probes():
    return read(Path("reports/probe-results.json"), {})


@app.get("/api/research/errors/{name}/{kind}/{index}")
def gallery(name: str, kind: Literal["FN", "FP"], index: int):
    if name not in [m["id"] for m in models()]:
        raise HTTPException(404)
    path = Path("artifacts/error-gallery") / f"{name}-{kind}-{index}.jpg"
    if not path.is_file():
        raise HTTPException(404)
    return FileResponse(path, media_type="image/jpeg")
