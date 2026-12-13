import { serverClient } from "@/lib/supabase";
import { json, sameOriginPost } from "@/lib/http";

export async function POST(req: Request) {
  if (!sameOriginPost(req)) return json({ ok: false, error: "forbidden" }, 403);
  const { email, password } = await req.json().catch(() => ({}));
  const mail = String(email || "").trim().toLowerCase();
  if (!mail || !password || String(password).length < 8) return json({ ok: false, error: "weak_or_missing" }, 400);

  const allowed = (process.env.ALLOWED_EMAILS || "").split(",").map((s) => s.trim().toLowerCase()).filter(Boolean);
  if (allowed.length && !allowed.includes(mail)) return json({ ok: false, error: "signup_closed" }, 403);

  const supabase = await serverClient();
  const { data, error } = await supabase.auth.signUp({ email: mail, password: String(password) });
  if (error) return json({ ok: false, error: "signup_failed", message: error.message }, 400);
  // raha mila fanamarinana mailaka ao amin'ny Supabase, tsy misy session
  return json({ ok: true, needs_confirmation: !data.session });
}
