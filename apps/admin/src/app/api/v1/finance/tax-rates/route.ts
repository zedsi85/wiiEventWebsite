import { createTaxRate, listTaxRates } from "@/server/modules/finance/routes";
export const GET = listTaxRates;
export const POST = createTaxRate;
