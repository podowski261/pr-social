import { NextResponse, type NextRequest } from "next/server";
import { middlewareClient } from "@/lib/supabase";

export async function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl;
  const res = { current: NextResponse.next({ request: req }) };
  const supabase = middlewareClient(req, res, () => NextResponse.next({ request: req }));
  const { data } = await supabase.auth.getUser();
  const user = data.user;

  // fidirana / famoronana kaonty: tsy mila session
  if (pathname.startsWith("/api/auth/")) return res.current;

  if (pathname === "/login" || pathname === "/login.html") {
    if (user) return NextResponse.redirect(new URL("/", req.url));
    const r = NextResponse.rewrite(new URL("/login.html", req.url));
    res.current.cookies.getAll().forEach((c) => r.cookies.set(c));
    return r;
  }

  if (!user) {
    if (pathname.startsWith("/api/")) return NextResponse.json({ ok: false, error: "unauthorized" }, { status: 401 });
    return NextResponse.redirect(new URL("/login", req.url));
  }

  if (pathname === "/") {
    const r = NextResponse.rewrite(new URL("/app.html", req.url));
    res.current.cookies.getAll().forEach((c) => r.cookies.set(c));
    return r;
  }
  return res.current;
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"],
};
