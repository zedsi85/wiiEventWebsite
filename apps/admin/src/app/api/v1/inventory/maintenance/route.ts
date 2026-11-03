import { listMaintenance, scheduleMaintenance } from "@/server/modules/inventory/routes";
export const GET = listMaintenance;
export const POST = scheduleMaintenance;
