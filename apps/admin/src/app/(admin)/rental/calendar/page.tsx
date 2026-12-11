import { PageHeader } from "@wiievent/ui";
import { isoDate } from "@wiievent/validation";
import { requirePermission } from "@/server/auth/session";
import { availabilityCalendar, canSeeRentalFinancials, listWarehouses, ordersCalendar, withoutOrderFinancials } from "@/server/modules/rental/service";
import { str, type SearchParams } from "@/lib/search-params";
import { addDays, monthGrid, tunisDay, weekDays } from "@/components/rental/utils";
import { CalendarView, type CalendarOrder } from "./calendar-view";

export const metadata = { title: "Rental calendar" };
export const dynamic = "force-dynamic";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default async function RentalCalendarPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const sp = await searchParams;
  const { db, actor } = await requirePermission("rental.orders.read", "inventory.reservations.read");
  const view = str(sp, "view") === "week" ? "week" : "month";
  const anchorRaw = str(sp, "date");
  const anchor = anchorRaw && isoDate.safeParse(anchorRaw).success ? anchorRaw : tunisDay(new Date().toISOString());
  const days = view === "week" ? weekDays(anchor) : monthGrid(anchor).flat();
  const from = days[0]!;
  const to = days[days.length - 1]!;
  const warehouses = await listWarehouses(db);
  const warehouseParam = str(sp, "warehouseId");
  const warehouseId = warehouseParam && UUID.test(warehouseParam) ? warehouseParam : undefined;
  const equipmentParam = str(sp, "equipmentId");
  const equipmentId = equipmentParam && UUID.test(equipmentParam) ? equipmentParam : undefined;

  const [orders, availability, equipment] = await Promise.all([
    ordersCalendar(db, { from, to, warehouseId }),
    equipmentId ? availabilityCalendar(db, { equipmentId, warehouseId: warehouseId ?? warehouses.find((w) => w.is_default)?.id, from, to }).catch(() => null) : Promise.resolve(null),
    equipmentId ? db.from("equipment").select("id,name,sku,tracking_type").eq("id", equipmentId).maybeSingle().then((r) => r.data) : Promise.resolve(null),
  ]);

  return (
    <>
      <PageHeader eyebrow="Rental" title="Rental calendar" description="Orders by rental period, coloured by status. Pick an equipment item to overlay its day-by-day availability." />
      <CalendarView
        view={view}
        anchor={anchor}
        days={days}
        prev={view === "week" ? addDays(anchor, -7) : addDays(`${anchor.slice(0, 7)}-01`, -1)}
        next={view === "week" ? addDays(anchor, 7) : nextMonth(anchor)}
        orders={(canSeeRentalFinancials(actor) ? orders : orders.map(withoutOrderFinancials)) as unknown as CalendarOrder[]}
        warehouses={warehouses.map((w) => ({ id: w.id, name: w.name }))}
        warehouseId={warehouseId ?? null}
        equipment={equipment ? { id: equipment.id, name: equipment.name, sku: equipment.sku } : null}
        availability={availability?.days ?? null}
      />
    </>
  );
}

function nextMonth(iso: string): string {
  const [y, m] = iso.split("-").map(Number) as [number, number];
  const ny = m === 12 ? y + 1 : y;
  const nm = m === 12 ? 1 : m + 1;
  return `${ny}-${String(nm).padStart(2, "0")}-01`;
}
