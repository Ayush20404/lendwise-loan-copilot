import { hasSameOrigin, sessionAuthorization } from "@/lib/session";

export const runtime = "nodejs";

export async function POST(request: Request) {
  if (!hasSameOrigin(request)) return Response.json({ error: "Case creation must come from this site." }, { status: 403 });
  const apiBaseUrl = process.env.LOAN_API_BASE_URL ?? "http://127.0.0.1:4000";
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "Enter a valid case request." }, { status: 400 });
  }
  try {
    const upstream = await fetch(`${apiBaseUrl}/api/v1/loan-cases`, {
      method: "POST",
      headers: sessionAuthorization(request, { "Content-Type": "application/json" }),
      body: JSON.stringify(body),
      cache: "no-store"
    });
    return new Response(upstream.body, {
      status: upstream.status,
      headers: { "Content-Type": upstream.headers.get("content-type") ?? "application/json" }
    });
  } catch {
    return Response.json({ error: "The case service is unavailable." }, { status: 502 });
  }
}
