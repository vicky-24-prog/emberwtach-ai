import { test, expect } from "@playwright/test";
test("overview, mobile menu, analysis and research navigation", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("/");
  await expect(page.getByText("System online")).toBeVisible({ timeout: 30000 });
  await page.evaluate(() => document.fonts.ready);
  if (await page.getByText(/Model ready/).count())
    await expect(page.locator(".gauge strong")).toContainText("%", {
      timeout: 45000,
    });
  await page.screenshot({ path: "../docs/dashboard.png", fullPage: true });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.screenshot({ path: "../docs/mobile.png", fullPage: true });
  await page.getByLabel("Toggle navigation").click();
  await page
    .getByRole("button", { name: "Simulation Lab", exact: true })
    .click();
  if (await page.getByText(/Model ready/).count()) {
    await page.getByRole("button", { name: "Run simulation" }).click();
    await expect(page.getByText("Download JSON")).toBeVisible({
      timeout: 30000,
    });
    await expect(page.getByText("Grad-CAM", { exact: true })).toBeVisible();
    await page.setViewportSize({ width: 1366, height: 950 });
    await page.screenshot({ path: "../docs/simulation.png", fullPage: true });
  }
  for (const name of [
    "Model Lab",
    "Dataset Explorer",
    "Live Detection",
    "Event History",
    "Reports",
    "Settings",
    "Video Intelligence",
    "Image Intelligence",
  ]) {
    await page.goto("/#" + encodeURIComponent(name));
    await expect(
      page.getByRole("heading", { name, exact: true }),
    ).toBeVisible();
    await page.setViewportSize({ width: 390, height: 844 });
    await page.waitForTimeout(300);
    if (name === "Dataset Explorer") {
      await page
        .getByRole("combobox", { name: "Dataset", exact: true })
        .selectOption("pyro", { timeout: 5000 });
      await expect(
        page.getByText(/pyro ·|Prepare a dataset manifest/),
      ).toBeVisible();
    }
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
      name,
    ).toBeLessThanOrEqual(390);
  }
  expect(errors).toEqual([]);
});
test("API unavailable and empty state", async ({ page }) => {
  await page.route("**/api/events", (r) => r.fulfill({ json: [] }));
  await page.route("**/api/models", (r) => r.fulfill({ json: [] }));
  await page.goto("/");
  await expect(page.getByText("No predictions yet")).toBeVisible();
  await expect(page.getByText(/No model installed/)).toBeVisible();
  await page.route("**/api/health", (r) => r.abort());
  await page.reload();
  await expect(page.getByText("Retry")).toBeVisible();
});
