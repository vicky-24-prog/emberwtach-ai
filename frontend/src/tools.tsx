import { useEffect, useState, useRef } from "react";
import { api, pct, download, scenes } from "./api";
import { Controls } from "./analysis";
import { Button } from "./button";
import { Reading } from "./command";
import {
  Download,
  FileText,
  Activity,
  Settings,
  SlidersHorizontal,
  Layers,
  Maximize2,
  X,
} from "lucide-react";

export function Preferences(props: any) {
  const { prefs, prefer, health } = props;
  const [store, set] = useState<any>();
  useEffect(() => {
    api("storage")
      .then(set)
      .catch(() => set(null));
  }, []);
  return (
    <div className="plots">
      <section className="stack">
        <h3>
          <SlidersHorizontal />
          Inference defaults
        </h3>
        <Controls {...props} />
        <p>Saved locally in this browser. The backend uses CPU inference.</p>
      </section>
      <section className="stack">
        <h3>
          <Settings />
          Station preferences
        </h3>
        <label>
          Default capture source
          <select
            value={prefs.camera || "camera"}
            onChange={(e) => prefer({ ...prefs, camera: e.target.value })}
          >
            <option value="camera">Local webcam</option>
            <option value="window">Shared window</option>
            <option value="sample">Recorded drone sample</option>
          </select>
        </label>
        <label>
          Interface motion
          <select
            value={prefs.motion === false ? "off" : "on"}
            onChange={(e) =>
              prefer({ ...prefs, motion: e.target.value === "on" })
            }
          >
            <option value="on">Automatic · follow device</option>
            <option value="off">Reduce motion</option>
          </select>
        </label>
        <Reading label="API" value={health.status || "Offline"} />
        <Reading label="Processing" value={health.device || "—"} />
        <Reading
          label="CUDA"
          value={health.cuda ? "Available" : "Unavailable"}
        />
        <Reading label="Data root" value={store?.root || "Unavailable"} />
        <Reading
          label="Storage used"
          value={store ? (store.bytes / 1048576).toFixed(1) + " MiB" : "—"}
        />
        <p>
          Uploads and reviews stay on the local service. Use HTTPS for remote
          access.
        </p>
      </section>
    </div>
  );
}

