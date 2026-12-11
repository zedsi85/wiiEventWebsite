import "server-only";
import type { TablesInsert, TablesUpdate } from "@wiievent/database";
import type { Json } from "@wiievent/database/types";
import { errors } from "@wiievent/shared/errors";
import { paginated } from "@wiievent/shared/pagination";
import type { logistics } from "@wiievent/validation";
import type { z } from "zod";
import { applyPage } from "@/server/http/pagination";
import { supabaseService } from "@/lib/supabase/server";
import { VEHICLE_OVERLAP, must, opsError, searchTerm, staffLookup, type Db } from "./common";
import { dayBounds, parseRange, toRange } from "./helpers";

type In<T extends z.ZodType> = z.output<T>;

/* ───────────────────────── Deliveries ───────────────────────── */

const DELIVERY_COLUMNS = "id,delivery_number,kind,status,rental_order_id,event_project_id,transfer_id,warehouse_id,vehicle_id,driver_id,scheduled_window,address,contact_name,contact_phone,departed_at,arrived_at,completed_at,signature_path,proof_photos,distance_km,cost,notes,created_at,updated_at";
const DELIVERY_EMBEDS = "vehicle:vehicles(id,code,name,plate_number),driver:drivers(id,staff_id,staff_type,phone,license_number),project:event_projects(id,project_number,title,venue_name,customer:customers(display_name)),order:rental_orders(id,order_number,customer:customers(display_name))";

type DeliveryRow = { driver_id: string | null; scheduled_window: unknown; driver: { staff_id: string } | null };

async function withDriverNames<T extends DeliveryRow>(db: Db, rows: T[]) {
  const staff = await staffLookup(db, rows.map((r) => r.driver?.staff_id));
  return rows.map((r) => ({ ...r, window: parseRange(r.scheduled_window), driverName: r.driver ? staff.get(r.driver.staff_id)?.display_name ?? null : null }));
}

export async function listDeliveries(db: Db, q: In<typeof logistics.listDeliveriesQuery>) {
  let query = db.from("deliveries").select(`${DELIVERY_COLUMNS},${DELIVERY_EMBEDS}`, { count: "exact" });
  const s = searchTerm(q.q);
  if (s) query = query.or(`delivery_number.ilike.%${s}%,contact_name.ilike.%${s}%,notes.ilike.%${s}%`);
  if (q.status) query = query.eq("status", q.status);
  if (q.kind) query = query.eq("kind", q.kind);
  if (q.vehicleId) query = query.eq("vehicle_id", q.vehicleId);
  if (q.driverId) query = query.eq("driver_id", q.driverId);
  if (q.orderId) query = query.eq("rental_order_id", q.orderId);
  if (q.projectId) query = query.eq("event_project_id", q.projectId);
  if (q.from || q.to) {
    const b = dayBounds(q.from ?? "2000-01-01", q.to ?? "2100-01-01");
    query = query.overlaps("scheduled_window", toRange(b.start, b.end));
  }
  query = applyPage(query, q, ["scheduled_window", "created_at", "delivery_number", "status", "kind", "cost"], "scheduled_window");
  const { data, error, count } = await query;
  if (error) throw opsError(error);
  return paginated(await withDriverNames(db, data ?? []), count ?? 0, q);
}

export async function deliveryCalendar(db: Db, q: In<typeof logistics.calendarQuery>) {
  const b = dayBounds(q.from, q.to);
  let query = db.from("deliveries").select(`${DELIVERY_COLUMNS},${DELIVERY_EMBEDS}`).overlaps("scheduled_window", toRange(b.start, b.end)).neq("status", "CANCELLED");
  if (q.vehicleId) query = query.eq("vehicle_id", q.vehicleId);
  if (q.driverId) query = query.eq("driver_id", q.driverId);
  const data = must(await query.order("scheduled_window").limit(500));
  return withDriverNames(db, data);
}

