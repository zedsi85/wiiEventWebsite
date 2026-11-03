"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Pencil, Plus, Trash2 } from "lucide-react";
import { Badge, Button, Checkbox, Dialog, DialogContent, DialogTrigger, Field, Input, Panel, PanelBody, PanelHeader, Select, Textarea } from "@wiievent/ui";
import { api, errorMessage } from "@/lib/api-client";
import { money } from "@/lib/format";

type Opt = { id: string; label: string };
export interface ExpenseLookups { categories: Opt[]; projects: Opt[]; orders: Opt[]; suppliers: Opt[]; accounts: (Opt & { isDefault: boolean })[] }
export interface ExpenseRecord {
  id: string; expense_number: string; status: string; category_id: string | null; description: string; amount: number; tax_amount: number; total: number | null; currency: string;
  expense_date: string; supplier_id: string | null; event_project_id: string | null; rental_order_id: string | null; budget_item_id: string | null; receipt_path: string | null;
  rejection_reason: string | null; notes: string | null; created_by: string | null;
  category: { id: string; code: string; name: string } | null; supplier: { id: string; name: string } | null;
  event_project: { id: string; project_number: string; title: string } | null; rental_order: { id: string; order_number: string } | null; budget_item: { id: string; description: string } | null;
}

const todayIso = () => new Date().toLocaleDateString("en-CA", { timeZone: "Africa/Tunis" });

