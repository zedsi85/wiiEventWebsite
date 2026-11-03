import "server-only";
import { createHash } from "node:crypto";
import { renderToBuffer } from "@react-pdf/renderer";
import type { ReactElement } from "react";
import type { TypedSupabaseClient } from "@wiievent/database";
import { errors } from "@wiievent/shared/errors";
import { supabaseService } from "@/lib/supabase/server";
import { throwIfError } from "@/server/http/errors";

export type DocumentKind = "PROPOSAL" | "QUOTATION" | "INVOICE" | "CREDIT_NOTE" | "CONTRACT" | "PICK_LIST" | "DELIVERY_NOTE" | "RETURN_NOTE" | "PURCHASE_ORDER" | "RECEIPT" | "OTHER";

export interface StoredDocument { id: string; storagePath: string; version: number; sizeBytes: number }

/**
 * Render a React-PDF element, store it in the private `documents` bucket and register it
 * (new version when the entity already has a document of that kind).
 */
export async function renderAndStore(db: TypedSupabaseClient, element: ReactElement, opts: { kind: DocumentKind; title: string; entityType: string; entityId: string; number?: string; customerId?: string; metadata?: Record<string, unknown> }): Promise<StoredDocument> {
  const buffer = await renderToBuffer(element as never);
  const checksum = createHash("sha256").update(buffer).digest("hex");
  const safe = (opts.number ?? opts.entityId).replace(/[^A-Za-z0-9_-]/g, "_");
  const path = `${opts.kind.toLowerCase()}/${opts.entityId}/${safe}-${Date.now()}.pdf`;
  const storage = supabaseService().storage.from("documents");
  const { error: upErr } = await storage.upload(path, buffer, { contentType: "application/pdf", upsert: false });
  if (upErr) throw errors.internal(`Storage upload failed: ${upErr.message}`);
  const doc = throwIfError(await db.rpc("register_document", {
    p_kind: opts.kind, p_title: opts.title, p_entity_type: opts.entityType, p_entity_id: opts.entityId, p_storage_path: path, p_size: buffer.byteLength,
    p_checksum: checksum, p_number: opts.number, p_customer_id: opts.customerId, p_mime: "application/pdf", p_metadata: (opts.metadata ?? {}) as never,
  })) as unknown as { id: string; storage_path: string; current_version: number };
  return { id: doc.id, storagePath: doc.storage_path, version: doc.current_version, sizeBytes: buffer.byteLength };
}

/** Short-lived signed URL for a private document (default 10 minutes). */
export async function signedDocumentUrl(storagePath: string, expiresInSeconds = 600, downloadName?: string): Promise<string> {
  const { data, error } = await supabaseService().storage.from("documents").createSignedUrl(storagePath, expiresInSeconds, downloadName ? { download: downloadName } : undefined);
  if (error || !data) throw errors.internal(`Could not sign document URL: ${error?.message}`);
  return data.signedUrl;
}

export async function downloadDocument(storagePath: string): Promise<Buffer> {
  const { data, error } = await supabaseService().storage.from("documents").download(storagePath);
  if (error || !data) throw errors.notFound("Document file");
  return Buffer.from(await data.arrayBuffer());
}
