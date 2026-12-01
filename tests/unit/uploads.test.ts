// @vitest-environment node
import { beforeAll, afterAll, describe, it, expect, vi } from "vitest";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
vi.mock("server-only", () => ({}));
vi.mock("@/lib/server/storage", () => ({
  storage: { inspect: vi.fn(), remove: vi.fn() },
}));
const directory = mkdtempSync(join(tmpdir(), "days-upload-"));
process.env.TURSO_DATABASE_URL = `file:${directory}/test.db`;
process.env.BLOB_STORE_HOSTNAME = "test.public.blob.vercel-storage.com";
const { db, saveEvent, deleteEvent, listEvents } =
  await import("@/lib/server/db");
const { storage } = await import("@/lib/server/storage");
const { reserveUpload, completeUpload, cleanupUploads, blobURL } =
  await import("@/lib/server/uploads");
beforeAll(async () =>
  db().executeMultiple(readFileSync("scripts/schema.sql", "utf8")),
);
afterAll(() => {
  db().close();
  rmSync(directory, { recursive: true, force: true });
});
const path = "days/aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa.png",
  other = "days/bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb.png";
describe("isolated Blob storage adapter (no live uploads)", () => {
  it("rejects unsafe paths and types before issuing upload constraints", async () => {
    await expect(
      reserveUpload("../bad", JSON.stringify({ mime: "image/png", size: 8 })),
    ).rejects.toThrow();
    await expect(
      reserveUpload(path, JSON.stringify({ mime: "text/html", size: 8 })),
    ).rejects.toThrow();
  });
  it("verifies registered upload type, size, path and content", async () => {
    await reserveUpload(path, JSON.stringify({ mime: "image/png", size: 8 }));
    await expect(
      completeUpload(path, "https://evil.example/a.png"),
    ).rejects.toThrow();
    vi.mocked(storage.inspect).mockResolvedValue({
      pathname: path,
      contentType: "image/png",
      size: 8,
      bytes: new TextEncoder().encode("<html>"),
    });
    await expect(completeUpload(path, blobURL(path))).rejects.toThrow(
      "does not match",
    );
    vi.mocked(storage.inspect).mockResolvedValue({
      pathname: path,
      contentType: "image/png",
      size: 8,
      bytes: new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]),
    });
    const media = await completeUpload(path, blobURL(path));
    await saveEvent({
      date: "2000-01-01",
      title: "Attached",
      description: null,
      url: null,
      media: [media],
    });
    expect((await listEvents())[0].media?.[0].storageId).toBe(path);
  });
  it("never deletes referenced or external media and retries storage failures", async () => {
    const now = Date.now() + 25 * 3600_000;
    expect((await cleanupUploads(now)).removed).toBe(0);
    expect(storage.remove).not.toHaveBeenCalled();
    await reserveUpload(other, JSON.stringify({ mime: "image/png", size: 8 }));
    vi.mocked(storage.remove).mockRejectedValueOnce(new Error("storage down"));
    expect((await cleanupUploads(now)).failed).toBe(1);
    expect(
      (
        await db().execute({
          sql: "SELECT state FROM blob_uploads WHERE storage_id=?",
          args: [other],
        })
      ).rows[0].state,
    ).toBe("deleting");
    await expect(
      saveEvent({
        date: "2002-01-01",
        title: "Deleting alias",
        description: null,
        url: null,
        media: [
          {
            type: "image",
            url: blobURL(other) + "?download=1",
            storageId: null,
            alt: "",
          },
        ],
      }),
    ).rejects.toThrow("being deleted");
    vi.mocked(storage.remove).mockResolvedValue();
    expect((await cleanupUploads(now)).removed).toBe(1);
    const e = (await listEvents())[0];
    const alias = await saveEvent({
      date: "2001-01-01",
      title: "External link to managed file",
      description: null,
      url: null,
      media: [
        {
          type: "image",
          url: blobURL(path) + "?download=1",
          storageId: null,
          alt: "",
        },
      ],
    });
    await deleteEvent(e.id);
    expect((await cleanupUploads(now)).removed).toBe(0);
    await deleteEvent(alias);
    expect((await cleanupUploads(now)).removed).toBe(1);
    expect(storage.remove).toHaveBeenLastCalledWith(path);
  });
});
