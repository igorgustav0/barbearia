import { NextRequest, NextResponse } from "next/server";
import { verifySessionToken } from "@/lib/auth";

export const runtime = "nodejs";

const LOGIN_PAGE_PATH = "/admin/login";
const LOGIN_API_PATH = "/api/admin/login";

export function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;

  // The login page and login API route must stay reachable without a session.
  if (pathname === LOGIN_PAGE_PATH || pathname === LOGIN_API_PATH) {
    return NextResponse.next();
  }

  const isApiRoute = pathname.startsWith("/api/admin");
  const token = request.cookies.get("admin_session")?.value;
  const secret = process.env.ADMIN_SESSION_SECRET;

  const isAuthenticated = Boolean(token && secret && verifySessionToken(token, secret));

  if (isAuthenticated) {
    return NextResponse.next();
  }

  if (isApiRoute) {
    return NextResponse.json({ ok: false }, { status: 401 });
  }

  const loginUrl = new URL(LOGIN_PAGE_PATH, request.url);
  return NextResponse.redirect(loginUrl);
}

export const config = {
  matcher: ["/admin/:path*", "/api/admin/:path*"],
};
