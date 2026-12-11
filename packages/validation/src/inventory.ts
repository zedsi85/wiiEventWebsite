import { z } from "zod";
import { ASSET_CONDITIONS, ASSET_STATUSES, MAINTENANCE_STATUSES, MOVEMENT_TYPES } from "@wiievent/shared/enums";
import { isoDate, isoDateTime, moneyNonNegative, nonEmpty, pageQuery, uuid, patchOf } from "./common";

export const MAINTENANCE_KINDS = ["PREVENTIVE", "REPAIR", "INSPECTION", "CALIBRATION"] as const;
export const TRANSFER_STATUSES = ["DRAFT", "IN_TRANSIT", "RECEIVED", "CANCELLED"] as const;
export const LOCATION_KINDS = ["ZONE", "RACK", "SHELF", "BIN", "YARD"] as const;
/** Movements an operator may record directly; the others come from workflow functions. */
export const MANUAL_MOVEMENT_TYPES = ["RECEIPT", "ADJUSTMENT", "WRITE_OFF"] as const;

export const movementType = z.enum(MOVEMENT_TYPES);
export const manualMovementType = z.enum(MANUAL_MOVEMENT_TYPES);
export const assetStatus = z.enum(ASSET_STATUSES);
export const assetCondition = z.enum(ASSET_CONDITIONS);
export const maintenanceKind = z.enum(MAINTENANCE_KINDS);
export const maintenanceStatus = z.enum(MAINTENANCE_STATUSES);
export const transferStatus = z.enum(TRANSFER_STATUSES);
export const locationKind = z.enum(LOCATION_KINDS);
const optText = (max: number) => z.string().trim().max(max).nullable().optional();

/* ───────────── Warehouses & locations ───────────── */

export const listWarehousesQuery = z.object({ active: z.enum(["true", "false"]).optional() });

export const createWarehouse = z.object({
  code: z.string().trim().min(2).max(20).regex(/^[A-Z0-9][A-Z0-9-]*$/i, "Use letters, digits and hyphens").transform((v) => v.toUpperCase()),
  name: nonEmpty.max(120),
  addressLine1: optText(200),
  addressLine2: optText(200),
  city: optText(100),
  region: optText(100),
  postalCode: optText(20),
  country: z.string().trim().length(2).toUpperCase().default("TN"),
  phone: optText(32),
  latitude: z.coerce.number().min(-90).max(90).nullable().optional(),
  longitude: z.coerce.number().min(-180).max(180).nullable().optional(),
  isDefault: z.boolean().default(false),
  isActive: z.boolean().default(true),
  notes: optText(5000),
});
export const updateWarehouse = patchOf(createWarehouse).extend({
  isDefault: z.boolean().optional(),
  isActive: z.boolean().optional(),
  country: z.string().trim().length(2).toUpperCase().optional(),
});

export const createLocation = z.object({
  code: z.string().trim().min(1).max(30),
  name: optText(120),
  kind: locationKind.default("ZONE"),
  parentId: uuid.nullable().optional(),
  isActive: z.boolean().default(true),
});
export const updateLocation = z.object({
  code: z.string().trim().min(1).max(30).optional(),
  name: optText(120),
  kind: locationKind.optional(),
  parentId: uuid.nullable().optional(),
  isActive: z.boolean().optional(),
});

/* ───────────── Balances & movements ───────────── */

export const LOW_STOCK_THRESHOLD = 5;

export const listBalancesQuery = pageQuery.extend({
  warehouseId: uuid.optional(),
  categoryId: uuid.optional(),
  equipmentId: uuid.optional(),
  /** `low` = at most LOW_STOCK_THRESHOLD units on hand, `out` = none on hand. */
  stock: z.enum(["low", "out"]).optional(),
});

export const listMovementsQuery = pageQuery.extend({
  movementType: movementType.optional(),
  warehouseId: uuid.optional(),
  equipmentId: uuid.optional(),
  assetId: uuid.optional(),
  from: isoDate.optional(),
  to: isoDate.optional(),
  format: z.enum(["json", "csv"]).default("json"),
});

