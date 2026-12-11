import { z } from "zod";
import { DELIVERY_KINDS, DELIVERY_STATUSES, INCIDENT_SEVERITIES, STAFF_TYPES } from "@wiievent/shared/enums";
import { isoDate, isoDateTime, moneyNonNegative, nonEmpty, pageQuery, phone, uuid, patchOf } from "./common";
import { postalAddress } from "./procurement";

export const deliveryKind = z.enum(DELIVERY_KINDS);
export const deliveryStatus = z.enum(DELIVERY_STATUSES);
export const incidentSeverity = z.enum(INCIDENT_SEVERITIES);
export const VEHICLE_TYPES = ["VAN", "TRUCK", "CAR", "TRAILER", "PICKUP"] as const;
export const vehicleType = z.enum(VEHICLE_TYPES);
export const VEHICLE_STATUSES = ["AVAILABLE", "IN_USE", "MAINTENANCE", "RETIRED"] as const;
export const vehicleStatus = z.enum(VEHICLE_STATUSES);
export const CHECKLIST_STAGES = ["LOADING", "DEPARTURE", "ARRIVAL", "HANDOVER", "RETURN"] as const;

const optText = (max: number) => z.string().trim().max(max).nullish();
const bool = z.enum(["true", "false"]);
const endsAfterStart = (v: { startsAt?: string | null; endsAt?: string | null }) => !v.startsAt || !v.endsAt || new Date(v.endsAt) > new Date(v.startsAt);
const periodIssue = { message: "End must be after start", path: ["endsAt"] };

export const childParams = z.object({ id: uuid, childId: uuid });

/* ───────── Deliveries ───────── */

export const listDeliveriesQuery = pageQuery.extend({
  status: deliveryStatus.optional(),
  kind: deliveryKind.optional(),
  vehicleId: uuid.optional(),
  driverId: uuid.optional(),
  orderId: uuid.optional(),
  projectId: uuid.optional(),
  from: isoDate.optional(),
  to: isoDate.optional(),
});

export const planDelivery = z
  .object({
    kind: deliveryKind.default("DELIVERY"),
    startsAt: isoDateTime,
    endsAt: isoDateTime,
    rentalOrderId: uuid.nullish(),
    eventProjectId: uuid.nullish(),
    vehicleId: uuid.nullish(),
    driverId: uuid.nullish(),
    address: postalAddress.nullish(),
    contactName: optText(120),
    contactPhone: phone.nullish(),
    notes: optText(4000),
  })
  .refine(endsAfterStart, periodIssue)
  .refine((v) => Boolean(v.rentalOrderId || v.eventProjectId), { message: "Choose a rental order or an event project", path: ["rentalOrderId"] });

export const updateDelivery = z
  .object({
    startsAt: isoDateTime.optional(),
    endsAt: isoDateTime.optional(),
    vehicleId: uuid.nullish(),
    driverId: uuid.nullish(),
    address: postalAddress.nullish(),
    contactName: optText(120),
    contactPhone: phone.nullish(),
    notes: optText(4000),
    cost: moneyNonNegative.optional(),
    distanceKm: z.coerce.number().min(0).max(100_000).nullish(),
  })
  .refine(endsAfterStart, periodIssue);

export const updateDeliveryItem = z.object({ loaded: z.boolean().optional(), delivered: z.boolean().optional(), notes: optText(1000), assetId: uuid.nullish() });

export const createRouteStop = z.object({
  sequence: z.coerce.number().int().min(1).max(999).optional(),
  stopLabel: nonEmpty.max(160),
  address: postalAddress.nullish(),
  plannedAt: isoDateTime.nullish(),
  arrivedAt: isoDateTime.nullish(),
  departedAt: isoDateTime.nullish(),
  notes: optText(1000),
});
export const updateRouteStop = patchOf(createRouteStop);

export const updateChecklistItem = z.object({ isDone: z.boolean() });

export const createIncident = z.object({
  severity: incidentSeverity.default("MEDIUM"),
  title: nonEmpty.max(200),
  description: optText(4000),
  occurredAt: isoDateTime.optional(),
});
export const updateIncident = z.object({
  severity: incidentSeverity.optional(),
  title: nonEmpty.max(200).optional(),
  description: optText(4000),
  resolved: z.boolean().optional(),
  resolution: optText(4000),
});

export const transitionDelivery = z.object({ status: deliveryStatus.exclude(["PLANNED"]) });

export const PROOF_KINDS = ["PHOTO", "SIGNATURE"] as const;
export const proofKind = z.enum(PROOF_KINDS);
export const PROOF_MIME_TYPES = ["image/png", "image/jpeg", "image/webp", "application/pdf"] as const;
export const PROOF_MAX_BYTES = 10 * 1024 * 1024;

export const calendarQuery = z
  .object({ from: isoDate, to: isoDate, vehicleId: uuid.optional(), driverId: uuid.optional() })
  .refine((v) => v.to >= v.from, { message: "`to` must not be before `from`", path: ["to"] });

/* ───────── Vehicles / drivers ───────── */

export const listVehiclesQuery = pageQuery.extend({ status: vehicleStatus.optional(), type: vehicleType.optional(), active: bool.optional() });

export const createVehicle = z.object({
  code: nonEmpty.max(30),
  name: nonEmpty.max(120),
  plateNumber: nonEmpty.max(30),
  vehicleType: vehicleType.default("VAN"),
  capacityKg: z.coerce.number().min(0).max(100_000).nullish(),
  capacityM3: z.coerce.number().min(0).max(1_000).nullish(),
  status: vehicleStatus.default("AVAILABLE"),
  insuranceUntil: isoDate.nullish(),
  inspectionUntil: isoDate.nullish(),
  odometerKm: z.coerce.number().int().min(0).max(10_000_000).nullish(),
  isActive: z.boolean().default(true),
  notes: optText(2000),
});
export const updateVehicle = patchOf(createVehicle);

export const listDriversQuery = pageQuery.extend({ active: bool.optional() });

export const createDriver = z.object({
  staffType: z.enum(STAFF_TYPES),
  staffId: uuid,
  licenseNumber: optText(60),
  licenseCategories: z.array(z.string().trim().min(1).max(5).toUpperCase()).max(12).default([]),
  licenseUntil: isoDate.nullish(),
  phone: phone.nullish(),
  isActive: z.boolean().default(true),
  notes: optText(2000),
});
export const updateDriver = patchOf(createDriver.omit({ staffType: true, staffId: true }));
