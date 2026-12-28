import { cookies } from "next/headers";

export const sessionCookieName = "loan_copilot_session";

export function readCookie(request: Request, name: string): string | null {
  const entry = (request.headers.get("cookie") ?? "").split(";").map((part) => part.trim()).find((part) => part.startsWith(`${name}=`));
  if (!entry) return null;
  try {
    return decodeURIComponent(entry.slice(name.length + 1));
  } catch {
    return null;
  }
}

export function hasSameOrigin(request: Request): boolean {
  const origin = request.headers.get("origin");
  if (process.env.AUTH_MODE === "oidc") {
    const base = process.env.APP_BASE_URL?.trim();
    return !!base && origin === new URL(base).origin && origin.startsWith("https://");
  }
  const host = request.headers.get("x-forwarded-host") ?? request.headers.get("host");
  const forwardedProtocol = request.headers.get("x-forwarded-proto")?.split(",")[0]?.trim();
  const protocol = forwardedProtocol ?? new URL(request.url).protocol.slice(0, -1);
  if (!origin || !host || (protocol !== "http" && protocol !== "https")) return false;
  try {
    const parsedOrigin = new URL(origin);
    return parsedOrigin.origin === `${protocol}://${host}`;
  } catch {
    return false;
  }
}

export function sessionAuthorization(request: Request, initialHeaders?: HeadersInit): Headers {
  const headers = new Headers(initialHeaders);
  const cookieHeader = request.headers.get("cookie") ?? "";
  const sessionCookie = cookieHeader.split(";").map((part) => part.trim()).find((part) => part.startsWith(`${sessionCookieName}=`));
  if (sessionCookie) {
    try {
      const token = decodeURIComponent(sessionCookie.slice(sessionCookieName.length + 1));
      if (token) headers.set("Authorization", `Bearer ${token}`);
    } catch {
      return headers;
    }
  }
  return headers;
}

export async function serverSessionAuthorization(): Promise<string | undefined> {
  const token = (await cookies()).get(sessionCookieName)?.value;
  return token ? `Bearer ${token}` : undefined;
}