export const recordMovement = z.object({
  equipmentId: uuid,
  warehouseId: uuid,
  movementType: manualMovementType,
  quantity: z.coerce.number().int().min(-1_000_000).max(1_000_000),
  assetId: uuid.optional(),
  unitCost: moneyNonNegative.optional(),
  reason: z.string().trim().max(500).optional(),
  referenceType: z.string().trim().max(40).optional(),
  referenceId: uuid.optional(),
  occurredAt: isoDateTime.optional(),
}).superRefine((m, ctx) => {
  if (m.quantity === 0) ctx.addIssue({ code: "custom", path: ["quantity"], message: "Quantity cannot be zero" });
  if (m.movementType !== "ADJUSTMENT" && m.quantity < 0) ctx.addIssue({ code: "custom", path: ["quantity"], message: "Only adjustments may be negative" });
  if ((m.movementType === "ADJUSTMENT" || m.movementType === "WRITE_OFF") && !m.reason) ctx.addIssue({ code: "custom", path: ["reason"], message: "A reason is required" });
});

/* ───────────── Assets ───────────── */

export const listAssetsQuery = pageQuery.extend({
  equipmentId: uuid.optional(),
  warehouseId: uuid.optional(),
  status: assetStatus.optional(),
});

export const createAsset = z.object({
  equipmentId: uuid,
  warehouseId: uuid,
  locationId: uuid.nullable().optional(),
  assetTag: z.string().trim().min(1).max(60),
  serialNumber: optText(120),
  condition: assetCondition.default("GOOD"),
  purchaseDate: isoDate.nullable().optional(),
  purchasePrice: moneyNonNegative.nullable().optional(),
  supplierName: optText(160),
  warrantyUntil: isoDate.nullable().optional(),
  nextMaintenanceAt: isoDate.nullable().optional(),
  notes: optText(5000),
});
/** Status is not editable: it follows movements, maintenance and returns. */
export const updateAsset = z.object({
  assetTag: z.string().trim().min(1).max(60).optional(),
  locationId: uuid.nullable().optional(),
  serialNumber: optText(120),
  condition: assetCondition.optional(),
  purchaseDate: isoDate.nullable().optional(),
  purchasePrice: moneyNonNegative.nullable().optional(),
  supplierName: optText(160),
  warrantyUntil: isoDate.nullable().optional(),
  nextMaintenanceAt: isoDate.nullable().optional(),
  notes: optText(5000),
});

/* ───────────── Transfers ───────────── */

export const listTransfersQuery = pageQuery.extend({
  status: transferStatus.optional(),
  warehouseId: uuid.optional(),
});

export const transferItem = z.object({
  equipmentId: uuid,
  assetId: uuid.optional(),
  quantity: z.coerce.number().int().min(1).max(1_000_000),
}).refine((i) => !i.assetId || i.quantity === 1, { message: "Asset lines have quantity 1", path: ["quantity"] });

export const createTransfer = z.object({
  fromWarehouseId: uuid,
  toWarehouseId: uuid,
  notes: optText(2000),
  items: z.array(transferItem).min(1).max(200),
}).refine((t) => t.fromWarehouseId !== t.toWarehouseId, { message: "Source and destination must differ", path: ["toWarehouseId"] });

/* ───────────── Maintenance ───────────── */

export const listMaintenanceQuery = pageQuery.extend({
  status: maintenanceStatus.optional(),
  kind: maintenanceKind.optional(),
  equipmentId: uuid.optional(),
  warehouseId: uuid.optional(),
  assetId: uuid.optional(),
  from: isoDate.optional(),
  to: isoDate.optional(),
});

export const scheduleMaintenance = z.object({
  equipmentId: uuid,
  warehouseId: uuid,
  assetId: uuid.optional(),
  quantity: z.coerce.number().int().min(1).max(100_000).default(1),
  kind: maintenanceKind.default("PREVENTIVE"),
  startsAt: isoDateTime,
  endsAt: isoDateTime,
  description: z.string().trim().max(2000).optional(),
  supplierId: uuid.optional(),
}).refine((m) => new Date(m.endsAt) > new Date(m.startsAt), { message: "endsAt must be after startsAt", path: ["endsAt"] })
  .refine((m) => !m.assetId || m.quantity === 1, { message: "Asset maintenance has quantity 1", path: ["quantity"] });

export const completeMaintenance = z.object({
  outcome: z.string().trim().max(2000).optional(),
  cost: moneyNonNegative.optional(),
  condition: assetCondition.optional(),
});