export async function getDelivery(db: Db, id: string) {
  const data = must(await db.from("deliveries")
    .select(`${DELIVERY_COLUMNS},${DELIVERY_EMBEDS},warehouse:warehouses(id,code,name),delivery_items(*,equipment:equipment(id,name,sku),asset:inventory_assets(id,asset_tag)),delivery_routes(*),delivery_checklists(*),delivery_incidents(*)`)
    .eq("id", id).maybeSingle());
  if (!data) throw errors.notFound("Delivery", id);
  const [withName] = await withDriverNames(db, [data]);
  // Delivery readers (logistics manager, drivers, crew) do not hold catalog.equipment.read, so RLS returns the items
  // without their equipment and the loading list shows no names. Name and SKU only are resolved with the service client.
  const unnamed = [...new Set(data.delivery_items.filter((i) => i.equipment_id && !i.equipment).map((i) => i.equipment_id as string))];
  if (unnamed.length) {
    const { data: eq } = await supabaseService().from("equipment").select("id,name,sku").in("id", unnamed);
    const byId = new Map((eq ?? []).map((e) => [e.id, e]));
    for (const item of data.delivery_items) { const found = item.equipment ? null : byId.get(item.equipment_id); if (found) item.equipment = found; }
  }
  return {
    ...withName!,
    delivery_items: [...data.delivery_items].sort((a, b) => a.created_at.localeCompare(b.created_at)),
    delivery_routes: [...data.delivery_routes].sort((a, b) => a.sequence - b.sequence),
    delivery_checklists: [...data.delivery_checklists].sort((a, b) => a.sort_order - b.sort_order),
    delivery_incidents: [...data.delivery_incidents].sort((a, b) => b.occurred_at.localeCompare(a.occurred_at)),
  };
}

export async function planDelivery(db: Db, input: In<typeof logistics.planDelivery>) {
  const d = must(await db.rpc("plan_delivery", {
    p_kind: input.kind, p_window: toRange(input.startsAt, input.endsAt), p_rental_order_id: input.rentalOrderId ?? undefined, p_event_project_id: input.eventProjectId ?? undefined,
    p_vehicle_id: input.vehicleId ?? undefined, p_driver_id: input.driverId ?? undefined, p_address: (input.address ?? undefined) as Json | undefined,
    p_contact_name: input.contactName ?? undefined, p_contact_phone: input.contactPhone ?? undefined, p_notes: input.notes ?? undefined,
  }), VEHICLE_OVERLAP) as unknown as { id: string };
  return getDelivery(db, d.id);
}

export async function updateDelivery(db: Db, id: string, input: In<typeof logistics.updateDelivery>, actorId: string) {
  const cur = must(await db.from("deliveries").select("status,scheduled_window").eq("id", id).maybeSingle());
  if (!cur) throw errors.notFound("Delivery", id);
  const p: TablesUpdate<"deliveries"> = { updated_by: actorId };
  const planning = input.startsAt !== undefined || input.endsAt !== undefined || input.vehicleId !== undefined || input.driverId !== undefined;
  if (planning && !["PLANNED", "LOADING"].includes(cur.status)) throw errors.documentImmutable(`Delivery is ${cur.status}; window, vehicle and driver can no longer change`);
  if (input.startsAt || input.endsAt) {
    const r = parseRange(cur.scheduled_window);
    const start = input.startsAt ?? r?.start; const end = input.endsAt ?? r?.end;
    if (!start || !end || new Date(end) <= new Date(start)) throw errors.validation("End must be after start");
    p.scheduled_window = toRange(start, end);
  }
  if (input.vehicleId !== undefined) p.vehicle_id = input.vehicleId ?? null;
  if (input.driverId !== undefined) p.driver_id = input.driverId ?? null;
  if (input.address !== undefined) p.address = (input.address ?? null) as Json;
  if (input.contactName !== undefined) p.contact_name = input.contactName ?? null;
  if (input.contactPhone !== undefined) p.contact_phone = input.contactPhone ?? null;
  if (input.notes !== undefined) p.notes = input.notes ?? null;
  if (input.cost !== undefined) p.cost = Number(input.cost);
  if (input.distanceKm !== undefined) p.distance_km = input.distanceKm ?? null;
  must(await db.from("deliveries").update(p).eq("id", id), VEHICLE_OVERLAP);
  return getDelivery(db, id);
}

export async function transitionDelivery(db: Db, id: string, status: In<typeof logistics.transitionDelivery>["status"]) {
  must(await db.rpc("transition_delivery", { p_id: id, p_status: status }));
  return getDelivery(db, id);
}

