import { serverClient } from "@/lib/supabase";
import { json, sameOriginPost } from "@/lib/http";
import { call, ApiError } from "@/lib/prsocial";
import { decrypt, encrypt } from "@/lib/crypto";

export const dynamic = "force-dynamic";
export const maxDuration = 30;

type Ctx = { params: Promise<{ slug: string[] }> };
const TERMINAL_ERRORS = ["order_not_taken", "completion_not_registered", "account_not_linked"];

function fail(e: unknown) {
  if (e instanceof ApiError) return json({ ok: false, error: e.code, retry_after: e.retry_after, extra: e.extra });
  console.error(e);
  return json({ ok: false, error: "server_error" });
}

export async function GET(req: Request, ctx: Ctx) {
  return handle(req, (await ctx.params).slug.join("/"));
}
export async function POST(req: Request, ctx: Ctx) {
  if (!sameOriginPost(req)) return json({ ok: false, error: "forbidden" }, 403);
  return handle(req, (await ctx.params).slug.join("/"));
}

async function handle(req: Request, route: string) {
  const supabase = await serverClient();
  const { data: u } = await supabase.auth.getUser();
  if (!u.user) return json({ ok: false, error: "unauthorized" }, 401);
  const uid = u.user.id;
  const url = new URL(req.url);
  const q = (k: string) => url.searchParams.get(k) || "";
  const body = req.method === "POST" ? await req.json().catch(() => ({})) : {};

  const getToken = async (): Promise<string | null> => {
    const { data } = await supabase.from("profiles").select("token_enc").eq("user_id", uid).maybeSingle();
    if (!data?.token_enc) return null;
    try {
      return decrypt(data.token_enc);
    } catch {
      return null;
    }
  };
  const hasEncrypted = async () => {
    const { data } = await supabase.from("profiles").select("token_enc").eq("user_id", uid).maybeSingle();
    return !!data?.token_enc;
  };
  const logRow = (t: any, status: string, reward: number) =>
    supabase.from("task_history").insert({
      user_id: uid, service_id: t.service_id, platform: t.platform, action: t.action,
      account: t.account, order_id: t.order_id, status, reward,
    });

  try {
    // ---------------- tsy mila token PR.SOCIAL
    if (route === "status") {
      const token = await getToken();
      const unreadable = !token && (await hasEncrypted());
      const { data: act } = await supabase.from("active_tasks").select("*").eq("user_id", uid);
      const active: Record<string, unknown> = {};
      (act || []).filter((a) => Date.now() - new Date(a.taken_at).getTime() < ASSIGN_TTL * 1000)
        .forEach((a) => (active[a.account] = toTask(a)));
      return json({ has_token: !!token, token_unreadable: unreadable, user: u.user.email, active });
    }
    if (route === "health") {
      try {
        return json({ ok: true, data: await call(null, "GET", "/health") });
      } catch (e) {
        return fail(e);
      }
    }
    if (route === "token") {
      const t = String(body.token || "").trim();
      if (t && !t.startsWith("prsa_")) return json({ ok: false, error: "token_format" });
      const { error } = await supabase.from("profiles").upsert({
        user_id: uid, token_enc: t ? encrypt(t) : null, updated_at: new Date().toISOString(),
      });
      return json({ ok: !error, error: error ? "server_error" : undefined });
    }
    if (route === "stats") return json(await stats(supabase, uid));
    if (route === "history") {
      const n = Math.min(Number(q("n")) || 200, 500);
      const { data } = await supabase.from("task_history").select("*").eq("user_id", uid)
        .order("created_at", { ascending: false }).limit(n);
      return json({ rows: (data || []).map(row) });
    }
    if (route === "history.csv") {
      const data = await fetchAll(supabase, "*", uid, true);
      const head = "time_utc,service_id,platform,action,account,order_id,status,reward";
      const lines = (data || []).map(row).map((r) =>
        [r.time_utc, r.service_id, r.platform, r.action, r.account, r.order_id, r.status, r.reward].map(csvCell).join(","));
      return new Response([head, ...lines].join("\n"), {
        headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": 'attachment; filename="history.csv"', "Cache-Control": "no-store" },
      });
    }

    // ---------------- mila token PR.SOCIAL
    const token = await getToken();
    if (!token) return json({ ok: false, error: "no_token" });

    if (route === "services") return json({ ok: true, data: await call(token, "GET", "/services") });
    if (route === "accounts") {
      const p: Record<string, string | number> = { limit: 500 };
      if (q("platform")) p.platform = q("platform");
      return json({ ok: true, data: await call(token, "GET", "/accounts", p) });
    }
    if (route === "limits") {
      const p: Record<string, string> = {};
      if (q("usernames")) p.usernames = q("usernames");
      return json({ ok: true, data: await call(token, "GET", "/accounts/limits", p) });
    }
    if (route === "confirm") {
      const p: Record<string, string> = {};
      if (q("usernames")) p.usernames = q("usernames");
      if (q("post")) p.post = "1";
      return json({ ok: true, data: await call(token, "GET", "/accounts/confirm", p) });
    }
    if (route === "accounts/add") {
      const usernames = (Array.isArray(body.usernames) ? body.usernames : []).map(String).filter((s: string) => s.trim());
      return json({ ok: true, data: await call(token, "POST", "/accounts/add", {}, { platform: body.platform, usernames }) });
    }
    if (route === "accounts/unlink") {
      return json({ ok: true, data: await call(token, "POST", "/accounts/unlink", {}, { platform: body.platform, usernames: body.usernames || [] }) });
    }

    if (route === "task/next") {
      const account = String(body.account || "").trim();
      const service_id = Number(body.service_id);
      if (!account || !service_id) return json({ ok: false, error: "missing_params" });
      const { data: cur } = await supabase.from("active_tasks").select("*").eq("user_id", uid).eq("account", account).maybeSingle();
      if (cur) {
        const age = Date.now() - new Date(cur.taken_at).getTime();
        if (age < (ASSIGN_TTL - 5) * 1000) return json({ ok: true, task: toTask(cur), resumed: true });
        await supabase.from("active_tasks").delete().eq("user_id", uid).eq("account", account); // affectation expirée
      }
      const [svcs, r] = await Promise.all([
        call(token, "GET", "/services").catch(() => ({ services: [] as any[] })),
        call(token, "GET", "/getOrder", { service_id, account_identity: account }),
      ]);
      const svc = (svcs.services || []).find((s: any) => s.service_id === service_id);
      const o = r.response;
      const row = {
        user_id: uid, account, order_id: o.id, url: o.url, service_id,
        platform: o.platform || svc?.platform || "", action: o.action || svc?.action || "",
        reward: o.reward ?? null, retry_after: Number(o.retry_after || svc?.delay || 15), taken_at: new Date().toISOString(),
      };
      const { error } = await supabase.from("active_tasks").upsert(row);
      if (error) return json({ ok: false, error: "server_error" });
      return json({ ok: true, task: toTask(row) });
    }

    if (route === "task/done" || route === "task/skip" || route === "task/broken") {
      const account = String(body.account || "").trim();
      const { data: t } = await supabase.from("active_tasks").select("*").eq("user_id", uid).eq("account", account).maybeSingle();
      if (!t || Number(t.order_id) !== Number(body.order_id)) return json({ ok: false, error: "no_active_task" });
      const prm = { order_id: t.order_id, account_identity: account };
      const drop = () => supabase.from("active_tasks").delete().eq("user_id", uid).eq("account", account);
      if (route === "task/done") {
        try {
          const r = await call(token, "GET", "/check", prm);
          await drop();
          const reward = Number(r.reward || 0);
          const status = r.status || "paid";
          await logRow(t, status, reward);
          return json({ ok: true, status, reward, wait: t.retry_after });
        } catch (e) {
          if (e instanceof ApiError && TERMINAL_ERRORS.includes(e.code)) {
            await drop();
            await logRow(t, `error_${e.code}`, 0);
          }
          return fail(e);
        }
      }
      const broken = route === "task/broken";
      await call(token, "GET", broken ? "/cancel" : "/ignore", prm).catch(() => null);
      await drop();
      await logRow(t, broken ? "broken_link" : "ignored", 0);
      return json({ ok: true });
    }

    return json({ ok: false, error: "not_found" }, 404);
  } catch (e) {
    return fail(e);
  }
}

