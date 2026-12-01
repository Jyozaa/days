import { addYears } from "@/lib/calendar";
import { configuration } from "@/lib/server/config";
import { completeUpload, cleanupUploads } from "@/lib/server/uploads";
import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import {
  cookieName,
  validSession,
  sameOrigin,
  newSession,
  verifyPassword,
  consumeLoginAttempt,
  clientIdentity,
} from "@/lib/server/security";
import {
  listEvents,
  saveEvent,
  importEvents,
  deleteEvent,
} from "@/lib/server/db";
import { validateEvent, validateImport } from "@/lib/events";
const json = (data: unknown, status = 200) =>
  NextResponse.json(data, { status, headers: { "Cache-Control": "no-store" } });
export async function GET() {
  if (!validSession((await cookies()).get(cookieName)?.value))
    return json({ error: "Unauthorised" }, 401);
  try {
    return json(await listEvents());
  } catch {
    return json(
      { error: "Database unavailable. Check configuration and schema." },
      503,
    );
  }
}
export async function POST(request: Request) {
  if (!sameOrigin(request)) return json({ error: "Invalid origin" }, 403);
  try {
    if (Number(request.headers.get("content-length")) > 2_000_000)
      return json({ error: "File too large" }, 413);
    const raw = await request.text();
    if (raw.length > 2_000_000) return json({ error: "File too large" }, 413);
    let body;
    try {
      body = JSON.parse(raw);
    } catch {
      return json({ error: "Invalid JSON" }, 400);
    }
    if (!body || typeof body !== "object")
      return json({ error: "Invalid request" }, 400);
    const jar = await cookies();
    if (body.action === "login") {
      const identity = clientIdentity(request, jar.get("days_client")?.value);
      if (identity.cookie)
        jar.set("days_client", identity.cookie, {
          httpOnly: true,
          secure: process.env.NODE_ENV === "production",
          sameSite: "strict",
          path: "/api",
          maxAge: 30 * 86400,
        });
      if (!(await consumeLoginAttempt(Date.now(), identity.key)))
        return json(
          { error: "Too many attempts. Try again in 15 minutes." },
          429,
        );
      if (!verifyPassword(body.password))
        return json({ error: "Incorrect password." }, 401);
      jar.set(cookieName, newSession(), {
        httpOnly: true,
        secure: process.env.NODE_ENV === "production",
        sameSite: "strict",
        path: "/",
        maxAge: 8 * 3600,
      });
      return json({ ok: true });
    }
    if (!validSession(jar.get(cookieName)?.value))
      return json({ error: "Unauthorised" }, 401);
    if (body.action === "logout") {
      jar.delete(cookieName);
      return json({ ok: true });
    }
    if (body.action === "save") {
      const c = configuration();
      const e = validateEvent(body.event, addYears(c.birth, c.years)!);
      if (
        body.id !== undefined &&
        (!Number.isSafeInteger(body.id) || body.id < 1)
      )
        throw new Error("Invalid event id.");
      await saveEvent(e, body.id);
    } else if (body.action === "delete") {
      if (!Number.isSafeInteger(body.id) || body.id < 1)
        throw new Error("Invalid event id.");
      await deleteEvent(body.id);
    } else if (body.action === "import") {
      const c = configuration();
      const count = await importEvents(
        validateImport(body.events, addYears(c.birth, c.years)!),
      );
      return json({ ok: true, added: count });
    } else if (body.action === "complete-upload") {
      return json(await completeUpload(body.storageId, body.url));
    } else if (body.action === "cleanup-uploads") {
      return json(await cleanupUploads());
    } else return json({ error: "Unknown action" }, 400);
    return json({ ok: true });
  } catch (e) {
    const message = e instanceof Error ? e.message : "Request failed";
    if (
      /date|Title|URL|description|Invalid event|Import an array|media|Media|Event no longer|Uploaded/.test(
        message,
      )
    )
      return json({ error: message }, 400);
    return json(
      { error: "Service unavailable. Check database and admin configuration." },
      503,
    );
  }
}