export async function updateDeliveryItem(db: Db, deliveryId: string, itemId: string, input: In<typeof logistics.updateDeliveryItem>) {
  const p: TablesUpdate<"delivery_items"> = {};
  if (input.loaded !== undefined) p.loaded = input.loaded;
  if (input.delivered !== undefined) p.delivered = input.delivered;
  if (input.notes !== undefined) p.notes = input.notes ?? null;
  if (input.assetId !== undefined) p.asset_id = input.assetId ?? null;
  const data = must(await db.from("delivery_items").update(p).eq("id", itemId).eq("delivery_id", deliveryId).select("*").maybeSingle());
  if (!data) throw errors.notFound("Delivery item", itemId);
  return data;
}

export async function addRouteStop(db: Db, deliveryId: string, input: In<typeof logistics.createRouteStop>) {
  let seq = input.sequence;
  if (seq === undefined) {
    const last = must(await db.from("delivery_routes").select("sequence").eq("delivery_id", deliveryId).order("sequence", { ascending: false }).limit(1));
    seq = (last[0]?.sequence ?? 0) + 1;
  }
  const row: TablesInsert<"delivery_routes"> = {
    delivery_id: deliveryId, sequence: seq, stop_label: input.stopLabel, address: (input.address ?? null) as Json, planned_at: input.plannedAt ?? null,
    arrived_at: input.arrivedAt ?? null, departed_at: input.departedAt ?? null, notes: input.notes ?? null,
  };
  const { data, error } = await db.from("delivery_routes").insert(row).select("*").single();
  if (error?.code === "23505") throw errors.conflict(`Stop #${seq} already exists on this delivery`);
  if (error) throw opsError(error);
  return data;
}

export async function updateRouteStop(db: Db, deliveryId: string, stopId: string, input: In<typeof logistics.updateRouteStop>) {
  const p: TablesUpdate<"delivery_routes"> = {};
  if (input.sequence !== undefined) p.sequence = input.sequence;
  if (input.stopLabel !== undefined) p.stop_label = input.stopLabel;
  if (input.address !== undefined) p.address = (input.address ?? null) as Json;
  if (input.plannedAt !== undefined) p.planned_at = input.plannedAt ?? null;
  if (input.arrivedAt !== undefined) p.arrived_at = input.arrivedAt ?? null;
  if (input.departedAt !== undefined) p.departed_at = input.departedAt ?? null;
  if (input.notes !== undefined) p.notes = input.notes ?? null;
  const { data, error } = await db.from("delivery_routes").update(p).eq("id", stopId).eq("delivery_id", deliveryId).select("*").maybeSingle();
  if (error?.code === "23505") throw errors.conflict("Another stop already uses this sequence number");
  if (error) throw opsError(error);
  if (!data) throw errors.notFound("Route stop", stopId);
  return data;
}

export async function deleteRouteStop(db: Db, deliveryId: string, stopId: string) {
  must(await db.from("delivery_routes").delete().eq("id", stopId).eq("delivery_id", deliveryId));
}

export async function toggleChecklistItem(db: Db, deliveryId: string, itemId: string, isDone: boolean, actorId: string) {
  const data = must(await db.from("delivery_checklists").update({ is_done: isDone, done_by: isDone ? actorId : null, done_at: isDone ? new Date().toISOString() : null })
    .eq("id", itemId).eq("delivery_id", deliveryId).select("*").maybeSingle());
  if (!data) throw errors.notFound("Checklist item", itemId);
  return data;
}

export async function addIncident(db: Db, deliveryId: string, input: In<typeof logistics.createIncident>, actorId: string) {
  return must(await db.from("delivery_incidents").insert({
    delivery_id: deliveryId, severity: input.severity, title: input.title, description: input.description ?? null, occurred_at: input.occurredAt ?? new Date().toISOString(), reported_by: actorId,
  }).select("*").single());
}

export async function updateIncident(db: Db, deliveryId: string, incidentId: string, input: In<typeof logistics.updateIncident>) {
  const p: TablesUpdate<"delivery_incidents"> = {};
  if (input.severity !== undefined) p.severity = input.severity;
  if (input.title !== undefined) p.title = input.title;
  if (input.description !== undefined) p.description = input.description ?? null;
  if (input.resolution !== undefined) p.resolution = input.resolution ?? null;
  if (input.resolved !== undefined) p.resolved_at = input.resolved ? new Date().toISOString() : null;
  const data = must(await db.from("delivery_incidents").update(p).eq("id", incidentId).eq("delivery_id", deliveryId).select("*").maybeSingle());
  if (!data) throw errors.notFound("Incident", incidentId);
  return data;
}