/** Create (no `expense`) or edit an expense. Controlled when `open`/`onOpenChange` are given. */
export function ExpenseFormDialog({ lookups, expense, open, onOpenChange, trigger }: { lookups: ExpenseLookups; expense?: ExpenseRecord; open: boolean; onOpenChange: (o: boolean) => void; trigger?: React.ReactNode }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [link, setLink] = useState<"none" | "project" | "order">(expense?.event_project_id ? "project" : expense?.rental_order_id ? "order" : "none");
  const [projectId, setProjectId] = useState(expense?.event_project_id ?? "");
  const [budgetItems, setBudgetItems] = useState<{ id: string; description: string; category: string }[]>([]);
  const [amount, setAmount] = useState(expense ? Number(expense.amount).toFixed(3) : "");
  const [taxPct, setTaxPct] = useState("");
  const [tax, setTax] = useState(expense ? Number(expense.tax_amount).toFixed(3) : "0.000");
  const [file, setFile] = useState<File | null>(null);

  useEffect(() => {
    if (!open || link !== "project" || !projectId) { setBudgetItems([]); return; }
    let cancelled = false;
    api.get<{ data: { id: string; description: string; category: string }[] }>(`/api/v1/expenses/budget-items?projectId=${projectId}`)
      .then((r) => !cancelled && setBudgetItems(r.data)).catch(() => !cancelled && setBudgetItems([]));
    return () => { cancelled = true; };
  }, [open, link, projectId]);

  const applyTaxPct = (pct: string) => {
    setTaxPct(pct);
    const a = Number(amount.replace(",", "."));
    if (pct !== "" && Number.isFinite(a)) setTax(((Math.round(a * 1000) * Number(pct)) / 100 / 1000).toFixed(3));
  };

  const submit = async (e: React.FormEvent<HTMLFormElement>, submitAfter = false) => {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    const s = (k: string) => { const v = fd.get(k); return typeof v === "string" && v.trim() ? v.trim() : null; };
    setBusy(true); setError(null);
    try {
      const body = {
        categoryId: s("categoryId"), description: s("description") ?? "", amount: amount.replace(",", "."), taxAmount: (tax || "0").replace(",", "."), expenseDate: s("expenseDate") ?? undefined,
        supplierId: s("supplierId"), eventProjectId: link === "project" ? projectId || null : null, rentalOrderId: link === "order" ? s("rentalOrderId") : null,
        budgetItemId: link === "project" ? s("budgetItemId") : null, notes: s("notes"),
      };
      let id = expense?.id;
      if (expense) await api.patch(`/api/v1/expenses/${expense.id}`, body);
      else id = (await api.post<{ data: { id: string } }>("/api/v1/expenses", { ...body, submit: submitAfter }, { idempotencyKey: crypto.randomUUID() })).data.id;
      if (file && id) {
        const form = new FormData(); form.set("file", file);
        const res = await fetch(`/api/v1/expenses/${id}/receipt`, { method: "POST", body: form, credentials: "same-origin" });
        if (!res.ok) toast.error(`Expense saved but the receipt upload failed: ${((await res.json().catch(() => null)) as { error?: { message?: string } } | null)?.error?.message ?? res.status}`);
      }
      toast.success(expense ? "Expense updated" : submitAfter ? "Expense submitted for approval" : "Expense saved as draft");
      onOpenChange(false); setFile(null); router.refresh();
    } catch (err) { setError(errorMessage(err)); } finally { setBusy(false); }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      {trigger ? <DialogTrigger asChild>{trigger}</DialogTrigger> : null}
      <DialogContent title={expense ? `Edit ${expense.expense_number}` : "New expense"} size="lg">
        <form onSubmit={(e) => submit(e, (e.nativeEvent as SubmitEvent).submitter?.getAttribute("data-submit") === "1")} className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Description" required htmlFor="ex-desc" className="sm:col-span-2"><Input id="ex-desc" name="description" defaultValue={expense?.description ?? ""} required maxLength={500} /></Field>
            <Field label="Category" htmlFor="ex-cat"><Select id="ex-cat" name="categoryId" defaultValue={expense?.category_id ?? ""}><option value="">—</option>{lookups.categories.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}</Select></Field>
            <Field label="Date" htmlFor="ex-date"><Input id="ex-date" type="date" name="expenseDate" defaultValue={expense?.expense_date ?? todayIso()} /></Field>
            <Field label="Net amount (HT)" required htmlFor="ex-amt"><Input id="ex-amt" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} required className="num" placeholder="0.000" /></Field>
            <div className="grid grid-cols-[90px_1fr] gap-2">
              <Field label="VAT %" htmlFor="ex-taxpct"><Select id="ex-taxpct" value={taxPct} onChange={(e) => applyTaxPct(e.target.value)}><option value="">—</option>{["19", "13", "7", "0"].map((p) => <option key={p} value={p}>{p} %</option>)}</Select></Field>
              <Field label="VAT amount" htmlFor="ex-tax"><Input id="ex-tax" inputMode="decimal" value={tax} onChange={(e) => { setTax(e.target.value); setTaxPct(""); }} className="num" /></Field>
            </div>
            <Field label="Supplier" htmlFor="ex-sup" className="sm:col-span-2"><Select id="ex-sup" name="supplierId" defaultValue={expense?.supplier_id ?? ""}><option value="">—</option>{lookups.suppliers.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}</Select></Field>
            <Field label="Charge to" htmlFor="ex-link">
              <Select id="ex-link" value={link} onChange={(e) => setLink(e.target.value as typeof link)}><option value="none">Overhead (no project)</option><option value="project">Event project</option><option value="order">Rental order</option></Select>
            </Field>
            {link === "project" ? (
              <Field label="Event project" required htmlFor="ex-proj"><Select id="ex-proj" value={projectId} onChange={(e) => setProjectId(e.target.value)} required><option value="">Choose…</option>{lookups.projects.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}</Select></Field>
            ) : link === "order" ? (
              <Field label="Rental order" required htmlFor="ex-order"><Select id="ex-order" name="rentalOrderId" defaultValue={expense?.rental_order_id ?? ""} required><option value="">Choose…</option>{lookups.orders.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}</Select></Field>
            ) : <div />}
            {link === "project" && budgetItems.length ? (
              <Field label="Budget item" htmlFor="ex-bi" className="sm:col-span-2"><Select id="ex-bi" name="budgetItemId" defaultValue={expense?.budget_item_id ?? ""}><option value="">—</option>{budgetItems.map((b) => <option key={b.id} value={b.id}>{b.description} ({b.category.toLowerCase()})</option>)}</Select></Field>
            ) : null}
            <Field label="Receipt (PDF or image)" htmlFor="ex-file" className="sm:col-span-2" hint={expense?.receipt_path ? "A receipt is attached; choosing a file replaces it." : "Optional — stored in the private documents bucket."}>
              <Input id="ex-file" type="file" accept="application/pdf,image/png,image/jpeg,image/webp" onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
            </Field>
            <Field label="Notes" htmlFor="ex-notes" className="sm:col-span-2"><Textarea id="ex-notes" name="notes" rows={2} defaultValue={expense?.notes ?? ""} /></Field>
          </div>
          {error ? <p className="text-sm text-danger-500">{error}</p> : null}
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => onOpenChange(false)}>Cancel</Button>
            {expense ? <Button type="submit" loading={busy}>Save</Button> : (
              <><Button type="submit" variant="secondary" loading={busy}>Save draft</Button><Button type="submit" variant="accent" data-submit="1" loading={busy}>Save & submit</Button></>
            )}
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function ExpenseFormButton({ lookups }: { lookups: ExpenseLookups }) {
  const [open, setOpen] = useState(false);
  return <ExpenseFormDialog lookups={lookups} open={open} onOpenChange={setOpen} trigger={<Button variant="accent" leftIcon={<Plus className="h-4 w-4" />}>New expense</Button>} />;
}

