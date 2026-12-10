import { prepareImageFile } from "@/lib/image-file";

/** Resizes a photo in the browser, then stores it as an image of the equipment. The first image of an item becomes its primary one. */
export async function uploadEquipmentImage(equipmentId: string, file: File): Promise<void> {
  const prepared = await prepareImageFile(file);
  const form = new FormData();
  form.set("file", prepared);
  const res = await fetch(`/api/v1/equipment/${equipmentId}/images`, { method: "POST", body: form, credentials: "same-origin" });
  if (res.ok) return;
  if (res.status === 413) throw new Error("The photo is too large to upload, even after resizing.");
  const body = (await res.json().catch(() => null)) as { error?: { message?: string } } | null;
  throw new Error(body?.error?.message ?? `Upload failed (${res.status})`);
}
