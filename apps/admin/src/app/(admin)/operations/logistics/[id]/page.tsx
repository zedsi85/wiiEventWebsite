import Link from "next/link";
import { notFound } from "next/navigation";
import { Badge, DescriptionList, PageHeader, Panel, PanelBody, PanelHeader, statusTone } from "@wiievent/ui";
import { humanize, type DeliveryStatus } from "@wiievent/shared/enums";
import { idParam } from "@wiievent/validation";
import { hasPermission, requirePermission } from "@/server/auth/session";
import * as lg from "@/server/modules/operations/service-logistics";
import { formatAddress } from "@/server/modules/operations/helpers";
import { signedDocumentUrl } from "@/server/pdf/storage";
import { dateTime, money } from "@/lib/format";
import { PdfButton } from "@/components/operations/ui";
import { ChecklistPanel, DeliveryTransitions, EditDeliveryDialog, IncidentsPanel, ItemsPanel, ProofPanel, RoutePanel, type Proof } from "./delivery-panels";

export const dynamic = "force-dynamic";

export default async function DeliveryPage({ params }: { params: Promise<{ id: string }> }) {
  const parsed = idParam.safeParse(await params);
  if (!parsed.success) notFound();
  const { db, actor } = await requirePermission("logistics.deliveries.read");
  const d = await lg.getDelivery(db, parsed.data.id);
  const canWrite = hasPermission(actor, "logistics.deliveries.write");
  const [vehicles, drivers] = canWrite ? await Promise.all([lg.vehicleOptions(db), lg.driverOptions(db)]) : [[], []];
  const rawProofs = (Array.isArray(d.proof_photos) ? d.proof_photos : []) as unknown as lg.ProofEntry[];
  const proofs: Proof[] = await Promise.all(rawProofs.map(async (p) => ({ ...p, url: await signedDocumentUrl(p.path, 900).catch(() => null) })));
  const customer = d.order?.customer?.display_name ?? d.project?.customer?.display_name ?? null;
  const closed = d.status === "RETURNED" || d.status === "CANCELLED";

  return (
    <>
      <PageHeader
        crumbs={[{ label: "Logistics", href: "/operations/logistics" }, { label: d.delivery_number }]}
        eyebrow={humanize(d.kind)}
        title={d.delivery_number}
        meta={<><Badge tone={statusTone(d.status)}>{humanize(d.status)}</Badge>{customer ? <span className="text-sm text-muted">{customer}</span> : null}</>}
        actions={<>
          <PdfButton url={`/api/v1/logistics/deliveries/${d.id}/pdf`} label="Delivery note" />
          {canWrite && !closed ? <EditDeliveryDialog d={d} vehicles={vehicles} drivers={drivers} /> : null}
          <DeliveryTransitions id={d.id} status={d.status as DeliveryStatus} canWrite={canWrite} />
        </>}
      />
      <div className="grid gap-4 xl:grid-cols-[1fr_400px]">
        <div className="space-y-4">
          <Panel>
            <PanelHeader title="Delivery" />
            <PanelBody>
              <DescriptionList columns={3} items={[
                { label: "Window", value: d.window ? `${dateTime(d.window.start)} → ${dateTime(d.window.end)}` : null },
                { label: "For", value: d.order ? <Link href={`/rental/orders/${d.order.id}`} className="text-voltage-600 hover:underline">{d.order.order_number}</Link> : d.project ? <Link href={`/events/projects/${d.project.id}`} className="text-voltage-600 hover:underline">{d.project.project_number} · {d.project.title}</Link> : null },
                { label: "Venue", value: d.project?.venue_name ?? null },
                { label: "Address", value: formatAddress(d.address) || null },
                { label: "Contact", value: [d.contact_name, d.contact_phone].filter(Boolean).join(" · ") || null },
                { label: "From", value: (d.warehouse as { name: string } | null)?.name ?? null },
                { label: "Vehicle", value: d.vehicle ? `${d.vehicle.code} · ${d.vehicle.name} (${d.vehicle.plate_number})` : <span className="text-[#9A6412]">Not assigned</span> },
                { label: "Driver", value: d.driverName ?? <span className="text-[#9A6412]">Not assigned</span> },
                { label: "Transport cost", value: Number(d.cost) > 0 ? money(d.cost) : "—" },
                { label: "Departed", value: dateTime(d.departed_at) },
                { label: "Arrived", value: dateTime(d.arrived_at) },
                { label: "Completed", value: dateTime(d.completed_at) },
              ]} />
              {d.notes ? <p className="mt-4 whitespace-pre-wrap rounded-[14px] bg-sunken p-3 text-sm">{d.notes}</p> : null}
            </PanelBody>
          </Panel>
          <ItemsPanel deliveryId={d.id} items={d.delivery_items as never} canWrite={canWrite && !closed} />
          <RoutePanel deliveryId={d.id} stops={d.delivery_routes as never} canWrite={canWrite && !closed} />
          <ProofPanel deliveryId={d.id} proofs={proofs} canWrite={canWrite} />
        </div>
        <div className="space-y-4">
          <ChecklistPanel deliveryId={d.id} items={d.delivery_checklists as never} canWrite={canWrite && d.status !== "CANCELLED"} />
          <IncidentsPanel deliveryId={d.id} incidents={d.delivery_incidents as never} canWrite={canWrite} />
        </div>
      </div>
    </>
  );
}
