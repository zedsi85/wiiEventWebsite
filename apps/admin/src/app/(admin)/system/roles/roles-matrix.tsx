"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Plus, Save, Trash2 } from "lucide-react";
import { Badge, Button, Checkbox, Dialog, DialogContent, DialogTrigger, Field, Input, Panel, PanelBody, PanelHeader, Textarea, cn } from "@wiievent/ui";
import { api, errorMessage } from "@/lib/api-client";
import type { RoleRow } from "@/server/modules/identity/service";

type Permission = { id: string; code: string; domain: string | null; description: string | null };

export function RolesMatrix({ roles, permissions, canWrite }: { roles: RoleRow[]; permissions: Permission[]; canWrite: boolean }) {
  const router = useRouter();
  const [selectedId, setSelectedId] = useState<string | null>(roles[0]?.id ?? null);
  const selected = roles.find((r) => r.id === selectedId) ?? null;
  const [draft, setDraft] = useState<string[] | null>(null);
  const [busy, setBusy] = useState(false);
  const codes = draft ?? selected?.permissions ?? [];
  const dirty = draft !== null && selected !== null && JSON.stringify([...draft].sort()) !== JSON.stringify([...selected.permissions].sort());

  const byDomain = useMemo(() => {
    const map = new Map<string, Permission[]>();
    for (const p of permissions) {
      const d = p.code === "*" ? "all" : (p.domain ?? p.code.split(".")[0]!);
      map.set(d, [...(map.get(d) ?? []), p]);
    }
    return [...map.entries()].sort(([a], [b]) => a.localeCompare(b));
  }, [permissions]);

  const toggle = (code: string, on: boolean) => setDraft(on ? [...new Set([...codes, code])] : codes.filter((c) => c !== code));
  const save = async () => {
    if (!selected || draft === null) return;
    setBusy(true);
    try { await api.patch(`/api/v1/roles/${selected.id}`, { permissionCodes: draft }); toast.success(`${selected.name} updated`); setDraft(null); router.refresh(); }
    catch (e) { toast.error(errorMessage(e)); } finally { setBusy(false); }
  };
  const remove = async () => {
    if (!selected || selected.isSystem) return;
    if (!confirm(`Delete role “${selected.name}”? Users holding it lose its permissions.`)) return;
    try { await api.delete(`/api/v1/roles/${selected.id}`); toast.success("Role deleted"); setSelectedId(roles[0]?.id ?? null); router.refresh(); }
    catch (e) { toast.error(errorMessage(e)); }
  };

  return (
    <div className="grid gap-4 lg:grid-cols-[300px_1fr]">
      <Panel>
        <PanelHeader title="Roles" actions={canWrite ? <CreateRoleButton /> : null} />
        <PanelBody flush>
          <ul className="divide-y divide-line">
            {roles.map((r) => (
              <li key={r.id}>
                <button type="button" onClick={() => { setSelectedId(r.id); setDraft(null); }} className={cn("flex w-full items-center justify-between gap-2 px-5 py-3 text-left hover:bg-neutral-050", selectedId === r.id && "bg-voltage-050/60")}>
                  <span className="min-w-0"><span className="block text-sm font-semibold text-strong truncate">{r.name}</span><span className="block font-mono text-[11px] text-muted">{r.code}</span></span>
                  <span className="shrink-0 text-xs text-muted">{r.userCount} user{r.userCount === 1 ? "" : "s"}</span>
                </button>
              </li>
            ))}
          </ul>
        </PanelBody>
      </Panel>
      <Panel>
        {selected ? (
          <>
            <PanelHeader
              title={<span className="flex items-center gap-2">{selected.name}{selected.isSystem ? <Badge tone="gold">System</Badge> : null}{selected.permissions.includes("*") ? <Badge tone="ink">All permissions</Badge> : null}</span>}
              description={selected.description ?? `${selected.permissions.length} permission(s)`}
              actions={canWrite ? (
                <>
                  {!selected.isSystem ? <Button variant="ghost" size="sm" onClick={remove} leftIcon={<Trash2 className="h-3.5 w-3.5" />}>Delete</Button> : null}
                  <Button variant="accent" size="sm" disabled={!dirty} loading={busy} onClick={save} leftIcon={<Save className="h-3.5 w-3.5" />}>Save</Button>
                </>
              ) : null}
            />
            <PanelBody>
              <div className="grid gap-5 md:grid-cols-2">
                {byDomain.map(([domain, perms]) => {
                  const wildcard = perms.find((p) => p.code.endsWith(".*") || p.code === "*");
                  const wildcardOn = wildcard ? codes.includes(wildcard.code) : false;
                  return (
                    <div key={domain} className="rounded-[14px] border border-line p-3">
                      <div className="mb-2 flex items-center justify-between">
                        <p className="eyebrow">{domain}</p>
                        {wildcard ? <Checkbox disabled={!canWrite} checked={wildcardOn} onChange={(e) => toggle(wildcard.code, e.target.checked)} label={<span className="text-xs font-semibold">All {domain === "all" ? "" : domain}</span>} /> : null}
                      </div>
                      <div className="space-y-1.5">
                        {perms.filter((p) => p !== wildcard).map((p) => (
                          <Checkbox key={p.id} disabled={!canWrite || wildcardOn} checked={wildcardOn || codes.includes(p.code)} onChange={(e) => toggle(p.code, e.target.checked)}
                            label={<span><span className="font-mono text-[11.5px] text-strong">{p.code}</span>{p.description ? <span className="block text-[11.5px] text-muted">{p.description}</span> : null}</span>} />
                        ))}
                      </div>
                    </div>
                  );
                })}
              </div>
            </PanelBody>
          </>
        ) : <PanelBody><p className="text-sm text-muted">Select a role.</p></PanelBody>}
      </Panel>
    </div>
  );
}

function CreateRoleButton() {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const submit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    setBusy(true); setError(null);
    try { await api.post("/api/v1/roles", { code: fd.get("code"), name: fd.get("name"), description: fd.get("description") || undefined, permissionCodes: [] }); toast.success("Role created"); setOpen(false); router.refresh(); }
    catch (err) { setError(errorMessage(err)); } finally { setBusy(false); }
  };
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild><Button variant="secondary" size="sm" leftIcon={<Plus className="h-3.5 w-3.5" />}>New role</Button></DialogTrigger>
      <DialogContent title="New role" description="Create an empty role, then tick its permissions.">
        <form onSubmit={submit} className="space-y-4">
          <Field label="Code" required htmlFor="role-code" hint="Lowercase letters, digits and underscores."><Input id="role-code" name="code" pattern="[a-z0-9_]{2,60}" required /></Field>
          <Field label="Name" required htmlFor="role-name"><Input id="role-name" name="name" required /></Field>
          <Field label="Description" htmlFor="role-desc"><Textarea id="role-desc" name="description" rows={2} /></Field>
          {error ? <p className="text-sm text-danger-500">{error}</p> : null}
          <div className="flex justify-end gap-2"><Button variant="secondary" onClick={() => setOpen(false)}>Cancel</Button><Button type="submit" variant="accent" loading={busy}>Create</Button></div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
