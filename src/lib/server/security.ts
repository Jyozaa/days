import "server-only";
import { createHmac, scryptSync, timingSafeEqual } from "node:crypto";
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
export async function consumeLoginAttempt(now = Date.now()) {
  // Global single-admin limit cannot be evaded with spoofed forwarding headers.
  const tx = await db().transaction("write");
  try {
    const result = await tx.execute({
      sql: "SELECT attempts,expires FROM login_attempts WHERE key=?",
      args: ["admin"],
    });
    const row = result.rows[0];
    if (row && Number(row.expires) > now && Number(row.attempts) >= 10) {
      await tx.commit();
      return false;
    }
    await tx.execute({
      sql: "INSERT INTO login_attempts(key,attempts,expires) VALUES(?,1,?) ON CONFLICT(key) DO UPDATE SET attempts=CASE WHEN expires<=? THEN 1 ELSE attempts+1 END,expires=CASE WHEN expires<=? THEN ? ELSE expires END",
      args: ["admin", now + 900_000, now, now, now + 900_000],
    });
    await tx.commit();
    return true;
  } finally {
    tx.close();
  }
}
