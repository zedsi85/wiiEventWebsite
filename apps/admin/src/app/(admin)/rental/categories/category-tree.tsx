"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { ChevronRight, FolderTree, Pencil, Plus, Trash2 } from "lucide-react";
import { Badge, Button, Checkbox, Dialog, DialogContent, DialogTrigger, EmptyState, Field, Input, Panel, Select, Textarea, cn } from "@wiievent/ui";
import { api } from "@/lib/api-client";
import { slugify } from "@/components/catalog/utils";
import { opt, stockErrorMessage } from "@/components/inventory/feedback";

export interface CategoryRow {
  id: string; parent_id: string | null; name: string; slug: string; description: string | null; icon: string | null; sort_order: number; is_active: boolean;
  default_internal_cost_percent: number | null; equipment_count: number;
}

interface Node extends CategoryRow { children: Node[]; depth: number }

function buildTree(rows: CategoryRow[]): Node[] {
  const ids = new Set(rows.map((r) => r.id));
  const nodes = new Map<string, Node>(rows.map((r) => [r.id, { ...r, children: [], depth: 0 }]));
  const roots: Node[] = [];
  for (const n of nodes.values()) {
    if (n.parent_id && ids.has(n.parent_id)) nodes.get(n.parent_id)!.children.push(n);
    else roots.push(n);
  }
  const sort = (list: Node[], depth: number) => { list.sort((a, b) => a.sort_order - b.sort_order || a.name.localeCompare(b.name)); for (const n of list) { n.depth = depth; sort(n.children, depth + 1); } };
  sort(roots, 0);
  return roots;
}

function descendants(rows: CategoryRow[], id: string): Set<string> {
  const out = new Set<string>([id]);
  let grew = true;
  while (grew) { grew = false; for (const r of rows) if (r.parent_id && out.has(r.parent_id) && !out.has(r.id)) { out.add(r.id); grew = true; } }
  return out;
}

