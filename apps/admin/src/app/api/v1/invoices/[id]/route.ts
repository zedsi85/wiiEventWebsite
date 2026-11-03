import { deleteInvoice, getInvoice, updateInvoice } from "@/server/modules/finance/routes";
export const GET = getInvoice;
export const PATCH = updateInvoice;
export const DELETE = deleteInvoice;
