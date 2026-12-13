// Client ho an'ny API Worker PR.SOCIAL: https://api.pr.social/docs/worker
const BASE = process.env.PRSOCIAL_BASE || "https://api.pr.social/api/v1";

export class ApiError extends Error {
  code: string;
  retry_after: number;
  extra: Record<string, unknown>;
  constructor(code: string, data: Record<string, unknown> = {}) {
    super(code);
    this.code = code;
    this.retry_after = Number(data.retry_after) || 0;
    const { error: _e, ...rest } = data;
    this.extra = rest;
  }
}

export async function call<T = any>(
  token: string | null,
  method: "GET" | "POST",
  path: string,
  params: Record<string, string | number> = {},
  body?: unknown,
): Promise<T> {
  const q = new URLSearchParams(Object.entries(params).map(([k, v]) => [k, String(v)]));
  if (token) q.set("api_token", token);
  let res: Response;
  try {
    res = await fetch(`${BASE}${path}?${q}`, {
      method,
      headers: { "Content-Type": "application/json", "User-Agent": "pr-social-desk/1.0" },
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: AbortSignal.timeout(20000),
      cache: "no-store",
    });
  } catch {
    throw new ApiError("network_error");
  }
  let data: any;
  try {
    data = await res.json();
  } catch {
    throw new ApiError(`http_${res.status}`);
  }
  if (data && typeof data === "object" && data.error) {
    if (res.status === 429 && !data.retry_after) data.retry_after = Number(res.headers.get("Retry-After")) || 5;
    throw new ApiError(String(data.error), data);
  }
  return data as T;
}
