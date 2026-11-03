import { z } from "zod";
import { BUSINESS_DIVISIONS } from "@wiievent/shared/enums";
import { isoDate, uuid } from "./common";

/** Date range shared by every analytics endpoint (defaults to the current calendar year server-side). */
export const kpisQuery = z.object({
  from: isoDate.optional(),
  to: isoDate.optional(),
  division: z.enum(BUSINESS_DIVISIONS).optional(),
});

export const cashFlowQuery = z.object({
  from: isoDate.optional(),
  to: isoDate.optional(),
  granularity: z.enum(["day", "week", "month", "quarter", "year"]).default("month"),
});

export const utilizationQuery = z.object({
  from: isoDate.optional(),
  to: isoDate.optional(),
  warehouseId: uuid.optional(),
});
