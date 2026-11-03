"use client";

import Link from "next/link";
import { useState } from "react";
import { toast } from "sonner";
import { Plus } from "lucide-react";
import { Badge, Button, Dialog, DialogContent, EmptyState, Field, Input, Panel, PanelBody, PanelHeader, statusTone } from "@wiievent/ui";
import { humanize } from "@wiievent/shared/enums";
import { api, errorMessage } from "@/lib/api-client";
import { date, money, percent } from "@/lib/format";
import { useMutate } from "@/components/events/ui";

interface ProposalRow {
  id: string; proposal_number: string; status: string; title: string; currency: string; valid_until: string | null; sent_at: string | null; created_at: string;
  current: { id: string; version_number: number; status: string; net_total: number; total: number; expected_margin_percent: number } | null;
}

export function NewProposalButton({ projectId, projectTitle, label = "New proposal" }: { projectId: string; projectTitle: string; label?: string }) {
  const { router } = useMutate();
  const [open, setOpen] = useState(false);
  const [title, setTitle] = useState(projectTitle);
  const [busy, setBusy] = useState(false);
  const create = async () => {
    setBusy(true);
    try {
      const res = await api.post<{ data: { id: string } }>("/api/v1/event-proposals", { projectId, title: title.trim() || undefined });
      toast.success("Proposal created"); router.push(`/events/proposals/${res.data.id}`);
    } catch (e) { toast.error(errorMessage(e)); } finally { setBusy(false); }
  };
  return (
    <>
      <Button variant="accent" size="sm" leftIcon={<Plus className="h-3.5 w-3.5" />} onClick={() => setOpen(true)}>{label}</Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent title="New proposal" description="Creates version 1 as an editable draft with the default validity and terms.">
          <div className="space-y-4">
            <Field label="Title" htmlFor="np-title"><Input id="np-title" value={title} onChange={(e) => setTitle(e.target.value)} /></Field>
            <div className="flex justify-end gap-2"><Button variant="secondary" onClick={() => setOpen(false)}>Cancel</Button><Button variant="accent" loading={busy} onClick={create}>Create</Button></div>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}

export function ProposalsTab({ projectId, projectTitle, proposals, canWrite }: { projectId: string; projectTitle: string; proposals: ProposalRow[]; canWrite: boolean }) {
  return (
    <Panel>
      <PanelHeader title="Proposals" description="Versioned commercial proposals. Approval of a sent proposal creates the budget, planning and requirements." actions={canWrite ? <NewProposalButton projectId={projectId} projectTitle={projectTitle} /> : null} />
      <PanelBody flush>
        {proposals.length === 0 ? <div className="px-5 pb-5"><EmptyState title="No proposal yet" description="Build the first proposal with sections, items, costs and prices." /></div> : (
          <ul className="divide-y divide-line">
            {proposals.map((p) => (
              <li key={p.id}>
                <Link href={`/events/proposals/${p.id}`} className="flex flex-wrap items-center justify-between gap-3 px-5 py-3 hover:bg-neutral-050">
                  <span className="min-w-0">
                    <span className="block text-sm font-semibold text-strong">{p.title}</span>
                    <span className="block font-mono text-[11px] text-muted">{p.proposal_number} · v{p.current?.version_number ?? 1} {p.current ? humanize(p.current.status) : ""} · valid until {date(p.valid_until)}</span>
                  </span>
                  <span className="flex items-center gap-3">
                    <span className="text-right"><span className="block num text-sm text-strong">{money(p.current?.net_total ?? 0, p.currency)}</span><span className="block text-[11px] text-muted">margin {percent(p.current?.expected_margin_percent ?? 0)}</span></span>
                    <Badge tone={statusTone(p.status)}>{humanize(p.status)}</Badge>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </PanelBody>
    </Panel>
  );
}
