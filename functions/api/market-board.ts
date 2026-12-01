// GET  /api/market-board?day=YYYY-MM-DD           — the top 50 of that day's Long Short Arena market.
// GET  /api/market-board?mode=free&week=YYYY-MM-DD — the week's best returns on random charts (week = KST Monday).
// POST /api/market-board — submit a finished run: { day, name, pid, actions } or { mode: "free", week, seed, name, pid, actions }.
//
// The score is never read from the request: the server rebuilds the day's market and
// replays the action log. Rules, nickname filter and the KV write ceiling live in
// src/lib/games/long-short-board.ts. Uses the SHARE_KV binding; without it both verbs
// answer 503 and the game shows only the player's own result.
import { kstWeek, readBoard, submitRun, type BoardKv } from "../../src/lib/games/long-short-board";
import { kstDay } from "../../src/lib/games/long-short";
import { forbiddenOrigin, isSameOriginWrite } from "../../src/lib/cloud-state/same-origin";

type PagesContext = {
  request: Request;
  env: { SHARE_KV?: BoardKv };
};

const JSON_HEADERS = { "content-type": "application/json; charset=utf-8" } as const;

function json(body: unknown, status: number, extra: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(body), { status, headers: { ...JSON_HEADERS, ...extra } });
}

export async function onRequestGet(context: PagesContext): Promise<Response> {
  const params = new URL(context.request.url).searchParams;
  const free = params.get("mode") === "free";
  const day = free ? (params.get("week") ?? kstWeek()) : (params.get("day") ?? kstDay());
  const result = await readBoard(context.env.SHARE_KV, day, free);
  if (!result.ok) return json({ error: result.error }, result.error === "kv_unbound" ? 503 : 400);
  return json({ mode: free ? "free" : "daily", day, entries: result.entries }, 200, { "cache-control": "public, max-age=20, stale-while-revalidate=60" });
}

export async function onRequestPost(context: PagesContext): Promise<Response> {
  if (!isSameOriginWrite(context.request)) return forbiddenOrigin();
  const length = Number(context.request.headers.get("content-length") ?? "0");
  if (length > 24_000) return json({ error: "invalid_payload", detail: "too large" }, 413);
  let payload: unknown;
  try {
    payload = await context.request.json();
  } catch {
    return json({ error: "invalid_payload" }, 400);
  }
  const result = await submitRun(context.env.SHARE_KV, payload);
  if (!result.ok) {
    const status = result.error === "kv_unbound" || result.error === "budget_unavailable" ? 503
      : result.error === "budget_exhausted" ? 429
      : 400;
    return json({ error: result.error, detail: result.detail }, status, { "cache-control": "no-store" });
  }
  return json(result, 200, { "cache-control": "no-store" });
}
