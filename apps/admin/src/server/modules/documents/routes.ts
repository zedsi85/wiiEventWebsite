import { z } from "zod";
import { idParam, pageQuery } from "@wiievent/validation";
import { defineRoute } from "@/server/http/route";
import * as svc from "./service";

const tags = ["documents"];
const READ = "system.documents.read";

export const listDocuments = defineRoute({
  method: "GET", path: "/api/v1/documents", summary: "Stored documents (quotations, proposals, invoices, credit notes, purchase orders, delivery notes…)", tags, permission: READ,
  query: pageQuery.extend({ kind: z.string().max(40).optional() }),
  handler: ({ db, query }) => svc.listDocuments(db, query),
});

export const documentUrl = defineRoute({
  method: "GET", path: "/api/v1/documents/{id}/url", summary: "10-minute signed URL of a stored document", tags, permission: READ, params: idParam,
  handler: ({ db, params }) => svc.documentUrl(db, params.id),
});
