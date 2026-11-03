"use client";

import { useState } from "react";
import { FileText, UserCheck, UserPlus, XCircle } from "lucide-react";
import { Button, Dialog, DialogContent, DialogTrigger, Field, Panel, PanelBody, PanelHeader, Select, Textarea } from "@wiievent/ui";
import { api } from "@/lib/api-client";
import { CustomerPicker, ReasonDialog, useAction } from "@/components/rental/shared";

export function RequestActions({ request, canWrite, canQuote }: { request: { id: string; status: string; customerId: string | null; convertedQuotationId: string | null }; canWrite: boolean; canQuote: boolean }) {
  const { busy, run, router } = useAction();
  const createQuotation = () => run("quote", () => api.post<{ data: { id: string; quotationNumber: string } }>(`/api/v1/rentals/requests/${request.id}/quotation`), (r) => {
    router.push(`/rental/quotations/${r.data.id}`);
    return `Quotation ${r.data.quotationNumber} created`;
  });
  return (
    <>
      {canWrite && request.status === "NEW" ? <Button variant="secondary" loading={busy === "review"} onClick={() => run("review", () => api.patch(`/api/v1/rentals/requests/${request.id}`, { status: "REVIEWING" }), "Marked as reviewing")}>Start review</Button> : null}
      {canWrite ? <ReasonDialog label="Decline" title="Decline request" description="The CRM lead is marked lost with this reason." variant="danger" icon={<XCircle className="h-4 w-4" />} confirmLabel="Decline request" onSubmit={(reason) => run("decline", () => api.post(`/api/v1/rentals/requests/${request.id}/decline`, { reason }), "Request declined")} /> : null}
      {canQuote ? (
        <Button variant="accent" leftIcon={<FileText className="h-4 w-4" />} loading={busy === "quote"} disabled={!request.customerId} title={request.customerId ? undefined : "Identify the customer first"} onClick={createQuotation}>
          {request.convertedQuotationId ? "New quotation" : "Create quotation"}
        </Button>
      ) : null}
    </>
  );
}

export function CustomerBlockActions({ requestId, hasCustomer }: { requestId: string; hasCustomer: boolean }) {
  const { busy, run } = useAction();
  const [open, setOpen] = useState(false);
  const identify = (customerId?: string) => run("identify", async () => { await api.post(`/api/v1/rentals/requests/${requestId}/identify-customer`, customerId ? { customerId } : {}); setOpen(false); }, customerId ? "Customer linked" : "Customer created from the request");
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild><Button size="sm" variant={hasCustomer ? "secondary" : "primary"} leftIcon={<UserCheck className="h-3.5 w-3.5" />}>{hasCustomer ? "Change customer" : "Identify customer"}</Button></DialogTrigger>
      <DialogContent title="Identify customer" description="Link an existing customer, or create one (with its primary contact) from the request details.">
        <div className="space-y-4">
          <CustomerPicker onSelect={(c) => identify(c.id)} />
          {!hasCustomer ? (
            <div className="flex items-center justify-between rounded-[14px] bg-sunken p-3">
              <p className="text-sm text-muted">No match? Create the customer from the request.</p>
              <Button size="sm" variant="primary" leftIcon={<UserPlus className="h-3.5 w-3.5" />} loading={busy === "identify"} onClick={() => identify()}>Create customer</Button>
            </div>
          ) : null}
        </div>
      </DialogContent>
    </Dialog>
  );
}

export function AssignmentPanel({ requestId, assignedTo, internalNotes, users, canWrite }: { requestId: string; assignedTo: string | null; internalNotes: string | null; users: { id: string; full_name: string; email: string }[]; canWrite: boolean }) {
  const { busy, run } = useAction();
  const [notes, setNotes] = useState(internalNotes ?? "");
  const assigned = users.find((u) => u.id === assignedTo);
  return (
    <Panel>
      <PanelHeader title="Follow-up" />
      <PanelBody className="space-y-4">
        <Field label="Assigned to" htmlFor="rq-assign">
          {canWrite ? (
            <Select id="rq-assign" value={assignedTo ?? ""} disabled={busy === "assign"} onChange={(e) => run("assign", () => api.patch(`/api/v1/rentals/requests/${requestId}`, { assignedTo: e.target.value || null }), "Assignment saved")}>
              <option value="">Unassigned</option>
              {users.map((u) => <option key={u.id} value={u.id}>{u.full_name || u.email}</option>)}
              {assignedTo && !assigned ? <option value={assignedTo}>Current assignee</option> : null}
            </Select>
          ) : <p className="text-sm text-strong">{assigned?.full_name ?? (assignedTo ? "Assigned" : "Unassigned")}</p>}
        </Field>
        <Field label="Internal notes" htmlFor="rq-notes">
          <Textarea id="rq-notes" rows={5} value={notes} onChange={(e) => setNotes(e.target.value)} disabled={!canWrite} placeholder="Not visible to the customer" />
        </Field>
        {canWrite ? <div className="flex justify-end"><Button size="sm" variant="primary" loading={busy === "notes"} disabled={notes === (internalNotes ?? "")} onClick={() => run("notes", () => api.patch(`/api/v1/rentals/requests/${requestId}`, { internalNotes: notes.trim() || null }), "Notes saved")}>Save notes</Button></div> : null}
      </PanelBody>
    </Panel>
  );
}
