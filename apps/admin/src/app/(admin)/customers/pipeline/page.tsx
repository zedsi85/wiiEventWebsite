import { PageHeader } from "@wiievent/ui";
import { requirePermission, hasPermission } from "@/server/auth/session";
import { leadPipeline } from "@/server/modules/crm/service";
import type { SearchParams } from "@/lib/search-params";
import { PipelineBoard } from "./pipeline-board";

export const metadata = { title: "CRM pipeline" };
export const dynamic = "force-dynamic";

export default async function PipelinePage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const sp = await searchParams;
  const { db, actor } = await requirePermission("crm.leads.read");
  const division = sp.division === "RENTAL" || sp.division === "EVENT_PRODUCTION" ? sp.division : undefined;
  const leads = await leadPipeline(db, division);
  return (
    <>
      <PageHeader eyebrow="Customers" title="CRM pipeline" description="Rental and event leads from the website, phone, e-mail and partners. Drag is not needed: use the stage menu on each card." />
      <PipelineBoard leads={leads as never} division={division ?? ""} canWrite={hasPermission(actor, "crm.leads.write")} />
    </>
  );
}
