import { createProjectInvoice, listProjectInvoices } from "@/server/modules/events/routes";
export const GET = listProjectInvoices;
export const POST = createProjectInvoice;
