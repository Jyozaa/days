import { handleUpload, type HandleUploadBody } from "@vercel/blob/client";
import { cookies } from "next/headers";
import { cookieName, validSession, sameOrigin } from "@/lib/server/security";
import { reserveUpload, completeUpload } from "@/lib/server/uploads";
export async function POST(request: Request) {
  try {
    if (Number(request.headers.get("content-length")) > 10000)
      return Response.json(
        { error: "Invalid upload request" },
        { status: 413 },
      );
    const text = await request.text();
    if (text.length > 10000)
      return Response.json(
        { error: "Invalid upload request" },
        { status: 413 },
      );
    const body = JSON.parse(text) as HandleUploadBody;
    if (body.type !== "blob.upload-completed") {
      if (!sameOrigin(request))
        return Response.json({ error: "Invalid origin" }, { status: 403 });
      if (!validSession((await cookies()).get(cookieName)?.value))
        return Response.json({ error: "Unauthorised" }, { status: 401 });
    }
    const result = await handleUpload({
      request,
      body,
      onBeforeGenerateToken: async (path, payload) => {
        const spec = await reserveUpload(path, payload);
        return {
          allowedContentTypes: [spec.mime],
          maximumSizeInBytes: spec.size,
          validUntil: Date.now() + 15 * 60000,
          addRandomSuffix: false,
          allowOverwrite: false,
          tokenPayload: path,
        };
      },
      // handleUpload verifies the provider signature before invoking this callback.
      onUploadCompleted: async ({ blob, tokenPayload }) => {
        await completeUpload(tokenPayload, blob.url);
      },
    });
    return Response.json(result, { headers: { "Cache-Control": "no-store" } });
  } catch {
    return Response.json(
      {
        error:
          "Upload could not be authorised or verified. Check storage configuration and retry.",
      },
      { status: 400 },
    );
  }
}
