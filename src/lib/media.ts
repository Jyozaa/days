export interface EventMedia {
  type: "image" | "video";
  url: string;
  storageId: string | null;
  alt: string;
}
export const MIME_EXT = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "image/gif": "gif",
  "video/mp4": "mp4",
  "video/webm": "webm",
} as const;
export function uploadSpec(mime: unknown, size: unknown) {
  if (
    typeof mime !== "string" ||
    !Object.prototype.hasOwnProperty.call(MIME_EXT, mime)
  )
    throw new Error(
      "Unsupported media type. Use JPEG, PNG, WebP, GIF, MP4 or WebM.",
    );
  const type = mime.startsWith("image/") ? "image" : "video";
  const max = (type === "image" ? 10 : 100) * 1024 * 1024;
  if (
    typeof size !== "number" ||
    !Number.isSafeInteger(size) ||
    size <= 0 ||
    size > max
  )
    throw new Error(`Media must be smaller than ${max / 1024 / 1024} MB.`);
  return {
    type,
    extension: MIME_EXT[mime as keyof typeof MIME_EXT],
    max,
    mime,
    size,
  } as const;
}
export function validateMedia(value: unknown): EventMedia[] {
  if (value === undefined) return [];
  if (!Array.isArray(value) || value.length > 20)
    throw new Error("Use up to 20 media attachments per event.");
  return value.map((v) => {
    if (!v || typeof v !== "object" || !["image", "video"].includes(v.type))
      throw new Error("Invalid media type.");
    if (typeof v.url !== "string") throw new Error("Invalid media URL.");
    let u;
    try {
      u = new URL(v.url);
    } catch {
      throw new Error("Invalid media URL.");
    }
    if (
      u.protocol !== "https:" ||
      u.username ||
      u.password ||
      v.url.length > 2048
    )
      throw new Error("Media URLs must use HTTPS without credentials.");
    if (
      v.storageId != null &&
      (typeof v.storageId !== "string" ||
        !/^days\/[a-f0-9-]{36}\.(jpg|png|webp|gif|mp4|webm)$/.test(v.storageId))
    )
      throw new Error("Invalid media storage identifier.");
    if (v.alt != null && (typeof v.alt !== "string" || v.alt.length > 500))
      throw new Error("Media alt text must be at most 500 characters.");
    return {
      type: v.type,
      url: u.href,
      storageId: v.storageId ?? null,
      alt: v.alt?.trim() || "",
    };
  });
}
export function matchesSignature(mime: string, bytes: Uint8Array) {
  const ascii = (a: number, b: number) =>
    String.fromCharCode(...bytes.slice(a, b));
  if (mime === "image/jpeg")
    return bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255;
  if (mime === "image/png")
    return [137, 80, 78, 71, 13, 10, 26, 10].every((x, i) => bytes[i] === x);
  if (mime === "image/gif") return ["GIF87a", "GIF89a"].includes(ascii(0, 6));
  if (mime === "image/webp")
    return ascii(0, 4) === "RIFF" && ascii(8, 12) === "WEBP";
  if (mime === "video/mp4") return ascii(4, 8) === "ftyp";
  if (mime === "video/webm")
    return [26, 69, 223, 163].every((x, i) => bytes[i] === x);
  return false;
}
