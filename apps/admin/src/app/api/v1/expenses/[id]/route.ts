import { deleteExpense, getExpense, updateExpense } from "@/server/modules/finance/routes";
export const GET = getExpense;
export const PATCH = updateExpense;
export const DELETE = deleteExpense;
