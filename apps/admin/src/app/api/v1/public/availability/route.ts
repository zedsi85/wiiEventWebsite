import { publicOptions } from "@/server/http/route";
import { publicAvailability } from "@/server/modules/public/routes";
export const POST = publicAvailability;
export const OPTIONS = publicOptions();
