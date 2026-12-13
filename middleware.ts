import { NextResponse, type NextRequest } from "next/server";
import { middlewareClient } from "@/lib/supabase";

export async function middleware(req: NextRequest) {
  const { pathname, searchParams } = req.nextUrl;
  const res = { current: NextResponse.next({ request: req }) };
  const supabase = middlewareClient(req, res, () => NextResponse.next({ request: req }));
  const { data } = await supabase.auth.getUser();
  const user = data.user;
  const rewrite = (to: string) => {
    const r = NextResponse.rewrite(new URL(to, req.url));
    res.current.cookies.getAll().forEach((c) => r.cookies.set(c));
    return r;
  };

  // fidirana / famoronana kaonty / callback: tsy mila session
  if (pathname.startsWith("/api/auth/") || pathname === "/auth/callback") return res.current;

  // Supabase dia mety mandefa "?code=" mankany amin'ny Site URL: alefa any amin'ny callback
  if (pathname === "/" && searchParams.get("code")) {
    return NextResponse.redirect(new URL(`/auth/callback?code=${encodeURIComponent(searchParams.get("code")!)}`, req.url));
  }

  if (pathname === "/login" || pathname === "/login.html") {
    if (user) return NextResponse.redirect(new URL("/", req.url));
    return rewrite("/login.html");
  }

  if (!user) {
    if (pathname.startsWith("/api/")) return NextResponse.json({ ok: false, error: "unauthorized" }, { status: 401 });
    return NextResponse.redirect(new URL("/login", req.url));
  }

  if (pathname === "/") return rewrite("/app.html");
  if (pathname === "/reset") return rewrite("/reset.html");
  return res.current;
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"],
};
