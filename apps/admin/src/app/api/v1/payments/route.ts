import { listPayments, recordPayment } from "@/server/modules/finance/routes";
export const GET = listPayments;
export const POST = recordPayment;
