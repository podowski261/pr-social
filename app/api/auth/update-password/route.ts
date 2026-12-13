import { serverClient } from "@/lib/supabase";
import { json, sameOriginPost } from "@/lib/http";

export async function POST(req: Request) {
  if (!sameOriginPost(req)) return json({ ok: false, error: "forbidden" }, 403);
  const { password } = await req.json().catch(() => ({}));
  if (!password || String(password).length < 8) return json({ ok: false, error: "weak_or_missing" }, 400);
  const supabase = await serverClient();
  const { data } = await supabase.auth.getUser();
  if (!data.user) return json({ ok: false, error: "unauthorized" }, 401);
  const { error } = await supabase.auth.updateUser({ password: String(password) });
  if (error) {
    const code = (error as { code?: string }).code;
    return json({ ok: false, error: code === "weak_password" ? "weak_password" : code === "same_password" ? "same_password" : "update_failed" }, 400);
  }
  return json({ ok: true });
}
