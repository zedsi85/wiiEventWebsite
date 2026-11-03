import { publicOptions } from "@/server/http/route";
import { publicQuote } from "@/server/modules/public/routes";
export const POST = publicQuote;
export const OPTIONS = publicOptions();
