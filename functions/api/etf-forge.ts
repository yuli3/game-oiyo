// GET  /api/etf-forge?pid=<16 hex> — the last 30 revealed days, tomorrow's briefing, this week's ETF ranking.
// POST /api/etf-forge              — list or rebalance an ETF from tomorrow: { day, pid, name, etf, weights: [12 percents] }.
//
// Daily returns are simulated and seeded from the server-only secret Market Oracle keeps in KV,
// so nothing sent before midnight KST reveals tomorrow. Rules and the KV write ceiling live in
// src/lib/games/etf-forge.ts. Uses the SHARE_KV binding; without it both verbs answer 503 and
// the page keeps its offline missions.
import { listEtf, readForge } from "../../src/lib/games/etf-forge";
import type { OracleKv } from "../../src/lib/games/market-oracle";
import { forbiddenOrigin, isSameOriginWrite } from "../../src/lib/cloud-state/same-origin";

type PagesContext = {
  request: Request;
  env: { SHARE_KV?: OracleKv };
};

const JSON_HEADERS = { "content-type": "application/json; charset=utf-8" } as const;

function json(body: unknown, status: number, extra: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(body), { status, headers: { ...JSON_HEADERS, ...extra } });
}

export async function onRequestGet(context: PagesContext): Promise<Response> {
  const pid = new URL(context.request.url).searchParams.get("pid");
  try {
    const state = await readForge(context.env.SHARE_KV, pid);
    if (!state.ok) return json({ error: state.error }, 503, { "cache-control": "no-store" });
    // a player's own ETF is in the answer, so it is never shared between visitors
    return json(state, 200, { "cache-control": pid ? "private, max-age=15" : "public, max-age=30, stale-while-revalidate=60" });
  } catch {
    return json({ error: "unavailable" }, 503, { "cache-control": "no-store" });
  }
}

export async function onRequestPost(context: PagesContext): Promise<Response> {
  if (!isSameOriginWrite(context.request)) return forbiddenOrigin();
  const length = Number(context.request.headers.get("content-length") ?? "0");
  if (length > 2_000) return json({ error: "invalid_payload", detail: "too large" }, 413);
  let payload: unknown;
  try {
    payload = await context.request.json();
  } catch {
    return json({ error: "invalid_payload" }, 400);
  }
  const result = await listEtf(context.env.SHARE_KV, payload);
  if (!result.ok) {
    const status = result.error === "kv_unbound" || result.error === "budget_unavailable" ? 503
      : result.error === "closed" ? 429
      : result.error === "already_set" ? 409
      : 400;
    return json({ error: result.error, detail: result.detail }, status, { "cache-control": "no-store" });
  }
  return json(result, 200, { "cache-control": "no-store" });
}
