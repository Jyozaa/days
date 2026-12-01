/* eslint-disable @next/next/no-img-element -- External and Blob URLs retain their native aspect ratio without a proxy. */
"use client";
import { useState } from "react";
import type { EventMedia } from "@/lib/media";
export default function MediaGallery({ media }: { media: EventMedia[] }) {
  const [failed, setFailed] = useState<Record<number, boolean>>({});
  return (
    <div className="media-gallery">
      {media.map((m, i) => (
        <figure key={`${i}-${m.url}`}>
          {failed[i] ? (
            <p role="status">This attachment could not load.</p>
          ) : m.type === "image" ? (
            <a
              href={m.url}
              target="_blank"
              rel="noopener noreferrer"
              aria-label={`Open full-size image: ${m.alt || "event image"}`}
            >
              <img
                src={m.url}
                alt={m.alt}
                loading="lazy"
                decoding="async"
                referrerPolicy="no-referrer"
                onError={() => setFailed({ ...failed, [i]: true })}
              />
            </a>
          ) : (
            <video
              src={m.url}
              controls
              preload="none"
              playsInline
              aria-label={m.alt || "Event video"}
              onError={() => setFailed({ ...failed, [i]: true })}
            />
          )}
        </figure>
      ))}
    </div>
  );
}
