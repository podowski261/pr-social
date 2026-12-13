import { serverClient } from "@/lib/supabase";
import { json, sameOriginPost } from "@/lib/http";

export async function POST(req: Request) {
  if (!sameOriginPost(req)) return json({ ok: false, error: "forbidden" }, 403);
  const { email, password } = await req.json().catch(() => ({}));
  if (!email || !password) return json({ ok: false, error: "missing_params" }, 400);
  const supabase = await serverClient();
  const { error } = await supabase.auth.signInWithPassword({ email: String(email).trim().toLowerCase(), password: String(password) });
  if (error) {
    const code = (error as { code?: string }).code;
    if (code === "email_not_confirmed") return json({ ok: false, error: "email_not_confirmed" }, 401);
    if (code === "over_request_rate_limit" || error.status === 429) return json({ ok: false, error: "rate_limited" }, 429);
    return json({ ok: false, error: "invalid_credentials" }, 401);
  }
  return json({ ok: true });
}
