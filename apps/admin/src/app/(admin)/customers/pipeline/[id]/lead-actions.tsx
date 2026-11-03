"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Button, Field, Menu, MenuContent, MenuItem, MenuTrigger, Select, Textarea } from "@wiievent/ui";
import { LEAD_TRANSITIONS, humanize, type LeadStatus } from "@wiievent/shared/enums";
import { api, errorMessage } from "@/lib/api-client";

export function LeadActions({ lead }: { lead: { id: string; status: LeadStatus; division: string; convertedEventProjectId: string | null; convertedRentalRequestId: string | null } }) {
  const router = useRouter();
  const next = LEAD_TRANSITIONS[lead.status];
  const move = async (status: LeadStatus) => {
    const reason = status === "LOST" ? prompt("Reason for losing this lead?") ?? undefined : undefined;
    try { await api.post(`/api/v1/leads/${lead.id}/transition`, { status, reason }); toast.success(`Lead moved to ${humanize(status)}`); router.refresh(); } catch (e) { toast.error(errorMessage(e)); }
  };
  if (!next.length) return null;
  return (
    <Menu>
      <MenuTrigger asChild><Button variant="primary">Move stage ▾</Button></MenuTrigger>
      <MenuContent>{next.map((s) => <MenuItem key={s} onSelect={() => move(s)} destructive={s === "LOST"}>{humanize(s)}</MenuItem>)}</MenuContent>
    </Menu>
  );
}

export function LeadActivityForm({ leadId }: { leadId: string }) {
  const router = useRouter();
  const [type, setType] = useState("NOTE");
  const [body, setBody] = useState("");
  const [busy, setBusy] = useState(false);
  const submit = async () => {
    if (!body.trim()) return;
    setBusy(true);
    try { await api.post(`/api/v1/leads/${leadId}/activities`, { type, body: body.trim() }); setBody(""); router.refresh(); }
    catch (e) { toast.error(errorMessage(e)); } finally { setBusy(false); }
  };
  return (
    <div className="space-y-2">
      <div className="grid grid-cols-[140px_1fr] gap-2">
        <Field label="Type" htmlFor="act-type"><Select id="act-type" value={type} onChange={(e) => setType(e.target.value)} className="h-10">{["NOTE", "CALL", "EMAIL", "MEETING", "TASK"].map((t) => <option key={t} value={t}>{humanize(t)}</option>)}</Select></Field>
        <Field label="Details" htmlFor="act-body"><Textarea id="act-body" rows={2} value={body} onChange={(e) => setBody(e.target.value)} placeholder="Called Leila, waiting for venue confirmation…" /></Field>
      </div>
      <div className="flex justify-end"><Button size="sm" variant="primary" loading={busy} disabled={!body.trim()} onClick={submit}>Log activity</Button></div>
    </div>
  );
}