export function csv(rows: any[], name: string) {
  const keys = Object.keys(rows[0] || {}).filter(
    (k) =>
      typeof rows[0][k] !== "object" &&
      !["annotated", "heat", "overlay", "thumb"].includes(k),
  );
  const quote = (v: any) =>
    '"' +
    String(v ?? "")
      .replace(/^[=+@]/, "'$&")
      .replaceAll('"', '""') +
    '"';
  const a = document.createElement("a");
  a.href = URL.createObjectURL(
    new Blob(
      [
        [
          keys.join(","),
          ...rows.map((r) => keys.map((k) => quote(r[k])).join(",")),
        ].join("\n"),
      ],
      { type: "text/csv" },
    ),
  );
  a.download = name + ".csv";
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
export function Report({ r }: any) {
  return (
    <div className="toolbar">
      <button onClick={() => download(r)}>
        <Download size={15} />
        JSON
      </button>
      <button onClick={() => csv(r.frames || [r], "analysis")}>CSV</button>
      <button
        onClick={() => {
          const w = window.open("", "_blank");
          if (!w) return;
          w.document.title = "EmberWatch AI · Analysis";
          const h = w.document.createElement("h2");
          h.textContent = "EmberWatch AI / Research analysis";
          w.document.body.append(h);
          const body = w.document.createElement("pre");
          body.textContent = JSON.stringify(
            r,
            (k, v) =>
              ["annotated", "thumb", "heat", "overlay", "frames"].includes(k)
                ? undefined
                : v,
            2,
          );
          if (r.frames)
            body.textContent +=
              "\nSample time (s)   Evidence   Edge\n" +
              r.frames
                .filter((x: any) => x.edge)
                .map((x: any) =>
                  [x.t.toFixed(2), pct(x.score), x.edge].join("    "),
                )
                .join("\n");
          w.document.body.append(body);
          if (r.annotated) {
            const img = w.document.createElement("img");
            img.width = 480;
            img.onload = () => w.print();
            img.src = r.annotated;
            w.document.body.append(img);
          } else w.print();
        }}
      >
        <FileText />
        Print / PDF
      </button>
    </div>
  );
}
export function Viewer({ url, r }: any) {
  const [mode, set] = useState("Original"),
    [split, slide] = useState(50);
  const variants: any = {
    Original: url,
    Detection: r?.annotated,
    "Grad-CAM": r?.heat,
    Overlay: r?.overlay,
    Comparison: r?.overlay,
  };
  return (
    <div className="stack">
      <div className="pills">
        {Object.keys(variants)
          .filter((k) => variants[k])
          .map((k) => (
            <button key={k} aria-pressed={k === mode} onClick={() => set(k)}>
              {k}
            </button>
          ))}
      </div>
      <div className="compare">
        <img
          src={mode === "Comparison" ? url : variants[mode] || url}
          alt={mode}
        />
        {mode === "Comparison" && r?.overlay && (
          <img
            alt="Comparison overlay"
            src={r.overlay}
            style={{
              clipPath: "inset(0 0 0 " + split + "%)",
              objectFit: "contain",
            }}
          />
        )}
      </div>
      {mode === "Comparison" && (
        <label>
          Original / overlay
          <input
            type="range"
            value={split}
            onChange={(e) => slide(+e.target.value)}
          />
        </label>
      )}
    </div>
  );
}
export function Events({ records, refresh, page, models }: any) {
  const [q, search] = useState(""),
    [status, filter] = useState(""),
    [active, detail] = useState<any>(),
    [err, fail] = useState(""),
    [offset, move] = useState(0);
  const modal = useRef<HTMLDialogElement>(null);
  const rows = records.filter(
    (r: any) =>
      (!status || r.status === status) &&
      [
        r.source,
        r.category,
        r.id,
        r.timestamp,
        r.model,
        r.version,
        r.correction,
      ]
        .join(" ")
        .toLowerCase()
        .includes(q.toLowerCase()),
  );
  async function open(id: string) {
    try {
      detail(await api("events/" + id));
      modal.current?.showModal();
    } catch (e: any) {
      fail(e.message);
    }
  }
  async function review(status: string) {
    try {
      detail(
        await api("events/" + active.id + "/review", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            status,
            correction: active.correction || null,
          }),
        }),
      );
      refresh();
    } catch (e: any) {
      fail(e.message);
    }
  }
  return (
    <div className="stack">
      {page === 9 && (
        <section className="stack">
          <h3>
            <Activity />
            Experiment reports
          </h3>
          <div className="toolbar">
            {models.map((m: any) => (
              <button key={m.id} onClick={() => download(m, m.id)}>
                <Download />
                {m.id}
              </button>
            ))}
            {models.length > 0 && (
              <button
                onClick={() =>
                  csv(
                    models.map((m: any) => ({
                      name: m.id,
                      accuracy: m.metrics?.accuracy,
                      f1: m.metrics?.report["macro avg"]["f1-score"],
                      latency: m.metrics?.ms,
                      partition: m.metrics?.split,
                      n: m.metrics?.n,
                    })),
                    "comparison",
                  )
                }
              >
                Comparison CSV
              </button>
            )}
          </div>
        </section>
      )}
      <section className="stack">
        <h3>
          <Layers />
          Analysis archive · {rows.length}
        </h3>
        <div className="fields">
          <label>
            Search records
            <input
              type="search"
              placeholder="Source, model, date, prediction…"
              value={q}
              onChange={(e) => {
                search(e.target.value);
                move(0);
              }}
            />
          </label>
          <label>
            Review status
            <select
              value={status}
              onChange={(e) => {
                filter(e.target.value);
                move(0);
              }}
            >
              <option value="">All</option>
              {["pending", "clear", "confirmed", "dismissed"].map((k) => (
                <option key={k}>{k}</option>
              ))}
            </select>
          </label>
        </div>
        {err && <p role="alert">{err}</p>}
        {!rows.length ? (
          <p>No matching analyses.</p>
        ) : (
          <div className="toolbar">
            <button onClick={() => csv(rows, "events")}>Export CSV</button>
            <button onClick={() => download(rows, "events")}>
              Export JSON
            </button>
          </div>
        )}
        {rows.slice(offset, offset + 10).map((r: any) => (
          <div className="record" key={r.id}>
            <img
              style={{ width: 96, height: 58, objectFit: "cover" }}
              alt={r.source}
              src={"/api/thumb/" + r.id}
            />
            <div>
              <b>
                {r.source} · {r.correction || r.category} · {pct(r.score)}
              </b>
              <p>
                {new Date(r.timestamp).toLocaleString()} · {r.model} /{" "}
                {r.version}
              </p>
            </div>
            <span>{r.status}</span>
            <button onClick={() => open(r.id)}>Inspect</button>
          </div>
        ))}
        <Pager offset={offset} total={rows.length} size={10} move={move} />
        <dialog ref={modal}>
          {active && (
            <div className="stack">
              <h3>
                {active.source} · {active.model}
                <button
                  aria-label="Close"
                  onClick={() => modal.current?.close()}
                >
                  <X />
                </button>
              </h3>
              {active.source === "video" ? (
                <>
                  <video controls src={"/api/video/" + active.id} />
                  <a href={"/api/video/" + active.id} download>
                    Download MP4
                  </a>
                </>
              ) : (
                <img
                  src={active.annotated || "/api/thumb/" + active.id}
                  alt="Stored analysis"
                />
              )}
              <p>
                Predicted {active.category} · {pct(active.score)} evidence ·{" "}
                {active.status} · {new Date(active.timestamp).toLocaleString()}
              </p>
              <Report r={active} />
              <label>
                Human label
                <select
                  value={active.correction || ""}
                  onChange={(e) =>
                    detail({ ...active, correction: e.target.value })
                  }
                >
                  <option value="">Unspecified</option>
                  {[
                    "negative",
                    "smoke",
                    "flame",
                    "fog",
                    "ember",
                    "uncertain",
                  ].map((k) => (
                    <option key={k}>{k}</option>
                  ))}
                </select>
              </label>
              <div className="toolbar">
                {["confirmed", "dismissed", "pending"].map((s) => (
                  <button key={s} onClick={() => review(s)}>
                    {s === "confirmed"
                      ? "Confirm"
                      : s === "pending"
                        ? "Mark pending"
                        : "Dismiss"}
                  </button>
                ))}
              </div>
              {err && <p role="alert">{err}</p>}
            </div>
          )}
        </dialog>
      </section>
    </div>
  );
}
export function Pager({ offset, total, size, move }: any) {
  return (
    <div className="toolbar">
      {offset > 0 && (
        <button onClick={() => move(offset - size)}>Previous</button>
      )}
      {total > 0 && (
        <p>
          {offset + 1}–{Math.min(offset + size, total)} of {total}
        </p>
      )}
      {total > offset + size && (
        <button onClick={() => move(offset + size)}>Next</button>
      )}
    </div>
  );
}

