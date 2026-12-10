import { NextRequest, NextResponse } from "next/server";
import { API_URL, TOKEN_COOKIE, TOKEN_MAX_AGE } from "@/config/env";

const fail = (message: string, status: number) => NextResponse.json({ error: { message } }, { status });

export async function POST(req: NextRequest) {
  const up = await fetch(`${API_URL}/api/v1/auth/login`, { method: "POST", headers: { "content-type": "application/json" }, body: await req.text(), cache: "no-store" }).catch(() => null);
  if (!up) return fail("ارتباط با سرور برقرار نشد", 502);
  const data = await up.json().catch(() => null);
  if (!up.ok || !data?.token) return NextResponse.json(data ?? { error: { message: "ورود ناموفق بود" } }, { status: up.ok ? 500 : up.status });
  const res = NextResponse.json({ user: data.user });
  res.cookies.set(TOKEN_COOKIE, data.token, { httpOnly: true, sameSite: "lax", secure: process.env.COOKIE_SECURE ? process.env.COOKIE_SECURE === "true" : process.env.NODE_ENV === "production", path: "/", maxAge: TOKEN_MAX_AGE });
  return res;
}
