import { createExpense, listExpenses } from "@/server/modules/finance/routes";
export const GET = listExpenses;
export const POST = createExpense;
