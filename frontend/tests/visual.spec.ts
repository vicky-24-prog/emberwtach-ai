import { test, expect } from "@playwright/test";
const names = [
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
test("Forest Intelligence workspaces and viewport audit", async ({ page }) => {
  test.setTimeout(240000);
  const problems: string[] = [];
  page.on("pageerror", (e) => problems.push(e.message));
  page.on("console", (message) => {
    if (message.type() === "error") problems.push(message.text());
  });
  page.on("response", (r) => {
    if (r.status() >= 400) problems.push(r.url());
  });
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/");
  await expect(page.getByText("System online")).toBeAttached({
    timeout: 45000,
  });
  if (await page.getByText(/Model ready/).count())
    await expect(page.locator(".gauge strong")).toContainText("%", {
      timeout: 45000,
    });
  console.log(
    "Navigation milliseconds",
    await page.evaluate(
      () => performance.getEntriesByType("navigation")[0].duration,
    ),
  );
  for (const [i, name] of names.entries()) {
    if (i)
      await page
        .getByRole("navigation")
        .getByRole("button", { name, exact: true })
        .click();
    await expect(
      page.getByRole("heading", { name, exact: true }),
    ).toBeVisible();
    await page.evaluate(() => document.fonts.ready);
    if (i === 4) await expect(page.locator("canvas")).toBeVisible();
    if (i === 6)
      await expect(page.getByText("Classifier comparison")).toBeVisible();
    await page.waitForTimeout(750);
    const sizes =
      i === 0
        ? [
            [1440, 900],
            [1920, 1080],
            [1280, 720],
            [820, 1180],
            [390, 844],
          ]
        : [
            [1440, 900],
            [390, 844],
          ];
    for (const [width, height] of sizes) {
      await page.setViewportSize({ width, height });
      await page.waitForTimeout(330);
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth - innerWidth,
      );
      if (overflow > 1)
        problems.push(name + " overflow " + width + " " + overflow);
      if (width === 1440 || i === 0)
        await page.screenshot({
          path: "../docs/screens/after/" + name + "-" + width + ".png",
          fullPage: true,
        });
    }
    await page.setViewportSize({ width: 1440, height: 900 });
  }
  expect(problems).toEqual([]);
});
