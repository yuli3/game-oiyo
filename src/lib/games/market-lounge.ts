/**
 * Market Lounge — the clubhouse of the four market games (Long Short Arena, Market Oracle,
 * ETF Forge, Fund Tycoon).
 *
 * The server side only reads: one GET gathers the public boards the games already keep in
 * KV, so the lounge adds no KV writes (the shared seed secret is made once, ever, if it is missing). Nothing in the answer is per-player, which
 * lets it be cached; the browser finds "me" on a board by nickname and tag.
 *
 * Membership is local: lounge points are worked out in the browser from what the player has
 * done in the four games on this device, plus a visit streak. Ten tiers, no rewards, nothing
 * redeemable.
 */
import { kstDay, type AssetId } from "./long-short";
import { kstWeek, readBoard, type PublicEntry } from "./long-short-board";
import { loadSecret, readOracle, type OracleKv, type SeasonEntry } from "./market-oracle";
import { readForge, type ForgeEntry, type RegimeId } from "./etf-forge";

export const LOUNGE_SLUG = "market-lounge";
export const LOUNGE_TOP = 5;
export const TIER_COUNT = 10;

/** Points needed for each membership tier; the first is where everyone starts. */
export const TIER_THRESHOLDS = [0, 50, 150, 300, 500, 800, 1200, 1700, 2400, 3200];

export const POINTS = {
  arenaWin: 20,
  arenaPlay: 5,
  oracleWin: 30,
  oraclePlay: 10,
  etfStar: 25,
  firmRank: 15,
  streakDay: 10,
} as const;
export const STREAK_CAP = 30;

export type LoungeInputs = {
  arena: { w: number; l: number };
  oracle: { w: number; l: number };
  /** Stars earned across the ten ETF missions (0..30). */
  etfStars: number;
  /** Fund Tycoon stage reached (1..20), or 0 if never played. */
  firmRank: number;
  /** Consecutive days the lounge was visited. */
  streak: number;
};

const count = (n: unknown, max: number): number => (typeof n === "number" && Number.isFinite(n) ? Math.max(0, Math.min(max, Math.floor(n))) : 0);

export function loungePoints(input: LoungeInputs): { total: number; parts: { arena: number; oracle: number; etf: number; firm: number; streak: number } } {
  const parts = {
    arena: count(input.arena.w, 1e6) * POINTS.arenaWin + count(input.arena.l, 1e6) * POINTS.arenaPlay,
    oracle: count(input.oracle.w, 1e6) * POINTS.oracleWin + count(input.oracle.l, 1e6) * POINTS.oraclePlay,
    etf: count(input.etfStars, 30) * POINTS.etfStar,
    firm: Math.max(0, count(input.firmRank, 20) - 1) * POINTS.firmRank,
    streak: count(input.streak, STREAK_CAP) * POINTS.streakDay,
  };
  return { total: parts.arena + parts.oracle + parts.etf + parts.firm + parts.streak, parts };
}

/** Tier 1..10 for a points total, with how far along the way to the next tier (0..1). */
export function tierOf(points: number): { tier: number; next: number | null; progress: number } {
  let tier = 1;
  for (let i = 1; i < TIER_COUNT; i++) if (points >= TIER_THRESHOLDS[i]) tier = i + 1;
  if (tier >= TIER_COUNT) return { tier, next: null, progress: 1 };
  const from = TIER_THRESHOLDS[tier - 1];
  const to = TIER_THRESHOLDS[tier];
  return { tier, next: to, progress: Math.max(0, Math.min(1, (points - from) / (to - from))) };
}

export type Visit = { day: string; streak: number };

/** The visit streak after opening the lounge on `today` (KST day key). */
export function nextVisit(previous: Visit | null, today: string): Visit {
  if (!previous || !/^\d{4}-\d{2}-\d{2}$/.test(previous.day) || !Number.isInteger(previous.streak) || previous.streak < 1) return { day: today, streak: 1 };
  if (previous.day === today) return { day: today, streak: Math.min(STREAK_CAP, previous.streak) };
  const gap = Math.round((Date.parse(`${today}T00:00:00Z`) - Date.parse(`${previous.day}T00:00:00Z`)) / 86_400_000);
  return { day: today, streak: gap === 1 ? Math.min(STREAK_CAP, previous.streak + 1) : 1 };
}

export type LoungeState = {
  ok: true;
  today: string;
  week: string;
  arena: { daily: PublicEntry[]; weekly: PublicEntry[] };
  oracle: {
    entries: SeasonEntry[];
    /** Today's revealed session next to what yesterday's predictors expected. */
    result: { day: string; moveBp: number[]; up: boolean[]; bettors: number; crowdUp: number[] };
  };
  etf: { regime: RegimeId; entries: ForgeEntry[]; listed: number };
};

export const LOUNGE_ASSETS: AssetId[] = ["chip", "ev", "coin"];

export async function readLounge(kv: OracleKv | undefined, now: Date = new Date()): Promise<LoungeState | { ok: false; error: "kv_unbound" }> {
  if (!kv) return { ok: false, error: "kv_unbound" };
  const today = kstDay(now);
  const week = kstWeek(now);
  // The shared seed secret is made once, ever. Load it before the parallel reads so two of them can't each make one.
  await loadSecret(kv);
  const [daily, weekly, oracle, forge] = await Promise.all([readBoard(kv, today), readBoard(kv, week, true), readOracle(kv, null, now), readForge(kv, null, now)]);
  if (!oracle.ok || !forge.ok) return { ok: false, error: "kv_unbound" };
  return {
    ok: true,
    today,
    week,
    arena: { daily: daily.ok ? daily.entries.slice(0, LOUNGE_TOP) : [], weekly: weekly.ok ? weekly.entries.slice(0, LOUNGE_TOP) : [] },
    oracle: {
      entries: oracle.season.entries.slice(0, LOUNGE_TOP),
      result: { day: oracle.result.day, moveBp: oracle.result.outcome.moveBp, up: oracle.result.outcome.up, bettors: oracle.result.crowd.bettors, crowdUp: oracle.result.crowd.up },
    },
    etf: { regime: forge.regime, entries: forge.board.slice(0, LOUNGE_TOP), listed: forge.listed },
  };
}
