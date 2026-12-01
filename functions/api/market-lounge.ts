// GET /api/market-lounge — the public boards of the four market games in one answer.
//
// Read-only: it spends no KV writes. Nothing in the answer is per-player, so it is cached for a
// minute. Uses the SHARE_KV binding; without it the answer is 503 and the page still shows the
// member card, which is worked out in the browser. See src/lib/games/market-lounge.ts.
import { readLounge } from "../../src/lib/games/market-lounge";
import type { OracleKv } from "../../src/lib/games/market-oracle";

type PagesContext = {
  request: Request;
  env: { SHARE_KV?: OracleKv };
};

function json(body: unknown, status: number, cache: string): Response {
  return new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json; charset=utf-8", "cache-control": cache } });
}

export async function onRequestGet(context: PagesContext): Promise<Response> {
  try {
    const state = await readLounge(context.env.SHARE_KV);
    if (!state.ok) return json({ error: state.error }, 503, "no-store");
    return json(state, 200, "public, max-age=60, stale-while-revalidate=120");
  } catch {
    return json({ error: "unavailable" }, 503, "no-store");
  }
}
