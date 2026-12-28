import { authMode, getOidcConfiguration } from "@/lib/oidc";

export const dynamic = "force-dynamic";

export async function GET() {
  const headers = { "Cache-Control": "no-store" };
  try {
    const base = process.env.LOAN_API_BASE_URL || "http://127.0.0.1:4000";
    const [api] = await Promise.all([
      fetch(base + "/health/ready", { cache: "no-store", signal: AbortSignal.timeout(8000) }),
      authMode() === "oidc" ? getOidcConfiguration() : undefined
    ]);
    if (!api.ok) throw new Error("API unavailable");
    return Response.json({ status: "ready", release: process.env.RELEASE_REVISION || "local" }, { headers });
  } catch {
    return Response.json({ status: "unavailable" }, { status: 503, headers });
  }
}
