import { NextResponse, type NextRequest } from "next/server";
import { updateSession } from "@/lib/supabase/middleware";

const PUBLIC_PREFIXES = ["/login", "/auth/", "/api/v1/public/", "/api/inngest", "/api/health", "/api/v1/openapi.json", "/_next/", "/favicon", "/brand/"];

export async function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const isPublic = PUBLIC_PREFIXES.some((p) => pathname === p || pathname.startsWith(p));
  const { response, user } = await updateSession(request);

  if (pathname.startsWith("/api/")) {
    // API routes enforce auth themselves (JSON 401), middleware only refreshes the cookie.
    return response;
  }
  if (!user && !isPublic) {
    const url = request.nextUrl.clone();
    url.pathname = "/login";
    url.searchParams.set("next", pathname);
    return NextResponse.redirect(url);
  }
  if (user && pathname === "/login") {
    const url = request.nextUrl.clone();
    url.pathname = "/";
    url.search = "";
    return NextResponse.redirect(url);
  }
  return response;
}

export const config = {
  // Public equipment photos carry no session and are served from the CDN cache: skip the session refresh.
  matcher: ["/((?!_next/static|_next/image|favicon.ico|brand/|api/v1/public/images/|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)"],
};
