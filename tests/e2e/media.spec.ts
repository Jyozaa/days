import { test, expect } from "@playwright/test";
import path from "node:path";
const base = process.env.DAYS_TEST_URL || "http://localhost:3011";
async function login(page: import("@playwright/test").Page) {
  await page.goto("/admin");
  await page
    .getByLabel("Password", { exact: true })
    .fill(process.env.DAYS_TEST_PASSWORD!);
  await page.getByRole("button", { name: "Log in", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "Create event" }),
  ).toBeVisible();
}
test("media metadata editing, lazy event overlays, ordinary days and expiry", async ({
  page,
  request,
}) => {
  expect(
    (
      await request.post("/api/upload", {
        headers: { Origin: base },
        data: {
          type: "blob.generate-client-token",
          payload: { pathname: "days/test.png", clientPayload: "{}" },
        },
      })
    ).status(),
  ).toBe(401);
  expect(
    (
      await request.post("/api/admin", {
        headers: { Origin: base },
        data: {
          action: "complete-upload",
          storageId: "arbitrary",
          url: "https://evil.example",
        },
      })
    ).status(),
  ).toBe(401);
  await login(page);
  const invalid = await page.request.post("/api/admin", {
    headers: { Origin: base },
    data: {
      action: "save",
      event: { date: "2085-01-01", title: "Beyond horizon" },
    },
  });
  expect(invalid.status()).toBe(400);
  expect((await invalid.json()).error).toContain("before");
  await page.getByLabel("Drop files here or select files").setInputFiles({
    name: "unsafe.svg",
    mimeType: "image/svg+xml",
    buffer: Buffer.from("<svg/>"),
  });
  await expect(
    page.getByRole("status").filter({ hasText: "Unsupported media type" }),
  ).toBeVisible();
  const before = await (await page.request.get("/api/admin")).json();
  const initial = before.find(
    (e: { title: string }) => e.title === "A beginning (demonstration)",
  );
  const sources = [
    {
      type: "image",
      url: "https://media.example.test/demo.png",
      storageId: null,
      alt: "A monochrome demonstration image",
    },
    {
      type: "video",
      url: "https://media.example.test/demo.webm",
      storageId: null,
      alt: "A demonstration video",
    },
  ];
  let requested = 0;
  await page.route("https://media.example.test/**", async (route) => {
    requested++;
    const image = route.request().url().endsWith(".png");
    await route.fulfill({
      contentType: image ? "image/png" : "video/webm",
      path: path.resolve(
        "tests/fixtures/" + (image ? "demo.png" : "demo.webm"),
      ),
    });
  });
  try {
    await page
      .locator(".event-list > li")
      .filter({ hasText: initial.title })
      .getByRole("button", { name: "Edit", exact: true })
      .click();
    await page.getByLabel("External media URL (HTTPS)").fill(sources[0].url);
    await page.getByRole("button", { name: "Attach URL", exact: true }).click();
    await page.getByLabel("Media type", { exact: true }).selectOption("video");
    await page.getByLabel("External media URL (HTTPS)").fill(sources[1].url);
    await page.getByRole("button", { name: "Attach URL", exact: true }).click();
    await page.getByRole("button", { name: "Move attachment 2 up" }).click();
    await page.getByRole("button", { name: "Save event", exact: true }).click();
    await expect(page.getByText("Event saved.")).toBeVisible();
    let events = await (await page.request.get("/api/admin")).json();
    expect(
      events
        .find((e: { id: number }) => e.id === initial.id)
        .media.map((m: { type: string }) => m.type),
    ).toEqual(["video", "image"]);
    await page
      .locator(".event-list > li")
      .filter({ hasText: initial.title })
      .getByRole("button", { name: "Edit", exact: true })
      .click();
    page.once("dialog", (d) => d.accept());
    await page
      .getByRole("button", { name: "Remove", exact: true })
      .first()
      .click();
    await expect(page.locator(".media-previews > li")).toHaveCount(1);
    await page.getByRole("button", { name: "Save event", exact: true }).click();
    await expect(page.getByText("Event saved.")).toBeVisible();
    await page.request.post("/api/admin", {
      headers: { Origin: base },
      data: {
        action: "save",
        id: initial.id,
        event: { ...initial, media: sources },
      },
    });
    await page.request.post("/api/admin", {
      headers: { Origin: base },
      data: {
        action: "save",
        event: {
          date: initial.date,
          title: "Another moment (demonstration)",
          media: [],
        },
      },
    });
    await page.reload();
    await expect(
      page.getByRole("heading", { name: "Create event" }),
    ).toBeVisible();
    await page
      .locator(".event-list > li")
      .filter({ hasText: initial.title })
      .getByRole("button", { name: "Edit", exact: true })
      .click();
    await expect(page.locator(".media-previews > li")).toHaveCount(2);
    await page.screenshot({ path: "screenshots/admin.png", fullPage: true });
    await page.setViewportSize({ width: 390, height: 844 });
    await page.screenshot({
      path: "screenshots/admin-mobile.png",
      fullPage: true,
    });
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
    await page.setViewportSize({ width: 1280, height: 800 });
    events = await (await page.request.get("/api/admin")).json();
    const imported = await page.request.post("/api/admin", {
      headers: { Origin: base },
      data: { action: "import", events },
    });
    expect((await imported.json()).added).toBe(0);
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto("/");
    await expect(page.locator("canvas").first()).toBeVisible();
    requested = 0;
    await page
      .locator("canvas")
      .first()
      .hover({ position: { x: 5, y: 5 } });
    await expect(page.getByRole("tooltip")).toContainText(initial.title);
    expect(requested).toBe(0);
    expect(await page.locator("img,video").count()).toBe(0);
    await page
      .locator("canvas")
      .first()
      .hover({ position: { x: 23.3, y: 5 } });
    await expect(page.getByRole("tooltip")).toContainText("2 January 1999");
    await expect(page.locator("canvas").first()).toHaveCSS("cursor", "default");
    await page
      .locator("canvas")
      .first()
      .click({ position: { x: 23.3, y: 5 } });
    await expect(page.getByRole("dialog")).not.toBeVisible();
    await page
      .locator("canvas")
      .first()
      .hover({ position: { x: 5, y: 5 } });
    await expect(page.locator("canvas").first()).toHaveCSS("cursor", "pointer");
    await page
      .locator("canvas")
      .first()
      .click({ position: { x: 5, y: 5 } });
    await expect(page.getByRole("dialog")).toContainText("Another moment");
    await expect(page.getByRole("dialog").locator("img")).toBeVisible();
    await expect(page.getByRole("dialog").locator("video")).toHaveAttribute(
      "preload",
      "none",
    );
    await expect(page.getByRole("dialog").locator("video")).not.toHaveAttribute(
      "autoplay",
    );
    // Explicit playback verifies the fixture codec; the component itself never autoplays.
    await page
      .getByRole("dialog")
      .locator("video")
      .evaluate(async (element) => {
        const video = element as HTMLVideoElement;
        await video.play();
        video.pause();
      });
    await page.mouse.move(0, 0);
    await page.screenshot({ path: "screenshots/event-details.png" });
    await page.setViewportSize({ width: 390, height: 844 });
    await expect(page.getByRole("dialog")).toBeVisible();
    await expect
      .poll(() =>
        page.evaluate(() =>
          Math.abs(
            document.querySelector("canvas")!.getBoundingClientRect().width -
              document.querySelector(".timeline")!.getBoundingClientRect()
                .width,
          ),
        ),
      )
      .toBeLessThan(1);
    await page.screenshot({ path: "screenshots/event-details-mobile.png" });
    expect(
      await page
        .getByRole("dialog")
        .evaluate((e) => e.scrollWidth <= e.clientWidth),
    ).toBe(true);
    await page.keyboard.press("Escape");
    await expect(page.locator("img,video")).toHaveCount(0);
    await page.goto("/admin");
    await expect(
      page.getByRole("heading", { name: "Create event" }),
    ).toBeVisible();
    await page.context().addCookies([
      {
        name: "days_session",
        value: "expired.invalid",
        url: base,
        httpOnly: true,
        sameSite: "Strict",
      },
    ]);
    await page.evaluate(() => window.dispatchEvent(new Event("focus")));
    await expect(page.getByLabel("Password", { exact: true })).toBeVisible();
  } finally {
    if (await page.getByLabel("Password", { exact: true }).count())
      await login(page);
    await page.request.post("/api/admin", {
      headers: { Origin: base },
      data: { action: "save", id: initial.id, event: initial },
    });
    const events = await (await page.request.get("/api/admin")).json();
    for (const e of events.filter(
      (e: { title: string }) => e.title === "Another moment (demonstration)",
    ))
      await page.request.post("/api/admin", {
        headers: { Origin: base },
        data: { action: "delete", id: e.id },
      });
  }
});

