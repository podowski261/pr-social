import { NextResponse } from "next/server";
import { serverClient } from "@/lib/supabase";
import { originOf } from "@/lib/http";

// Rohy avy amin'ny mailaka (fanamarinana / famerenana tenimiafina): mifanakalo "code" ho session.
export async function GET(req: Request) {
  const url = new URL(req.url);
  const origin = originOf(req);
  const code = url.searchParams.get("code");
  const next = url.searchParams.get("next") || "/";
  const safeNext = next.startsWith("/") && !next.startsWith("//") ? next : "/";
  if (code) {
    const supabase = await serverClient();
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error) return NextResponse.redirect(new URL(safeNext, origin));
  }
  // lien expiré ou déjà utilisé: raha voamarina ny mailaka dia afaka miditra foana
  return NextResponse.redirect(new URL("/login?info=link", origin));
}
