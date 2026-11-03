import { z } from "zod";
import { NextResponse } from "next/server";
import { idParam, inventory, uuid } from "@wiievent/validation";
import { defineRoute } from "@/server/http/route";
import * as svc from "./service";

const whTags = ["inventory: warehouses"];
const stockTags = ["inventory: stock"];
const assetTags = ["inventory: assets"];
const trTags = ["inventory: transfers"];
const mTags = ["inventory: maintenance"];
const locParams = z.object({ id: uuid, locationId: uuid });

/* ───────────── Warehouses ───────────── */

export const listWarehouses = defineRoute({
  method: "GET", path: "/api/v1/warehouses", summary: "List warehouses with their locations", tags: whTags,
  permission: ["inventory.warehouses.read", "inventory.stock.read", "inventory.reservations.read", "catalog.equipment.read"], query: inventory.listWarehousesQuery,
  handler: ({ db, query }) => svc.listWarehouses(db, query),
});
export const createWarehouse = defineRoute({
  method: "POST", path: "/api/v1/warehouses", summary: "Create a warehouse", tags: whTags, permission: "inventory.warehouses.write", body: inventory.createWarehouse, idempotent: true,
  audit: { action: "warehouse.create", entityType: "warehouse" },
  handler: ({ db, body }) => svc.createWarehouse(db, body),
});
export const getWarehouse = defineRoute({
  method: "GET", path: "/api/v1/warehouses/{id}", summary: "Warehouse with locations", tags: whTags, permission: ["inventory.warehouses.read", "inventory.stock.read"], params: idParam,
  handler: ({ db, params }) => svc.getWarehouse(db, params.id),
});
export const updateWarehouse = defineRoute({
  method: "PATCH", path: "/api/v1/warehouses/{id}", summary: "Update a warehouse (default flag, activation…)", tags: whTags, permission: "inventory.warehouses.write", params: idParam, body: inventory.updateWarehouse,
  audit: { action: "warehouse.update", entityType: "warehouse" },
  handler: ({ db, params, body }) => svc.updateWarehouse(db, params.id, body),
});
export const listLocations = defineRoute({
  method: "GET", path: "/api/v1/warehouses/{id}/locations", summary: "Locations of a warehouse", tags: whTags, permission: ["inventory.warehouses.read", "inventory.stock.read"], params: idParam,
  handler: ({ db, params }) => svc.listLocations(db, params.id),
});
export const createLocation = defineRoute({
  method: "POST", path: "/api/v1/warehouses/{id}/locations", summary: "Add a location (zone, rack, shelf, bin, yard)", tags: whTags, permission: "inventory.warehouses.write", params: idParam, body: inventory.createLocation,
  audit: { action: "warehouse.location.create", entityType: "warehouse" },
  handler: ({ db, params, body }) => svc.createLocation(db, params.id, body),
});
export const updateLocation = defineRoute({
  method: "PATCH", path: "/api/v1/warehouses/{id}/locations/{locationId}", summary: "Update a location", tags: whTags, permission: "inventory.warehouses.write", params: locParams, body: inventory.updateLocation,
  audit: { action: "warehouse.location.update", entityType: "warehouse" },
  handler: ({ db, params, body }) => svc.updateLocation(db, params.id, params.locationId, body),
});
export const deleteLocation = defineRoute({
  method: "DELETE", path: "/api/v1/warehouses/{id}/locations/{locationId}", summary: "Delete a location", tags: whTags, permission: "inventory.warehouses.write", params: locParams,
  audit: { action: "warehouse.location.delete", entityType: "warehouse" },
  handler: ({ db, params }) => svc.deleteLocation(db, params.id, params.locationId),
});

/* ───────────── Balances & movements ───────────── */

export const listBalances = defineRoute({
  method: "GET", path: "/api/v1/inventory/balances", summary: "Stock per equipment × warehouse (owned, on hand, out)", tags: stockTags, permission: "inventory.stock.read", query: inventory.listBalancesQuery,
  handler: ({ db, query }) => svc.listBalances(db, query),
});
export const listMovements = defineRoute({
  method: "GET", path: "/api/v1/inventory/movements", summary: "Stock ledger (format=csv exports up to 10 000 rows)", tags: stockTags, permission: "inventory.stock.read", query: inventory.listMovementsQuery,
  handler: async ({ db, query }) => {
    if (query.format !== "csv") return svc.listMovements(db, query);
    const { csv } = await svc.movementsCsv(db, query);
    const stamp = new Date().toISOString().slice(0, 10);
    return new NextResponse(csv, { status: 200, headers: { "content-type": "text/csv; charset=utf-8", "content-disposition": `attachment; filename="stock-movements-${stamp}.csv"`, "cache-control": "no-store" } });
  },
});
export const recordMovement = defineRoute({
  method: "POST", path: "/api/v1/inventory/movements", summary: "Record a receipt, adjustment or write-off (record_inventory_movement)", tags: stockTags, permission: "inventory.stock.write", body: inventory.recordMovement, idempotent: true,
  audit: { action: "inventory.movement.record", entityType: "inventory_movement" },
  handler: ({ db, body }) => svc.recordMovement(db, body),
});

/* ───────────── Assets ───────────── */