export function CategoryDialog({ categories, category, parentId, trigger }: { categories: CategoryRow[]; category?: CategoryRow; parentId?: string; trigger?: React.ReactNode }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [name, setName] = useState(category?.name ?? "");
  const blocked = useMemo(() => (category ? descendants(categories, category.id) : new Set<string>()), [categories, category]);
  const parents = useMemo(() => {
    const out: { id: string; label: string }[] = [];
    const walk = (list: Node[]) => { for (const n of list) { if (!blocked.has(n.id)) out.push({ id: n.id, label: `${"— ".repeat(n.depth)}${n.name}` }); walk(n.children); } };
    walk(buildTree(categories));
    return out;
  }, [categories, blocked]);

  const submit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    const pct = opt(fd.get("pct"));
    const body = {
      name: name.trim(), slug: opt(fd.get("slug")), parentId: opt(fd.get("parentId")) ?? null, description: opt(fd.get("description")) ?? null, icon: opt(fd.get("icon")) ?? null,
      sortOrder: Number(fd.get("sortOrder") || 0), defaultInternalCostPercent: pct ? Number(pct) : null, isActive: fd.get("isActive") === "on",
    };
    setBusy(true); setError(null);
    try {
      if (category) await api.patch(`/api/v1/categories/${category.id}`, body);
      else await api.post("/api/v1/categories", body, { idempotencyKey: crypto.randomUUID() });
      toast.success(category ? "Category updated" : "Category created");
      setOpen(false); if (!category) setName(""); router.refresh();
    } catch (err) { setError(stockErrorMessage(err)); } finally { setBusy(false); }
  };
  return (
    <Dialog open={open} onOpenChange={(o) => { setOpen(o); setError(null); }}>
      <DialogTrigger asChild>{trigger ?? <Button variant="accent" leftIcon={<Plus className="h-4 w-4" />}>New category</Button>}</DialogTrigger>
      <DialogContent title={category ? `Edit ${category.name}` : "New category"}>
        <form onSubmit={submit} className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Name" required htmlFor="ct-name"><Input id="ct-name" value={name} onChange={(e) => setName(e.target.value)} required maxLength={120} /></Field>
            <Field label="Slug" htmlFor="ct-slug" hint={category ? undefined : `Default: ${slugify(name) || "—"}`}><Input id="ct-slug" name="slug" defaultValue={category?.slug ?? ""} pattern="[a-z0-9]+(-[a-z0-9]+)*" placeholder={slugify(name)} /></Field>
            <Field label="Parent" htmlFor="ct-parent" className="sm:col-span-2"><Select id="ct-parent" name="parentId" defaultValue={category?.parent_id ?? parentId ?? ""}><option value="">— Top level —</option>{parents.map((p) => <option key={p.id} value={p.id}>{p.label}</option>)}</Select></Field>
            <Field label="Sort order" htmlFor="ct-sort"><Input id="ct-sort" name="sortOrder" type="number" min={0} defaultValue={category?.sort_order ?? 0} /></Field>
            <Field label="Internal cost (% of daily price)" htmlFor="ct-pct" hint="Empty = company policy"><Input id="ct-pct" name="pct" type="number" step="0.01" min={0} max={100} defaultValue={category?.default_internal_cost_percent ?? ""} /></Field>
            <Field label="Icon (lucide name)" htmlFor="ct-icon"><Input id="ct-icon" name="icon" defaultValue={category?.icon ?? ""} placeholder="speaker" /></Field>
            <div className="flex items-end pb-2"><Checkbox name="isActive" defaultChecked={category?.is_active ?? true} label="Active" /></div>
            <Field label="Description" htmlFor="ct-desc" className="sm:col-span-2"><Textarea id="ct-desc" name="description" rows={2} defaultValue={category?.description ?? ""} /></Field>
          </div>
          {error ? <p className="text-sm text-danger-500">{error}</p> : null}
          <div className="flex justify-end gap-2"><Button variant="secondary" onClick={() => setOpen(false)}>Cancel</Button><Button type="submit" variant="accent" loading={busy}>{category ? "Save" : "Create"}</Button></div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function CategoryTree({ categories, canWrite }: { categories: CategoryRow[]; canWrite: boolean }) {
  const router = useRouter();
  const tree = useMemo(() => buildTree(categories), [categories]);
  const [busy, setBusy] = useState<string | null>(null);
  const toggle = async (c: CategoryRow) => {
    setBusy(c.id);
    try { await api.patch(`/api/v1/categories/${c.id}`, { isActive: !c.is_active }); toast.success(c.is_active ? "Category deactivated" : "Category activated"); router.refresh(); }
    catch (err) { toast.error(stockErrorMessage(err)); } finally { setBusy(null); }
  };
  const remove = async (c: CategoryRow) => {
    if (!confirm(`Delete “${c.name}”?`)) return;
    setBusy(c.id);
    try { await api.delete(`/api/v1/categories/${c.id}`); toast.success("Category deleted"); router.refresh(); }
    catch (err) { toast.error(stockErrorMessage(err)); } finally { setBusy(null); }
  };
  if (!categories.length) return <EmptyState icon={<FolderTree className="h-5 w-5" />} title="No categories yet" description={canWrite ? "Create a top-level category such as Sound, Lighting or Furniture." : undefined} />;

  const rows: Node[] = [];
  const flatten = (list: Node[]) => { for (const n of list) { rows.push(n); flatten(n.children); } };
  flatten(tree);
  return (
    <Panel>
      <ul className="divide-y divide-line">
        {rows.map((c) => (
          <li key={c.id} className={cn("flex flex-wrap items-center justify-between gap-3 px-5 py-3", !c.is_active && "opacity-60")}>
            <div className="flex min-w-0 items-center gap-2" style={{ paddingLeft: c.depth * 24 }}>
              {c.depth > 0 ? <ChevronRight className="h-3.5 w-3.5 shrink-0 text-neutral-400" /> : null}
              <span className="min-w-0">
                <Link href={`/rental/catalog?categoryId=${c.id}`} className="font-semibold text-strong hover:underline">{c.name}</Link>
                <span className="block font-mono text-[11px] text-muted">{c.slug} · order {c.sort_order}</span>
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Badge tone="neutral">{c.equipment_count} item{c.equipment_count === 1 ? "" : "s"}</Badge>
              {c.default_internal_cost_percent != null ? <Badge tone="voltage">{c.default_internal_cost_percent} % internal</Badge> : null}
              {!c.is_active ? <Badge tone="danger">Inactive</Badge> : null}
              {canWrite ? (
                <>
                  <CategoryDialog categories={categories} parentId={c.id} trigger={<Button size="sm" variant="ghost" leftIcon={<Plus className="h-3.5 w-3.5" />}>Sub-category</Button>} />
                  <CategoryDialog categories={categories} category={c} trigger={<Button size="sm" variant="ghost" leftIcon={<Pencil className="h-3.5 w-3.5" />}>Edit</Button>} />
                  <Button size="sm" variant="secondary" loading={busy === c.id} onClick={() => toggle(c)}>{c.is_active ? "Deactivate" : "Activate"}</Button>
                  {c.equipment_count === 0 && c.children.length === 0 ? <Button size="sm" variant="ghost" aria-label="Delete category" onClick={() => remove(c)}><Trash2 className="h-3.5 w-3.5" /></Button> : null}
                </>
              ) : null}
            </div>
          </li>
        ))}
      </ul>
    </Panel>
  );
}
