// GET  /api/market-oracle?pid=<16 hex> — tomorrow's pre-market, today's revealed session, the week's season board.
// POST /api/market-oracle              — one prediction for tomorrow: { day, pid, name, picks: [0|1,0|1,0|1], guess }.
//
// Sessions are simulated (Long Short Arena engine) and seeded from a server-only secret,
// so nothing sent before midnight KST reveals where a session closes. Rules, scoring and
// the KV write ceiling live in src/lib/games/market-oracle.ts. Uses the SHARE_KV binding;
// without it both verbs answer 503 and the page says the league is resting.
import { placeBet, readOracle, type OracleKv } from "../../src/lib/games/market-oracle";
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
    const state = await readOracle(context.env.SHARE_KV, pid);
    if (!state.ok) return json({ error: state.error }, 503, { "cache-control": "no-store" });
    // a player's own picks are in the answer, so it is never shared between visitors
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
  const result = await placeBet(context.env.SHARE_KV, payload);
  if (!result.ok) {
    const status = result.error === "kv_unbound" || result.error === "budget_unavailable" ? 503
      : result.error === "closed" ? 429
      : result.error === "already_bet" ? 409
      : 400;
    return json({ error: result.error, detail: result.detail }, status, { "cache-control": "no-store" });
  }
  return json(result, 200, { "cache-control": "no-store" });
}
