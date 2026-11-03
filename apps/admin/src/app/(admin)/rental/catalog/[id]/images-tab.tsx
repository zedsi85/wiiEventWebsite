"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { ImageOff, Star, Trash2, Upload } from "lucide-react";
import { Badge, Button, EmptyState, Input, Panel, PanelBody, PanelHeader } from "@wiievent/ui";
import { api } from "@/lib/api-client";
import { stockErrorMessage } from "@/components/inventory/feedback";

export interface ImageRow { id: string; url: string | null; alt_text: string | null; is_primary: boolean; size_bytes: number | null; mime_type: string | null }

const ACCEPT = "image/png,image/jpeg,image/webp";
const MAX = 10 * 1024 * 1024;

export function ImagesPanel({ equipmentId, images, canWrite }: { equipmentId: string; images: ImageRow[]; canWrite: boolean }) {
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);

  const upload = async (files: FileList | null) => {
    if (!files?.length) return;
    setUploading(true);
    let ok = 0;
    for (const file of Array.from(files)) {
      if (!ACCEPT.split(",").includes(file.type)) { toast.error(`${file.name}: only PNG, JPEG or WebP`); continue; }
      if (file.size > MAX) { toast.error(`${file.name}: larger than 10 MB`); continue; }
      const fd = new FormData();
      fd.set("file", file);
      try {
        const res = await fetch(`/api/v1/equipment/${equipmentId}/images`, { method: "POST", body: fd, credentials: "same-origin" });
        if (!res.ok) {
          const body = (await res.json().catch(() => null)) as { error?: { message?: string } } | null;
          throw new Error(body?.error?.message ?? `Upload failed (${res.status})`);
        }
        ok++;
      } catch (err) { toast.error(`${file.name}: ${stockErrorMessage(err)}`); }
    }
    setUploading(false);
    if (input.current) input.current.value = "";
    if (ok) { toast.success(`${ok} image${ok > 1 ? "s" : ""} uploaded`); router.refresh(); }
  };
  const makePrimary = async (img: ImageRow) => {
    setBusy(img.id);
    try { await api.patch(`/api/v1/equipment/${equipmentId}/images/${img.id}`, { isPrimary: true }); router.refresh(); } catch (err) { toast.error(stockErrorMessage(err)); } finally { setBusy(null); }
  };
  const saveAlt = async (img: ImageRow, alt: string) => {
    if ((img.alt_text ?? "") === alt.trim()) return;
    try { await api.patch(`/api/v1/equipment/${equipmentId}/images/${img.id}`, { altText: alt.trim() || null }); toast.success("Alt text saved"); router.refresh(); } catch (err) { toast.error(stockErrorMessage(err)); }
  };
  const remove = async (img: ImageRow) => {
    if (!confirm("Delete this image?")) return;
    setBusy(img.id);
    try { await api.delete(`/api/v1/equipment/${equipmentId}/images/${img.id}`); toast.success("Image deleted"); router.refresh(); } catch (err) { toast.error(stockErrorMessage(err)); } finally { setBusy(null); }
  };

  return (
    <Panel>
      <PanelHeader title="Images" description="Private bucket; links shown here expire after 10 minutes. The primary image is the catalog thumbnail." actions={canWrite ? (
        <>
          <input ref={input} type="file" accept={ACCEPT} multiple className="hidden" onChange={(e) => upload(e.target.files)} />
          <Button size="sm" variant="accent" loading={uploading} leftIcon={<Upload className="h-3.5 w-3.5" />} onClick={() => input.current?.click()}>Upload</Button>
        </>
      ) : null} />
      <PanelBody>
        {images.length === 0 ? <EmptyState icon={<ImageOff className="h-5 w-5" />} title="No images" description={canWrite ? "PNG, JPEG or WebP up to 10 MB." : undefined} /> : (
          <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {images.map((img) => (
              <li key={img.id} className="overflow-hidden rounded-[18px] border border-line bg-card">
                <div className="relative aspect-[4/3] bg-sunken">
                  {img.url
                    // eslint-disable-next-line @next/next/no-img-element
                    ? <img src={img.url} alt={img.alt_text ?? ""} className="h-full w-full object-cover" />
                    : <span className="grid h-full place-items-center text-xs text-muted">Preview unavailable</span>}
                  {img.is_primary ? <span className="absolute left-2 top-2"><Badge tone="gold">Primary</Badge></span> : null}
                </div>
                <div className="space-y-2 p-3">
                  {canWrite ? <Input defaultValue={img.alt_text ?? ""} placeholder="Alt text" aria-label="Alt text" onBlur={(e) => saveAlt(img, e.target.value)} className="h-9 text-xs" /> : <p className="text-xs text-muted">{img.alt_text ?? "—"}</p>}
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] text-muted num">{img.mime_type?.replace("image/", "").toUpperCase()} · {img.size_bytes ? `${(img.size_bytes / 1024).toFixed(0)} KB` : "—"}</span>
                    {canWrite ? (
                      <span className="flex gap-1">
                        {!img.is_primary ? <Button size="sm" variant="ghost" loading={busy === img.id} onClick={() => makePrimary(img)} leftIcon={<Star className="h-3.5 w-3.5" />}>Primary</Button> : null}
                        <Button size="sm" variant="ghost" aria-label="Delete image" onClick={() => remove(img)}><Trash2 className="h-3.5 w-3.5" /></Button>
                      </span>
                    ) : null}
                  </div>
                </div>
              </li>
            ))}
          </ul>
        )}
      </PanelBody>
    </Panel>
  );
}