/* ───────────── Categories ───────────── */

interface Category { id: string; code: string; name: string; is_active: boolean }

export function CategoriesPanel({ categories, canWrite }: { categories: Category[]; canWrite: boolean }) {
  const router = useRouter();
  const [editing, setEditing] = useState<Category | null>(null);
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [active, setActive] = useState(true);
  const openFor = (c: Category | null) => { setEditing(c); setActive(c?.is_active ?? true); setError(null); setOpen(true); };
  const submit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    const body = { code: String(fd.get("code") ?? "").trim(), name: String(fd.get("name") ?? "").trim(), isActive: active };
    setBusy(true); setError(null);
    try {
      if (editing) await api.patch(`/api/v1/expenses/categories/${editing.id}`, body); else await api.post("/api/v1/expenses/categories", body);
      toast.success("Category saved"); setOpen(false); router.refresh();
    } catch (err) { setError(errorMessage(err)); } finally { setBusy(false); }
  };
  const remove = async (c: Category) => {
    if (!confirm(`Delete category ${c.name}?`)) return;
    try { await api.delete(`/api/v1/expenses/categories/${c.id}`); toast.success("Category deleted"); router.refresh(); } catch (err) { toast.error(errorMessage(err)); }
  };
  return (
    <Panel>
      <PanelHeader title="Expense categories" description="The category code is used as the cost category on project cost allocations."
        actions={canWrite ? <Button size="sm" variant="secondary" leftIcon={<Plus className="h-3.5 w-3.5" />} onClick={() => openFor(null)}>Add category</Button> : null} />
      <PanelBody>
        <ul className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
          {categories.map((c) => (
            <li key={c.id} className="flex items-center justify-between gap-2 rounded-[12px] border border-line px-3 py-2">
              <span className="min-w-0 text-sm"><span className="font-semibold text-strong">{c.name}</span> <span className="font-mono text-[11px] text-muted">{c.code}</span>{!c.is_active ? <Badge tone="neutral" className="ml-2">Inactive</Badge> : null}</span>
              {canWrite ? <span className="flex shrink-0 gap-1"><Button size="sm" variant="ghost" aria-label={`Edit ${c.name}`} onClick={() => openFor(c)}><Pencil className="h-3.5 w-3.5" /></Button><Button size="sm" variant="ghost" aria-label={`Delete ${c.name}`} onClick={() => remove(c)}><Trash2 className="h-3.5 w-3.5" /></Button></span> : null}
            </li>
          ))}
        </ul>
      </PanelBody>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent title={editing ? "Edit category" : "New category"} size="sm">
          <form onSubmit={submit} className="space-y-4">
            <Field label="Code" required htmlFor="cat-code" hint="lowercase, digits, - or _"><Input id="cat-code" name="code" defaultValue={editing?.code ?? ""} required pattern="[a-z0-9_-]+" maxLength={40} /></Field>
            <Field label="Name" required htmlFor="cat-name"><Input id="cat-name" name="name" defaultValue={editing?.name ?? ""} required maxLength={120} /></Field>
            <Checkbox checked={active} onChange={(e) => setActive(e.target.checked)} label="Active" />
            {error ? <p className="text-sm text-danger-500">{error}</p> : null}
            <div className="flex justify-end gap-2"><Button variant="secondary" onClick={() => setOpen(false)}>Cancel</Button><Button type="submit" loading={busy}>Save</Button></div>
          </form>
        </DialogContent>
      </Dialog>
    </Panel>
  );
}

export const expenseTotal = (e: ExpenseRecord) => money(e.total ?? Number(e.amount) + Number(e.tax_amount), e.currency);