test("today event draws a black square with an orange outline", async ({
  page,
}) => {
  await login(page);
  const today = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Europe/London",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
  await page.request.post("/api/admin", {
    headers: { Origin: base },
    data: {
      action: "save",
      event: { date: today, title: "Today (demonstration)" },
    },
  });
  try {
    await page.goto("/");
    await page.getByRole("button", { name: "Scroll to today" }).click();
    await page.waitForTimeout(1000);
    const pixels = await page.evaluate(
      ({ today }) => {
        const start = Date.parse("1999-01-01T00:00:00Z"),
          index = (Date.parse(today + "T00:00:00Z") - start) / 86400000;
        const width = document
            .querySelector(".timeline")!
            .getBoundingClientRect().width,
          columns = Math.floor((width + 8) / 18),
          pitch = (width + 8) / columns,
          row = Math.floor(index / columns),
          chunk = Math.floor(row / 36),
          x = (index % columns) * pitch,
          y = (row % 36) * 18;
        const c = document.querySelectorAll("canvas")[chunk],
          dpr = c.width / width,
          ctx = c.getContext("2d")!;
        return {
          center: [
            ...ctx.getImageData(
              Math.floor((x + 5) * dpr),
              Math.floor((y + 5) * dpr),
              1,
              1,
            ).data,
          ].slice(0, 3),
          outline: [
            ...ctx.getImageData(
              Math.floor((x + 5) * dpr),
              Math.floor(y * dpr),
              1,
              1,
            ).data,
          ].slice(0, 3),
        };
      },
      { today },
    );
    expect(pixels.center).toEqual([38, 38, 38]);
    expect(pixels.outline).toEqual([251, 146, 60]);
  } finally {
    const events = await (await page.request.get("/api/admin")).json();
    for (const e of events.filter(
      (e: { title: string }) => e.title === "Today (demonstration)",
    ))
      await page.request.post("/api/admin", {
        headers: { Origin: base },
        data: { action: "delete", id: e.id },
      });
  }
});
