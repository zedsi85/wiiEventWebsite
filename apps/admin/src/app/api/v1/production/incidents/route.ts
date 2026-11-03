import { createIncident, listIncidents } from "@/server/modules/events/routes";
export const GET = listIncidents;
export const POST = createIncident;
