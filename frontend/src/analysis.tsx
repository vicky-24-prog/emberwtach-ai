import { useState, useEffect, useRef } from "react";
import {
  AreaChart,
  Area,
  ResponsiveContainer,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from "recharts";
import { Viewer, Report, LabInputs, defaults, modified, csv } from "./tools";
import { state } from "./command";
import { UploadCloud } from "lucide-react";
import { api, pct, scenes, download, type Result } from "./api";
import { Button } from "./button";

export function Timeline({ data }: { data: Result[] }) {
  return (
    <div style={{ height: 145 }}>
      <ResponsiveContainer>
        <AreaChart
          data={data
            .filter((_, i) => i % Math.ceil(data.length / 300) === 0)
            .map((r, i) => ({
              time:
                r.t != null
                  ? r.t.toFixed(1) + "s"
                  : r.timestamp
                    ? new Date(r.timestamp).toLocaleTimeString()
                    : i,
              evidence: +(100 * r.score).toFixed(2),
            }))}
        >
          <CartesianGrid stroke="#244232" vertical={false} />
          <XAxis dataKey="time" minTickGap={50} />
          <YAxis width={40} domain={[0, 100]} unit="%" />
          <Tooltip contentStyle={{ background: "#0c1c14" }} />
          <Area
            isAnimationActive={false}
            type="linear"
            dataKey="evidence"
            unit="%"
            fill="#65d99b26"
            stroke="#65d99b"
            strokeWidth={2}
          />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}
export function Controls({
  options: o,
  setOptions,
  models,
  page,
  disabled,
}: any) {
  function change(key: string, value: any) {
    setOptions({ ...o, [key]: value });
  }
  return (
    <fieldset disabled={disabled}>
      <label>
        Model
        <select
          value={o.model}
          onChange={(e) => change("model", e.target.value)}
        >
          {models.map((m: any) => (
            <option key={m.id}>{m.id}</option>
          ))}
        </select>
      </label>
      <label>
        Evidence threshold · {pct(o.threshold)}
        <input
          type="range"
          min=".01"
          max=".99"
          step=".01"
          value={o.threshold}
          onChange={(e) => change("threshold", +e.target.value)}
        />
      </label>
      {page !== 2 && (
        <>
          <label>
            Verification
            <select
              value={o.mode}
              onChange={(e) => change("mode", e.target.value)}
            >
              <option value="votes">M of N frames</option>
              <option value="mean">Moving average</option>
              <option value="single">Single frame</option>
            </select>
          </label>
          <div className="fields">
            {(o.mode === "votes" ? ["m", "n"] : o.mode === "mean" ? ["n"] : [])
              .concat(["hz", "cooldown", "persistence"])
              .map((k) => (
                <label key={k}>
                  {k === "cooldown" ? "Cooldown (s)" : k.toUpperCase()}
                  <input
                    type="number"
                    min={k === "cooldown" ? 0 : 1}
                    max={k === "hz" ? 10 : k === "cooldown" ? 3600 : 30}
                    value={o[k] ?? 1}
                    onChange={(e) => change(k, +e.target.value)}
                  />
                </label>
              ))}
          </div>
        </>
      )}
      {page === 2 && (
        <label>
          <input
            type="checkbox"
            checked={!!o.patches}
            onChange={(e) => change("patches", e.target.checked)}
          />{" "}
          Approximate patch localization
        </label>
      )}
    </fieldset>
  );
}
function Results({ r }: { r: Result }) {
  return (
    <div className="stack">
      <h3>Evidence score · {pct(r.score)}</h3>
      <p>
        Prediction · {r.category}
        {r.outlier ? " · Unusual features" : ""}
      </p>
      <p>
        {r.review
          ? "Review required"
          : r.candidate
            ? "Detection candidate"
            : "Below threshold"}{" "}
        · entropy {r.entropy.toFixed(3)}
      </p>
      {Object.entries(r.probabilities).map(([k, v]) => (
        <div key={k}>
          {k} · {pct(v)}
          <progress value={v} max="1" />
        </div>
      ))}
      <p>
        Top class before scaling · {r.raw != null ? pct(r.raw) : "Unavailable"}
        <br />
        Calibrated · {pct(Math.max(...Object.values(r.probabilities)))}{" "}
        {r.dimensions && " / " + r.dimensions}
      </p>
      {r.heat && (
        <a href={r.heat} download="gradcam.jpg">
          Download Grad-CAM
        </a>
      )}
      <Report r={r} />
      <p className="mono">
        {r.model} / {r.version} · {r.ms} ms
      </p>
      {r.frames && (
        <p>
          Source {r.playback_fps.toFixed(1)} FPS · output{" "}
          {r.sampled_fps.toFixed(1)} FPS · inference{" "}
          {r.inference_fps.toFixed(1)} FPS
        </p>
      )}
      {r.annotated && (
        <a href={r.annotated} download="annotated.jpg">
          Download annotated image
        </a>
      )}
      <Button variant="secondary" onClick={() => download(r)}>
        Download JSON
      </Button>
    </div>
  );
}

export function Analysis(props: any) {
  const { page, options, scene, setScene, refresh } = props;
  const live = page === 1,
    simulation = page === 5,
    video = page === 3;
  const [file, setFile] = useState<File>(),
    [url, setUrl] = useState(""),
    [error, fail] = useState(""),
    [busy, start] = useState(false);
  const [result, setResult] = useState<Result>(),
    [job, setJob] = useState<any>(),
    [history, plot] = useState<Result[]>([]),
    [source, choose] = useState(props.prefs.camera || "camera");
  const [effects, adjust] = useState(defaults),
    [preview, show] = useState(""),
    [base, setBase] = useState<Result>(),
    [original, toggle] = useState(false),
    [paused, pause] = useState(false),
    [processed, count] = useState(0),
    [only, restrict] = useState(false);
  const hold = useRef(false);
  useEffect(() => {
    if (!simulation) return;
    let ok = true;
    fail("");
    show("");
    setResult(undefined);
    setBase(undefined);
    const t = setTimeout(
      () =>
        modified(scene, effects)
          .then((src) => {
            if (ok) show(src);
          })
          .catch(() => fail("Sample unavailable. Prepare the drone clip.")),
      100,
    );
    return () => {
      ok = false;
      clearTimeout(t);
    };
  }, [scene, effects, simulation]);
  const recorded = source === "sample" || source === "upload";
  function suspend(value: boolean) {
    hold.current = value;
    pause(value);
    if (recorded && player.current) {
      if (value) player.current.pause();
      else player.current.play();
    }
  }
  const [lat, latitude] = useState(""),
    [lon, longitude] = useState(""),
    [at, seek] = useState(0);
  const player = useRef<HTMLVideoElement>(null),
    stream = useRef<MediaStream | null>(null);
  const params = new URLSearchParams({
    ...options,
    ...(live ? { origin: source } : {}),
    ...(!simulation && lat !== "" ? { lat } : {}),
    ...(!simulation && lon !== "" ? { lon } : {}),
    simulation,
    patches: page === 2 && !!options.patches,
  });
  const invalid =
    (options.persistence ?? 1) < 1 ||
    (options.persistence ?? 1) > 30 ||
    options.m > options.n ||
    options.m < 1 ||
    options.n > 30 ||
    options.hz < 0.1 ||
    options.hz > 10 ||
    options.cooldown < 0 ||
    options.cooldown > 3600 ||
    !lat !== !lon;
  useEffect(() => {
    if (!file) {
      setUrl("");
      return;
    }
    const src = URL.createObjectURL(file);
    setUrl(src);
    return () => URL.revokeObjectURL(src);
  }, [file]);
  function select(f?: File) {
    toggle(false);
    setFile(f);
    setResult(undefined);
    setJob(undefined);
    fail("");
  }
  async function run() {
    start(true);
    fail("");
    setResult(undefined);
    setJob(undefined);
    try {
      const form = new FormData();
      if (simulation) {
        const original = new FormData();
        original.append(
          "file",
          await (
            await fetch(
              scene === 13
                ? "/api/sample/frame"
                : "/" + (scene === 12 ? 1 : scene) + ".webp",
            )
          ).blob(),
          "source.jpg",
        );
        setBase(
          await api("predict/image?" + params, {
            method: "POST",
            body: original,
          }),
        );
        form.append(
          "file",
          await (await fetch(preview)).blob(),
          "modified.jpg",
        );
      } else form.append("file", file!);
      let r = await api(
        "predict/" + (video ? "video" : "image") + "?" + params,
        { method: "POST", body: form },
      );
      if (video) {
        while (true) {
          const j = await api("jobs/" + r.id);
          setJob(j);
          if (j.state === "done") break;
          if (["cancelled", "failed"].includes(j.state))
            throw Error(j.error || j.state);
          await new Promise((resolve) => setTimeout(resolve, 650));
        }
        r = await api("reports/" + r.id);
      }
      setResult(r);
      if (!simulation) refresh();
    } catch (e: any) {
      fail(e.message);
    } finally {
      start(false);
    }
  }
  useEffect(() => {
    if (!live || !busy) return;
    let stopped = false,
      ws: WebSocket,
      timer: number;
    const canvas = document.createElement("canvas");
    function connect() {
      if (stopped) return;
      ws = new WebSocket(
        (location.protocol === "https:" ? "wss" : "ws") +
          "://" +
          location.host +
          "/ws/detection?" +
          params,
      );
      function send() {
        const el = player.current;
        if (!el || stopped) return;
        if (hold.current || !el.videoWidth || el.readyState < 2) {
          timer = window.setTimeout(send, 250);
          return;
        }
        canvas.width = Math.min(el.videoWidth, 960);
        canvas.height = (el.videoHeight * canvas.width) / el.videoWidth;
        canvas
          .getContext("2d")!
          .drawImage(el, 0, 0, canvas.width, canvas.height);
        canvas.toBlob((b) => {
          if (b && ws.readyState === 1) ws.send(b);
        }, "image/jpeg");
      }
      ws.onopen = () => {
        fail("");
        send();
      };
      ws.onmessage = (e) => {
        const r = JSON.parse(e.data);
        setResult(r);
        count((n) => n + 1);
        plot((h) => [
          ...h.slice(-99),
          {
            ...r,
            timestamp: new Date().toISOString(),
            thumb: r.edge ? r.annotated : undefined,
            annotated: undefined,
          },
        ]);
        if (r.edge) refresh();
        timer = window.setTimeout(send, 1000 / options.hz);
      };
      ws.onclose = (e) => {
        if (!stopped) {
          clearTimeout(timer);
          if (e.code === 1008) {
            fail(e.reason);
            start(false);
          } else {
            fail("Connection lost. Reconnecting…");
            timer = window.setTimeout(connect, 2000);
          }
        }
      };
    }
    async function begin() {
      try {
        hold.current = false;
        pause(false);
        count(0);
        if (recorded) {
          const el = player.current!;
          el.srcObject = null;
          el.src = source === "sample" ? "/api/sample/video" : url;
          await el.play();
          if (!stopped) connect();
          return;
        }
        const media =
          source === "camera"
            ? await navigator.mediaDevices.getUserMedia({ video: true })
            : await navigator.mediaDevices.getDisplayMedia({ video: true });
        if (stopped) {
          media.getTracks().forEach((t) => t.stop());
          return;
        }
        stream.current = media;
        player.current!.srcObject = media;
        media.getVideoTracks()[0].onended = () => {
          start(false);
          fail("Camera or shared stream disconnected.");
        };
        connect();
      } catch (e: any) {
        fail(e.message);
        start(false);
      }
    }
    begin();
    return () => {
      stopped = true;
      clearTimeout(timer);
      ws?.close();
      if (player.current) {
        player.current.pause();
        player.current.srcObject = null;
        player.current.removeAttribute("src");
        player.current.load();
      }
      stream.current?.getTracks().forEach((t) => t.stop());
    };
  }, [live, busy]);
  const frames = result?.frames || history;
  const current =
    video && frames.length ? frames.filter((f) => f.t <= at).at(-1) : result;
  return (
    <div className="dashboard">
      <section className="stack">
        {live ? (
          <>
            <select
              aria-label="Source"
              disabled={busy}
              value={source}
              onChange={(e) => choose(e.target.value)}
            >
              <option value="camera">Local webcam</option>
              <option value="window">Share camera stream window</option>
              <option value="sample" disabled={!props.health.clip}>
                {props.health.clip
                  ? "Recorded GWFP drone sample"
                  : "Sample unavailable"}
              </option>
              <option value="upload">Local video</option>
            </select>
            {source === "upload" && (
              <input
                disabled={busy}
                type="file"
                accept="video/*"
                onChange={(e) => select(e.target.files?.[0])}
              />
            )}
            <div className="liveview">
              <video
                onEnded={() => start(false)}
                poster="/8.webp"
                muted
                autoPlay
                playsInline
                ref={player}
                className={busy && result ? "hidden" : ""}
              />
              {result && busy && (
                <img alt="Live predictions" src={result.annotated} />
              )}
              <div className="brackets" />
              {busy && !paused && <div className="scan" />}
            </div>
            <div className="toolbar">
              <button
                onClick={(e) =>
                  e.currentTarget.closest("section")?.requestFullscreen()
                }
              >
                Fullscreen
              </button>
              {busy && (
                <button onClick={() => suspend(!paused)}>
                  {paused ? "Resume" : "Pause"}
                </button>
              )}
              <p>
                {busy
                  ? paused
                    ? "Paused"
                    : "Monitoring"
                  : "Idle · synthetic poster"}{" "}
                · {processed} frames{" "}
                {result &&
                  " / " + (1000 / result.ms).toFixed(1) + " inference FPS"}
              </p>
            </div>
            {result && (
              <p>
                {state(result)} ·{" "}
                {result.active ? "Verified event" : "No active event"}
              </p>
            )}
          </>
        ) : simulation ? (
          <>
            <LabInputs
              {...{ scene, setScene, effects, adjust, busy, preview }}
              reset={() => {
                adjust({ ...defaults });
                setResult(undefined);
                setBase(undefined);
              }}
            />
            {base && result && (
              <>
                <div className="examples">
                  {[base, result].map((x, i) => (
                    <figure key={i}>
                      {x.overlay && (
                        <img src={x.overlay} alt="Grad-CAM comparison" />
                      )}
                      <figcaption>
                        {i ? "Modified" : "Original"} · {pct(x.score)} evidence
                        · H {x.entropy.toFixed(3)}
                      </figcaption>
                    </figure>
                  ))}
                </div>
                <p>
                  Evidence change{" "}
                  {((result.score - base.score) * 100).toFixed(2)} percentage
                  points. Illustrative conditions have no verified labels.
                </p>
              </>
            )}
            <p>
              Temporal demonstration repeats one still prediction.{" "}
              {result?.verification &&
                (result.verification.some((v) => v.active)
                  ? "Verified after " +
                    (result.verification.findIndex((v) => v.active) + 1) +
                    " frames."
                  : "No event in " + result.verification.length + " frames.")}
            </p>
          </>
        ) : (
          <>
            <label
              className="drop"
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                e.preventDefault();
                if (!busy) select(e.dataTransfer.files[0]);
              }}
            >
              <UploadCloud />
              {file?.name ||
                "Drop " + (video ? "a video" : "an image") + " here or browse"}
              <input
                disabled={busy}
                type="file"
                accept={video ? "video/*" : "image/jpeg,image/png,image/webp"}
                onChange={(e) => select(e.target.files?.[0])}
              />
              <p>
                {video
                  ? "MP4, MOV, AVI, WebM · 250 MiB"
                  : "JPEG, PNG, WebP · 12 MiB"}
              </p>
            </label>
            {!file && (
              <div className="toolbar">
                {video ? (
                  <button
                    disabled={!props.health.clip}
                    onClick={async () => {
                      try {
                        const res = await fetch("/api/sample/video");
                        if (!res.ok)
                          throw Error("Download the GWFP clip first");
                        select(
                          new File([await res.blob()], "GWFP-drone.mp4", {
                            type: "video/mp4",
                          }),
                        );
                      } catch (e: any) {
                        fail(e.message);
                      }
                    }}
                  >
                    {props.health.clip
                      ? "Load GWFP drone clip"
                      : "Sample unavailable · download clip"}
                  </button>
                ) : (
                  <button onClick={() => props.go(7)}>
                    Browse labeled examples
                  </button>
                )}
                <p>
                  {video
                    ? "Use the recorded sample to inspect frame timing and verification."
                    : "JPEG, PNG and WebP are analyzed locally."}
                </p>
              </div>
            )}
            {url &&
              (video ? (
                <video
                  controls
                  ref={player}
                  src={result && !original ? "/api/video/" + result.id : url}
                  onTimeUpdate={(e) => seek(e.currentTarget.currentTime)}
                />
              ) : (
                <Viewer key={url} url={url} r={result} />
              ))}
            {video && result && (
              <div className="toolbar">
                <button onClick={() => toggle(!original)}>
                  {original ? "Annotated video" : "Original video"}
                </button>
                {[-1, 1].map((d) => (
                  <button
                    key={d}
                    onClick={() => {
                      let v = player.current!;
                      v.pause();
                      v.currentTime = Math.max(
                        0,
                        v.currentTime +
                          d /
                            (original
                              ? result.playback_fps
                              : result.sampled_fps),
                      );
                    }}
                  >
                    {d === 1 ? "Next frame" : "Previous frame"}
                  </button>
                ))}
                <button
                  onClick={() =>
                    csv(
                      frames.filter((x) => x.edge),
                      "events",
                    )
                  }
                >
                  Event CSV
                </button>
                <button onClick={() => restrict(!only)}>
                  {only ? "All frames" : "Detection only"}
                </button>
              </div>
            )}
            {video && result && (
              <div className="row">
                <Button
                  variant="secondary"
                  onClick={() => {
                    player.current!.pause();
                    player.current!.currentTime = 0;
                  }}
                >
                  Stop
                </Button>
                <Button
                  onClick={() => {
                    player.current!.currentTime = 0;
                    player.current!.play();
                  }}
                >
                  Replay
                </Button>
                <a download href={"/api/video/" + result.id}>
                  Download MP4
                </a>
              </div>
            )}
          </>
        )}
        {error && <p role="alert">{error}</p>}
        {busy && !live && (
          <div role="status">
            Analyzing… {job && job.progress + "%"}{" "}
            {job?.eta != null &&
              job.eta + "s remaining · " + job.rate + " samples/s"}
            <progress value={job?.progress} max="100" />
            {job && (
              <Button
                onClick={() =>
                  api("jobs/" + job.id + "/cancel", { method: "POST" }).catch(
                    (e) => fail(e.message),
                  )
                }
              >
                Cancel
              </Button>
            )}
          </div>
        )}
        {live && busy ? (
          <Button onClick={() => start(false)}>Stop detection</Button>
        ) : (
          <Button
            disabled={
              busy ||
              !options.model ||
              !props.online ||
              invalid ||
              (!live && !simulation && !file) ||
              (simulation && !preview) ||
              (live && source === "upload" && !url)
            }
            onClick={() =>
              live ? (plot([]), setResult(undefined), start(true)) : run()
            }
          >
            {live
              ? "Start detection"
              : simulation
                ? "Run simulation"
                : video
                  ? "Analyze video"
                  : "Analyze image"}
          </Button>
        )}
        {invalid && (
          <p role="alert">
            Check verification counts, sampling rate and coordinates.
          </p>
        )}
        {(live || video) && frames.length > 0 && (
          <>
            <h3>Frame confidence · {current && pct(current.score)}</h3>
            <Timeline data={only ? frames.filter((x) => x.active) : frames} />
            {frames.map(
              (r, i) =>
                r.edge && (
                  <button
                    key={i}
                    onClick={() => {
                      if (video) player.current!.currentTime = r.t;
                    }}
                    disabled={live}
                  >
                    {r.thumb && <img style={{ width: 90 }} src={r.thumb} />}
                    {r.edge} ·{" "}
                    {video
                      ? r.t.toFixed(2) + "s"
                      : new Date(r.timestamp).toLocaleTimeString()}
                  </button>
                ),
            )}
          </>
        )}
        {!live && result && (
          <div className="examples">
            {(["annotated", "heat", "overlay"] as const).map(
              (key, i) =>
                result[key] &&
                (key !== "annotated" || simulation) && (
                  <figure key={key}>
                    <img src={result[key]} alt={key} />
                    <figcaption>
                      {["Annotation", "Grad-CAM", "Overlay"][i]}
                    </figcaption>
                  </figure>
                ),
            )}
          </div>
        )}
        {result?.heat && (
          <p>
            Grad-CAM highlights regions influencing the predicted class. It
            cannot establish a fire boundary.
          </p>
        )}
      </section>
      <section className="stack">
        <h3>Inference settings</h3>
        <Controls {...props} disabled={busy} />
        {!simulation && (
          <details>
            <summary>Optional source coordinates</summary>
            <div className="fields">
              <label>
                Latitude
                <input
                  disabled={busy}
                  type="number"
                  value={lat}
                  onChange={(e) => latitude(e.target.value)}
                />
              </label>
              <label>
                Longitude
                <input
                  disabled={busy}
                  type="number"
                  value={lon}
                  onChange={(e) => longitude(e.target.value)}
                />
              </label>
            </div>
          </details>
        )}
        {result ? <Results r={result} /> : <p>Waiting for input</p>}
      </section>
    </div>
  );
}
