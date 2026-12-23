from pathlib import Path
import time
import cv2, numpy as np, pandas as pd, pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from ml.data.prepare import split, prepare, POSITIVE
from ml.temporal import Filter, compare
from ml.detector import boxes
from ml.models import tensor
from backend.app import main


def test_threshold_and_cooldown():
    f = Filter(0.6, "votes", 2, 3, 4)
    assert [
        f.update(i, x)["edge"] for i, x in enumerate([0.6, 0.6, 0.8, 0, 0, 1, 1, 1, 1])
    ] == [None, "start", None, None, "end", None, None, None, "start"]
    assert compare([(1, 0.9), (2, 0.8)], [(1, 3)], 60)["single"]["recall"] == 1


def test_groups():
    df = split(pd.DataFrame(dict(group=list(range(20)) * 2, split=[""] * 40)))
    assert df.groupby("group").split.nunique().max() == 1
    assert set(df.split) == {"train", "val", "test"}
    assert (
        split(pd.DataFrame(dict(group=[0, 0], split=["train", "val"])))
        .split.eq("quarantine")
        .all()
    )


def test_annotations(tmp_path):
    path = tmp_path / "labels.txt"
    path.write_text("0 .5 .5 .2 .2")
    assert len(boxes(path)) == 1
    path.write_text("0 1 .5 .2 .2")
    with pytest.raises(ValueError):
        boxes(path)


def test_prepare(tmp_path):
    d = tmp_path / "training" / "Smoke"
    d.mkdir(parents=True)
    img = np.full((32, 32, 3), 100, np.uint8)
    for i in range(2):
        cv2.imwrite(str(d / f"{i}.jpg"), img)
    (d / "bad.png").write_bytes(b"bad")
    prepare(tmp_path, tmp_path / "out")
    df = pd.read_csv(tmp_path / "out/manifest.csv")
    assert len(df) == 1 and df.label[0] in POSITIVE and "fog" not in POSITIVE
    assert tensor(img, 48).shape == (3, 48, 48)


@pytest.fixture()
def client(tmp_path, monkeypatch):
    monkeypatch.setattr(main, "STORE", tmp_path)
    engine = create_engine("sqlite:///" + str(tmp_path / "test.db"))
    main.Base.metadata.create_all(engine)
    monkeypatch.setattr(main, "engine", engine)
    with TestClient(main.app) as c:
        yield c
    engine.dispose()


def upload(c, path, b, name="a.jpg"):
    return c.post("/api/predict/" + path, files={"file": (name, b)})


jpeg = cv2.imencode(".jpg", np.full((64, 96, 3), 80, np.uint8))[1].tobytes()


def test_invalid(client):
    assert client.get("/api/dataset?collection=unexpected").status_code == 422
    assert client.get("/api/dataset/stats?collection=pyro").status_code == 200
    assert client.get("/api/dataset/-1").status_code == 404
    assert upload(client, "image?m=8&n=2", jpeg).status_code == 422
    assert client.get("/api/health").status_code == 200
    assert upload(client, "image", b"bad").status_code == 415
    assert upload(client, "image?model=absent", jpeg).status_code == 503
    assert upload(client, "image?threshold=2", jpeg).status_code == 422
    assert upload(client, "video", jpeg).status_code == 415


@pytest.mark.skipif(
    not Path("checkpoints/cnn-dev/model.safetensors").exists(),
    reason="Install development checkpoint",
)
def test_workflow(client, tmp_path):
    sim = upload(client, "image?simulation=true&m=2&threshold=0", jpeg).json()
    assert sim["verification"][1]["edge"] == "start"
    assert client.get("/api/events").json() == []
    r = upload(client, "image?patches=true", jpeg).json()
    assert (
        abs(sum(r["probabilities"].values()) - 1) < 1e-5
        and r["heat"]
        and r["annotated"]
    )
    assert (
        client.patch(
            "/api/events/" + r["id"] + "/review", json={"status": "confirmed"}
        ).json()["status"]
        == "confirmed"
    )
    with client.websocket_connect(
        "/ws/detection?mode=single", headers={"origin": "http://localhost:5173"}
    ) as ws:
        ws.send_bytes(jpeg)
        assert "score" in ws.receive_json()
    file = tmp_path / "fixture.mp4"
    writer = cv2.VideoWriter(str(file), cv2.VideoWriter_fourcc(*"mp4v"), 5, (96, 64))
    for i in range(10):
        writer.write(np.full((64, 96, 3), 80 + i, np.uint8))
    writer.release()
    key = upload(client, "video", file.read_bytes(), "clip.mp4").json()["id"]
    for _ in range(300):
        j = client.get("/api/jobs/" + key).json()
        if j["state"] in ["failed", "done"]:
            break
        time.sleep(0.1)
    assert j["state"] == "done", j
    assert len(client.get("/api/reports/" + key).json()["frames"]) == 2
    assert client.get("/api/video/" + key).status_code == 200


def test_calibration_and_metrics():
    import torch
    from ml.evaluate import calibrate, metrics

    x = torch.tensor([[1.0, -1.0], [-1.0, 1.0]])
    assert calibrate(x, torch.tensor([0, 1])) <= 1
    m = metrics(
        [0, 1],
        np.array([[0.8, 0.2], [0.1, 0.9]]),
        ["negative", "evidence"],
        ["fog", "smoke"],
    )
    assert m["accuracy"] == 1 and m["ece"] == pytest.approx(0.15)
    assert m["brier"] == pytest.approx(0.05)
    assert m["categories"]["fog"]["n"] == 1


def test_origin(client):
    from starlette.websockets import WebSocketDisconnect

    with pytest.raises(WebSocketDisconnect):
        with client.websocket_connect(
            "/ws/detection", headers={"origin": "https://example.invalid"}
        ):
            pass
