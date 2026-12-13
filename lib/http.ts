import { NextResponse } from "next/server";

export const json = (body: unknown, status = 200) => NextResponse.json(body, { status, headers: { "Cache-Control": "no-store" } });

/** Fiarovana CSRF: header manokana + Origin mitovy amin'ny Host (raha misy). */
export function sameOriginPost(req: Request): boolean {
  if (req.headers.get("x-prdesk") !== "1") return false;
  const origin = req.headers.get("origin");
  if (origin) {
    try {
      if (new URL(origin).host !== req.headers.get("host")) return false;
    } catch {
      return false;
    }
  }
  return true;
}

/** Origin marina an'ny tranonkala (mijery header proxy Vercel), ho an'ny rohy ao amin'ny mailaka. */
export function originOf(req: Request): string {
  const h = req.headers;
  const host = h.get("x-forwarded-host") || h.get("host") || new URL(req.url).host;
  const local = /^(localhost|127\.0\.0\.1)(:|$)/.test(host);
  const proto = h.get("x-forwarded-proto")?.split(",")[0] || (local ? "http" : "https");
  return `${proto}://${host}`;
}
