import { useEffect, useState } from "react";
import {
  Activity,
  ScanLine,
  Maximize2,
  ArrowUpRight,
  Radio,
  Layers3,
  Focus,
  Cpu,
  Clock,
  ChevronRight,
  TriangleAlert,
  ChartNoAxesCombined,
  Camera,
  ShieldCheck,
  Target,
  SlidersHorizontal,
} from "lucide-react";
import { api, pct, scenes, type Result } from "./api";
import { Timeline } from "./analysis";

export function Reading({ label, value }: { label: string; value: any }) {
  return (
    <div className="reading">
      <span>{label}</span>
      <b>{value}</b>
    </div>
  );
}
export function state(r: any) {
  if (!r) return "Awaiting analysis";
  if (r.boxes?.some((b: any) => b.label === "smoke") || r.category === "smoke")
    return "Possible smoke";
  if (r.candidate) return "Fire-related evidence";
  return r.review ? "Uncertain prediction" : "Below evidence threshold";
}
export function Gauge({ r }: any) {
  const v = r?.score ?? 0;
  return (
    <div className={"gauge " + (r?.candidate ? "fire" : "")}>
      <svg viewBox="0 0 200 132" aria-hidden="true">
        <path
          d="M21 115 A82 82 0 1 1 179 115"
          stroke="#395d49"
          fill="none"
          strokeWidth="10"
          pathLength="100"
          strokeDasharray="1 1"
        />
        <path
          d="M32 111 A70 70 0 1 1 168 111"
          fill="none"
          stroke="#365545"
          strokeWidth="3"
          pathLength="100"
        />
        <path
          d="M32 111 A70 70 0 1 1 168 111"
          fill="none"
          stroke="currentColor"
          strokeWidth="3"
          pathLength="100"
          strokeDasharray={v * 100 + " 101"}
        />
      </svg>
      <div>
        <strong>{r ? pct(v) : "—"}</strong>
        <small>Evidence score</small>
      </div>
    </div>
  );
}
export function Command({
  models,
  options,
  records,
  online,
  go,
  scene,
  setScene,
  counts,
}: any) {
  if (![8, 3, 4, 5, 6].includes(scene)) scene = 8;
  const [r, result] = useState<any>(),
    [clip, history] = useState<Result>(),
    [error, fail] = useState(""),
    [mode, view] = useState("Original");
  const model = models.find((m: any) => m.id === options.model);
  const last = records.find((x: Result) => x.source === "video");
  useEffect(() => {
    let active = true;
    if (last)
      api("reports/" + last.id)
        .then((x) => active && history(x))
        .catch(() => history(undefined));
    return () => {
      active = false;
    };
  }, [last?.id]);
  useEffect(() => {
    const controller = new AbortController();
    result(undefined);
    fail("");
    view("Original");
    if (!online || !options.model) return;
    async function inspect() {
      const form = new FormData();
      form.append(
        "file",
        await (await fetch("/" + scene + ".webp")).blob(),
        "sample.webp",
      );
      const prediction = await api(
        "predict/image?" +
          new URLSearchParams({ ...options, simulation: true, patches: false }),
        { method: "POST", body: form, signal: controller.signal },
      );
      result({ ...prediction, stamp: new Date().toLocaleTimeString() });
    }
    inspect().catch((e) => {
      if (!controller.signal.aborted) fail(e.message);
    });
    return () => controller.abort();
  }, [scene, options.model, online, options.threshold]);
  const samples = [8, 3, 4, 5, 6];
  return (
    <div className="command">
      <section className="intel">
        <h3>
          <Cpu />
          System telemetry
        </h3>
        <div className="modeltag">
          <span className="dot" /> {model?.id || "No model"}
        </div>
        <Reading label="Engine" value={online ? "Online" : "Offline"} />
        <Reading label="Source" value="Sample" />
        <Reading label="Camera" value="Idle" />
        <Reading label="Frame count" value={r ? 1 : 0} />
        <Reading label="Latency" value={r ? r.ms + " ms" : "—"} />
        <Reading label="Threshold" value={pct(options.threshold)} />
        <button className="textlink" onClick={() => go(10)}>
          <SlidersHorizontal /> Configure
        </button>
        <button className="terrainTile" onClick={() => go(4)}>
          <div className="radar" />
          <span>
            Terrain view <ArrowUpRight />
          </span>
          <small>Illustrative</small>
        </button>
      </section>
      <section className="feed">
        <h3>
          <ScanLine />
          Surveillance viewer
          <span className="grow" />
          <button
            aria-label="Fullscreen sample"
            onClick={(e) =>
              e.currentTarget.closest("section")?.requestFullscreen()
            }
          >
            <Maximize2 />
          </button>
        </h3>
        <div className="scope">
          <img
            src={r && mode !== "Original" ? r[mode] : sceneUrl(scene)}
            alt={scenes[scene]}
          />
          <div className="scan" />
          <div className="brackets" />
          <div className="cross">+</div>
          <div className="hud top">
            <span>
              <Camera /> SYNTHETIC SAMPLE
            </span>
            <time>{r?.stamp || "—"}</time>
          </div>
          <div className="hud base">
            <div>
              <small>
                Scene / {String(samples.indexOf(scene) + 1).padStart(2, "0")}
              </small>
              <b>{scenes[scene]}</b>
            </div>
            {r && (
              <select
                aria-label="Viewing mode"
                value={mode}
                onChange={(e) => view(e.target.value)}
              >
                <option>Original</option>
                <option value="annotated">Annotation</option>
                {r.overlay && <option value="overlay">Grad-CAM</option>}
              </select>
            )}
          </div>
        </div>
        <div className="film">
          {samples.map((i) => (
            <button
              key={i}
              aria-label={scenes[i]}
              aria-pressed={i === scene}
              onClick={() => setScene(i)}
            >
              <img src={sceneUrl(i)} alt="" />
              <span>{scenes[i]}</span>
            </button>
          ))}
        </div>
      </section>
      <section className="signal">
        <h3>
          <Target />
          Detection analysis
        </h3>
        <Gauge r={r} />
        <div
          className={"verdict " + (r?.candidate ? "fire" : "")}
          role="status"
        >
          {r?.candidate ? <TriangleAlert /> : <Focus />}
          {error || state(r)}
        </div>
        <Reading
          label="Smoke"
          value={
            r?.probabilities.smoke != null
              ? pct(r.probabilities.smoke)
              : "Unsupported"
          }
        />
        <Reading
          label="Flame"
          value={
            r?.probabilities.flame != null
              ? pct(r.probabilities.flame)
              : "Unsupported"
          }
        />
        <Reading label="Entropy" value={r?.entropy?.toFixed(3) ?? "—"} />
        <Reading label="Verification" value="Single still" />
        <Reading
          label="Review"
          value={r ? (r.review || r.candidate ? "Required" : "Optional") : "—"}
        />
        <button className="lablink" onClick={() => go(5)}>
          Open Simulation Lab <ArrowUpRight />
        </button>
      </section>
      <section className="history">
        <h3>
          <Activity />
          Confidence timeline
          <span className="grow" />
          <small>
            {clip ? "Latest video · " + clip.model : "Recorded activity"}
          </small>
        </h3>
        {records.length ? (
          <Timeline data={clip?.frames ?? records.slice(0, 25).reverse()} />
        ) : (
          <div className="empty">
            No predictions yet
            <p>Analyze a file to build a recorded timeline.</p>
          </div>
        )}
      </section>
      <section className="recent">
        <h3>
          <Clock />
          Recent events
          <button onClick={() => go(8)}>
            View all <ChevronRight />
          </button>
        </h3>
        {records.slice(0, 3).map((x: Result) => (
          <button key={x.id} onClick={() => go(8)} className="recentrow">
            <img src={"/api/thumb/" + x.id} alt="" />
            <div>
              {x.source} · {x.category}
              <p>{new Date(x.timestamp).toLocaleString()}</p>
            </div>
            <b className={x.candidate ? "fire" : ""}>{pct(x.score)}</b>
          </button>
        ))}
        {!records.length && <p>Completed analyses will appear here.</p>}
      </section>
      <section className="ribbon">
        {["Images", "Videos", "Candidates", "Pending review"].map((k, i) => (
          <Reading key={k} label={k} value={online ? counts[i] : "—"} />
        ))}
        <button onClick={() => go(6)}>
          Validation F1 ·{" "}
          {model?.metrics
            ? pct(model.metrics.report["macro avg"]["f1-score"])
            : "Pending"}{" "}
          <ArrowUpRight />
        </button>
      </section>
    </div>
  );
}
const sceneUrl = (n: number) => "/" + n + ".webp";
