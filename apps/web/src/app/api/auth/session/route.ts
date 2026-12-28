import { sessionAuthorization } from "@/lib/session";

export const runtime = "nodejs";

export async function GET(request: Request) {
  const apiBaseUrl = process.env.LOAN_API_BASE_URL ?? "http://127.0.0.1:4000";
  try {
    const upstream = await fetch(`${apiBaseUrl}/api/v1/auth/session`, {
      headers: sessionAuthorization(request),
      cache: "no-store"
    });
    return new Response(upstream.body, {
      status: upstream.status,
      headers: { "Content-Type": upstream.headers.get("content-type") ?? "application/json" }
    });
  } catch {
    return Response.json({ error: "The session service is unavailable." }, { status: 502 });
  }
}
