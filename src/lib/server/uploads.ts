import "server-only";
import { db } from "./db";
import { storage } from "./storage";
import { uploadSpec, matchesSignature } from "../media";
import { blobURL, managedPath } from "./blob-path";
export { blobURL } from "./blob-path";
export async function reserveUpload(path: string, payload: string | null) {
  let v;
  try {
    v = JSON.parse(payload || "");
  } catch {
    throw new Error("Invalid upload metadata.");
  }
  const spec = uploadSpec(v.mime, v.size);
  if (!new RegExp(`^days/[a-f0-9-]{36}\\.${spec.extension}$`).test(path))
    throw new Error("Invalid upload path.");
  blobURL(path);
  await db().execute({
    sql: "INSERT INTO blob_uploads(storage_id,media_type,mime,size,created_at,url) VALUES(?,?,?,?,?,?)",
    args: [path, spec.type, spec.mime, spec.size, Date.now(), blobURL(path)],
  });
  return spec;
}
export async function completeUpload(path: unknown, url: unknown) {
  if (typeof path !== "string" || typeof url !== "string")
    throw new Error("Invalid media upload.");
  const result = await db().execute({
    sql: "SELECT * FROM blob_uploads WHERE storage_id=?",
    args: [path],
  });
  const row = result.rows[0];
  if (!row || row.state === "deleting" || url !== blobURL(path))
    throw new Error("Invalid media upload.");
  const file = await storage.inspect(url);
  if (
    file.pathname !== path ||
    file.contentType !== row.mime ||
    file.size !== Number(row.size) ||
    !matchesSignature(String(row.mime), file.bytes)
  )
    throw new Error(
      "Uploaded media content does not match its declared type or size.",
    );
  const r = await db().execute({
    sql: "UPDATE blob_uploads SET state='ready',url=? WHERE storage_id=? AND state IN ('pending','ready')",
    args: [url, path],
  });
  if (!r.rowsAffected)
    throw new Error("Media upload has expired. Re-upload the file.");
  return {
    type: row.media_type as "image" | "video",
    url,
    storageId: path,
    alt: "",
  };
}
export async function cleanupUploads(now = Date.now()) {
  const rows = await db().execute({
    sql: "SELECT storage_id FROM blob_uploads WHERE created_at<? AND NOT EXISTS(SELECT 1 FROM event_media WHERE storage_id=blob_uploads.storage_id OR url=blob_uploads.url) LIMIT 50",
    args: [now - 24 * 3600_000],
  });
  let removed = 0,
    failed = 0;
  for (const row of rows.rows) {
    const path = String(row.storage_id);
    const tx = await db().transaction("write");
    let claimed = false;
    try {
      const refs = await tx.execute(
        "SELECT url FROM event_media WHERE storage_id IS NULL",
      );
      if (refs.rows.some((r) => managedPath(String(r.url)) === path)) {
        await tx.commit();
        continue;
      }
      const r = await tx.execute({
        sql: "UPDATE blob_uploads SET state='deleting' WHERE storage_id=? AND NOT EXISTS(SELECT 1 FROM event_media WHERE storage_id=? OR url=?)",
        args: [path, path, blobURL(path)],
      });
      claimed = r.rowsAffected > 0;
      await tx.commit();
    } finally {
      tx.close();
    }
    if (!claimed) continue;
    try {
      blobURL(path);
      if (!/^days\/[a-f0-9-]{36}\.(jpg|png|webp|gif|mp4|webm)$/.test(path))
        throw new Error("Invalid managed path.");
      await storage.remove(path);
      await db().execute({
        sql: "DELETE FROM blob_uploads WHERE storage_id=? AND state='deleting'",
        args: [path],
      });
      removed++;
    } catch {
      failed++;
    }
  }
  return { removed, failed };
}
