import "server-only";
export function blobURL(path: string) {
  const host = process.env.BLOB_STORE_HOSTNAME;
  if (!host || !/^[-a-z0-9]+\.public\.blob\.vercel-storage\.com$/.test(host))
    throw new Error(
      "Configure BLOB_STORE_HOSTNAME for your public Blob store.",
    );
  return `https://${host}/${path}`;
}
// Query strings and URL-encoded path aliases must not hide an existing reference.
export function managedPath(url: string): string | null {
  try {
    const u = new URL(url);
    if (
      u.protocol !== "https:" ||
      u.hostname !== process.env.BLOB_STORE_HOSTNAME
    )
      return null;
    return decodeURIComponent(u.pathname).slice(1);
  } catch {
    return null;
  }
}
