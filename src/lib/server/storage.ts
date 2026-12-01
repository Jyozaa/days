import "server-only";
import { head, del } from "@vercel/blob";
// Kept behind this small adapter so tests can isolate storage without live credentials.
export const storage = {
  async inspect(url: string) {
    const metadata = await head(url);
    const response = await fetch(url, {
      headers: { Range: "bytes=0-31" },
      redirect: "error",
      signal: AbortSignal.timeout(15000),
    });
    if (!response.ok || !response.body)
      throw new Error("Could not inspect uploaded media.");
    const reader = response.body.getReader();
    const bytes = new Uint8Array(32);
    let offset = 0;
    try {
      while (offset < 32) {
        const r = await reader.read();
        if (r.done) break;
        const chunk = r.value.subarray(0, 32 - offset);
        bytes.set(chunk, offset);
        offset += chunk.length;
      }
    } finally {
      await reader.cancel();
    }
    return {
      pathname: metadata.pathname,
      contentType: metadata.contentType,
      size: metadata.size,
      bytes,
    };
  },
  async remove(path: string) {
    await del(path);
  },
};
