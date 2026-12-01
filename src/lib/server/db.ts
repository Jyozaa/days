import "server-only";
import { createClient } from "@libsql/client";
import type { TimelineEvent, EventInput } from "../events";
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
  const result = await db().execute(
    "SELECT id,date,title,description,url FROM events ORDER BY date,id",
  );
  return result.rows.map((r) => ({
    id: Number(r.id),
    date: String(r.date),
    title: String(r.title),
    description: r.description == null ? null : String(r.description),
    url: r.url == null ? null : String(r.url),
  }));
}
export async function saveEvent(e: EventInput, id?: number) {
  const args = [e.date, e.title, e.description, e.url];
  if (id)
    return db().execute({
      sql: "UPDATE events SET date=?,title=?,description=?,url=?,updated_at=CURRENT_TIMESTAMP WHERE id=?",
      args: [...args, id],
    });
  return db().execute({
    sql: "INSERT INTO events(date,title,description,url) VALUES(?,?,?,?)",
    args,
  });
}
export async function importEvents(events: EventInput[]) {
  // A write transaction serialises duplicate detection across deployments.
  const tx = await db().transaction("write");
  let added = 0;
  try {
    for (const e of events) {
      const r = await tx.execute({
        sql: "INSERT INTO events(date,title,description,url) SELECT ?,?,?,? WHERE NOT EXISTS (SELECT 1 FROM events WHERE date=? AND title=? AND description IS ? AND url IS ?)",
        args: [
          e.date,
          e.title,
          e.description,
          e.url,
          e.date,
          e.title,
          e.description,
          e.url,
        ],
      });
      added += r.rowsAffected;
    }
    await tx.commit();
    return added;
  } finally {
    tx.close();
  }
}
