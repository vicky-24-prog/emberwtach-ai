import { test, expect } from "@playwright/test";
import fs from "node:fs";
// Opt in because these calls create local research records.
test("GWFP video and Pyro25 image through browser", async ({ page }) => {
  test.skip(
    process.env.MEDIA_TEST !== "1",
    "Requires downloaded public research files and resnet-dev",
  );
  const folder = "../datasets/pyro/images/test/";
  await page.goto("/#Image%20Analysis");
  await expect(page.getByText(/Model ready/)).toBeVisible();
  await page
    .locator("input[type=file]")
    .setInputFiles(folder + fs.readdirSync(folder)[0]);
  await page.getByRole("button", { name: "Analyze image" }).click();
  await expect(page.getByText("Download annotated image")).toBeVisible({
    timeout: 30000,
  });
  const imageDownload = page.waitForEvent("download");
  await page.getByText("Download annotated image").click();
  expect(await (await imageDownload).failure()).toBeNull();
  await page.getByRole("button", { name: "Comparison", exact: true }).click();
  await page.getByLabel("Original / overlay").fill("25");
  for (const name of ["Original", "Detection", "Grad-CAM", "Overlay"]) {
    await page.getByRole("button", { name, exact: true }).click();
  }
  await page.goto("/#Video%20Analysis");
  await page.locator("input[type=file]").setInputFiles("../datasets/clip.mp4");
  await page.getByRole("button", { name: "Analyze video" }).click();
  await expect(page.getByText("Download MP4")).toBeVisible({ timeout: 45000 });
  await page.getByText("Replay", { exact: true }).click();
  await expect
    .poll(() =>
      page.locator("video").evaluate((v: HTMLVideoElement) => v.currentTime),
    )
    .toBeGreaterThan(0);
  await page.getByText("Stop", { exact: true }).click();
  for (const name of [
    "Next frame",
    "Previous frame",
    "Original video",
    "Annotated video",
    "Detection only",
    "All frames",
  ]) {
    await page.getByRole("button", { name, exact: true }).click();
  }
  const video = page.waitForEvent("download");
  await page.getByText("Download MP4").click();
  expect(await (await video).failure()).toBeNull();
  const marker = page
    .locator("button")
    .filter({ hasText: /^start/i })
    .first();
  if (await marker.count()) await marker.click();
  await expect(page.getByText(/Frame confidence/)).toBeVisible();
});
