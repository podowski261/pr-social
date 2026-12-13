import { serverClient } from "@/lib/supabase";
import { json, sameOriginPost, originOf } from "@/lib/http";

export async function POST(req: Request) {
  if (!sameOriginPost(req)) return json({ ok: false, error: "forbidden" }, 403);
  const { email, password } = await req.json().catch(() => ({}));
  const mail = String(email || "").trim().toLowerCase();
  if (!mail || !password || String(password).length < 8) return json({ ok: false, error: "weak_or_missing" }, 400);

  const allowed = (process.env.ALLOWED_EMAILS || "").split(",").map((s) => s.trim().toLowerCase()).filter(Boolean);
  if (allowed.length && !allowed.includes(mail)) return json({ ok: false, error: "signup_closed" }, 403);

  const supabase = await serverClient();
  const { data, error } = await supabase.auth.signUp({
    email: mail,
    password: String(password),
    options: { emailRedirectTo: `${originOf(req)}/auth/callback` },
  });
  if (error) {
    const code = (error as { code?: string }).code;
    if (code === "user_already_exists") return json({ ok: false, error: "user_exists" }, 400);
    if (code === "weak_password") return json({ ok: false, error: "weak_password" }, 400);
    if (code === "over_email_send_rate_limit" || code === "over_request_rate_limit" || error.status === 429) return json({ ok: false, error: "rate_limited" }, 429);
    return json({ ok: false, error: "signup_failed" }, 400);
  }
  // raha mila fanamarinana mailaka ao amin'ny Supabase, tsy misy session
  return json({ ok: true, needs_confirmation: !data.session });
}
