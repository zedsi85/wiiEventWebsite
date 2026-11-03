import { createExpenseCategory, listExpenseCategories } from "@/server/modules/finance/routes";
export const GET = listExpenseCategories;
export const POST = createExpenseCategory;