export interface ProofEntry { path: string; name: string; mime: string; size: number; kind: "PHOTO" | "SIGNATURE"; uploadedAt: string; uploadedBy: string }

/** Store a proof of delivery (photo / signed note) in the private `documents` bucket. */
export async function uploadProof(db: Db, deliveryId: string, file: File, kind: "PHOTO" | "SIGNATURE", actorId: string) {
  const cur = must(await db.from("deliveries").select("id,proof_photos").eq("id", deliveryId).maybeSingle());
  if (!cur) throw errors.notFound("Delivery", deliveryId);
  const safe = file.name.replace(/[^A-Za-z0-9._-]/g, "_").slice(-80) || "proof";
  const path = `delivery_proof/${deliveryId}/${Date.now()}-${safe}`;
  const buffer = Buffer.from(await file.arrayBuffer());
  const { error: upErr } = await supabaseService().storage.from("documents").upload(path, buffer, { contentType: file.type, upsert: false });
  if (upErr) throw errors.internal(`Storage upload failed: ${upErr.message}`);
  const entry: ProofEntry = { path, name: file.name, mime: file.type, size: file.size, kind, uploadedAt: new Date().toISOString(), uploadedBy: actorId };
  const photos = Array.isArray(cur.proof_photos) ? (cur.proof_photos as unknown as ProofEntry[]) : [];
  const patch: TablesUpdate<"deliveries"> = { proof_photos: [...photos, entry] as unknown as NonNullable<Json>, updated_by: actorId };
  if (kind === "SIGNATURE") patch.signature_path = path;
  const updated = must(await db.from("deliveries").update(patch).eq("id", deliveryId).select("id").maybeSingle());
  if (!updated) {
    await supabaseService().storage.from("documents").remove([path]);
    throw errors.forbidden("You cannot update this delivery");
  }
  return entry;
}

/* ───────────────────────── Vehicles ───────────────────────── */

export async function listVehicles(db: Db, q: In<typeof logistics.listVehiclesQuery>) {
  let query = db.from("vehicles").select("*", { count: "exact" });
  const s = searchTerm(q.q);
  if (s) query = query.or(`code.ilike.%${s}%,name.ilike.%${s}%,plate_number.ilike.%${s}%`);
  if (q.status) query = query.eq("status", q.status);
  if (q.type) query = query.eq("vehicle_type", q.type);
  if (q.active) query = query.eq("is_active", q.active === "true");
  query = applyPage(query, q, ["code", "name", "plate_number", "vehicle_type", "status", "insurance_until", "inspection_until", "odometer_km"], "code");
  const { data, error, count } = await query;
  if (error) throw opsError(error);
  return paginated(data ?? [], count ?? 0, q);
}

export async function getVehicle(db: Db, id: string) {
  const data = must(await db.from("vehicles").select("*").eq("id", id).maybeSingle());
  if (!data) throw errors.notFound("Vehicle", id);
  return data;
}

function vehiclePatch(input: Partial<In<typeof logistics.createVehicle>>): TablesUpdate<"vehicles"> {
  const p: TablesUpdate<"vehicles"> = {};
  if (input.code !== undefined) p.code = input.code;
  if (input.name !== undefined) p.name = input.name;
  if (input.plateNumber !== undefined) p.plate_number = input.plateNumber;
  if (input.vehicleType !== undefined) p.vehicle_type = input.vehicleType;
  if (input.capacityKg !== undefined) p.capacity_kg = input.capacityKg ?? null;
  if (input.capacityM3 !== undefined) p.capacity_m3 = input.capacityM3 ?? null;
  if (input.status !== undefined) p.status = input.status;
  if (input.insuranceUntil !== undefined) p.insurance_until = input.insuranceUntil ?? null;
  if (input.inspectionUntil !== undefined) p.inspection_until = input.inspectionUntil ?? null;
  if (input.odometerKm !== undefined) p.odometer_km = input.odometerKm ?? null;
  if (input.isActive !== undefined) p.is_active = input.isActive;
  if (input.notes !== undefined) p.notes = input.notes ?? null;
  return p;
}

export async function createVehicle(db: Db, input: In<typeof logistics.createVehicle>, actorId: string) {
  const row = { ...vehiclePatch(input), code: input.code, name: input.name, plate_number: input.plateNumber, created_by: actorId } as TablesInsert<"vehicles">;
  return must(await db.from("vehicles").insert(row).select("*").single());
}

