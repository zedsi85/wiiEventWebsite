import { NextResponse, type NextRequest } from "next/server";
import "@/server/api/all-routes";
import { buildOpenApiDocument } from "@/server/http/openapi";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const doc = buildOpenApiDocument(new URL(request.url).origin);
  return NextResponse.json(doc, { headers: { "Cache-Control": "public, max-age=300" } });
}
