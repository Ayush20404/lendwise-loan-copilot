import { sessionAuthorization } from "@/lib/session";

export const runtime = "nodejs";

async function forward(request: Request, caseId: string, path: string, method: "GET" | "POST") {
  const apiBaseUrl = process.env.LOAN_API_BASE_URL ?? "http://127.0.0.1:4000";
  try {
    const upstream = await fetch(
      `${apiBaseUrl}/api/v1/loan-cases/${encodeURIComponent(caseId)}/policy-checks/${path}`,
      { method, headers: sessionAuthorization(request), cache: "no-store" }
    );
    return new Response(upstream.body, {
      status: upstream.status,
      headers: { "Content-Type": upstream.headers.get("content-type") ?? "application/json" }
    });
  } catch {
    return Response.json({ error: "Policy checks are unavailable." }, { status: 502 });
  }
}

export async function GET(
  request: Request,
  { params }: { params: Promise<{ caseId: string }> }
) {
  const { caseId } = await params;
  return forward(request, caseId, "latest", "GET");
}

export async function POST(
  request: Request,
  { params }: { params: Promise<{ caseId: string }> }
) {
  const { caseId } = await params;
  return forward(request, caseId, "run", "POST");
}
