"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { MoreHorizontal, Paperclip } from "lucide-react";
import { Badge, Button, Dialog, DialogContent, Field, Menu, MenuContent, MenuItem, MenuSeparator, MenuTrigger, Select, statusTone } from "@wiievent/ui";
import { EXPENSE_STATUSES, humanize } from "@wiievent/shared/enums";
import { DataTable, FilterSelect } from "@/components/data/data-table";
import { DateParam, ReasonDialog } from "@/components/finance/controls";
import { api, errorMessage } from "@/lib/api-client";
import { date, money } from "@/lib/format";
import { ExpenseFormDialog, expenseTotal, type ExpenseLookups, type ExpenseRecord } from "./expense-dialogs";

interface Perms { write: boolean; approve: boolean }

function RowActions({ e, perms, lookups, userId }: { e: ExpenseRecord; perms: Perms; lookups: ExpenseLookups; userId: string }) {
  const router = useRouter();
  const [dialog, setDialog] = useState<null | "edit" | "reject" | "pay">(null);
  const [account, setAccount] = useState(lookups.accounts.find((a) => a.isDefault)?.id ?? lookups.accounts[0]?.id ?? "");
  const [busy, setBusy] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const transition = async (status: string, extra: Record<string, unknown> = {}) => {
    setBusy(true);
    try { await api.post(`/api/v1/expenses/${e.id}/transition`, { status, ...extra }); toast.success(`Expense ${humanize(status).toLowerCase()}`); router.refresh(); return true; }
    catch (err) { toast.error(errorMessage(err)); return false; } finally { setBusy(false); }
  };
  const openReceipt = async () => {
    const win = window.open("about:blank", "_blank");
    try { const r = await api.get<{ data: { url: string } }>(`/api/v1/expenses/${e.id}/receipt`); if (win) win.location.href = r.data.url; } catch (err) { win?.close(); toast.error(errorMessage(err)); }
  };
  const upload = async (file: File | undefined) => {
    if (!file) return;
    const fd = new FormData(); fd.set("file", file);
    const res = await fetch(`/api/v1/expenses/${e.id}/receipt`, { method: "POST", body: fd, credentials: "same-origin" });
    if (res.ok) { toast.success("Receipt attached"); router.refresh(); } else toast.error(((await res.json().catch(() => null)) as { error?: { message?: string } } | null)?.error?.message ?? "Upload failed");
    if (fileRef.current) fileRef.current.value = "";
  };
  const remove = async () => {
    if (!confirm(`Delete ${e.expense_number}?`)) return;
    try { await api.delete(`/api/v1/expenses/${e.id}`); toast.success("Expense deleted"); router.refresh(); } catch (err) { toast.error(errorMessage(err)); }
  };
  const editable = perms.write && ["DRAFT", "SUBMITTED", "REJECTED"].includes(e.status);
  const items: React.ReactNode[] = [];
  if (editable) items.push(<MenuItem key="edit" onSelect={() => setDialog("edit")}>Edit</MenuItem>);
  if (perms.write && (e.status === "DRAFT" || e.status === "REJECTED")) items.push(<MenuItem key="submit" onSelect={() => void transition("SUBMITTED")}>Submit for approval</MenuItem>);
  if (perms.write && e.status === "SUBMITTED" && e.created_by === userId) items.push(<MenuItem key="draft" onSelect={() => void transition("DRAFT")}>Withdraw to draft</MenuItem>);
  if (perms.approve && (e.status === "SUBMITTED" || e.status === "DRAFT")) items.push(<MenuItem key="approve" onSelect={() => void transition("APPROVED")}>Approve</MenuItem>);
  if (perms.approve && e.status === "SUBMITTED") items.push(<MenuItem key="reject" destructive onSelect={() => setDialog("reject")}>Reject…</MenuItem>);
  if (perms.approve && e.status === "APPROVED") items.push(<MenuItem key="pay" onSelect={() => setDialog("pay")}>Mark as paid…</MenuItem>);
  if (perms.write) items.push(<MenuItem key="upload" onSelect={() => fileRef.current?.click()}>{e.receipt_path ? "Replace receipt" : "Upload receipt"}</MenuItem>);
  if (e.receipt_path) items.push(<MenuItem key="view" onSelect={() => void openReceipt()}>View receipt</MenuItem>);
  if (perms.write && (e.status === "DRAFT" || e.status === "REJECTED")) items.push(<MenuSeparator key="sep" />, <MenuItem key="delete" destructive onSelect={() => void remove()}>Delete</MenuItem>);

  return (
    <span onClick={(ev) => ev.stopPropagation()}>
      <input ref={fileRef} type="file" className="hidden" accept="application/pdf,image/png,image/jpeg,image/webp" onChange={(ev) => void upload(ev.target.files?.[0])} />
      {items.length ? (
        <Menu>
          <MenuTrigger asChild><Button size="sm" variant="ghost" loading={busy} aria-label={`Actions for ${e.expense_number}`}><MoreHorizontal className="h-4 w-4" /></Button></MenuTrigger>
          <MenuContent>{items}</MenuContent>
        </Menu>
      ) : null}
      {dialog === "edit" ? <ExpenseFormDialog lookups={lookups} expense={e} open onOpenChange={(o) => !o && setDialog(null)} /> : null}
      {dialog === "reject" ? (
        <RejectDialog onClose={() => setDialog(null)} onConfirm={async (reason) => { await api.post(`/api/v1/expenses/${e.id}/transition`, { status: "REJECTED", reason }); toast.success("Expense rejected"); setDialog(null); router.refresh(); }} />
      ) : null}
      {dialog === "pay" ? (
        <Dialog open onOpenChange={(o) => !o && setDialog(null)}>
          <DialogContent title={`Pay ${e.expense_number}`} description={`${expenseTotal(e)} TTC — creates an EXPENSE ledger entry on the chosen account.`} size="sm">
            <div className="space-y-4">
              <Field label="Paid from" htmlFor="ex-pay-acct"><Select id="ex-pay-acct" value={account} onChange={(ev) => setAccount(ev.target.value)}>{lookups.accounts.map((a) => <option key={a.id} value={a.id}>{a.label}</option>)}</Select></Field>
              <div className="flex justify-end gap-2"><Button variant="secondary" onClick={() => setDialog(null)}>Cancel</Button><Button variant="accent" loading={busy} onClick={async () => { if (await transition("PAID", { accountId: account || undefined })) setDialog(null); }}>Mark as paid</Button></div>
            </div>
          </DialogContent>
        </Dialog>
      ) : null}
    </span>
  );
}

