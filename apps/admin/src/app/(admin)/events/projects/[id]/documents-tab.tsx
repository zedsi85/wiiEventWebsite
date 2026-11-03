"use client";

import { useRef, useState } from "react";
import { toast } from "sonner";
import { Download, FileText, Trash2, Upload } from "lucide-react";
import { Badge, Button, EmptyState, Field, Input, Panel, PanelBody, PanelHeader, Select } from "@wiievent/ui";
import { humanize } from "@wiievent/shared/enums";
import { events } from "@wiievent/validation";
import { api, errorMessage } from "@/lib/api-client";
import { dateTime } from "@/lib/format";
import { useMutate } from "@/components/events/ui";

interface Doc { id: string; title: string; kind: string; mime_type: string | null; size_bytes: number | null; created_at: string; url: string | null; uploader: string }

const size = (b: number | null) => (b == null ? "" : b > 1024 * 1024 ? `${(b / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(b / 1024))} KB`);

export function DocumentsTab({ projectId, documents, canWrite }: { projectId: string; documents: Doc[]; canWrite: boolean }) {
  const { run, router } = useMutate();
  const fileRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);
  const upload = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const form = e.currentTarget;
    const fd = new FormData(form);
    const file = fd.get("file");
    if (!(file instanceof File) || !file.size) { toast.error("Choose a file"); return; }
    setUploading(true);
    try {
      const res = await fetch(`/api/v1/events/projects/${projectId}/documents`, { method: "POST", body: fd, credentials: "same-origin" });
      if (!res.ok) {
        const j = (await res.json().catch(() => null)) as { error?: { message?: string } } | null;
        throw new Error(j?.error?.message ?? `Upload failed (${res.status})`);
      }
      toast.success("Document uploaded");
      form.reset();
      router.refresh();
    } catch (err) { toast.error(errorMessage(err)); } finally { setUploading(false); }
  };
  return (
    <div className="grid gap-4 xl:grid-cols-[1fr_360px]">
      <Panel>
        <PanelHeader title="Documents" description="Mood boards, plans, contracts, permits and photos. Links are signed and expire after 10 minutes — refresh to renew." />
        <PanelBody flush>
          {documents.length === 0 ? <div className="px-5 pb-5"><EmptyState icon={<FileText className="h-5 w-5" />} title="No documents" description="Upload mood boards, technical plans, run of show or permits." /></div> : (
            <ul className="divide-y divide-line">
              {documents.map((d) => (
                <li key={d.id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-3">
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-strong">{d.title} <Badge tone="neutral" className="ml-1">{humanize(d.kind)}</Badge></p>
                    <p className="text-xs text-muted">{[d.mime_type, size(d.size_bytes), d.uploader, dateTime(d.created_at)].filter(Boolean).join(" · ")}</p>
                  </div>
                  <div className="flex gap-1">
                    {d.url ? <a href={d.url} target="_blank" rel="noreferrer" className="inline-flex h-9 items-center gap-1.5 rounded-full border border-line px-3.5 text-[13px] font-semibold text-strong hover:bg-neutral-050"><Download className="h-3.5 w-3.5" />Open</a> : <span className="text-xs text-muted">Link unavailable</span>}
                    {canWrite ? <Button size="icon" variant="ghost" aria-label="Delete document" onClick={() => { if (confirm(`Delete ${d.title}?`)) void run(() => api.delete(`/api/v1/events/projects/${projectId}/documents/${d.id}`), "Document deleted"); }}><Trash2 className="h-3.5 w-3.5" /></Button> : null}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </PanelBody>
      </Panel>
      {canWrite ? (
        <Panel>
          <PanelHeader title="Upload" />
          <PanelBody>
            <form onSubmit={upload} className="space-y-3">
              <Field label="File" required htmlFor="doc-file" hint="PDF, images, Word, Excel or text — max 25 MB."><input ref={fileRef} id="doc-file" name="file" type="file" required accept=".pdf,.png,.jpg,.jpeg,.webp,.docx,.xlsx,.txt" className="block w-full text-sm" /></Field>
              <Field label="Title" htmlFor="doc-title"><Input id="doc-title" name="title" placeholder="Defaults to the file name" /></Field>
              <Field label="Kind" htmlFor="doc-kind"><Select id="doc-kind" name="kind" defaultValue="OTHER">{events.DOCUMENT_KINDS.map((k) => <option key={k} value={k}>{humanize(k)}</option>)}</Select></Field>
              <Button type="submit" variant="accent" loading={uploading} leftIcon={<Upload className="h-4 w-4" />}>Upload</Button>
            </form>
          </PanelBody>
        </Panel>
      ) : null}
    </div>
  );
}
