import { test, expect } from "@playwright/test";

test("keyboard navigation, preferences, archive and report controls", async ({
  page,
}) => {
  test.skip(
    process.env.MEDIA_TEST !== "1",
    "Requires local weights and reviewed sample events",
  );
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  const button = (name: string) =>
    page.getByRole("button", { name, exact: true });
  await page.goto("/");
  await expect(page.getByLabel("Viewing mode")).toBeVisible({ timeout: 30000 });
  for (const option of ["annotated", "overlay", "Original"]) {
    await page
      .getByLabel("Viewing mode")
      .selectOption(option, { timeout: 5000 });
  }
  for (const b of await page.locator(".film button").all()) {
    await b.click();
    await expect(b).toHaveAttribute("aria-pressed", "true");
  }
  await button("Toggle navigation").focus();
  await page.keyboard.press("Enter");
  await button("Open settings").click();
  for (const option of ["single", "mean", "votes"])
    await page.getByLabel("Verification").selectOption(option);
  for (const [name, value] of [
    ["M", "2"],
    ["N", "4"],
    ["HZ", "2"],
    ["Cooldown (s)", "5"],
    ["PERSISTENCE", "2"],
  ]) {
    await page.getByRole("spinbutton", { name, exact: true }).fill(value);
  }
  await page.reload();
  await expect(
    page.getByRole("spinbutton", { name: "PERSISTENCE" }),
  ).toHaveValue("2");
  await page.goto("/#Image%20Intelligence");
  await page.getByLabel("Approximate patch localization").check();
  await page.getByText("Optional source coordinates").click();
  await page.getByLabel("Latitude").fill("35");
  await page.getByLabel("Longitude").fill("-121");
  await page.goto("/#Reports");
  for (const name of ["Comparison CSV", "Export JSON", "resnet-dev"]) {
    const download = page.waitForEvent("download");
    await button(name).click();
    expect(await (await download).failure()).toBeNull();
  }
  if (await button("Next").count()) {
    await button("Next").click();
    await button("Previous").click();
  }
  await page.getByLabel("Review status").selectOption("dismissed");
  await button("Inspect").first().click();
  await expect(page.getByRole("dialog")).toBeVisible();
  for (const name of ["JSON", "CSV"]) {
    const download = page.waitForEvent("download");
    await button(name).click();
    expect(await (await download).failure()).toBeNull();
  }
  await button("Close").click();
  await expect(page.getByRole("dialog")).toBeHidden();
  await page.getByLabel("Search records").fill("unmatched-999");
  await expect(page.getByText("No matching analyses.")).toBeVisible();
  expect(errors).toEqual([]);
});
