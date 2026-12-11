import "server-only";
import type { TypedSupabaseClient } from "@wiievent/database";
import { errors } from "@wiievent/shared/errors";
import { paginated, type Paginated } from "@wiievent/shared/pagination";
import { applyPage } from "@/server/http/pagination";
import { signedDocumentUrl, type DocumentKind } from "@/server/pdf/storage";

export const DOCUMENT_KINDS: DocumentKind[] = ["QUOTATION", "PROPOSAL", "INVOICE", "CREDIT_NOTE", "PURCHASE_ORDER", "PICK_LIST", "DELIVERY_NOTE", "RETURN_NOTE", "CONTRACT", "RECEIPT", "OTHER"];
const URL_SECONDS = 600;

export interface DocumentRow {
  id: string; kind: DocumentKind; title: string; number: string | null; entity_type: string | null; entity_id: string | null;
  mime_type: string; size_bytes: number | null; current_version: number; created_at: string; updated_at: string;
  customer: { id: string; display_name: string } | null;
}

/** Every stored document the caller may read (RLS: system.documents.read), newest first. */
export async function listDocuments(db: TypedSupabaseClient, q: { page: number; pageSize: number; sort?: string; order?: "asc" | "desc"; q?: string; kind?: string }): Promise<Paginated<DocumentRow>> {
  let query = db.from("documents").select("id,kind,title,number,entity_type,entity_id,mime_type,size_bytes,current_version,created_at,updated_at,customer:customers(id,display_name)", { count: "exact" });
  if (q.kind && (DOCUMENT_KINDS as string[]).includes(q.kind)) query = query.eq("kind", q.kind as DocumentKind);
  const term = q.q?.replace(/[%,()*\\]/g, " ").trim();
  if (term) query = query.or(`title.ilike.%${term}%,number.ilike.%${term}%`);
  query = applyPage(query, q, ["updated_at", "created_at", "title", "number", "kind"], "updated_at");
  const { data, error, count } = await query;
  if (error) throw errors.internal(error.message);
  return paginated((data ?? []) as unknown as DocumentRow[], count ?? 0, q);
}

/** Short-lived link to the current version of a document. The row is read with the caller's session, so RLS decides who may open it. */
export async function documentUrl(db: TypedSupabaseClient, id: string): Promise<{ url: string; expiresInSeconds: number }> {
  const { data, error } = await db.from("documents").select("storage_path").eq("id", id).maybeSingle();
  if (error) throw errors.internal(error.message);
  if (!data) throw errors.notFound("Document", id);
  return { url: await signedDocumentUrl(data.storage_path, URL_SECONDS), expiresInSeconds: URL_SECONDS };
}
