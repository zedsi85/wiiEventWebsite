"use client";

import { useState } from "react";
import { toast } from "sonner";
import { ArrowRightCircle, UserPlus, XCircle } from "lucide-react";
import { Button, Checkbox, Dialog, DialogContent, Field, Textarea } from "@wiievent/ui";
import { api, errorMessage } from "@/lib/api-client";
import { CustomerPicker, PersonSelect, ReasonDialog, useMutate, type PersonOption } from "@/components/events/ui";

export function BriefActions({ briefId, people, assignedTo, canWrite, canConvert, customer, defaultSalesOwner }: {
  briefId: string; people: PersonOption[]; assignedTo: string | null; canWrite: boolean; canConvert: boolean; customer: { id: string; label: string } | null; defaultSalesOwner: string;
}) {
  const { busy, run, router } = useMutate();
  const [assignOpen, setAssignOpen] = useState(false);
  const [assignee, setAssignee] = useState(assignedTo ?? "");
  const [convertOpen, setConvertOpen] = useState(false);
  const [useExisting, setUseExisting] = useState(Boolean(customer));
  const [customerId, setCustomerId] = useState<string | null>(customer?.id ?? null);
  const [pm, setPm] = useState("");
  const [sales, setSales] = useState(defaultSalesOwner);
  const [converting, setConverting] = useState(false);

  const convert = async () => {
    if (useExisting && !customerId) { toast.error("Pick a customer or choose “create from brief”"); return; }
    setConverting(true);
    try {
      const res = await api.post<{ data: { id: string } }>(`/api/v1/events/briefs/${briefId}/convert`, {
        customerId: useExisting ? customerId : undefined, projectManagerId: pm || undefined, salesOwnerId: sales || undefined,
      });
      toast.success("Project created");
      router.push(`/events/projects/${res.data.id}`);
      router.refresh();
    } catch (e) { toast.error(errorMessage(e)); } finally { setConverting(false); }
  };

  return (
    <>
      {canWrite ? (
        <>
          <Button variant="secondary" leftIcon={<UserPlus className="h-4 w-4" />} onClick={() => setAssignOpen(true)}>Assign</Button>
          <Dialog open={assignOpen} onOpenChange={setAssignOpen}>
            <DialogContent title="Assign brief" description="The assignee becomes the lead owner and the brief moves to Reviewing.">
              <div className="space-y-4">
                <Field label="Assignee"><PersonSelect people={people} value={assignee} onChange={setAssignee} /></Field>
                <div className="flex justify-end gap-2">
                  <Button variant="secondary" onClick={() => setAssignOpen(false)}>Cancel</Button>
                  <Button variant="primary" loading={busy} onClick={async () => { const r = await run(() => api.post(`/api/v1/events/briefs/${briefId}/assign`, { userId: assignee || null }), "Brief assigned"); if (r) setAssignOpen(false); }}>Save</Button>
                </div>
              </div>
            </DialogContent>
          </Dialog>
          <ReasonDialog
            trigger={<Button variant="ghost" leftIcon={<XCircle className="h-4 w-4" />}>Decline</Button>}
            title="Decline brief" description="The related lead is marked lost with this reason."
            submitLabel="Decline brief" success="Brief declined"
            onSubmit={(reason) => api.post(`/api/v1/events/briefs/${briefId}/decline`, { reason })}
          />
        </>
      ) : null}
      {canConvert ? (
        <>
          <Button variant="accent" leftIcon={<ArrowRightCircle className="h-4 w-4" />} onClick={() => setConvertOpen(true)}>Convert to project</Button>
          <Dialog open={convertOpen} onOpenChange={setConvertOpen}>
            <DialogContent title="Convert to project" description="Creates the event project in Briefing, links the customer and qualifies the lead." size="lg">
              <div className="space-y-4">
                <div className="flex flex-wrap gap-4">
                  <Checkbox checked={useExisting} onChange={(e) => setUseExisting(e.target.checked)} label="Use an existing customer" />
                </div>
                {useExisting ? (
                  <Field label="Customer" required><CustomerPicker value={customerId} initialLabel={customer?.label} onChange={(id) => setCustomerId(id)} /></Field>
                ) : <p className="rounded-[14px] bg-sunken px-3 py-2 text-sm text-muted">A customer and primary contact will be created from the brief&apos;s contact details.</p>}
                <div className="grid gap-4 sm:grid-cols-2">
                  <Field label="Project manager"><PersonSelect people={people} value={pm} onChange={setPm} emptyLabel="— Assign later —" /></Field>
                  <Field label="Sales owner"><PersonSelect people={people} value={sales} onChange={setSales} /></Field>
                </div>
                <div className="flex justify-end gap-2">
                  <Button variant="secondary" onClick={() => setConvertOpen(false)}>Cancel</Button>
                  <Button variant="accent" loading={converting} onClick={convert}>Create project</Button>
                </div>
              </div>
            </DialogContent>
          </Dialog>
        </>
      ) : null}
    </>
  );
}

export function BriefNotes({ briefId, internalNotes, canWrite }: { briefId: string; internalNotes: string | null; canWrite: boolean }) {
  const [value, setValue] = useState(internalNotes ?? "");
  const { busy, run } = useMutate();
  if (!canWrite) return <div><p className="eyebrow">Internal notes</p><p className="mt-1 whitespace-pre-wrap text-sm">{internalNotes ?? "—"}</p></div>;
  return (
    <div className="space-y-2">
      <Field label="Internal notes" htmlFor="brief-internal"><Textarea id="brief-internal" rows={4} value={value} onChange={(e) => setValue(e.target.value)} /></Field>
      <div className="flex justify-end">
        <Button size="sm" variant="secondary" loading={busy} disabled={value === (internalNotes ?? "")} onClick={() => run(() => api.patch(`/api/v1/events/briefs/${briefId}`, { internalNotes: value.trim() || null }), "Notes saved")}>Save notes</Button>
      </div>
    </div>
  );
}
