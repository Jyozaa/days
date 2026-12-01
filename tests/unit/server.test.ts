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
