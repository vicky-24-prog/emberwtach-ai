"""V2 contract tests. All mutations use a private database."""

import io
import cv2, numpy as np, pytest
from types import SimpleNamespace
from pathlib import Path
from backend.app import main
from backend.app.video import process
from ml.tests.test_core import client, upload, jpeg
from ml.detector import Detector
from ml.temporal import Filter, compare
from ml.data.prepare import split
import pandas as pd


@pytest.mark.parametrize("extension", [".jpg", ".png", ".webp"])
def test_formats(client, extension):
    if not (main.ROOT / "cnn-dev/model.safetensors").exists():
        pytest.skip("Development weights required")
    data = cv2.imencode(extension, np.full((56, 73, 3), 90, np.uint8))[1].tobytes()
    r = upload(client, "image", data, "image" + extension)
    assert r.status_code == 200
    obj = r.json()
    assert obj["dimensions"] == "73x56" and 0 <= obj["raw"] <= 1
    key = obj["id"]
    assert client.get("/api/thumb/" + key).headers["content-type"] == "image/jpeg"
    assert (
        client.patch(
            "/api/events/" + key + "/review",
            json=dict(status="dismissed", correction="fog"),
        ).status_code
        == 200
    )
    assert client.get("/api/reports/" + key).json()["correction"] == "fog"
    assert len(client.get("/api/events?offset=0&limit=1").json()) == 1


def test_bounds_and_missing(client):
    assert upload(client, "image", b"\xff\xd8\xffbad").status_code == 422
    assert upload(client, "image", b"x" * (12 * 1024**2 + 1)).status_code == 413
    assert upload(client, "video", b"broken", "clip.avi").status_code == 415
    assert client.get("/api/models/missing/metrics").status_code == 404
    assert client.get("/api/jobs/unknown").status_code == 404
    assert client.get("/api/storage").json()["bytes"] >= 0
    assert client.get("/api/events?limit=0").status_code == 422
    assert client.get("/api/dataset/0?view=unknown").status_code == 422


def test_cancel_queued_and_invalid_codec(client, tmp_path, monkeypatch):
    monkeypatch.setattr(main, "load", lambda opts: None)
    queue = []
    monkeypatch.setattr(
        main, "pool", SimpleNamespace(submit=lambda *args: queue.append(args))
    )
    file = tmp_path / "case.mp4"
    writer = cv2.VideoWriter(str(file), cv2.VideoWriter_fourcc(*"mp4v"), 4, (64, 64))
    writer.write(np.zeros((64, 64, 3), np.uint8))
    writer.release()
    for data, cancel in [(file.read_bytes(), True), (b"0000ftypinvalidvideo", False)]:
        key = upload(client, "video", data, "sample.mp4").json()["id"]
        if cancel:
            assert client.post("/api/jobs/" + key + "/cancel").json()["cancel"]
        fn, *args = queue.pop()
        fn(*args)
        assert client.get("/api/jobs/" + key).json()["state"] == (
            "cancelled" if cancel else "failed"
        )
        assert not (tmp_path / (key + ".annotated.mp4")).exists()
    assert not client.get("/api/events").json()


def test_repeatable_split():
    base = pd.DataFrame(dict(group=np.repeat(np.arange(40), 2), split=[""] * 80))
    assert split(base.copy()).equals(split(base.copy()))


def test_temporal_reference():
    scores = [(0, 0.9), (1, 0.1), (2, 0.2), (3, 0.9), (4, 0.95), (5, 0.1)]
    result = compare(scores, [(3, 5)], 6, m=2, n=3, cooldown=0)
    assert result["votes"]["delays"] == [1]
    assert result["single"]["false_per_hour"] == 600
    assert result["mean"]["recall"] == 0


def test_nms_decoder():
    # Synthetic model tensor to exercise coordinate math. Never used as training labels.
    detector = Detector.__new__(Detector)
    predictions = np.array(
        [
            [
                [320, 320, 100, 100, 0.95],
                [321, 320, 100, 100, 0.9],
                [300, 300, 50, 50, 0.1],
            ]
        ],
        dtype=np.float32,
    )
    detector.session = SimpleNamespace(
        get_inputs=lambda: [SimpleNamespace(name="images")],
        run=lambda *_: [predictions.transpose(0, 2, 1)],
    )
    hits = detector(np.zeros((640, 640, 3), np.uint8), 0.6)
    assert len(hits) == 1 and hits[0]["xyxy"] == [270, 270, 370, 370]


def test_all_local_snapshots():
    from ml.inference import Predictor
    import torch

    for exp in main.models():
        model = Predictor(main.ROOT / exp["id"])
        result, _ = model.predict(np.zeros((100, 100, 3), np.uint8), explain=True)
        assert abs(sum(result["probabilities"].values()) - 1) < 1e-5
        assert result["version"] and result["entropy"] >= 0
        assert next(model.model.parameters()).device.type == "cpu"
        if model.c["architecture"] != "vit_b_16":
            assert "overlay" in result


def test_source_groups():
    from ml.data.prepare import source_id

    assert source_id("train/posVideo06_240_f.jpg") == source_id(
        "val/posVideo06_150.jpg"
    )
    assert source_id("pos1_10.jpg") != source_id("pos11_10.jpg")
    assert source_id("train/scene_frame_8_block_1.png") == source_id(
        "test/scene_frame_4.png"
    )
    assert source_id("train/a.jpg") != source_id("train/b.jpg")


def test_database_unavailable(client):
    # Only the isolated fixture database is affected.
    main.Base.metadata.drop_all(main.engine)
    response = client.get("/api/events")
    assert response.status_code == 503
    assert "storage unavailable" in response.json()["detail"]
    assert "SELECT" not in response.text
    assert client.get("/api/health").status_code == 200


def test_persistence_and_cooldown():
    filt = Filter(mode="single", persistence=2, cooldown=3)
    scores = [1, 0, 1, 1, 0, 1, 1, 1]
    edges = [filt.update(i, score)["edge"] for i, score in enumerate(scores)]
    assert edges == [None, None, None, "start", "end", None, None, "start"]
