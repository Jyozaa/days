import { test, expect } from "@playwright/test";
test("protected mutations, persistent CRUD, import/export and public refresh", async ({
  page,
  request,
}) => {
  const base = process.env.DAYS_TEST_URL || "http://localhost:3011";
  expect((await request.get("/api/admin")).status()).toBe(401);
  expect(
    (
      await request.post("/api/admin", {
        headers: { Origin: base },
        data: { action: "delete", id: 1 },
      })
    ).status(),
  ).toBe(401);
  expect(
    (
      await request.post("/api/admin", {
        headers: { Origin: "https://evil.example" },
        data: { action: "save" },
      })
    ).status(),
  ).toBe(403);
  await page.goto("/admin");
  await page
    .getByLabel("Password", { exact: true })
    .fill(process.env.DAYS_TEST_PASSWORD!);
  await page.getByRole("button", { name: "Log in", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "Create event" }),
  ).toBeVisible();
  const title = `Browser test ${Date.now()}`;
  await page.getByLabel("Date", { exact: true }).fill("2001-02-03");
  await page.getByLabel("Title", { exact: true }).fill(title);
  await page.getByRole("button", { name: "Save event" }).click();
  await expect(page.getByText("Event saved.")).toBeVisible();
  const row = page.locator("li").filter({ hasText: title });
  await row.getByRole("button", { name: "Edit", exact: true }).click();
  await page
    .getByLabel("Description", { exact: true })
    .fill("Persisted through SQLite");
  await page.getByRole("button", { name: "Save event" }).click();
  await expect(row.getByText("Persisted through SQLite")).toBeVisible();
  await page.reload();
  await expect(row).toBeVisible();
  const exportResponse = await page.request.get("/api/admin");
  const events = await exportResponse.json();
  expect(events.some((e: { title: string }) => e.title === title)).toBe(true);
  const imported = await page.request.post("/api/admin", {
    headers: { Origin: base },
    data: { action: "import", events: events },
  });
  expect((await imported.json()).added).toBe(0);
  await page.goto("/");
  await expect(page.locator("canvas").first()).toBeVisible();
  const props = await page.content();
  expect(props).toContain(title);
  await page.getByRole("button", { name: "Scroll to today" }).click();
  await page.waitForTimeout(1200);
  expect(await page.evaluate(() => scrollY)).toBeGreaterThan(0);
  await page.goto("/admin");
  const again = page.locator("li").filter({ hasText: title });
  page.once("dialog", (d) => d.accept());
  await again.getByRole("button", { name: "Delete", exact: true }).click();
  await expect(again).toHaveCount(0);
  await page.getByRole("button", { name: "Log out", exact: true }).click();
  await expect(page.getByLabel("Password", { exact: true })).toBeVisible();
  expect((await page.request.get("/api/admin")).status()).toBe(401);
});

test("canvas interaction, responsive mapping, daily update and screenshots", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto("/");
  await page.evaluate(() => document.fonts.ready);
  await page
    .locator("canvas")
    .first()
    .hover({ position: { x: 5, y: 5 } });
  await expect(page.getByRole("tooltip")).toContainText(
    "A beginning (demonstration)",
  );
  await page.mouse.move(0, 0);
  await page.screenshot({ path: "screenshots/desktop.png" });
  await page
    .locator("canvas")
    .first()
    .click({ position: { x: 1, y: 1 } });
  await expect(page.getByRole("dialog")).toContainText(
    "A beginning (demonstration)",
  );
  await page.keyboard.press("Escape");
  await page.setViewportSize({ width: 390, height: 844 });
  await page.waitForTimeout(200);
  await page.evaluate(() => (document.activeElement as HTMLElement)?.blur());
  await page.screenshot({ path: "screenshots/mobile.png" });
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  await page.locator(".timeline").focus();
  await page.keyboard.press("ArrowRight");
  await page.keyboard.press("Enter");
  await expect(page.getByRole("dialog")).not.toBeVisible();
  await page.keyboard.press("Home");
  await page.keyboard.press("Enter");
  await expect(page.getByRole("dialog")).toContainText("A beginning (demonstration)");
  await page.keyboard.press("Escape");
  await page.clock.install({ time: new Date("2026-06-01T22:59:59Z") });
  await page.reload();
  await expect(page.locator("canvas").first()).toBeVisible();
  await page.clock.fastForward(65000);
  await page.getByRole("button", { name: "Scroll to today" }).click();
  await expect(page.locator(".sr-only")).toContainText("2 June 2026");
  await page.clock.resume();
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto("/admin");
  await page
    .getByLabel("Password", { exact: true })
    .fill(process.env.DAYS_TEST_PASSWORD!);
  await page.getByRole("button", { name: "Log in", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "Create event" }),
  ).toBeVisible();
  await page.screenshot({ path: "screenshots/admin.png", fullPage: true });
});

test("touch selects a square event after mobile resize", async ({
  browser,
}) => {
  const context = await browser.newContext({
    hasTouch: true,
    viewport: { width: 390, height: 844 },
    baseURL: process.env.DAYS_TEST_URL || "http://localhost:3011",
  });
  const page = await context.newPage();
  await page.goto("/");
  await page
    .locator("canvas")
    .first()
    .tap({ position: { x: 1, y: 1 } });
  await expect(page.getByRole("dialog")).toContainText(
    "A beginning (demonstration)",
  );
  await context.close();
});
