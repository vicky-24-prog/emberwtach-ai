import { useRef, useState, useEffect } from "react";
import { Layers } from "lucide-react";
// A dimensionless height field. No geographic or operational interpretation.
function height(x: number, y: number) {
  return (
    0.16 * Math.sin(x * 6 + y * 2) +
    0.15 * Math.cos(y * 5 + x * 2) +
    0.045 * Math.sin(16 * x) * Math.cos(y * 17) +
    0.45 * Math.exp(-5 * (x * x + y * y))
  );
}
export function Terrain({ records, MapPanel }: any) {
  const [angle, turn] = useState(32),
    [zoom, scale] = useState(100),
    [layer, choose] = useState("Relief"),
    [filter, set] = useState(""),
    [sample, inspect] = useState("");
  const canvas = useRef<HTMLCanvasElement>(null);
  const events = records.filter(
    (x: any) =>
      x.candidate &&
      x.lat != null &&
      x.lon != null &&
      (!filter || x.status === filter),
  );
  useEffect(() => {
    if (!canvas.current) return;
    const ctx = canvas.current.getContext("2d")!;
    const a = (angle * Math.PI) / 180,
      s = zoom * 3.3;
    ctx.clearRect(0, 0, 1200, 640);
    // Draw back to front so near ridges hide distant triangles.
    const project = (u: number, v: number) => {
      const x = u * Math.cos(a) - v * Math.sin(a),
        y = v * Math.cos(a) + u * Math.sin(a);
      const z = height(x, y);
      return [600 + s * u, 340 + s * (v * 0.55 - z * 0.63), z, x, y];
    };
    for (let j = -72; j < 72; j++)
      for (let i = -72; i < 72; i++) {
        const corners = [
          [0, 0],
          [0, 1],
          [1, 1],
          [1, 0],
        ].map(([dx, dy]) => project((i + dx) / 54, (j + dy) / 54));
        const [x, y, z, u, v] = corners[0];
        if (Math.abs(u) > 1 || Math.abs(v) > 1) continue;
        ctx.beginPath();
        ctx.moveTo(x, y);
        for (const p of corners.slice(1)) ctx.lineTo(p[0], p[1]);
        ctx.closePath();
        const l = 24 + z * 27 + 240 * (z - corners[3][2]);
        ctx.fillStyle =
          "hsl(" + (151 - z * 46) + " 35% " + Math.max(9, l) + "%)";
        ctx.fill();
        ctx.strokeStyle =
          Math.floor(z * 10) !== Math.floor(corners[1][2] * 10)
            ? "#c4ffc088"
            : ctx.fillStyle;
        ctx.stroke();
      }
  }, [angle, zoom, layer]);
  return (
    <div className="dashboard">
      <section className="stack">
        <div className="pills">
          {["Relief", "Aerial illustration", "Event map"].map((l) => (
            <button
              key={l}
              aria-pressed={l === layer}
              onClick={() => choose(l)}
            >
              {l}
            </button>
          ))}
        </div>
        {layer === "Event map" ? (
          <MapPanel records={events} />
        ) : (
          <>
            <p>Illustrative terrain · no real coordinates or incident data</p>
            {layer === "Relief" ? (
              <>
                <canvas
                  ref={canvas}
                  width="1200"
                  height="640"
                  style={{
                    width: "100%",
                    background: "#06130c",
                    cursor: "grab",
                  }}
                  onPointerMove={(e) => {
                    if (e.buttons === 1)
                      turn((a) => (a + 360 + e.movementX) % 360);
                    inspect(
                      "Cursor · " +
                        Math.round(
                          (100 * e.nativeEvent.offsetX) /
                            e.currentTarget.clientWidth,
                        ) +
                        "% across / " +
                        Math.round(
                          (100 * e.nativeEvent.offsetY) /
                            e.currentTarget.clientHeight,
                        ) +
                        "% down",
                    );
                  }}
                />
                <p>{sample || "Drag to rotate the surface"}</p>
                <div className="fields">
                  <label>
                    Rotation · {angle}°
                    <input
                      type="range"
                      value={angle}
                      max="360"
                      onChange={(e) => turn(+e.target.value)}
                    />
                  </label>
                  <label>
                    Zoom · {zoom}%
                    <input
                      type="range"
                      min="70"
                      max="190"
                      value={zoom}
                      onChange={(e) => scale(+e.target.value)}
                    />
                  </label>
                </div>
              </>
            ) : (
              <img src="/11.webp" alt="Synthetic satellite-style terrain" />
            )}
          </>
        )}
      </section>
      <section className="stack">
        <h3>
          <Layers />
          Located events
        </h3>
        <label>
          Status
          <select onChange={(e) => set(e.target.value)}>
            <option value="">All</option>
            <option>pending</option>
            <option>confirmed</option>
            <option>dismissed</option>
          </select>
        </label>
        {events.map((r: any) => (
          <p key={r.id}>
            {r.lat}, {r.lon} · {r.source} · {r.status} · {r.timestamp}
          </p>
        ))}
        {!events.length && (
          <p>No matching candidates with user-provided coordinates.</p>
        )}
        <p>
          Event map uses online OpenStreetMap tiles. The separate relief and
          aerial views are synthetic.
        </p>
      </section>
    </div>
  );
}
