import { serverClient } from "@/lib/supabase";
import { json, sameOriginPost } from "@/lib/http";

export async function POST(req: Request) {
  if (!sameOriginPost(req)) return json({ ok: false, error: "forbidden" }, 403);
  const supabase = await serverClient();
  await supabase.auth.signOut();
  return json({ ok: true });
}
