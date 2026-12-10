import { NextRequest, NextResponse } from "next/server";
import { TOKEN_COOKIE } from "@/config/env";

/** Cookie-based route guard: anonymous → /login, logged-in → away from /login. */
export function middleware(req: NextRequest) {
  const authed = req.cookies.has(TOKEN_COOKIE);
  const isLogin = req.nextUrl.pathname === "/login";
  if (!authed && !isLogin) return NextResponse.redirect(new URL("/login", req.url));
  if (authed && isLogin) return NextResponse.redirect(new URL("/dashboard", req.url));
  return NextResponse.next();
}
export const config = { matcher: ["/((?!api|_next|favicon.ico).*)"] };
