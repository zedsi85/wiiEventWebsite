import { publicOptions } from "@/server/http/route";
import { publicRentalRequest } from "@/server/modules/public/routes";
export const POST = publicRentalRequest;
export const OPTIONS = publicOptions();
