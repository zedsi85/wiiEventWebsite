import { deleteInvoiceItem, updateInvoiceItem } from "@/server/modules/finance/routes";
export const PATCH = updateInvoiceItem;
export const DELETE = deleteInvoiceItem;
