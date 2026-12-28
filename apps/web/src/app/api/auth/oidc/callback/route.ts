import {
  authMode,
  finishOidcSignIn,
  oidcAppBaseUrl,
  oidcIdTokenCookieName,
  oidcTransactionCookieName
} from "@/lib/oidc";
import { readCookie, sessionCookieName } from "@/lib/session";

export const runtime = "nodejs";

function redirectToLogin(clearTransaction = true) {
  const baseUrl = process.env.APP_BASE_URL?.trim() || (process.env.OIDC_REDIRECT_URI ? new URL(process.env.OIDC_REDIRECT_URI).origin : "http://localhost:3000");
  const response = new Response(null, { status: 303, headers: {
    Location: new URL("/login?error=organization-sign-in-failed", baseUrl).href,
    "Cache-Control": "no-store", "Referrer-Policy": "no-referrer"
  } });
  if (clearTransaction) response.headers.append("Set-Cookie", `${oidcTransactionCookieName}=; HttpOnly; Path=/api/auth/oidc; SameSite=Lax; Max-Age=0${process.env.AUTH_COOKIE_SECURE === "true" ? "; Secure" : ""}`);
  return response;
}

export async function GET(request: Request) {
  if (authMode() !== "oidc") return new Response(null, { status: 404 });
  const transaction = readCookie(request, oidcTransactionCookieName);
  if (!transaction) return redirectToLogin();
  try {
    const result = await finishOidcSignIn(new URL(request.url), transaction);
    const baseUrl = oidcAppBaseUrl();
    const secure = process.env.AUTH_COOKIE_SECURE === "true" ? "; Secure" : "";
    const response = new Response(null, { status: 303, headers: {
      Location: new URL("/", baseUrl).href, "Referrer-Policy": "no-referrer"
    } });
    // The first navigation follows a cross-site redirect from Auth0.
    response.headers.append("Set-Cookie", `${sessionCookieName}=${encodeURIComponent(result.token)}; HttpOnly; Path=/; SameSite=Lax; Max-Age=3600${secure}`);
    response.headers.append("Set-Cookie", `${oidcTransactionCookieName}=; HttpOnly; Path=/api/auth/oidc; SameSite=Lax; Max-Age=0${secure}`);
    if (result.sealedIdToken) {
      response.headers.append("Set-Cookie", `${oidcIdTokenCookieName}=${encodeURIComponent(result.sealedIdToken)}; HttpOnly; Path=/; SameSite=Lax; Max-Age=3600${secure}`);
    }
    response.headers.set("Cache-Control", "no-store");
    return response;
  } catch {
    return redirectToLogin();
  }
}
