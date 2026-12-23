import { test, expect } from "@playwright/test";
import fs from "node:fs";
test.skip(
  process.env.MEDIA_TEST !== "1",
  "Optional local fixtures and checkpoints",
);
test("field checks, downloads, local preferences and persisted review", async ({
  page,
  request,
}) => {
  test.setTimeout(180000);
  const problems: string[] = [];
  page.on("pageerror", (e) => problems.push(e.message));
  await page.goto("/#Settings");
  await expect(page.getByText("System online")).toBeVisible({ timeout: 30000 });
  await page.getByLabel("Interface motion").selectOption("off");
  await page.getByLabel("Default capture source").selectOption("sample");
  await page
    .getByRole("combobox", { name: "Model" })
    .selectOption("resnet-dev");
  await page.getByRole("slider").fill("0.70");
  await page.getByLabel("Verification").selectOption("mean");
  await page.reload();
  await expect(page.getByLabel("Verification")).toHaveValue("mean");
  await expect(page.getByLabel("Interface motion")).toHaveValue("off");
  await page.goto("/#Image%20Intelligence");
  const fog = "../datasets/probe/test/Fog Images/";
  for (const file of [
    "../datasets/qualitative/0.jpg",
    fog + fs.readdirSync(fog)[0],
  ]) {
    await page.locator("input[type=file]").setInputFiles(file);
    await page.getByRole("button", { name: "Analyze image" }).click();
    await expect(page.getByText("Download Grad-CAM")).toBeVisible({
      timeout: 30000,
    });
    console.log(
      file,
      await page.getByText(/Evidence score ·/).textContent(),
      await page
        .getByText(/entropy/)
        .first()
        .textContent(),
    );
    const capture = page.waitForEvent("download");
    await page.getByText("Download JSON").click();
    expect(await (await capture).failure()).toBeNull();
  }
  const latest = (await (await request.get("/api/events?limit=1")).json())[0];
  await page.goto("/#Event%20History");
  await page.getByLabel("Search records").fill(latest.id);
  await page.getByRole("button", { name: "Inspect", exact: true }).click();
  await page.getByLabel("Human label").selectOption("fog");
  await page.getByRole("button", { name: "Dismiss", exact: true }).click();
  await expect(page.getByRole("dialog").getByText(/dismissed/)).toBeVisible();
  await page.keyboard.press("Escape");
  await page.reload();
  const review = await (await request.get("/api/events/" + latest.id)).json();
  expect(review.correction).toBe("fog");
  expect(review.status).toBe("dismissed");
  await page.goto("/#Reports");
  const d = page.waitForEvent("download");
  await page.getByText("Export CSV").click();
  expect(await (await d).failure()).toBeNull();
  await page.goto("/#Live%20Detection");
  await page.getByRole("button", { name: "Start detection" }).click();
  await expect(page.getByAltText("Live predictions")).toBeVisible({
    timeout: 20000,
  });
  await page.getByText("Pause", { exact: true }).click();
  await page.getByText("Resume", { exact: true }).click();
  await page.getByText("Stop detection").click();
  expect(problems).toEqual([]);
});
test("simulation presets, research tools and terrain", async ({ page }) => {
  test.setTimeout(180000);
  await page.goto("/#Simulation%20Lab");
  await expect(page.getByText("System online")).toBeVisible();
  const scene = page.getByLabel("Scene", { exact: true });
  const n = await scene.locator("option").count();
  for (let i = 0; i < n; i++) {
    await scene.selectOption(String(i));
    await expect(page.getByAltText("Modified scene")).toBeVisible();
  }
  await scene.selectOption("8");
  for (const [i, value] of ["80", "90", "3", "22", "47", "65"].entries())
    await page
      .locator("section")
      .first()
      .getByRole("slider")
      .nth(i)
      .fill(value);
  await page.getByText("Run simulation").click();
  await expect(page.getByText(/Evidence change/)).toBeVisible({
    timeout: 30000,
  });
  console.log(await page.getByText(/Evidence change/).textContent());
  await page.getByText("Reset scenario").click();
  await page.goto("/#Model%20Lab");
  await page.getByLabel("Active experiment").selectOption("resnet-dev");
  await page.getByRole("button", { name: "False positives" }).click();
  await page.getByRole("slider").fill("0.22");
  await page.getByRole("button", { name: /17 · inspect/ }).click();
  await page.goto("/#Dataset%20Explorer");
  await page.getByRole("button", { name: "Next" }).click();
  await page.getByRole("button", { name: "Previous" }).click();
  await page
    .getByRole("combobox", { name: "label", exact: true })
    .selectOption("smoke");
  await page.locator("figure button").first().click();
  await expect(page.getByAltText("Resized")).toBeVisible();
  await page.getByText("Close", { exact: true }).click();
  await page.goto("/#Wildfire%20Map");
  await page.getByLabel(/Rotation/).fill("90");
  await page.getByLabel(/Zoom/).fill("110");
  await page.getByText("Aerial illustration", { exact: true }).click();
  await expect(
    page.getByAltText("Synthetic satellite-style terrain"),
  ).toBeVisible();
  await page.getByText("Relief", { exact: true }).click();
});