function RejectDialog({ onClose, onConfirm }: { onClose: () => void; onConfirm: (reason: string) => Promise<void> }) {
  return (
    <ReasonDialog open onOpenChange={(o) => !o && onClose()} title="Reject expense" description="The submitter sees the reason and can correct and resubmit." confirmLabel="Reject"
      onConfirm={onConfirm} />
  );
}

export function ExpensesTable(props: { rows: ExpenseRecord[]; total: number; page: number; pageSize: number; sort?: string; order?: "asc" | "desc"; perms: Perms; lookups: ExpenseLookups; userId: string }) {
  const { perms, lookups, userId, ...table } = props;
  return (
    <DataTable<ExpenseRecord>
      {...table}
      rowKey={(r) => r.id}
      searchPlaceholder="Search number or description…"
      filters={
        <>
          <FilterSelect param="status" label="Status" options={EXPENSE_STATUSES.map((s) => ({ value: s, label: humanize(s) }))} />
          <FilterSelect param="categoryId" label="Category" options={lookups.categories.map((c) => ({ value: c.id, label: c.label }))} />
          <FilterSelect param="eventProjectId" label="Project" options={lookups.projects.map((c) => ({ value: c.id, label: c.label }))} />
          <FilterSelect param="rentalOrderId" label="Order" options={lookups.orders.map((c) => ({ value: c.id, label: c.label }))} />
          <DateParam param="from" label="From" />
          <DateParam param="to" label="To" />
        </>
      }
      emptyTitle="No expenses"
      emptyDescription="Record fuel, catering, subcontracting and other costs; charge them to a project or rental order."
      columns={[
        { key: "expense_number", header: "Expense", sortable: true, cell: (r) => (
          <span className="block min-w-0">
            <span className="block font-semibold text-strong">{r.description}{r.receipt_path ? <Paperclip className="ml-1.5 inline h-3.5 w-3.5 text-muted" aria-label="Receipt attached" /> : null}</span>
            <span className="block font-mono text-[11px] text-muted">{r.expense_number}{r.category ? ` · ${r.category.name}` : ""}</span>
            {r.status === "REJECTED" && r.rejection_reason ? <span className="block text-[11px] text-danger-500">Rejected: {r.rejection_reason}</span> : null}
          </span>
        ) },
        { key: "expense_date", header: "Date", sortable: true, cell: (r) => <span className="num text-xs">{date(r.expense_date)}</span> },
        { key: "charged", header: "Charged to", cell: (r) => r.event_project ? <Link href={`/events/projects/${r.event_project.id}`} className="text-xs text-voltage-600 hover:underline">{r.event_project.project_number}{r.budget_item ? ` · ${r.budget_item.description}` : ""}</Link>
          : r.rental_order ? <Link href={`/rental/orders/${r.rental_order.id}`} className="text-xs text-voltage-600 hover:underline">{r.rental_order.order_number}</Link> : <span className="text-xs text-muted">Overhead</span> },
        { key: "supplier", header: "Supplier", cell: (r) => <span className="text-xs">{r.supplier?.name ?? "—"}</span> },
        { key: "amount", header: "Net", sortable: true, align: "right", cell: (r) => <span className="num">{money(r.amount, r.currency)}</span> },
        { key: "total", header: "Total TTC", sortable: true, align: "right", cell: (r) => <span className="num font-semibold">{expenseTotal(r)}</span> },
        { key: "status", header: "Status", sortable: true, cell: (r) => <Badge tone={statusTone(r.status)}>{humanize(r.status)}</Badge> },
        { key: "actions", header: "", align: "right", cell: (r) => <RowActions e={r} perms={perms} lookups={lookups} userId={userId} /> },
      ]}
    />
  );
}
