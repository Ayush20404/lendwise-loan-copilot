import { authMode, beginOidcSignIn, oidcTransactionCookieName } from "@/lib/oidc";

export const runtime = "nodejs";

export async function GET() {
  if (authMode() !== "oidc") return Response.redirect(new URL("/login", process.env.APP_BASE_URL ?? "http://localhost:3000"));
  try {
    const { authorizationUrl, transaction } = await beginOidcSignIn();
    const secure = process.env.AUTH_COOKIE_SECURE === "true" ? "; Secure" : "";
    return new Response(null, {
      status: 303,
      headers: {
        Location: authorizationUrl.href,
        "Set-Cookie": `${oidcTransactionCookieName}=${encodeURIComponent(transaction)}; HttpOnly; Path=/api/auth/oidc; SameSite=Lax; Max-Age=300${secure}`,
        "Cache-Control": "no-store"
      }
    });
  } catch {
    const baseUrl = process.env.APP_BASE_URL ?? "http://localhost:3000";
    return Response.redirect(new URL("/login?error=organization-sign-in-unavailable", baseUrl));
  }
}
