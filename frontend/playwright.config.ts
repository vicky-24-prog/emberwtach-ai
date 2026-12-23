import { defineConfig } from "@playwright/test";
export default defineConfig({
  workers: 1,
  timeout: 90000,
  use: {
    baseURL: "http://localhost:5173",
    channel: process.env.CHROME_CHANNEL || "chrome",
    viewport: { width: 1440, height: 950 },
  },
});
