import { NextRequest, NextResponse } from "next/server";
import { API_URL, TOKEN_COOKIE } from "@/config/env";

export async function POST(req: NextRequest) {
  const token = req.cookies.get(TOKEN_COOKIE)?.value;
  if (token) await fetch(`${API_URL}/api/v1/auth/logout`, { method: "POST", headers: { authorization: `Bearer ${token}` }, cache: "no-store" }).catch(() => null);
  const res = new NextResponse(null, { status: 204 });
  res.cookies.delete(TOKEN_COOKIE);
  return res;
}