export const defaults = {
  brightness: 100,
  contrast: 100,
  blur: 0,
  noise: 0,
  quality: 90,
  resolution: 100,
};
export async function modified(scene: number, effects: any) {
  const img = new Image();
  img.src =
    "/" +
    (scene === 12
      ? "1.webp"
      : scene === 13
        ? "api/sample/frame"
        : scene + ".webp");
  await img.decode();
  const c = document.createElement("canvas");
  c.width = (img.width * effects.resolution) / 100;
  c.height = (img.height * effects.resolution) / 100;
  const ctx = c.getContext("2d")!;
  ctx.filter =
    "blur(" +
    effects.blur +
    "px) brightness(" +
    effects.brightness +
    "%) contrast(" +
    effects.contrast +
    "%)";
  ctx.drawImage(img, 0, 0, c.width, c.height);
  if (effects.noise) {
    const pixels = ctx.getImageData(0, 0, c.width, c.height);
    let seed = 42;
    for (let i = 0; i < pixels.data.length; i += 4) {
      seed = (seed * 16807) % 2147483647;
      const n = (seed / 2147483647 - 0.5) * effects.noise * 2;
      for (let j = 0; j < 3; j++) pixels.data[i + j] += n;
    }
    ctx.putImageData(pixels, 0, 0);
  }
  return c.toDataURL("image/jpeg", effects.quality / 100);
}
export function LabInputs({
  scene,
  setScene,
  effects,
  adjust,
  busy,
  preview,
  reset,
}: any) {
  return (
    <>
      <h3>
        <SlidersHorizontal />
        {scene === 13 ? "GWFP drone frame" : "Synthetic example"}
      </h3>
      <fieldset disabled={busy}>
        <label>
          Scenario
          <select
            aria-label="Scene"
            value={scene}
            onChange={(e) => {
              setScene(+e.target.value);
              adjust({
                ...defaults,
                resolution: +e.target.value === 12 ? 20 : 100,
              });
            }}
          >
            {scenes.map((v, i) => (
              <option key={v} value={i}>
                {v}
              </option>
            ))}
          </select>
        </label>
        {scene === 13 && <video controls src="/api/sample/video" />}
        <div className="examples">
          <figure>
            <img
              alt="Source scene"
              src={
                scene === 13
                  ? "/api/sample/frame"
                  : "/" + (scene === 12 ? 1 : scene) + ".webp"
              }
            />
            <figcaption>Original</figcaption>
          </figure>
          <figure>
            {preview && <img src={preview} alt="Modified scene" />}
            <figcaption>Modified</figcaption>
          </figure>
        </div>
        <div className="fields">
          {Object.entries({
            brightness: [15, 180],
            contrast: [20, 190],
            blur: [0, 10],
            noise: [0, 75],
            quality: [5, 100],
            resolution: [10, 100],
          }).map(([k, [min, max]]) => (
            <label key={k}>
              {k} · {effects[k]}
              <input
                type="range"
                min={min}
                max={max}
                value={effects[k]}
                onChange={(e) => adjust({ ...effects, [k]: +e.target.value })}
              />
            </label>
          ))}
        </div>
        <button onClick={reset}>Reset scenario</button>
      </fieldset>
    </>
  );
}
