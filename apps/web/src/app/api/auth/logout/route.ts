import { authMode, oidcIdTokenCookieName, oidcProviderLogoutUrl } from "@/lib/oidc";
import { hasSameOrigin, readCookie, sessionCookieName } from "@/lib/session";

export async function POST(request: Request) {
  if (!hasSameOrigin(request)) {
    return Response.json({ error: "Sign-out requests must come from this site." }, { status: 403 });
  }
  const secure = process.env.AUTH_COOKIE_SECURE === "true" ? "; Secure" : "";
  let logoutUrl: string | undefined;
  const sealedIdToken = readCookie(request, oidcIdTokenCookieName);
  if (authMode() === "oidc" && sealedIdToken) {
    try {
      logoutUrl = (await oidcProviderLogoutUrl(sealedIdToken)).href;
    } catch {
      // Local session cleanup still succeeds if the provider does not advertise logout.
    }
  }
  const response = Response.json({ data: { signedOut: true, logoutUrl } });
  response.headers.append("Set-Cookie", `${sessionCookieName}=; HttpOnly; Path=/; SameSite=Strict; Max-Age=0${secure}`);
  response.headers.append("Set-Cookie", `${oidcIdTokenCookieName}=; HttpOnly; Path=/; SameSite=Lax; Max-Age=0${secure}`);
  response.headers.set("Cache-Control", "no-store");
  return response;
}