export async function updateVehicle(db: Db, id: string, input: In<typeof logistics.updateVehicle>, actorId: string) {
  const data = must(await db.from("vehicles").update({ ...vehiclePatch(input), updated_by: actorId }).eq("id", id).select("*").maybeSingle());
  if (!data) throw errors.notFound("Vehicle", id);
  return data;
}

export async function deleteVehicle(db: Db, id: string) {
  const { count } = await db.from("deliveries").select("id", { count: "exact", head: true }).eq("vehicle_id", id);
  if (count) throw errors.conflict(`This vehicle is used by ${count} deliveries; retire or deactivate it instead`);
  must(await db.from("vehicles").delete().eq("id", id));
}

/* ───────────────────────── Drivers ───────────────────────── */

export async function listDrivers(db: Db, q: In<typeof logistics.listDriversQuery>) {
  let query = db.from("drivers").select("*", { count: "exact" });
  const s = searchTerm(q.q);
  if (s) query = query.or(`license_number.ilike.%${s}%,phone.ilike.%${s}%`);
  if (q.active) query = query.eq("is_active", q.active === "true");
  query = applyPage(query, q, ["license_until", "license_number", "created_at"], "created_at");
  const { data, error, count } = await query;
  if (error) throw opsError(error);
  const staff = await staffLookup(db, (data ?? []).map((d) => d.staff_id));
  return paginated((data ?? []).map((d) => ({ ...d, staff: staff.get(d.staff_id) ?? null })), count ?? 0, q);
}

export async function driverOptions(db: Db) {
  const data = must(await db.from("drivers").select("id,staff_id,staff_type,license_until,is_active").eq("is_active", true));
  const staff = await staffLookup(db, data.map((d) => d.staff_id));
  return data.map((d) => ({ id: d.id, name: staff.get(d.staff_id)?.display_name ?? "Driver", licenseUntil: d.license_until })).sort((a, b) => a.name.localeCompare(b.name));
}

export async function vehicleOptions(db: Db) {
  return must(await db.from("vehicles").select("id,code,name,plate_number,status,vehicle_type").eq("is_active", true).neq("status", "RETIRED").order("code"));
}

async function getDriver(db: Db, id: string) {
  const data = must(await db.from("drivers").select("*").eq("id", id).maybeSingle());
  if (!data) throw errors.notFound("Driver", id);
  const staff = await staffLookup(db, [data.staff_id]);
  return { ...data, staff: staff.get(data.staff_id) ?? null };
}

export async function createDriver(db: Db, input: In<typeof logistics.createDriver>) {
  const { data, error } = await db.from("drivers").insert({
    staff_type: input.staffType, staff_id: input.staffId, license_number: input.licenseNumber ?? null, license_categories: input.licenseCategories,
    license_until: input.licenseUntil ?? null, phone: input.phone ?? null, is_active: input.isActive, notes: input.notes ?? null,
  }).select("id").single();
  if (error?.code === "23505") throw errors.conflict("This staff member is already registered as a driver");
  if (error) throw opsError(error);
  return getDriver(db, data.id);
}

export async function updateDriver(db: Db, id: string, input: In<typeof logistics.updateDriver>) {
  const p: TablesUpdate<"drivers"> = {};
  if (input.licenseNumber !== undefined) p.license_number = input.licenseNumber ?? null;
  if (input.licenseCategories !== undefined) p.license_categories = input.licenseCategories;
  if (input.licenseUntil !== undefined) p.license_until = input.licenseUntil ?? null;
  if (input.phone !== undefined) p.phone = input.phone ?? null;
  if (input.isActive !== undefined) p.is_active = input.isActive;
  if (input.notes !== undefined) p.notes = input.notes ?? null;
  const data = must(await db.from("drivers").update(p).eq("id", id).select("id").maybeSingle());
  if (!data) throw errors.notFound("Driver", id);
  return getDriver(db, id);
}

export async function deleteDriver(db: Db, id: string) {
  const { count } = await db.from("deliveries").select("id", { count: "exact", head: true }).eq("driver_id", id);
  if (count) throw errors.conflict(`This driver is assigned to ${count} deliveries; deactivate the driver instead`);
  must(await db.from("drivers").delete().eq("id", id));
}

