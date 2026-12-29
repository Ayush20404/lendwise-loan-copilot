import { NextRequest, NextResponse } from "next/server";

export function middleware(request: NextRequest) {
  if (request.cookies.has("loan_copilot_session")) return NextResponse.next();

  const loginUrl = new URL("/login", process.env.AUTH_MODE === "oidc" ? process.env.APP_BASE_URL : request.url);
  loginUrl.searchParams.set("next", request.nextUrl.pathname);
  return NextResponse.redirect(loginUrl);
}

export const config = {
  matcher: ["/", "/cases/:path*", "/operations"]
};
