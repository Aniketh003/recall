import { NextResponse, type NextRequest } from "next/server";
import {
  AUTH_COOKIE_NAME,
  getSessionFromToken,
  isAuthEnabled,
} from "@/lib/auth";

const PUBLIC_PATHS = [
  "/unlock",
  "/api/auth/",
  "/api/health",
  "/manifest.webmanifest",
  "/sql-wasm.wasm",
];

export async function proxy(request: NextRequest) {
  if (!isAuthEnabled()) {
    return NextResponse.next();
  }

  const { pathname } = request.nextUrl;

  if (
    PUBLIC_PATHS.some((prefix) => pathname === prefix || pathname.startsWith(prefix)) ||
    pathname.startsWith("/_next/") ||
    pathname.startsWith("/favicon") ||
    pathname.startsWith("/icon")
  ) {
    return NextResponse.next();
  }

  const token = request.cookies.get(AUTH_COOKIE_NAME)?.value;
  const session = await getSessionFromToken(token);
  if (!session.valid) {
    if (pathname.startsWith("/api/")) {
      return NextResponse.json(
        { error: "Authentication required" },
        { status: 401 }
      );
    }

    const url = request.nextUrl.clone();
    url.pathname = "/unlock";
    url.searchParams.set("next", pathname);
    return NextResponse.redirect(url);
  }

  if (session.role === "guest" && pathname.startsWith("/api/ai/")) {
    return NextResponse.json(
      { error: "AI Studio is not available in guest mode." },
      { status: 403 }
    );
  }

  return NextResponse.next();
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"],
};
