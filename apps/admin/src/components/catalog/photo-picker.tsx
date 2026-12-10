"use client";

import { useEffect, useMemo, useRef } from "react";
import { ImagePlus, X } from "lucide-react";
import { UPLOAD_ACCEPT } from "@/lib/image-file";

export const MAX_NEW_PHOTOS = 8;

/** Photos chosen for an item that does not exist yet. They are uploaded once the item is created; the first one is the main photo. */
export function PhotoPicker({ files, onChange, disabled }: { files: File[]; onChange: (files: File[]) => void; disabled?: boolean }) {
  const input = useRef<HTMLInputElement>(null);
  const previews = useMemo(() => files.map((f) => ({ file: f, url: URL.createObjectURL(f) })), [files]);
  useEffect(() => () => { for (const p of previews) URL.revokeObjectURL(p.url); }, [previews]);

  const add = (list: FileList | null) => {
    if (list?.length) onChange([...files, ...Array.from(list)].slice(0, MAX_NEW_PHOTOS));
    if (input.current) input.current.value = "";
  };

  return (
    <div>
      <input ref={input} type="file" accept={UPLOAD_ACCEPT} multiple className="hidden" onChange={(e) => add(e.target.files)} />
      <ul className="flex flex-wrap gap-3">
        {previews.map((p, i) => (
          <li key={p.url} className="relative h-24 w-32 overflow-hidden rounded-[14px] border border-line bg-sunken">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={p.url} alt={p.file.name} className="h-full w-full object-cover" />
            {i === 0 ? <span className="absolute bottom-1 left-1 rounded-full bg-card px-2 py-0.5 text-[10px] font-medium">Main photo</span> : null}
            <button
              type="button" disabled={disabled} aria-label={`Remove ${p.file.name}`}
              onClick={() => onChange(files.filter((f) => f !== p.file))}
              className="absolute right-1 top-1 grid h-6 w-6 place-items-center rounded-full bg-card text-ink shadow-sm hover:bg-sunken disabled:opacity-50"
            ><X className="h-3.5 w-3.5" /></button>
          </li>
        ))}
        {files.length < MAX_NEW_PHOTOS ? (
          <li>
            <button
              type="button" disabled={disabled} onClick={() => input.current?.click()}
              className="grid h-24 w-32 place-items-center rounded-[14px] border border-dashed border-line text-xs text-muted hover:bg-sunken disabled:opacity-50"
            ><span className="flex flex-col items-center gap-1.5"><ImagePlus className="h-5 w-5" />{files.length ? "Add another" : "Add a photo"}</span></button>
          </li>
        ) : null}
      </ul>
    </div>
  );
}
