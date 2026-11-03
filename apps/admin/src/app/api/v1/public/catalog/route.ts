import { publicOptions } from "@/server/http/route";
import { publicCatalog } from "@/server/modules/public/routes";
export const GET = publicCatalog;
export const OPTIONS = publicOptions();
