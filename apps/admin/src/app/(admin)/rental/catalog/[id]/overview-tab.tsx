"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Plus, Save, Trash2 } from "lucide-react";
import { Button, Dialog, DialogContent, Field, Input, Panel, PanelBody, PanelHeader } from "@wiievent/ui";
import { api } from "@/lib/api-client";
import { opt, stockErrorMessage } from "@/components/inventory/feedback";

interface Attribute { id: string; name: string; value: string; unit: string | null; sort_order: number }

export function AttributesPanel({ equipmentId, attributes, canWrite }: { equipmentId: string; attributes: Attribute[]; canWrite: boolean }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<Attribute | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const submit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    const body = { name: opt(fd.get("name")), value: opt(fd.get("value")), unit: opt(fd.get("unit")) ?? null, sortOrder: Number(fd.get("sortOrder") || 0) };
    setBusy(true); setError(null);
    try {
      if (editing) await api.patch(`/api/v1/equipment/${equipmentId}/attributes/${editing.id}`, body);
      else await api.post(`/api/v1/equipment/${equipmentId}/attributes`, body);
      toast.success(editing ? "Attribute updated" : "Attribute added"); setOpen(false); setEditing(null); router.refresh();
    } catch (err) { setError(stockErrorMessage(err)); } finally { setBusy(false); }
  };
  const remove = async (a: Attribute) => {
    if (!confirm(`Delete “${a.name}”?`)) return;
    try { await api.delete(`/api/v1/equipment/${equipmentId}/attributes/${a.id}`); router.refresh(); } catch (err) { toast.error(stockErrorMessage(err)); }
  };
  const edit = (a: Attribute | null) => { setEditing(a); setError(null); setOpen(true); };
  return (
    <Panel>
      <PanelHeader title="Attributes" description="Structured facts shown on quotations and the website (e.g. Power · 350 · W)." actions={canWrite ? <Button size="sm" variant="secondary" leftIcon={<Plus className="h-3.5 w-3.5" />} onClick={() => edit(null)}>Add attribute</Button> : null} />
      <PanelBody flush>
        {attributes.length === 0 ? <p className="px-5 pb-5 text-sm text-muted">No attributes.</p> : (
          <ul className="divide-y divide-line">
            {attributes.map((a) => (
              <li key={a.id} className="flex items-center justify-between gap-3 px-5 py-2.5">
                <span className="text-sm"><span className="text-muted">{a.name}</span> <span className="font-semibold text-strong num">{a.value}{a.unit ? ` ${a.unit}` : ""}</span></span>
                {canWrite ? <span className="flex gap-1"><Button size="sm" variant="ghost" onClick={() => edit(a)}>Edit</Button><Button size="sm" variant="ghost" aria-label="Delete attribute" onClick={() => remove(a)}><Trash2 className="h-3.5 w-3.5" /></Button></span> : null}
              </li>
            ))}
          </ul>
        )}
      </PanelBody>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent title={editing ? "Edit attribute" : "New attribute"}>
          <form onSubmit={submit} className="space-y-4" key={editing?.id ?? "new"}>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Name" required htmlFor="at-name"><Input id="at-name" name="name" required defaultValue={editing?.name ?? ""} /></Field>
              <Field label="Value" required htmlFor="at-value"><Input id="at-value" name="value" required defaultValue={editing?.value ?? ""} /></Field>
              <Field label="Unit" htmlFor="at-unit"><Input id="at-unit" name="unit" defaultValue={editing?.unit ?? ""} /></Field>
              <Field label="Sort order" htmlFor="at-sort"><Input id="at-sort" name="sortOrder" type="number" min={0} defaultValue={editing?.sort_order ?? attributes.length} /></Field>
            </div>
            {error ? <p className="text-sm text-danger-500">{error}</p> : null}
            <div className="flex justify-end gap-2"><Button variant="secondary" onClick={() => setOpen(false)}>Cancel</Button><Button type="submit" variant="accent" loading={busy}>Save</Button></div>
          </form>
        </DialogContent>
      </Dialog>
    </Panel>
  );
}

interface SpecRow { key: string; name: string; value: string }

/** Specifications jsonb edited as key/value rows; saved with PATCH /equipment/{id}. */
export function SpecificationsPanel({ equipmentId, specifications, canWrite }: { equipmentId: string; specifications: Record<string, unknown>; canWrite: boolean }) {
  const router = useRouter();
  const initial = Object.entries(specifications ?? {}).map(([k, v]) => ({ key: crypto.randomUUID(), name: k, value: typeof v === "string" ? v : JSON.stringify(v) }));
  const [rows, setRows] = useState<SpecRow[]>(initial);
  const [busy, setBusy] = useState(false);
  const dirty = JSON.stringify(rows.map((r) => [r.name, r.value])) !== JSON.stringify(initial.map((r) => [r.name, r.value]));
  const save = async () => {
    const clean = rows.filter((r) => r.name.trim());
    const names = clean.map((r) => r.name.trim());
    if (new Set(names).size !== names.length) { toast.error("Specification names must be unique"); return; }
    setBusy(true);
    try {
      await api.patch(`/api/v1/equipment/${equipmentId}`, { specifications: Object.fromEntries(clean.map((r) => [r.name.trim(), r.value.trim()])) });
      toast.success("Specifications saved"); router.refresh();
    } catch (err) { toast.error(stockErrorMessage(err)); } finally { setBusy(false); }
  };
  return (
    <Panel>
      <PanelHeader title="Specifications" description="Free-form technical sheet." actions={canWrite && dirty ? <Button size="sm" variant="accent" loading={busy} onClick={save} leftIcon={<Save className="h-3.5 w-3.5" />}>Save</Button> : null} />
      <PanelBody>
        {rows.length === 0 && !canWrite ? <p className="text-sm text-muted">No specifications.</p> : null}
        <div className="space-y-2">
          {rows.map((r) => (
            canWrite ? (
              <div key={r.key} className="grid grid-cols-[1fr_1.4fr_auto] gap-2">
                <Input value={r.name} placeholder="Name" aria-label="Specification name" onChange={(e) => setRows((rs) => rs.map((x) => (x.key === r.key ? { ...x, name: e.target.value } : x)))} />
                <Input value={r.value} placeholder="Value" aria-label="Specification value" onChange={(e) => setRows((rs) => rs.map((x) => (x.key === r.key ? { ...x, value: e.target.value } : x)))} />
                <Button variant="ghost" size="icon" aria-label="Remove" onClick={() => setRows((rs) => rs.filter((x) => x.key !== r.key))}><Trash2 className="h-4 w-4" /></Button>
              </div>
            ) : (
              <p key={r.key} className="flex justify-between border-b border-line py-1.5 text-sm last:border-0"><span className="text-muted">{r.name}</span><span className="font-semibold text-strong">{r.value}</span></p>
            )
          ))}
        </div>
        {canWrite ? <Button className="mt-3" size="sm" variant="ghost" leftIcon={<Plus className="h-3.5 w-3.5" />} onClick={() => setRows((rs) => [...rs, { key: crypto.randomUUID(), name: "", value: "" }])}>Add row</Button> : null}
      </PanelBody>
    </Panel>
  );
}
