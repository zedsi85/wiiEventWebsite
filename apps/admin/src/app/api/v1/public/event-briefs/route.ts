import { publicOptions } from "@/server/http/route";
import { publicEventBrief } from "@/server/modules/public/routes";
export const POST = publicEventBrief;
export const OPTIONS = publicOptions();