// ---- fanampiana
const toTask = (a: any) => ({
  order_id: Number(a.order_id), url: a.url, account: a.account, service_id: a.service_id, platform: a.platform,
  action: a.action, reward: a.reward == null ? null : Number(a.reward), retry_after: a.retry_after,
  taken_at: Math.floor(new Date(a.taken_at).getTime() / 1000),
});
const row = (r: any) => ({
  time_utc: new Date(r.created_at).toISOString().slice(0, 19).replace("T", " "),
  service_id: r.service_id, platform: r.platform, action: r.action, account: r.account,
  order_id: r.order_id, status: r.status, reward: Number(r.reward),
});
// CSV: fiarovana amin'ny formula injection ao amin'ny Sheets/Excel
const csvCell = (v: unknown) => {
  let s = String(v ?? "");
  if (/^[=+\-@\t\r]/.test(s)) s = "'" + s;
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};
const NOT_COUNTED = (s: string) => ["released", "ignored", "broken_link"].includes(s) || s.startsWith("error");

const ASSIGN_TTL = 600;
// PostgREST limite à ~1000 lignes par requête : on pagine.
async function fetchAll(supabase: Awaited<ReturnType<typeof serverClient>>, cols: string, uid: string, asc: boolean) {
  const out: any[] = [];
  for (let from = 0; from < 100000; from += 1000) {
    const { data } = await supabase.from("task_history").select(cols).eq("user_id", uid)
      .order("created_at", { ascending: asc }).order("id", { ascending: asc }).range(from, from + 999);
    if (!data || !data.length) break;
    out.push(...data);
    if (data.length < 1000) break;
  }
  return out;
}

async function stats(supabase: Awaited<ReturnType<typeof serverClient>>, uid: string) {
  const data = await fetchAll(supabase, "created_at,platform,action,status,reward", uid, false);
  const days: Record<string, { n: number; reward: number; failed: number }> = {};
  const svcs: Record<string, { n: number; reward: number }> = {};
  let total_n = 0, total_reward = 0, failed_total = 0;
  for (const r of data || []) {
    const d = (days[new Date(r.created_at).toISOString().slice(0, 10)] ||= { n: 0, reward: 0, failed: 0 });
    if (r.status.startsWith("error") || r.status === "broken_link") { d.failed++; failed_total++; continue; }
    if (NOT_COUNTED(r.status)) continue;
    const rw = Number(r.reward || 0);
    d.n++; d.reward += rw;
    const s = (svcs[`${r.platform}/${r.action}`] ||= { n: 0, reward: 0 });
    s.n++; s.reward += rw;
    total_n++; total_reward += rw;
  }
  return {
    days: Object.entries(days).sort().slice(-30).map(([day, v]) => ({ day, ...v })),
    services: Object.entries(svcs).sort().map(([service, v]) => ({ service, ...v })),
    total_n, failed_total, total_reward: Math.round(total_reward * 1e4) / 1e4,
  };
}
