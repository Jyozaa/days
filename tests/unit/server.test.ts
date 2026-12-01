// @vitest-environment node
import { beforeAll, afterAll, describe, it, expect, vi } from "vitest";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { scryptSync } from "node:crypto";
vi.mock("server-only", () => ({}));
const directory = mkdtempSync(join(tmpdir(), "days-test-"));
process.env.TURSO_DATABASE_URL = `file:${directory}/test.db`;
process.env.SESSION_SECRET = "a".repeat(64);
const salt = "b".repeat(32);
process.env.ADMIN_PASSWORD_HASH = `scrypt:${salt}:${scryptSync("a secure test password", salt, 64).toString("hex")}`;
const { db, listEvents, saveEvent, importEvents } =
  await import("@/lib/server/db");
const {
  newSession,
  validSession,
  verifyPassword,
  consumeLoginAttempt,
  sameOrigin,
} = await import("@/lib/server/security");
beforeAll(async () => {
  await db().executeMultiple(readFileSync("scripts/schema.sql", "utf8"));
});
afterAll(() => {
  db().close();
  rmSync(directory, { recursive: true, force: true });
});
describe("persistent events", () => {
  it("creates, edits, imports idempotently, exports and deletes", async () => {
    const e = {
      date: "2000-01-01",
      title: "Demo",
      description: null,
      url: null,
    };
    await saveEvent(e);
    let rows = await listEvents();
    expect(rows).toHaveLength(1);
    await saveEvent({ ...e, title: "Edited" }, rows[0].id);
    expect((await listEvents())[0].title).toBe("Edited");
    expect(await importEvents([e, e])).toBe(1);
    expect(await importEvents([e])).toBe(0);
    rows = await listEvents();
    expect(JSON.parse(JSON.stringify(rows))).toHaveLength(2);
    await db().execute({
      sql: "DELETE FROM events WHERE id=?",
      args: [rows[0].id],
    });
    expect(await listEvents()).toHaveLength(1);
  });
});
describe("admin security", () => {
  it("checks password hashes", () => {
    expect(verifyPassword("a secure test password")).toBe(true);
    expect(verifyPassword("wrong")).toBe(false);
  });
  it("rejects missing, tampered and expired sessions", () => {
    const token = newSession(100);
    expect(validSession(token, 101)).toBe(true);
    expect(validSession(token, 100 + 8 * 3600_000)).toBe(false);
    expect(validSession(token + "a", 101)).toBe(false);
    expect(validSession(undefined)).toBe(false);
  });
  it("requires same-origin mutation requests", () => {
    expect(
      sameOrigin(
        new Request("https://example.com/api/admin", {
          headers: { origin: "https://evil.com" },
        }),
      ),
    ).toBe(false);
    expect(
      sameOrigin(
        new Request("https://example.com/api/admin", {
          headers: { origin: "https://example.com" },
        }),
      ),
    ).toBe(true);
  });
  it("persists and expires rate limits", async () => {
    for (let i = 0; i < 10; i++)
      expect(await consumeLoginAttempt(100)).toBe(true);
    expect(await consumeLoginAttempt(101)).toBe(false);
    expect(await consumeLoginAttempt(900101)).toBe(true);
  });
});

describe("additive media migration and transaction safety", () => {
  it("preserves existing events when initialisation runs again", async () => {
    const before = await listEvents();
    await db().executeMultiple(readFileSync("scripts/schema.sql", "utf8"));
    expect(await listEvents()).toEqual(before);
  });
  it("persists order, edits and imports media without silently losing data", async () => {
    const media = [
      {
        type: "image" as const,
        url: "https://media.example.test/a.png",
        storageId: null,
        alt: "A",
      },
      {
        type: "video" as const,
        url: "https://media.example.test/b.mp4",
        storageId: null,
        alt: "B",
      },
    ];
    const e = {
      date: "1999-01-01",
      title: "Gallery",
      description: null,
      url: null,
      media,
    };
    const id = await saveEvent(e);
    expect((await listEvents()).find((e) => e.id === id)?.media).toEqual(media);
    await saveEvent({ ...e, media: [media[1], media[0]] }, id);
    expect((await listEvents()).find((e) => e.id === id)?.media?.[0].type).toBe(
      "video",
    );
    expect(await importEvents([{ ...e, media: [media[1], media[0]] }])).toBe(0);
    await expect(
      saveEvent(
        {
          ...e,
          title: "Should roll back",
          media: [{ ...media[0], storageId: "days/missing.png" }],
        },
        id,
      ),
    ).rejects.toThrow("not verified");
    expect((await listEvents()).find((e) => e.id === id)?.title).toBe(
      "Gallery",
    );
    await saveEvent({ ...e, media: [] }, id);
    expect((await listEvents()).find((e) => e.id === id)?.media).toEqual([]);
  });
  it("rolls back an entire import if any media reference is invalid", async () => {
    const count = (await listEvents()).length;
    await expect(
      importEvents([
        {
          date: "2002-01-01",
          title: "Import rollback",
          description: null,
          url: null,
        },
        {
          date: "2002-01-02",
          title: "Invalid media",
          description: null,
          url: null,
          media: [
            {
              type: "image",
              url: "https://media.example.test/missing.png",
              storageId: "days/missing.png",
              alt: "",
            },
          ],
        },
      ]),
    ).rejects.toThrow();
    expect((await listEvents()).length).toBe(count);
  });
  it("combines per-client and broad login limits", async () => {
    await db().execute("DELETE FROM login_attempts");
    for (let i = 0; i < 10; i++)
      expect(await consumeLoginAttempt(100, "one")).toBe(true);
    expect(await consumeLoginAttempt(100, "one")).toBe(false);
    expect(await consumeLoginAttempt(100, "two")).toBe(true);
    for (let i = 0; i < 89; i++)
      expect(await consumeLoginAttempt(100, "different" + i)).toBe(true);
    expect(await consumeLoginAttempt(100, "new-client")).toBe(false);
    expect(await consumeLoginAttempt(900101, "one")).toBe(true);
  });
  it("ignores spoofed forwarding headers outside Vercel", async () => {
    const { clientIdentity } = await import("@/lib/server/security");
    delete process.env.VERCEL;
    const req = new Request("http://localhost", {
      headers: {
        "x-forwarded-for": "1.2.3.4",
        "x-vercel-forwarded-for": "1.2.3.4",
      },
    });
    const id = clientIdentity(req);
    expect(id.cookie).toBeTruthy();
    expect(
      clientIdentity(new Request("http://localhost"), id.cookie!).key,
    ).toBe(id.key);
    process.env.VERCEL = "1";
    expect(clientIdentity(req).key).toBe(clientIdentity(req).key);
    delete process.env.VERCEL;
  });
});
