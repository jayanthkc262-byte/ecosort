const { test, expect } = require("@playwright/test");
const path = require("node:path");
test("Guest batch, correction, reports, guide and mobile layout", async ({
  page,
}) => {
  const btn = (name) => page.getByRole("button", { name, exact: true });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  await btn("Continue as guest").click();
  await expect(page.getByText("Recognition result")).toBeVisible();
  await btn("Batch").click();
  await page
    .locator("input[type=file]")
    .setInputFiles(
      ["paper", "trash"].map((x) =>
        path.join(__dirname, "..", "samples", x + ".jpg"),
      ),
    );
  await expect(page.getByText("2 scanned")).toBeVisible();
  await btn("Correct").click();
  await page.getByLabel("Which label is correct?").selectOption("trash");
  await btn("Save review").click();
  await btn("Recycling assistant").click();
  await btn("How do I dispose of this item?").click();
  await btn("Why this prediction?").click();
  await expect(page.getByText(/strongest visual match/)).toBeVisible();
  await btn("Close").click();
  await btn("History").click();
  for (let name of ["CSV", "PDF report"]) {
    await btn("Export").click();
    const file = page.waitForEvent("download");
    await btn(name).click();
    expect(await (await file).failure()).toBeNull();
  }
  await btn("Clear all").click();
  await btn("Delete").click();
  await expect(page.getByText("No matching scans")).toBeVisible();
});
test("camera stream capture with consent", async ({ page }) => {
  await page.addInitScript({ path: path.join(__dirname, "camera-fixture.js") });
  await page.goto("/");
  await page.getByText("Continue as guest").click();
  await page.getByText("Live camera").click();
  await page.getByLabel("Auto scan").uncheck();
  await page.getByLabel("Save camera results to history").check();
  await page.getByText("Capture", { exact: true }).click();
  await page.getByText("Retake", { exact: true }).click();
  await page.getByText("Capture", { exact: true }).click();
  await page
    .getByRole("button", { name: /^(Scan all [0-9]+|Use photo)$/ })
    .click();
  await expect(page.getByText("Recent scans")).toBeVisible();
  await page.getByText("Stop", { exact: true }).click();
});

test("scene detection, manual selection and sample privacy", async ({
  page,
}) => {
  const btn = (name) => page.getByRole("button", { name, exact: true });
  await page.goto("/");
  await btn("Continue as guest").click();
  await btn("Scene").click();
  await btn("Try sample scene").click();
  await expect(page.locator(".objectList button")).toHaveCount(5, {
    timeout: 25000,
  });
  await btn("Select area").click();
  await page.locator(".drawArea").scrollIntoViewIfNeeded();
  const r = await page.locator(".drawArea").boundingBox();
  await page.mouse.move(r.x + r.width * 0.12, r.y + r.height * 0.09);
  await page.mouse.down();
  await page.mouse.move(r.x + r.width * 0.28, r.y + r.height * 0.92);
  await page.mouse.up();
  await btn("Scan area").click();
  await expect(page.locator(".userBox")).toHaveCount(1);
  await expect(page.locator(".objectList button")).toHaveCount(5);
  await btn("History").click();
  await expect(page.getByText("No matching scans")).toBeVisible();
});
