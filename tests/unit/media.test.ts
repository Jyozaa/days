import { describe, it, expect } from "vitest";
import { validateMedia, uploadSpec, matchesSignature } from "@/lib/media";
import { validateEvent, validateImport } from "@/lib/events";
describe("media validation", () => {
  it.each([
    "image/jpeg",
    "image/png",
    "image/webp",
    "image/gif",
    "video/mp4",
    "video/webm",
  ])("allows supported MIME %s", (mime) =>
    expect(uploadSpec(mime, 1024).mime).toBe(mime),
  );
  it.each([
    ["image/svg+xml", 100],
    ["text/html", 100],
    ["image/png", 11 * 1024 * 1024],
    ["video/mp4", 101 * 1024 * 1024],
    ["image/png", 0],
  ])("rejects invalid or oversized upload", (mime, size) =>
    expect(() => uploadSpec(mime, size)).toThrow(),
  );
  it("only accepts HTTPS media and bounded metadata", () => {
    for (const url of [
      "http://example.com/a.png",
      "javascript:alert(1)",
      "https://user:pass@example.com/a",
    ])
      expect(() => validateMedia([{ type: "image", url }])).toThrow();
    expect(() =>
      validateMedia([{ type: "html", url: "https://example.com/a" }]),
    ).toThrow();
    expect(() =>
      validateMedia([
        { type: "image", url: "https://example.com/a", storageId: "arbitrary" },
      ]),
    ).toThrow();
  });
  it("validates file signatures independently of a declared type", () => {
    expect(
      matchesSignature(
        "image/png",
        new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]),
      ),
    ).toBe(true);
    expect(
      matchesSignature("image/png", new TextEncoder().encode("<html>")),
    ).toBe(false);
    expect(
      matchesSignature("video/mp4", new TextEncoder().encode("0000ftypisom")),
    ).toBe(true);
  });
  it("backs up mixed media preserving order and alt text", () => {
    const e = {
      date: "1999-01-01",
      title: "Demo",
      media: [
        {
          type: "image",
          url: "https://media.example.test/a.png",
          alt: "A",
          storageId: null,
        },
        {
          type: "video",
          url: "https://media.example.test/b.mp4",
          alt: "B",
          storageId: null,
        },
      ],
    };
    expect(validateImport(JSON.parse(JSON.stringify([e])))[0].media).toEqual(
      e.media,
    );
  });
  it("rejects the horizon and later dates while permitting pre-birth events", () => {
    for (const date of ["2085-01-01", "2086-01-01"])
      expect(() =>
        validateEvent({ date, title: "Demo" }, "2085-01-01"),
      ).toThrow("before");
    expect(
      validateEvent({ date: "1999-01-01", title: "Demo" }, "2085-01-01").date,
    ).toBe("1999-01-01");
  });
});
