import { createAccount, listAccounts } from "@/server/modules/finance/routes";
export const GET = listAccounts;
export const POST = createAccount;
