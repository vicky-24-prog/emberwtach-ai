import { Terrain } from "./terrain";
import { Events, Pager } from "./tools";
import { useState, useEffect, useRef } from "react";
import { Button } from "./button";
import { api, pct, download, type Result } from "./api";
import {
  ResponsiveContainer,
  LineChart,
  Line,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from "recharts";
import L from "leaflet";
import "leaflet/dist/leaflet.css";

function MapPanel({ records }: { records: Result[] }) {
  const ref = useRef<HTMLDivElement>(null);
  const points = records.filter(
    (r) => r.candidate && r.lat !== null && r.lon !== null,
  );
  useEffect(() => {
    const map = L.map(ref.current!).setView([0, 0], 2);
    L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
      attribution:
        '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap contributors</a>',
    }).addTo(map);
    const coords: L.LatLngTuple[] = [];
    points.forEach((r) => {
      const pos: L.LatLngTuple = [r.lat!, r.lon!];
      coords.push(pos);
      const label = document.createElement("span");
      label.textContent = [r.source, r.timestamp, r.status].join(" · ");
      L.circleMarker(pos, { color: "#ff7043" }).addTo(map).bindPopup(label);
    });
    if (coords.length) map.fitBounds(coords, { maxZoom: 10 });
    return () => {
      map.remove();
    };
  }, [JSON.stringify(points)]);
  return (
    <section className="stack">
      <h3>{points.length} geolocated candidates</h3>
      <div ref={ref} style={{ height: "55vh", zIndex: 0 }} />
    </section>
  );
}
function Explorer() {
  const [collection, choose] = useState("data");
  return (
    <div className="stack">
      <label>
        Dataset
        <select
          aria-label="Dataset"
          value={collection}
          onChange={(e) => choose(e.target.value)}
        >
          <option value="data">Primary manifest</option>
          <option value="probe">GWFP · held-out conditions</option>
          <option value="pyro">Pyro25 smoke probe</option>
        </select>
      </label>
      <Collection key={collection} collection={collection} />
    </div>
  );
}
function Collection({ collection }: { collection: string }) {
  const [inspectRow, inspect] = useState<any>(null);
  const query = "?collection=" + collection;
  const [rows, set] = useState<any[]>([]),
    [stats, update] = useState<any>(),
    [filters, filter] = useState<Record<string, string>>({}),
    [count, show] = useState(16),
    [error, fail] = useState("");
  useEffect(() => {
    Promise.all([api("dataset" + query), api("dataset/stats" + query)])
      .then(([r, s]) => {
        set(r);
        update(s);
      })
      .catch((e) => fail(e.message));
  }, []);
  useEffect(() => show(16), [filters]);
  if (!stats?.dataset)
    return (
      <section>
        {error ||
          (stats
            ? "Prepare a dataset manifest to browse examples."
            : "Loading manifest…")}
      </section>
    );
  const shown = rows.filter((r) =>
    Object.entries(filters).every(
      ([k, v]) =>
        !v ||
        (k === "source"
          ? r[k].toLowerCase().includes(v.toLowerCase())
          : r[k] === v),
    ),
  );
  return (
    <section className="stack">
      <h3>
        {stats.dataset} · {rows.length} retained
      </h3>
      <p>
        {stats.duplicates} duplicates · {stats.near_links} near links ·{" "}
        {stats.quarantine} quarantined · {stats.issues.length} issues
      </p>
      <p>
        {collection === "pyro"
          ? "Pyro25 · smoke-only external sample"
          : stats.dataset === "gwfp" || collection === "probe"
            ? "GWFP v4 · archive 157,833 image-format entries and 383 videos · 59.6 GB reported"
            : stats.dataset}{" "}
        · {stats.decoded} decoded locally. Counts describe this manifest.
        Grouping related scenes limits leakage. More frequent labels can
        dominate accuracy.
      </p>
      <details>
        <summary>Resolution distribution</summary>
        <pre>
          {JSON.stringify(
            rows.reduce(
              (a, r) => ({ ...a, [r.resolution]: (a[r.resolution] || 0) + 1 }),
              {},
            ),
            null,
            2,
          )}
        </pre>
      </details>
      {Object.entries(stats.counts).map(([k, v]: any) => (
        <div key={k}>
          {k} ·{" "}
          {Object.entries(v)
            .map(([a, b]) => a + " " + b)
            .join(" / ")}
        </div>
      ))}
      <p>
        RGB conversion · model-specific resize · ImageNet normalization ·
        training-only augmentation
      </p>
      <div className="fields">
        {["label", "split", "modality", "resolution"].map((k) => (
          <label key={k}>
            {k}
            <select
              onChange={(e) => filter({ ...filters, [k]: e.target.value })}
            >
              <option value="">All</option>
              {Array.from(new Set(rows.map((r) => r[k]))).map((x) => (
                <option key={x}>{x}</option>
              ))}
            </select>
          </label>
        ))}
        <label>
          Source
          <input
            type="search"
            onChange={(e) => filter({ ...filters, source: e.target.value })}
          />
        </label>
      </div>
      <h3>{shown.length} samples</h3>
      <div className="examples">
        {shown.slice(count - 16, count).map((r) => (
          <figure key={r.index} title={r.source}>
            <button style={{ width: "100%" }} onClick={() => inspect(r)}>
              <img
                loading="lazy"
                src={"/api/dataset/" + r.index + query}
                alt={r.label}
              />
            </button>
            <figcaption>
              {r.label} · {r.split} · {r.resolution}
            </figcaption>
          </figure>
        ))}
      </div>
      <Pager
        offset={count - 16}
        size={16}
        move={(n: number) => show(n + 16)}
        total={shown.length}
      />
      {inspectRow && (
        <dialog open className="inspect">
          <button onClick={() => inspect(null)}>Close</button>
          <div className="examples">
            <figure>
              <img
                alt="Original"
                src={
                  "/api/dataset/" + inspectRow.index + query + "&view=original"
                }
              />
              <figcaption>Original</figcaption>
            </figure>
            <figure>
              <img
                alt="Resized"
                src={
                  "/api/dataset/" + inspectRow.index + query + "&view=resized"
                }
              />
              <figcaption>224px resize before normalization</figcaption>
            </figure>
          </div>
          <pre>{JSON.stringify(inspectRow, null, 2)}</pre>
        </dialog>
      )}
    </section>
  );
}
function Plot({
  title,
  data,
  x,
  ys,
}: {
  title: string;
  data: any[];
  x: string;
  ys: string[];
}) {
  return (
    <section>
      <h3>{title}</h3>
      <ResponsiveContainer width="100%" height={210}>
        <LineChart data={data}>
          <CartesianGrid stroke="#243343" />
          <XAxis
            dataKey={x}
            type="number"
            domain={["dataMin", "dataMax"]}
            tickFormatter={(x) => x.toFixed(2)}
          />
          <YAxis width={36} />
          <Tooltip contentStyle={{ background: "#121c29" }} />
          {ys.map((y, i) => (
            <Line
              dataKey={y}
              stroke={i ? "#ff7043" : "#2dd4bf"}
              key={y}
              dot={data.length < 20}
              isAnimationActive={false}
            />
          ))}
        </LineChart>
      </ResponsiveContainer>
    </section>
  );
}
function Lab({ models, options, setOptions }: any) {
  const [cell, setCell] = useState<number[]>([]);
  const selected = models.find((m: any) => m.id === options.model) || models[0];
  const m = selected?.metrics;
  return (
    <div className="stack">
      <section className="stack">
        <h3>Classifier comparison</h3>
        <label>
          Active experiment
          <select
            value={selected?.id || ""}
            onChange={(e) => {
              setCell([]);
              setOptions({ ...options, model: e.target.value });
            }}
          >
            {models.map((x: any) => (
              <option key={x.id}>{x.id}</option>
            ))}
          </select>
        </label>
        <p>
          Development runs · detector metrics not evaluated for deployment. Use
          identical partitions for comparisons. Validation data also informs
          calibration and model selection.
        </p>
        <div className="scroll">
          <table>
            <thead>
              <tr>
                {[
                  "Experiment",
                  "Split",
                  "Accuracy",
                  "Macro F1",
                  "Latency",
                  "Size",
                  "External score",
                  "mAP50",
                  "mAP50–95",
                ].map((k) => (
                  <th key={k}>{k}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {models.map((r: any) => (
                <tr key={r.id}>
                  <td>
                    <button
                      onClick={() => setOptions({ ...options, model: r.id })}
                    >
                      {r.id}
                    </button>
                  </td>
                  {r.metrics ? (
                    <>
                      <td>
                        {r.metrics.split} ({r.metrics.n})
                      </td>
                      <td>{pct(r.metrics.accuracy)}</td>
                      <td>{pct(r.metrics.report["macro avg"]["f1-score"])}</td>
                      <td>{r.metrics.ms.toFixed(1)} ms</td>
                      <td>{(r.metrics.bytes / 1e6).toFixed(2)} MB</td>
                    </>
                  ) : (
                    <td colSpan={5}>Pending</td>
                  )}
                  <td>
                    {r.external
                      ? pct(r.external.accuracy) +
                        (r.external.observed_classes?.join() === "smoke"
                          ? " smoke recall"
                          : " accuracy") +
                        " (n=" +
                        r.external.n +
                        ")"
                      : "Pending"}
                  </td>
                  <td>{r.detector ? pct(r.detector.map50) : "Pending"}</td>
                  <td>{r.detector ? pct(r.detector.map) : "Pending"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
      {selected?.cases?.length > 0 && <Errors selected={selected} />}
      {!m ? (
        <p>Evaluation pending</p>
      ) : (
        <>
          <section className="stack">
            <h3>
              {selected.id} · {m.split} results
            </h3>
            <p>
              ECE {m.ece.toFixed(3)} · Brier {m.brier.toFixed(3)} · Balanced
              accuracy {pct(m.balanced_accuracy)}
            </p>
            <div className="scroll">
              <table>
                <thead>
                  <tr>
                    <th>Class</th>
                    <th>Precision</th>
                    <th>Recall</th>
                    <th>F1</th>
                    <th>Support</th>
                  </tr>
                </thead>
                <tbody>
                  {Object.entries(m.report)
                    .filter(([, r]) => typeof r === "object")
                    .map(([k, v]: any) => (
                      <tr key={k}>
                        <td>{k}</td>
                        <td>{pct(v.precision)}</td>
                        <td>{pct(v.recall)}</td>
                        <td>{pct(v["f1-score"])}</td>
                        <td>{v.support}</td>
                      </tr>
                    ))}
                </tbody>
              </table>
            </div>
            <details>
              <summary>
                Experiment configuration · {selected.config.device} ·{" "}
                {selected.config.training_samples} training samples ·{" "}
                {selected.config.duration_s
                  ? selected.config.duration_s + "s"
                  : "Duration not evaluated"}
              </summary>
              <pre>{JSON.stringify(selected.config, null, 2)}</pre>
            </details>
            <h3>Confusion matrix</h3>
            <p>
              Actual rows · predicted columns ·{" "}
              {selected.config.classes.join(" / ")}
            </p>
            <table>
              <tbody>
                {m.matrix.map((row: number[], i: number) => (
                  <tr key={i}>
                    {row.map((v, j) => (
                      <td
                        style={{ background: i === j ? "#133937" : "#392926" }}
                        key={j}
                      >
                        {selected.cases?.length ? (
                          <button onClick={() => setCell([i, j])}>
                            {v} · inspect
                          </button>
                        ) : (
                          v
                        )}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
            {cell.length > 0 && (
              <>
                <p>
                  Actual {selected.config.classes[cell[0]]} / predicted{" "}
                  {selected.config.classes[cell[1]]}
                </p>
                <div className="examples">
                  {selected.cases
                    ?.filter(
                      (v: any) =>
                        v.actual === cell[0] && v.predicted === cell[1],
                    )
                    .slice(0, 12)
                    .map((v: any) => (
                      <figure key={v.index}>
                        <img src={"/api/dataset/" + v.index} alt={v.label} />
                        <figcaption>
                          {v.label} · {pct(v.score)} evidence
                        </figcaption>
                      </figure>
                    ))}
                </div>
              </>
            )}
          </section>
          <div className="plots">
            <Plot
              title="Loss · train / validation"
              x="epoch"
              ys={["train", "validation"]}
              data={selected.history}
            />
            <Plot
              title="Reliability · confidence vs accuracy"
              data={m.reliability}
              x="confidence"
              ys={["accuracy"]}
            />
            {Object.entries(m.curves).map(([k, v]: any) =>
              ["roc", "pr"].map((curve) => (
                <Plot
                  key={k + curve}
                  title={
                    k +
                    " · " +
                    curve.toUpperCase() +
                    " AUC " +
                    v[curve + "_auc"].toFixed(3)
                  }
                  x="x"
                  ys={["y"]}
                  data={v[curve].map(([x, y]: number[]) => ({ x, y }))}
                />
              )),
            )}
          </div>
        </>
      )}
    </div>
  );
}
export function Research(props: any) {
  if (props.page === 4)
    return <Terrain records={props.records} MapPanel={MapPanel} />;
  if (props.page === 7) return <Explorer />;
  if (props.page === 6) return <Lab {...props} />;
  return <Events {...props} />;
}
function Errors({ selected }: any) {
  const [t, threshold] = useState(0.5),
    [kind, filter] = useState("FN"),
    [probe, set] = useState<any>();
  useEffect(() => {
    api("research/probes")
      .then(set)
      .catch(() => set(undefined));
  }, []);
  const rows = selected.cases;
  const bins = Array.from({ length: 10 }, (_, i) => ({
    range: i * 10,
    negative: 0,
    smoke: 0,
    flame: 0,
  }));
  for (const r of rows) {
    const b: any = bins[Math.min(9, Math.floor(r.score * 10))];
    b[r.label]++;
  }
  const errors = rows.filter((r: any) =>
    kind === "FN"
      ? r.actual === 1 && r.score < t
      : r.actual === 0 && r.score >= t,
  );
  const conditions = probe?.selected === selected.id ? probe.probe : null;
  return (
    <section className="stack">
      <h3>Validation errors · {selected.id}</h3>
      <div className="plots">
        <div className="stack">
          <label>
            Explore evidence threshold · {pct(t)}
            <input
              type="range"
              min=".01"
              max=".99"
              step=".01"
              value={t}
              onChange={(e) => threshold(+e.target.value)}
            />
          </label>
          {["negative", "smoke", "flame"].map((label) => {
            const xs = rows.filter((x: any) => x.label === label);
            return (
              <p key={label}>
                {label} ·{" "}
                {
                  xs.filter((x: any) => Number(x.score >= t) !== x.actual)
                    .length
                }{" "}
                errors / {xs.length}
              </p>
            );
          })}
          {conditions && (
            <p>
              At the validation-selected {pct(probe.operating_point.threshold)}{" "}
              cutoff, the separate GWFP sample had{" "}
              {conditions.categories.fog.errors}/{conditions.categories.fog.n}{" "}
              fog false alarms. This control does not change inference defaults.
            </p>
          )}
        </div>
        <Plot
          title="Score distribution · lower bin edge (%)"
          data={bins}
          x="range"
          ys={["negative", "smoke", "flame"]}
        />
      </div>
      <div className="pills">
        {["FN", "FP"].map((k) => (
          <button key={k} aria-pressed={kind === k} onClick={() => filter(k)}>
            {k === "FN" ? "False negatives" : "False positives"}
          </button>
        ))}
      </div>
      {!errors.length && (
        <p>No matching validation errors at this threshold.</p>
      )}
      <div className="examples">
        {errors.slice(0, 8).map((r: any) => (
          <figure key={r.index}>
            <img alt={r.label} src={"/api/dataset/" + r.index} />
            <figcaption>
              {r.label} · {pct(r.score)}
            </figcaption>
            {selected.id === "resnet-dev" && r.predicted !== r.actual && (
              <a
                href={
                  "/api/research/errors/" +
                  selected.id +
                  "/" +
                  kind +
                  "/" +
                  r.index
                }
                target="_blank"
                rel="noreferrer"
              >
                Inspect Grad-CAM
              </a>
            )}
          </figure>
        ))}
      </div>
      {conditions && (
        <details>
          <summary>
            Held-out false alarms · fixed {pct(probe.operating_point.threshold)}{" "}
            cutoff
          </summary>
          <div className="examples">
            {conditions.examples
              .filter(
                (v: any) =>
                  !v.actual && v.score >= probe.operating_point.threshold,
              )
              .map((v: any) => (
                <figure key={v.index}>
                  <img
                    alt={v.label}
                    src={"/api/dataset/" + v.index + "?collection=probe"}
                  />
                  <figcaption>
                    {v.label} · {pct(v.score)}
                  </figcaption>
                </figure>
              ))}
          </div>
        </details>
      )}
    </section>
  );
}
