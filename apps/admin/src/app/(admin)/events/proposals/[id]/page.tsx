import { requirePermission, hasPermission } from "@/server/auth/session";
import { getProposal, listPeople, listTaxRates } from "@/server/modules/events/service";
import { ProposalBuilder } from "./proposal-builder";

export const dynamic = "force-dynamic";

export default async function ProposalPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ v?: string }> }) {
  const { id } = await params;
  const { v } = await searchParams;
  const { db, actor } = await requirePermission("events.proposals.read");
  const versionId = v && /^[0-9a-f-]{36}$/i.test(v) ? v : undefined;
  const [proposal, taxRates, people] = await Promise.all([getProposal(db, id, versionId), listTaxRates(db), listPeople(db)]);
  return (
    <ProposalBuilder
      proposal={proposal as never}
      taxRates={taxRates.map((t) => ({ id: t.id, label: `${t.name} (${Number(t.rate_percent)} %)`, rate: Number(t.rate_percent), isDefault: t.is_default }))}
      people={people}
      perms={{
        write: hasPermission(actor, "events.proposals.write"), send: hasPermission(actor, "events.proposals.send"), approve: hasPermission(actor, "events.proposals.approve"),
      }}
    />
  );
}
