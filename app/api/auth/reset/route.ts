import { serverClient } from "@/lib/supabase";
import { json, sameOriginPost, originOf } from "@/lib/http";

// Valiny mitovy foana (tsy mampiharihary raha misy ny mailaka na tsia)
export async function POST(req: Request) {
  if (!sameOriginPost(req)) return json({ ok: false, error: "forbidden" }, 403);
  const { email } = await req.json().catch(() => ({}));
  const mail = String(email || "").trim().toLowerCase();
  if (!mail) return json({ ok: false, error: "missing_params" }, 400);
  const supabase = await serverClient();
  await supabase.auth.resetPasswordForEmail(mail, {
    redirectTo: `${originOf(req)}/auth/callback?next=/reset`,
  });
  return json({ ok: true });
}
