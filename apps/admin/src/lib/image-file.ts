/**
 * Browser-side preparation of a photo before upload.
 *
 * Phone photos are 3–12 MB, and the hosting platform rejects request bodies over 4.5 MB, so the
 * original cannot be sent as is. The photo is decoded, scaled so its longest edge is at most
 * UPLOAD_MAX_EDGE, and re-encoded as WebP (JPEG in browsers that cannot encode WebP). A typical
 * result is 100–400 KB, which is also what the public website should be serving.
 */

export const UPLOAD_MAX_EDGE = 1600;
/** Any image the browser can decode is accepted; the result is always PNG, JPEG or WebP. */
export const UPLOAD_ACCEPT = "image/*";

const PASS_THROUGH_TYPES = ["image/jpeg", "image/png", "image/webp"];
const PASS_THROUGH_MAX_BYTES = 600 * 1024;
const QUALITY = 0.85;

/** Largest size with the same aspect ratio whose longest edge is at most `maxEdge`. Never enlarges. */
export function fitWithin(width: number, height: number, maxEdge: number = UPLOAD_MAX_EDGE): { width: number; height: number; scaled: boolean } {
  const longest = Math.max(width, height);
  if (!(longest > 0) || longest <= maxEdge) return { width, height, scaled: false };
  const ratio = maxEdge / longest;
  return { width: Math.max(1, Math.round(width * ratio)), height: Math.max(1, Math.round(height * ratio)), scaled: true };
}

/** `IMG_0042.HEIC` + `image/webp` → `IMG_0042.webp`. */
export function renameForType(name: string, mime: string): string {
  const ext = mime === "image/webp" ? "webp" : mime === "image/png" ? "png" : "jpg";
  const base = name.replace(/\.[^./\\]+$/, "") || "photo";
  return `${base}.${ext}`;
}

interface Decoded { source: CanvasImageSource; width: number; height: number; release: () => void }

async function decode(file: File): Promise<Decoded> {
  if (typeof createImageBitmap === "function") {
    try {
      const bitmap = await createImageBitmap(file);
      return { source: bitmap, width: bitmap.width, height: bitmap.height, release: () => bitmap.close() };
    } catch { /* some formats only decode through <img>; try that next */ }
  }
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    return { source: img, width: img.naturalWidth, height: img.naturalHeight, release: () => URL.revokeObjectURL(url) };
  } catch {
    URL.revokeObjectURL(url);
    throw new Error("This browser cannot read that photo. Save it as JPEG or PNG and try again.");
  }
}

function render(d: Decoded, width: number, height: number, background?: string): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("This browser cannot process photos.");
  if (background) { ctx.fillStyle = background; ctx.fillRect(0, 0, width, height); }
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(d.source, 0, 0, width, height);
  return canvas;
}

const toBlob = (canvas: HTMLCanvasElement, type: string) => new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, type, QUALITY));

/** Returns a PNG, JPEG or WebP file no larger than UPLOAD_MAX_EDGE on its longest edge. */
export async function prepareImageFile(file: File): Promise<File> {
  if (file.type && !file.type.startsWith("image/")) throw new Error("Choose a photo (JPEG, PNG, WebP or HEIC).");
  if (file.size === 0) throw new Error("This file is empty.");
  const decoded = await decode(file);
  try {
    const size = fitWithin(decoded.width, decoded.height);
    if (!size.scaled && PASS_THROUGH_TYPES.includes(file.type) && file.size <= PASS_THROUGH_MAX_BYTES) return file;

    // WebP keeps transparency. Browsers that cannot encode it hand back a PNG instead, so check the type.
    let blob = await toBlob(render(decoded, size.width, size.height), "image/webp");
    if (!blob || blob.type !== "image/webp") blob = await toBlob(render(decoded, size.width, size.height, "#ffffff"), "image/jpeg");
    if (!blob) throw new Error("This browser cannot process photos.");
    return new File([blob], renameForType(file.name, blob.type), { type: blob.type, lastModified: file.lastModified });
  } finally {
    decoded.release();
  }
}