export const listAssets = defineRoute({
  method: "GET", path: "/api/v1/inventory/assets", summary: "Serialized assets", tags: assetTags, permission: "inventory.stock.read", query: inventory.listAssetsQuery,
  handler: ({ db, query }) => svc.listAssets(db, query),
});
export const createAsset = defineRoute({
  method: "POST", path: "/api/v1/inventory/assets", summary: "Register a serialized asset (records its RECEIPT)", tags: assetTags, permission: "inventory.stock.write", body: inventory.createAsset, idempotent: true,
  audit: { action: "inventory.asset.create", entityType: "inventory_asset" },
  handler: ({ db, body }) => svc.createAsset(db, body),
});
export const updateAsset = defineRoute({
  method: "PATCH", path: "/api/v1/inventory/assets/{id}", summary: "Update asset details (status follows movements)", tags: assetTags, permission: "inventory.stock.write", params: idParam, body: inventory.updateAsset,
  audit: { action: "inventory.asset.update", entityType: "inventory_asset" },
  handler: ({ db, params, body }) => svc.updateAsset(db, params.id, body),
});

/* ───────────── Transfers ───────────── */

export const listTransfers = defineRoute({
  method: "GET", path: "/api/v1/inventory/transfers", summary: "Warehouse transfers", tags: trTags, permission: "inventory.stock.read", query: inventory.listTransfersQuery,
  handler: ({ db, query }) => svc.listTransfers(db, query),
});
export const createTransfer = defineRoute({
  method: "POST", path: "/api/v1/inventory/transfers", summary: "Create a draft transfer with items", tags: trTags, permission: "inventory.stock.write", body: inventory.createTransfer, idempotent: true,
  audit: { action: "inventory.transfer.create", entityType: "inventory_transfer" },
  handler: ({ db, body }) => svc.createTransfer(db, body),
});
export const getTransfer = defineRoute({
  method: "GET", path: "/api/v1/inventory/transfers/{id}", summary: "Transfer with items", tags: trTags, permission: "inventory.stock.read", params: idParam,
  handler: ({ db, params }) => svc.getTransfer(db, params.id),
});
export const deleteTransfer = defineRoute({
  method: "DELETE", path: "/api/v1/inventory/transfers/{id}", summary: "Discard a DRAFT transfer", tags: trTags, permission: "inventory.stock.write", params: idParam,
  audit: { action: "inventory.transfer.delete", entityType: "inventory_transfer" },
  handler: ({ db, params }) => svc.deleteTransfer(db, params.id),
});
export const shipTransfer = defineRoute({
  method: "POST", path: "/api/v1/inventory/transfers/{id}/ship", summary: "Ship a transfer (TRANSFER_OUT movements, ship_transfer)", tags: trTags, permission: "inventory.stock.write", params: idParam,
  audit: { action: "inventory.transfer.ship", entityType: "inventory_transfer" },
  handler: ({ db, params }) => svc.shipTransfer(db, params.id),
});
export const receiveTransfer = defineRoute({
  method: "POST", path: "/api/v1/inventory/transfers/{id}/receive", summary: "Receive a transfer (TRANSFER_IN movements, receive_transfer)", tags: trTags, permission: "inventory.stock.write", params: idParam,
  audit: { action: "inventory.transfer.receive", entityType: "inventory_transfer" },
  handler: ({ db, params }) => svc.receiveTransfer(db, params.id),
});

/* ───────────── Maintenance ───────────── */

export const listMaintenance = defineRoute({
  method: "GET", path: "/api/v1/inventory/maintenance", summary: "Maintenance records", tags: mTags, permission: "inventory.maintenance.read", query: inventory.listMaintenanceQuery,
  handler: ({ db, query }) => svc.listMaintenance(db, query),
});
export const scheduleMaintenance = defineRoute({
  method: "POST", path: "/api/v1/inventory/maintenance", summary: "Schedule maintenance (blocks availability, schedule_maintenance)", tags: mTags, permission: "inventory.maintenance.write", body: inventory.scheduleMaintenance, idempotent: true,
  audit: { action: "maintenance.schedule", entityType: "equipment_maintenance" },
  handler: ({ db, body }) => svc.scheduleMaintenance(db, body),
});
export const startMaintenance = defineRoute({
  method: "POST", path: "/api/v1/inventory/maintenance/{id}/start", summary: "Start maintenance (MAINTENANCE_OUT)", tags: mTags, permission: "inventory.maintenance.write", params: idParam,
  audit: { action: "maintenance.start", entityType: "equipment_maintenance" },
  handler: ({ db, params }) => svc.startMaintenance(db, params.id),
});
export const completeMaintenance = defineRoute({
  method: "POST", path: "/api/v1/inventory/maintenance/{id}/complete", summary: "Complete maintenance (MAINTENANCE_IN, releases the block)", tags: mTags, permission: "inventory.maintenance.write", params: idParam, body: inventory.completeMaintenance,
  audit: { action: "maintenance.complete", entityType: "equipment_maintenance" },
  handler: ({ db, params, body }) => svc.completeMaintenance(db, params.id, body),
});
export const cancelMaintenance = defineRoute({
  method: "POST", path: "/api/v1/inventory/maintenance/{id}/cancel", summary: "Cancel scheduled maintenance (releases the block)", tags: mTags, permission: "inventory.maintenance.write", params: idParam,
  audit: { action: "maintenance.cancel", entityType: "equipment_maintenance" },
  handler: ({ db, params }) => svc.cancelMaintenance(db, params.id),
});
