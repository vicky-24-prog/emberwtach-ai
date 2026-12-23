import { defineConfig } from "vite";
import tailwindcss from "@tailwindcss/vite";
const target = process.env.API_TARGET || "http://127.0.0.1:8000";
const proxy = { "/api": target, "/ws": { target, ws: true } };
export default defineConfig({
  plugins: [tailwindcss()],
  server: { proxy },
  preview: { proxy },
});
