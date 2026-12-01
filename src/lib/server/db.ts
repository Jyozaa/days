import { managedPath } from "./blob-path";
import "server-only";
import { createClient, type Transaction } from "@libsql/client";
import type { TimelineEvent, EventInput } from "../events";
import type { EventMedia } from "../media";
let client: ReturnType<typeof createClient>;
export function db() {
  if (!process.env.TURSO_DATABASE_URL)
    throw new Error("Database is not configured.");
  return (client ??= createClient({
    url: process.env.TURSO_DATABASE_URL,
    authToken: process.env.TURSO_AUTH_TOKEN,
  }));
}
export async function listEvents(): Promise<TimelineEvent[]> {
  const tx = await db().transaction("read");
  try {
    const [events, media] = await Promise.all([
      tx.execute(
        "SELECT id,date,title,description,url FROM events ORDER BY date,id",
      ),
      tx.execute(
        "SELECT event_id,media_type,url,storage_id,alt FROM event_media ORDER BY event_id,display_order,id",
      ),
    ]);
    await tx.commit();
    return events.rows.map((r) => ({
      id: Number(r.id),
      date: String(r.date),
      title: String(r.title),
      description: r.description == null ? null : String(r.description),
      url: r.url == null ? null : String(r.url),
      media: media.rows
        .filter((m) => m.event_id === r.id)
        .map((m) => ({
          type: m.media_type as EventMedia["type"],
          url: String(m.url),
          storageId: m.storage_id == null ? null : String(m.storage_id),
          alt: String(m.alt),
        })),
    }));
  } finally {
    tx.close();
  }
}
async function writeMedia(tx: Transaction, id: number, media: EventMedia[]) {
  for (const m of media) {
    const deleting = await tx.execute({
      sql: "SELECT 1 FROM blob_uploads WHERE (url=? OR storage_id=?) AND state='deleting'",
      args: [m.url, managedPath(m.url)],
    });
    if (deleting.rows.length)
      throw new Error("Media is being deleted. Re-upload it before saving.");
    if (m.storageId) {
      const r = await tx.execute({
        sql: "SELECT url,media_type FROM blob_uploads WHERE storage_id=? AND state='ready'",
        args: [m.storageId],
      });
      if (r.rows[0]?.url !== m.url || r.rows[0]?.media_type !== m.type)
        throw new Error(
          "Media upload is unavailable or not verified. Re-upload the file before saving.",
        );
    }
  }
  await tx.execute({
    sql: "DELETE FROM event_media WHERE event_id=?",
    args: [id],
  });
  for (const [order, m] of media.entries())
    await tx.execute({
      sql: "INSERT INTO event_media(event_id,media_type,url,storage_id,alt,display_order) VALUES(?,?,?,?,?,?)",
      args: [id, m.type, m.url, m.storageId, m.alt, order],
    });
}
async function writeEvent(tx: Transaction, e: EventInput, id?: number) {
  if (id) {
    const r = await tx.execute({
      sql: "UPDATE events SET date=?,title=?,description=?,url=?,updated_at=CURRENT_TIMESTAMP WHERE id=?",
      args: [e.date, e.title, e.description, e.url, id],
    });
    if (!r.rowsAffected)
      throw new Error("Event no longer exists. Reload before saving.");
  } else {
    const r = await tx.execute({
      sql: "INSERT INTO events(date,title,description,url) VALUES(?,?,?,?)",
      args: [e.date, e.title, e.description, e.url],
    });
    id = Number(r.lastInsertRowid);
  }
  await writeMedia(tx, id, e.media ?? []);
  return id;
}
export async function saveEvent(e: EventInput, id?: number) {
  const tx = await db().transaction("write");
  try {
    const result = await writeEvent(tx, e, id);
    await tx.commit();
    return result;
  } finally {
    tx.close();
  }
}
export async function deleteEvent(id: number) {
  const tx = await db().transaction("write");
  try {
    await tx.execute({
      sql: "DELETE FROM event_media WHERE event_id=?",
      args: [id],
    });
    await tx.execute({ sql: "DELETE FROM events WHERE id=?", args: [id] });
    await tx.commit();
  } finally {
    tx.close();
  }
}
export async function importEvents(events: EventInput[]) {
  const tx = await db().transaction("write");
  let added = 0;
  try {
    for (const e of events) {
      const rows = await tx.execute({
        sql: "SELECT id FROM events WHERE date=? AND title=? AND description IS ? AND url IS ?",
        args: [e.date, e.title, e.description, e.url],
      });
      let identical = false;
      for (const row of rows.rows) {
        const media = await tx.execute({
          sql: "SELECT media_type,url,storage_id,alt FROM event_media WHERE event_id=? ORDER BY display_order,id",
          args: [row.id],
        });
        const existing = media.rows.map((m) => ({
          type: m.media_type,
          url: m.url,
          storageId: m.storage_id,
          alt: m.alt,
        }));
        if (
          JSON.stringify(existing) ===
          JSON.stringify(
            (e.media ?? []).map((m) => ({
              type: m.type,
              url: m.url,
              storageId: m.storageId,
              alt: m.alt,
            })),
          )
        )
          identical = true;
      }
      if (!identical) {
        await writeEvent(tx, e);
        added++;
      }
    }
    await tx.commit();
    return added;
  } finally {
    tx.close();
  }
}
