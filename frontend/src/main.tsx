import { lazy, Suspense, useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import {
  LayoutDashboard,
  ScanLine,
  Image,
  Video,
  Map,
  FlaskConical,
  BrainCircuit,
  Database,
  History,
  FileText,
  Settings,
  ChevronRight,
  ChevronLeft,
  ArrowUpRight,
  PanelLeft,
  Clock3,
  Activity,
  TriangleAlert,
  ClipboardCheck,
  Radio,
  Cpu,
  ArrowRight,
  ChartNoAxesCombined,
  Camera,
  X,
} from "lucide-react";
import { motion } from "framer-motion";
import "@fontsource-variable/inter";
import "@fontsource-variable/jetbrains-mono";
import "./style.css";
import { Button } from "./button";
import { api, pct, scenes, type Result } from "./api";
import { Analysis, Controls, Timeline } from "./analysis";
import { Command } from "./command";
import { Preferences } from "./tools";
import "./forest.css";
const Research = lazy(() =>
  import("./research").then((m) => ({ default: m.Research })),
);

const route = () => {
  const name = decodeURIComponent(location.hash.slice(1));
  return Math.max(
    0,
    pages.indexOf(
      (
        {
          Overview: "Command Center",
          "Image Analysis": "Image Intelligence",
          "Video Analysis": "Video Intelligence",
        } as Record<string, string>
      )[name] || name,
    ),
  );
};
const pages = [
  "Command Center",
  "Live Detection",
  "Image Intelligence",
  "Video Intelligence",
  "Wildfire Map",
  "Simulation Lab",
  "Model Lab",
  "Dataset Explorer",
  "Event History",
  "Reports",
  "Settings",
];
const icons = [
  LayoutDashboard,
  ScanLine,
  Image,
  Video,
  Map,
  FlaskConical,
  BrainCircuit,
  Database,
  History,
  FileText,
  Settings,
];
const descriptions = [
  "Monitor detection activity and system readiness.",
  "Analyze a browser camera or a shared video window.",
  "Inspect visual evidence and model uncertainty.",
  "Review sampled frames and verified intervals.",
  "Only explicitly located detection candidates appear here.",
  "Synthetic scenes for testing detection behavior. No spread forecast.",
  "Compare saved experiments and validation results.",
  "Inspect the prepared manifest and class balance.",
  "Review recorded predictions and flag false alarms.",
  "Export analysis records and saved experiments.",
  "Configure local inference and verification.",
];
function Clock() {
  const [now, set] = useState(new Date());
  useEffect(() => {
    const t = setInterval(() => set(new Date()), 1000);
    return () => clearInterval(t);
  }, []);
  return (
    <span className="clock">
      <Clock3 size={15} />
      {now.toLocaleTimeString()}
    </span>
  );
}
function App() {
  const [page, setPage] = useState(route());
  const [open, toggle] = useState(false),
    [online, setOnline] = useState(false),
    [loaded, finish] = useState(false);
  const [models, setModels] = useState<any[]>([]),
    [records, setRecords] = useState<Result[]>([]),
    [scene, setScene] = useState(8);
  const [options, setOptions] = useState(
    () =>
      JSON.parse(localStorage.getItem("settings") || "null") || {
        model: "",
        threshold: 0.7,
        mode: "votes",
        m: 3,
        n: 5,
        hz: 1,
        cooldown: 10,
      },
  );
  const [health, setHealth] = useState<any>({});
  const [prefs, prefer] = useState(() =>
    JSON.parse(localStorage.getItem("preferences") || "{}"),
  );
  useEffect(() => {
    localStorage.setItem("preferences", JSON.stringify(prefs));
  }, [prefs]);
  const model =
    models.find((m) => m.id === options.model) ||
    models.find((m) => m.id === "resnet-dev") ||
    models[0];
  const opts = { ...options, model: model?.id || "" };
  const refresh = () =>
    Promise.all([api("health"), api("models"), api("events")])
      .then(([h, ms, events]) => {
        setHealth(h);
        setOnline(true);
        setModels(ms);
        setRecords(events);
      })
      .catch(() => setOnline(false))
      .finally(() => finish(true));
  useEffect(() => {
    refresh();
    const timer = setInterval(refresh, 15000);
    window.onhashchange = () => setPage(route());
    return () => clearInterval(timer);
  }, []);
  useEffect(
    () => localStorage.setItem("settings", JSON.stringify(options)),
    [options],
  );
  function go(i: number) {
    location.hash = pages[i];
    setPage(i);
    toggle(false);
    window.scrollTo(0, 0);
  }
  const counts = [
    records.filter((r) => r.source === "image").length,
    records.filter((r) => r.source === "video").length,
    records.filter((r) => r.candidate).length,
    records.filter((r) => r.status === "pending").length,
  ];
  const props = {
    options: opts,
    setOptions,
    models,
    records,
    refresh,
    scene,
    setScene,
    page,
    online,
    go,
    counts,
    health,
    prefs,
    prefer,
  };
  const ready = online && model;
  return (
    <div
      className={
        (open ? "toggled " : "") + (prefs.motion === false ? "still" : "")
      }
    >
      <header>
        <button
          className="menu"
          aria-label="Toggle navigation"
          onClick={() => toggle(!open)}
        >
          <PanelLeft />
        </button>
        <div className="brand">
          <img width="39" src="/mark.svg" alt="" />
          EmberWatch <em>AI</em>
        </div>
        <span className="breadcrumb">/ &nbsp;{pages[page]}</span>
        <span className="grow" />
        <span className="connection">
          <i className={online ? "dot" : "dot off"} />
          {online ? "System online" : loaded ? "API offline" : "Connecting"}
        </span>
        <button className="status" onClick={() => go(6)}>
          <Cpu size={16} />
          {model?.id || "No model"} · {health.device || "—"}
          <span className="sr-only">
            {ready ? "Model ready" : "Model unavailable"}
          </span>
        </button>
        <Clock />
        <button aria-label="Open settings" onClick={() => go(10)}>
          <Settings size={18} />
        </button>
      </header>
      <aside>
        <nav>
          {pages.map((name, i) => {
            const Icon = icons[i];
            return (
              <button
                key={name}
                aria-label={name}
                title={name}
                aria-current={page === i ? "page" : undefined}
                onClick={() => go(i)}
              >
                <Icon size={20} />
                <span>{name}</span>
              </button>
            );
          })}
        </nav>
        <div className="grow" />
        <div className="railmark">EW</div>
      </aside>
      {open && (
        <button
          aria-label="Dismiss menu"
          className="scrim"
          onClick={() => toggle(false)}
        />
      )}
      <main>
        <motion.article
          key={page}
          initial={
            prefs.motion === false ||
            matchMedia("(prefers-reduced-motion: reduce)").matches
              ? false
              : { opacity: 0, y: 3 }
          }
          animate={{ opacity: 1, y: 0 }}
        >
          <div className="heading">
            <div>
              <small>
                <span />{" "}
                {page <= 4
                  ? "Field monitoring"
                  : page <= 7
                    ? "Research station"
                    : "Operations"}{" "}
                / {String(page + 1).padStart(2, "0")}
              </small>
              <h1>{pages[page]}</h1>
              {page !== 0 && <p>{descriptions[page]}</p>}
            </div>
            {page === 0 && (
              <div className="row">
                <Button variant="secondary" onClick={() => go(2)}>
                  <Image size={17} />
                  Analyze image
                </Button>
                <Button onClick={() => go(1)}>
                  <Radio size={18} />
                  Live Detection
                </Button>
              </div>
            )}
          </div>
          {!loaded ? (
            <p role="status">Loading workspace…</p>
          ) : !online ? (
            <div role="alert">
              API unavailable. <Button onClick={refresh}>Retry</Button>
            </div>
          ) : !model ? (
            <div role="alert">
              No model installed. Import trained weights for inference.
            </div>
          ) : null}
          <Suspense fallback={<p role="status">Loading tools…</p>}>
            {page === 0 ? (
              <Command {...props} />
            ) : page === 10 ? (
              <Preferences {...props} />
            ) : [1, 2, 3, 5].includes(page) ? (
              <Analysis {...props} />
            ) : (
              <Research {...props} />
            )}
          </Suspense>
          <footer>
            EmberWatch AI · Experimental research system · Verify detections
            manually
          </footer>
        </motion.article>
      </main>
    </div>
  );
}
createRoot(document.getElementById("root")!).render(<App />);
