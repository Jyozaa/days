/* eslint-disable @next/next/no-img-element -- Previews display validated external or uploaded URLs directly. */
"use client";
import { useRef, useState, useId } from "react";
import { upload } from "@vercel/blob/client";
import { uploadSpec, validateMedia, type EventMedia } from "@/lib/media";
export default function MediaEditor({
  media,
  onChange,
  disabled,
  onBusy,
  mutate,
  onError,
}: {
  media: EventMedia[];
  onChange: (m: EventMedia[]) => void;
  disabled: boolean;
  onBusy: (b: boolean) => void;
  mutate: (body: unknown) => Promise<unknown>;
  onError: (e: unknown) => void;
}) {
  const typeId = useId();
  const [previewErrors, setPreviewErrors] = useState<Record<string, boolean>>(
    {},
  );
  const [progress, setProgress] = useState(""),
    [url, setUrl] = useState(""),
    [type, setType] = useState<"image" | "video">("image");
  const lock = useRef(false);
  async function files(list: FileList | null) {
    if (!list || disabled || lock.current) return;
    lock.current = true;
    onBusy(true);
    let next = [...media];
    try {
      if (next.length + list.length > 20)
        throw new Error("Use up to 20 attachments.");
      for (const file of Array.from(list)) {
        const spec = uploadSpec(file.type, file.size);
        const path = `days/${crypto.randomUUID()}.${spec.extension}`;
        setProgress(`${file.name}: 0%`);
        const result = await upload(path, file, {
          access: "public",
          handleUploadUrl: "/api/upload",
          contentType: file.type,
          multipart: file.size > 4 * 1024 * 1024,
          clientPayload: JSON.stringify({ mime: file.type, size: file.size }),
          onUploadProgress: ({ percentage }) =>
            setProgress(`${file.name}: ${Math.round(percentage)}%`),
        });
        setProgress(`${file.name}: verifying…`);
        const verified = (await mutate({
          action: "complete-upload",
          storageId: path,
          url: result.url,
        })) as EventMedia;
        next = [...next, verified];
        onChange(next);
      }
      setProgress(
        "Uploads verified. Save the event to publish these attachments.",
      );
    } catch (e) {
      onError(e);
      setProgress(
        "Upload failed. Completed attachments remain in the draft. Retry failed files.",
      );
    } finally {
      lock.current = false;
      onBusy(false);
    }
  }
  function reorder(i: number, d: number) {
    const next = [...media];
    [next[i], next[i + d]] = [next[i + d], next[i]];
    onChange(next);
  }
  return (
    <fieldset className="media-editor" disabled={disabled}>
      <legend>Images & videos</legend>
      <p>
        Published attachments are public. Images up to 10 MB; videos up to 100
        MB. Up to 20 attachments.
      </p>
      <div
        className="dropzone"
        onDragOver={(e) => e.preventDefault()}
        onDrop={(e) => {
          e.preventDefault();
          void files(e.dataTransfer.files);
        }}
      >
        <label>
          Drop files here or select files
          <input
            type="file"
            multiple
            accept="image/jpeg,image/png,image/webp,image/gif,video/mp4,video/webm"
            onChange={(e) => {
              void files(e.target.files);
              e.target.value = "";
            }}
          />
        </label>
      </div>
      <p role="status" aria-live="polite">
        {progress}
      </p>
      <div className="external-media">
        <div>
          <label htmlFor={typeId}>Media type</label>
          <select
            id={typeId}
            value={type}
            onChange={(e) => setType(e.target.value as "image" | "video")}
          >
            <option value="image">Image</option>
            <option value="video">Video</option>
          </select>
        </div>
        <label>
          External media URL (HTTPS)
          <input
            type="url"
            value={url}
            onChange={(e) => setUrl(e.target.value)}
          />
        </label>
        <button
          type="button"
          onClick={() => {
            try {
              onChange(
                validateMedia([
                  ...media,
                  { type, url, storageId: null, alt: "" },
                ]),
              );
              setUrl("");
            } catch (e) {
              onError(e);
            }
          }}
        >
          Attach URL
        </button>
      </div>
      <ol className="media-previews">
        {media.map((m, i) => (
          <li key={`${i}-${m.url}`}>
            {m.type === "image" ? (
              <img
                src={m.url}
                alt={m.alt || "Attachment preview"}
                loading="lazy"
                referrerPolicy="no-referrer"
                onError={() =>
                  setPreviewErrors({ ...previewErrors, [m.url]: true })
                }
              />
            ) : (
              <video
                src={m.url}
                controls
                preload="metadata"
                playsInline
                aria-label="Video preview"
                onError={() =>
                  setPreviewErrors({ ...previewErrors, [m.url]: true })
                }
              />
            )}
            {previewErrors[m.url] && (
              <p role="status">
                Preview unavailable. Check the URL or file format.
              </p>
            )}
            <label>
              Alt text / video label
              <input
                maxLength={500}
                value={m.alt}
                onChange={(e) =>
                  onChange(
                    media.map((v, n) =>
                      n === i ? { ...v, alt: e.target.value } : v,
                    ),
                  )
                }
              />
            </label>
            <div>
              <button
                type="button"
                disabled={i === 0}
                onClick={() => reorder(i, -1)}
                aria-label={`Move attachment ${i + 1} up`}
              >
                Move up
              </button>
              <button
                type="button"
                disabled={i === media.length - 1}
                onClick={() => reorder(i, 1)}
                aria-label={`Move attachment ${i + 1} down`}
              >
                Move down
              </button>
              <button
                type="button"
                className="destructive"
                onClick={() => {
                  if (
                    confirm(
                      "Remove this attachment from the draft? Changes are published when you save.",
                    )
                  )
                    onChange(media.filter((_, n) => n !== i));
                }}
              >
                Remove
              </button>
            </div>
          </li>
        ))}
      </ol>
    </fieldset>
  );
}
