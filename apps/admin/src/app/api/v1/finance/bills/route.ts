import { createBill, listBills } from "@/server/modules/finance/routes";
export const GET = listBills;
export const POST = createBill;
