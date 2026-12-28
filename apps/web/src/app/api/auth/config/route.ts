export const dynamic = "force-dynamic";

export function GET() {
  return Response.json({ authMode: process.env.AUTH_MODE === "oidc" ? "oidc" : "demo" }, {
    headers: { "Cache-Control": "no-store" }
  });
}
