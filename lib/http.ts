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
