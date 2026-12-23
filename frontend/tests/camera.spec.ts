import { test, expect } from "@playwright/test";
test("browser camera transport with synthetic camera and no stored alerts", async ({
  page,
}) => {
  await page.addInitScript(() => {
    navigator.mediaDevices.getUserMedia = async () => {
      const canvas = document.createElement("canvas");
      canvas.width = 320;
      canvas.height = 180;
      const ctx = canvas.getContext("2d")!;
      const timer = setInterval(() => {
        ctx.fillStyle = "#36433e";
        ctx.fillRect(0, 0, 320, 180);
        ctx.fillStyle = "white";
        ctx.fillText(String(Date.now()), 10, 40);
      }, 100);
      const stream = canvas.captureStream(10);
      stream
        .getVideoTracks()[0]
        .addEventListener("ended", () => clearInterval(timer));
      return stream;
    };
  });
  await page.goto("/#Live%20Detection");
  await expect(page.getByText("System online")).toBeVisible();
  test.skip(
    !(await page
      .locator('option[value="cnn-dev"],option')
      .filter({ hasText: "cnn-dev" })
      .count()),
    "Requires cnn-dev",
  );
  await page.getByRole("slider").fill("0.99");
  await page.getByRole("combobox", { name: "Model" }).selectOption("cnn-dev");
  await page.getByRole("button", { name: "Start detection" }).click();
  await expect(page.getByAltText("Live predictions")).toBeVisible({
    timeout: 30000,
  });
  await page.getByRole("button", { name: "Stop detection" }).click();
  await expect(
    page.getByRole("button", { name: "Start detection" }),
  ).toBeVisible();
});
