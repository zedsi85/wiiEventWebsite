"use client";

import { AppError } from "@wiievent/shared/errors";
import { errorMessage } from "@/lib/api-client";

/** Like errorMessage(), but surfaces the precise SQL message for stock/asset/state errors. */
export function stockErrorMessage(e: unknown): string {
  if (e instanceof AppError && ["INSUFFICIENT_STOCK", "ASSET_UNAVAILABLE", "INVALID_STATE_TRANSITION", "CONFLICT"].includes(e.code)) {
    const d = e.details as { message?: string; detail?: string } | null;
    if (d?.message) return d.message;
  }
  return errorMessage(e);
}

export const opt = (v: FormDataEntryValue | null) => (typeof v === "string" && v.trim() ? v.trim() : undefined);

/** datetime-local value (browser time) → ISO string with offset. */
export const localToIso = (v: FormDataEntryValue | null) => (typeof v === "string" && v ? new Date(v).toISOString() : undefined);

export interface WarehouseOption { id: string; code: string; name: string; is_default?: boolean }
export interface EquipmentOption { id: string; sku: string; name: string; tracking_type: "SERIALIZED" | "BULK"; unit?: string }
