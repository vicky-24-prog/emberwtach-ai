export async function api(path: string, options?: RequestInit) {
  const response = await fetch("/api/" + path, options);
  if (!response.ok) {
    const e = await response.json().catch(() => ({}));
    throw Error(
      typeof e.detail === "string"
        ? e.detail
        : "Request failed (" + response.status + "). Check inputs and API.",
    );
  }
  return response.json();
}
export type Result = {
  verification?: { active: boolean; t: number }[];
  id: string;
  source: string;
  category: string;
  status: string;
  score: number;
  entropy: number;
  raw?: number;
  dimensions?: string;
  outlier?: boolean;
  ms: number;
  timestamp: string;
  model: string;
  version: string;
  candidate: boolean;
  review: boolean;
  probabilities: Record<string, number>;
  frames: Result[];
  t: number;
  edge: string;
  thumb: string;
  annotated: string;
  overlay: string;
  heat: string;
  active: boolean;
  lat: number | null;
  lon: number | null;
  inference_fps: number;
  playback_fps: number;
  sampled_fps: number;
};
export const pct = (n: number) => (n * 100).toFixed(1) + "%";
export function download(data: unknown, name = "analysis") {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(
    new Blob([JSON.stringify(data, null, 2)], { type: "application/json" }),
  );
  a.download = name + ".json";
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 500);
}
export const scenes = [
  "Distant smoke",
  "Clear forest",
  "Early smoke",
  "Dense smoke",
  "Visible flames",
  "Fog valley",
  "Low light",
  "Embers",
  "Ridge lookout",
  "Cloud cover",
  "Bright sunlight",
  "Aerial terrain",
  "Low resolution",
  "Drone footage",
];
