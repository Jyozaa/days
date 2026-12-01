import { createClient } from "@libsql/client";
import { readFile } from "node:fs/promises";
const db = createClient({
  url: process.env.TURSO_DATABASE_URL,
  authToken: process.env.TURSO_AUTH_TOKEN,
});
try {
  if (process.argv[2] === "init")
    await db.executeMultiple(
      await readFile(new URL("./schema.sql", import.meta.url), "utf8"),
    );
  else if (process.argv[2] === "seed") {
    const events = JSON.parse(await readFile("private/events.json", "utf8"));
    // Reuse the exact production validators without a second schema.
    const { validateImport } = await import("../src/lib/events.ts");
    const tx = await db.transaction("write");
    try {
      for (const e of validateImport(events))
        await tx.execute({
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
      await tx.commit();
    } finally {
      tx.close();
    }
  } else throw new Error("Use init or seed.");
} finally {
  db.close();
}
