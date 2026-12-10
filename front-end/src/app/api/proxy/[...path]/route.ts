import { NextRequest, NextResponse } from "next/server";
import { API_URL, TOKEN_COOKIE } from "@/config/env";

export const dynamic = "force-dynamic";

/** Forwards /api/proxy/<path> to the backend, adding the Bearer token from the HttpOnly cookie. */
async function handler(req: NextRequest, { params }: { params: Promise<{ path: string[] }> }) {
  const { path } = await params;
  const headers = new Headers();
  const ct = req.headers.get("content-type"); if (ct) headers.set("content-type", ct);
  const token = req.cookies.get(TOKEN_COOKIE)?.value; if (token) headers.set("authorization", `Bearer ${token}`);
  // Anonymous visitors may only reach the liveness probes; /metrics, /swagger etc. need a logged-in session.
  if (!token && !["health", "ready"].includes(path.join("/"))) return NextResponse.json({ error: { code: "AUTH_REQUIRED", message: "login required" } }, { status: 401 });
  const body = req.method === "GET" || req.method === "HEAD" ? undefined : await req.arrayBuffer();
  let up: Response;
  try { up = await fetch(`${API_URL}/${path.join("/")}${req.nextUrl.search}`, { method: req.method, headers, body, cache: "no-store" }); }
  catch { return NextResponse.json({ error: { message: "ارتباط با سرور برقرار نشد" } }, { status: 502 }); }
  const responseBody = up.status === 204 ? null : await up.arrayBuffer();
  let authRequired = up.status === 401;
  if (!authRequired && up.status === 403 && responseBody) {
    try {
      const payload = JSON.parse(new TextDecoder().decode(responseBody));
      authRequired = payload?.error?.code === "AUTH_REQUIRED";
    } catch {
      authRequired = false;
    }
  }
  const res = new NextResponse(responseBody, { status: up.status, headers: { "content-type": up.headers.get("content-type") ?? "application/json" } });
  if (authRequired) res.cookies.delete(TOKEN_COOKIE);
  return res;
}
export { handler as GET, handler as POST, handler as PUT, handler as PATCH, handler as DELETE };
