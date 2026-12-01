import "server-only";
import { createHmac, scryptSync, timingSafeEqual } from "node:crypto";
import { isIP } from "node:net";
import { randomUUID } from "node:crypto";
import { db } from "./db";
export const cookieName = "days_session";
const secret = () => {
  const s = process.env.SESSION_SECRET;
  if (!s || s.length < 32)
    throw new Error("Configure a session secret of at least 32 characters.");
  return s;
};
function sign(value: string) {
  return createHmac("sha256", secret()).update(value).digest("hex");
}
export function newSession(now = Date.now()) {
  const payload = String(now + 8 * 3600_000);
  return `${payload}.${sign(payload)}`;
}
export function validSession(token: string | undefined, now = Date.now()) {
  if (!token) return false;
  try {
    const [p, s, ...extra] = token.split(".");
    if (extra.length || !/^\d+$/.test(p) || !/^[a-f0-9]{64}$/.test(s))
      return false;
    return (
      Number(p) > now &&
      Number(p) <= now + 8 * 3600_000 &&
      timingSafeEqual(Buffer.from(s, "hex"), Buffer.from(sign(p), "hex"))
    );
  } catch {
    return false;
  }
}
export function verifyPassword(password: unknown) {
  if (typeof password !== "string" || password.length > 1024) return false;
  const [kind, salt, hash] = (process.env.ADMIN_PASSWORD_HASH || "").split(":");
  if (
    kind !== "scrypt" ||
    !/^[a-f0-9]{32}$/.test(salt) ||
    !/^[a-f0-9]{128}$/.test(hash)
  )
    throw new Error("Configure ADMIN_PASSWORD_HASH.");
  return timingSafeEqual(
    scryptSync(password, salt, 64),
    Buffer.from(hash, "hex"),
  );
}
export function sameOrigin(request: Request) {
  return request.headers.get("origin") === new URL(request.url).origin;
}
export function clientIdentity(request: Request, cookie?: string) {
  // Vercel overwrites this header at its edge. Never use generic X-Forwarded-For.
  const ip =
    process.env.VERCEL === "1"
      ? request.headers.get("x-vercel-forwarded-for")?.trim()
      : null;
  if (ip && isIP(ip)) return { key: sign("ip:" + ip), cookie: null };
  // Outside a trusted edge, use a signed browser identifier plus the global cap.
  const [id, signature] = (cookie || "").split(".");
  if (id && /^[a-f0-9-]{36}$/.test(id) && signature === sign("client:" + id))
    return { key: sign("client-key:" + id), cookie: null };
  const next = randomUUID();
  return {
    key: sign("client-key:" + next),
    cookie: next + "." + sign("client:" + next),
  };
}
export async function consumeLoginAttempt(now = Date.now(), client = "local") {
  const tx = await db().transaction("write");
  try {
    await tx.execute({
      sql: "DELETE FROM login_attempts WHERE expires<=?",
      args: [now],
    });
    for (const [key, limit] of [
      ["global", 100],
      ["client:" + client, 10],
    ] as const) {
      const r = await tx.execute({
        sql: "SELECT attempts FROM login_attempts WHERE key=?",
        args: [key],
      });
      if (Number(r.rows[0]?.attempts ?? 0) >= limit) {
        await tx.commit();
        return false;
      }
    }
    for (const key of ["global", "client:" + client])
      await tx.execute({
        sql: "INSERT INTO login_attempts(key,attempts,expires) VALUES(?,1,?) ON CONFLICT(key) DO UPDATE SET attempts=attempts+1",
        args: [key, now + 900_000],
      });
    await tx.commit();
    return true;
  } finally {
    tx.close();
  }
}
