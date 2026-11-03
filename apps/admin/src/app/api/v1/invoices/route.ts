import { createInvoice, listInvoices } from "@/server/modules/finance/routes";
export const GET = listInvoices;
export const POST = createInvoice;
