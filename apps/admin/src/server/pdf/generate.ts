import "server-only";
import type { TypedSupabaseClient } from "@wiievent/database";
import { errors } from "@wiievent/shared/errors";
import { supabaseService } from "@/lib/supabase/server";
import type { StoredDocument } from "./storage";
import type { Company } from "./base";

export type GeneratorKind = "QUOTATION" | "PROPOSAL" | "INVOICE" | "CREDIT_NOTE" | "PICK_LIST" | "DELIVERY_NOTE" | "PURCHASE_ORDER";
export type DocumentGenerator = (db: TypedSupabaseClient, entityId: string, actorId?: string) => Promise<StoredDocument>;

const generators = new Map<GeneratorKind, DocumentGenerator>();

/** Domain modules register their PDF generators here (see src/server/modules/<domain>/documents.tsx). */
export function registerGenerator(kind: GeneratorKind, fn: DocumentGenerator) {
  generators.set(kind, fn);
}

export async function generateDocument(kind: GeneratorKind, entityId: string, actorId?: string, db?: TypedSupabaseClient): Promise<StoredDocument> {
  await import("@/server/pdf/all-generators");
  const fn = generators.get(kind);
  if (!fn) throw errors.internal(`No PDF generator registered for ${kind}`);
  return fn(db ?? supabaseService(), entityId, actorId);
}

/** Company identity from settings (printed on every document). */
export async function companyIdentity(db: TypedSupabaseClient): Promise<Company> {
  const { data } = await db.from("settings").select("value").eq("key", "company.identity").maybeSingle();
  const v = (data?.value ?? {}) as Partial<Company>;
  return { name: v.name ?? "Wii Event", legalName: v.legalName, taxId: v.taxId, address: v.address, phone: v.phone, email: v.email, website: v.website };
}
