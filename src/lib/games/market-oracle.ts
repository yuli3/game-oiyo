/**
 * Market Oracle — a prediction league on tomorrow's simulated market.
 *
 * Every Korean calendar day has one hidden session of the Long Short Arena market
 * (long-short.ts, fictional tickers, simulated prices). Until midnight KST players
 * predict the NEXT day's session: will each of the three assets close up, and where
 * will the chip stock close. At midnight the session is revealed and scored.
 *
 * ## Why nobody can know the answer early
 * The session's seed is hash(secret + day). The secret is random, made once on the
 * server and kept in KV; it never reaches the browser. Before the day starts the API
 * only returns the pre-market candles (the 24 candles before trading opens) and which
 * scheduled announcements are coming, never their direction.
 *
 * ## Why bets are stored (and what that costs)
 * A prediction has to be on record before the reveal, so each bet is one KV write into
 * that day's bets object. Scores and the season board are never written: they are
 * recomputed from the bets and the revealed sessions on every read. SHARE_KV is shared
 * with share snapshots, vote tallies and the Long Short Arena boards (vote-tally.ts
 * explains the free 1,000 writes/day), so bets have their own ceiling ORACLE_DAILY_WRITES.
 * Past it the day's betting closes early and everything stays readable.
 *
 * Points only: no money, no prizes, nothing redeemable.
 */
import {
  ASSET_IDS, HISTORY, TICKS, buildMarket, hashString, isDayKey, kstDay, priceAt, randomScenario,
  type AssetId, type Candle, type Market,
} from "./long-short";
import { PID_PATTERN, checkNickname, kstWeek, playerTag } from "./long-short-board";

export const MO_SLUG = "market-oracle";
export const ORACLE_DAILY_WRITES = 240;
export const ORACLE_MAX_BETS = 400; // per target day; keeps the KV value small
export const ORACLE_BOARD_SIZE = 50;
export const GUESS_LIMIT_BP = 2500; // the close guess is a move of at most ±25%
const BETS_TTL_SECONDS = 21 * 24 * 60 * 60;
const COUNTER_TTL_SECONDS = 2 * 24 * 60 * 60;

export const PICK_POINTS = 100;
export const PICK_CAP = 400;
/** Close-guess points by how far off the guess was, in basis points of the move. */
export const GUESS_TIERS: Array<{ within: number; points: number }> = [
  { within: 25, points: 300 },
  { within: 50, points: 200 },
  { within: 100, points: 100 },
  { within: 200, points: 40 },
];
export const NEAREST_BONUS = 100;

export type OracleKv = {
  get(key: string): Promise<string | null>;
  put(key: string, value: string, options?: { expirationTtl?: number }): Promise<void>;
};

export const secretKey = "mo:secret:v1";
export const betsKey = (day: string) => `mo:bets:v1:${day}`;
export const oracleWritesKey = (utcDay: string) => `mo:writes:v1:${utcDay}`;

export function addDays(day: string, n: number): string {
  return new Date(Date.parse(`${day}T00:00:00Z`) + n * 24 * 3600_000).toISOString().slice(0, 10);
}

// ---------- sessions ----------

export function sessionMarket(secret: string, day: string): Market {
  return buildMarket(randomScenario(hashString(`oiyo-market-oracle:${secret}:${day}`)));
}

export type Notice = { asset: AssetId | "all"; kind: "earnings" | "rate" };
export type Preview = { history: Record<AssetId, Candle[]>; last: Record<AssetId, number>; notices: Notice[] };

/** What may be shown before the session starts: the pre-market candles and the calendar. */
export function previewOf(market: Market): Preview {
  const history = { chip: [], ev: [], coin: [] } as Record<AssetId, Candle[]>;
  const last = { chip: 0, ev: 0, coin: 0 } as Record<AssetId, number>;
  for (const id of ASSET_IDS) {
    history[id] = market.candles[id].slice(0, HISTORY);
    last[id] = priceAt(market, id, 0);
  }
  const notices: Notice[] = [];
  for (const e of market.scenario.events) {
    if (e.kind === "earnings_soon") notices.push({ asset: e.asset, kind: "earnings" });
    if (e.kind === "rate_soon") notices.push({ asset: "all", kind: "rate" });
  }
  return { history, last, notices };
}

export type Outcome = { up: [boolean, boolean, boolean]; moveBp: [number, number, number]; close: [number, number, number] };

export function outcomeOf(market: Market): Outcome {
  const moveBp = ASSET_IDS.map((id) => Math.round((priceAt(market, id, TICKS) / priceAt(market, id, 0) - 1) * 10000)) as [number, number, number];
  return {
    moveBp,
    up: moveBp.map((m) => m > 0) as [boolean, boolean, boolean],
    close: ASSET_IDS.map((id) => priceAt(market, id, TICKS)) as [number, number, number],
  };
}

// ---------- bets ----------

/** [name, pick chip, pick ev, pick coin, guess (bp move of the chip close), placed at] — 1 = closes up. */
export type BetRow = [string, 0 | 1, 0 | 1, 0 | 1, number, number];
export type Bets = Record<string, BetRow>;

export function parseBets(raw: string | null): Bets {
  if (!raw) return {};
  try {
    const obj = JSON.parse(raw) as unknown;
    if (!obj || typeof obj !== "object" || Array.isArray(obj)) return {};
    const out: Bets = {};
    for (const [pid, row] of Object.entries(obj as Record<string, unknown>)) {
      if (!PID_PATTERN.test(pid) || !Array.isArray(row) || row.length !== 6) continue;
      const [name, a, b, c, guess, at] = row as unknown[];
      if (typeof name !== "string" || !checkNickname(name).ok) continue;
      if (![a, b, c].every((p) => p === 0 || p === 1)) continue;
      if (!Number.isInteger(guess) || Math.abs(guess as number) > GUESS_LIMIT_BP || !Number.isFinite(at)) continue;
      out[pid] = [name, a as 0 | 1, b as 0 | 1, c as 0 | 1, guess as number, at as number];
    }
    return out;
  } catch {
    return {};
  }
}

export type BetInput = { picks: [0 | 1, 0 | 1, 0 | 1]; guess: number };

export function parseBetInput(picks: unknown, guess: unknown): BetInput | null {
  if (!Array.isArray(picks) || picks.length !== 3 || !picks.every((p) => p === 0 || p === 1)) return null;
  if (!Number.isInteger(guess) || Math.abs(guess as number) > GUESS_LIMIT_BP) return null;
  return { picks: picks as [0 | 1, 0 | 1, 0 | 1], guess: guess as number };
}

// ---------- scoring ----------

export type DayScore = { points: number; hits: number; pickPoints: [number, number, number]; guessPoints: number; guessErr: number; nearest: boolean };

export function guessPointsFor(errBp: number): number {
  for (const tier of GUESS_TIERS) if (errBp <= tier.within) return tier.points;
  return 0;
}

/**
 * A right call earns 100 points times (everyone who answered ÷ those who were right),
 * capped at 400: the fewer people saw it coming, the more it pays. The closest close
 * guess of the day (ties share it) gets a bonus on top of the distance tiers.
 */
export function scoreDay(bets: Bets, outcome: Outcome): Record<string, DayScore> {
  const pids = Object.keys(bets);
  const total = pids.length;
  const right = [0, 1, 2].map((q) => pids.filter((p) => (bets[p][1 + q] === 1) === outcome.up[q]).length);
  const pay = right.map((w) => (w === 0 ? 0 : Math.min(PICK_CAP, Math.round((PICK_POINTS * total) / w))));
  let bestErr = Infinity;
  for (const p of pids) bestErr = Math.min(bestErr, Math.abs(bets[p][4] - outcome.moveBp[0]));
  const scores: Record<string, DayScore> = {};
  for (const p of pids) {
    const pickPoints = [0, 1, 2].map((q) => ((bets[p][1 + q] === 1) === outcome.up[q] ? pay[q] : 0)) as [number, number, number];
    const guessErr = Math.abs(bets[p][4] - outcome.moveBp[0]);
    const nearest = guessErr === bestErr;
    const guessPoints = guessPointsFor(guessErr) + (nearest ? NEAREST_BONUS : 0);
    scores[p] = {
      points: pickPoints[0] + pickPoints[1] + pickPoints[2] + guessPoints,
      hits: pickPoints.filter((x) => x > 0).length,
      pickPoints, guessPoints, guessErr, nearest,
    };
  }
  return scores;
}

export type SeasonEntry = { name: string; tag: string; points: number; hits: number; calls: number; days: number };

/** Adds up the settled days of a season. The latest name a player used wins. */
export function seasonBoard(days: Array<{ bets: Bets; scores: Record<string, DayScore> }>): Array<SeasonEntry & { pid: string }> {
  const acc = new Map<string, SeasonEntry & { pid: string; at: number }>();
  for (const d of days) {
    for (const [pid, s] of Object.entries(d.scores)) {
      const row = d.bets[pid];
      const cur = acc.get(pid) ?? { pid, name: row[0], tag: playerTag(pid), points: 0, hits: 0, calls: 0, days: 0, at: 0 };
      cur.points += s.points;
      cur.hits += s.hits;
      cur.calls += 3;
      cur.days += 1;
      if (row[5] >= cur.at) {
        cur.at = row[5];
        cur.name = row[0];
      }
      acc.set(pid, cur);
    }
  }
  return [...acc.values()]
    .sort((a, b) => b.points - a.points || b.hits - a.hits || a.at - b.at)
    .map(({ at: _at, ...rest }) => rest);
}

// ---------- server operations ----------

function randomSecret(): string {
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}

/** Reads the session secret, creating it on the very first call. */
export async function loadSecret(kv: OracleKv): Promise<string> {
  const saved = await kv.get(secretKey);
  if (saved && /^[a-f0-9]{32}$/.test(saved)) return saved;
  const fresh = randomSecret();
  await kv.put(secretKey, fresh);
  // read back so two first callers settle on whichever write KV kept
  const kept = await kv.get(secretKey);
  return kept && /^[a-f0-9]{32}$/.test(kept) ? kept : fresh;
}

export type Crowd = { bettors: number; up: [number, number, number] };

function crowdOf(bets: Bets): Crowd {
  const rows = Object.values(bets);
  return { bettors: rows.length, up: [0, 1, 2].map((q) => rows.filter((r) => r[1 + q] === 1).length) as [number, number, number] };
}

export type MyBet = { name: string; picks: [0 | 1, 0 | 1, 0 | 1]; guess: number };
const myBetOf = (row: BetRow | undefined): MyBet | null => (row ? { name: row[0], picks: [row[1], row[2], row[3]], guess: row[4] } : null);

export type OracleState = {
  ok: true;
  today: string;
  /** Tomorrow's session: open for predictions, direction unknown. */
  next: { day: string; preview: Preview; crowd: Crowd; mine: MyBet | null; open: boolean };
  /** Today's session: revealed at midnight, with yesterday's predictions scored. */
  result: { day: string; candles: Record<AssetId, Candle[]>; outcome: Outcome; crowd: Crowd; mine: MyBet | null; score: DayScore | null };
  season: { week: string; entries: SeasonEntry[]; mine: (SeasonEntry & { rank: number }) | null };
};

export async function readOracle(kv: OracleKv | undefined, pid: string | null, now: Date = new Date()): Promise<OracleState | { ok: false; error: "kv_unbound" }> {
  if (!kv) return { ok: false, error: "kv_unbound" };
  const me = pid && PID_PATTERN.test(pid) ? pid : null;
  const secret = await loadSecret(kv);
  const today = kstDay(now);
  const tomorrow = addDays(today, 1);
  const week = kstWeek(now);

  // every revealed day of this week (Monday..today) counts toward the season
  const settledDays: string[] = [];
  for (let d = week; d <= today; d = addDays(d, 1)) settledDays.push(d);
  const [nextBets, ...settledBets] = await Promise.all([tomorrow, ...settledDays].map(async (d) => parseBets(await kv.get(betsKey(d)))));

  const settled = settledDays.map((d, i) => {
    const market = sessionMarket(secret, d);
    const outcome = outcomeOf(market);
    return { day: d, market, outcome, bets: settledBets[i], scores: scoreDay(settledBets[i], outcome) };
  });
  const last = settled[settled.length - 1];
  const board = seasonBoard(settled);
  const myIdx = me ? board.findIndex((e) => e.pid === me) : -1;
  const strip = ({ pid: _pid, ...rest }: SeasonEntry & { pid: string }): SeasonEntry => rest;

  let writesLeft = true;
  try {
    const used = Number.parseInt((await kv.get(oracleWritesKey(now.toISOString().slice(0, 10)))) ?? "0", 10);
    writesLeft = !(Number.isFinite(used) && used >= ORACLE_DAILY_WRITES);
  } catch {
    writesLeft = false;
  }

  return {
    ok: true,
    today,
    next: {
      day: tomorrow,
      preview: previewOf(sessionMarket(secret, tomorrow)),
      crowd: crowdOf(nextBets),
      mine: me ? myBetOf(nextBets[me]) : null,
      open: writesLeft && Object.keys(nextBets).length < ORACLE_MAX_BETS,
    },
    result: {
      day: today,
      candles: last.market.candles,
      outcome: last.outcome,
      crowd: crowdOf(last.bets),
      mine: me ? myBetOf(last.bets[me]) : null,
      score: me ? (last.scores[me] ?? null) : null,
    },
    season: {
      week,
      entries: board.slice(0, ORACLE_BOARD_SIZE).map(strip),
      mine: myIdx >= 0 ? { ...strip(board[myIdx]), rank: myIdx + 1 } : null,
    },
  };
}

export type BetError = "kv_unbound" | "invalid_payload" | "bad_name" | "bad_day" | "already_bet" | "closed" | "budget_unavailable";
export type BetResult = { ok: true; day: string; crowd: Crowd; mine: MyBet } | { ok: false; error: BetError; detail?: string };

/** Records one prediction for tomorrow's session. One per player per day, and it can't be changed. */
export async function placeBet(kv: OracleKv | undefined, input: unknown, now: Date = new Date()): Promise<BetResult> {
  if (!kv) return { ok: false, error: "kv_unbound" };
  if (!input || typeof input !== "object") return { ok: false, error: "invalid_payload" };
  const { day, pid, name, picks, guess } = input as Record<string, unknown>;
  const target = addDays(kstDay(now), 1);
  if (typeof day !== "string" || !isDayKey(day) || day !== target) return { ok: false, error: "bad_day" };
  if (typeof pid !== "string" || !PID_PATTERN.test(pid)) return { ok: false, error: "invalid_payload", detail: "pid" };
  const named = checkNickname(name);
  if (!named.ok) return { ok: false, error: "bad_name", detail: named.reason };
  const bet = parseBetInput(picks, guess);
  if (!bet) return { ok: false, error: "invalid_payload", detail: "bet" };

  const key = betsKey(target);
  const bets = parseBets(await kv.get(key));
  if (bets[pid]) return { ok: false, error: "already_bet" };
  if (Object.keys(bets).length >= ORACLE_MAX_BETS) return { ok: false, error: "closed" };

  const counterKey = oracleWritesKey(now.toISOString().slice(0, 10));
  let used: number;
  try {
    used = Number.parseInt((await kv.get(counterKey)) ?? "0", 10);
    if (!Number.isFinite(used) || used < 0) used = 0;
  } catch {
    return { ok: false, error: "budget_unavailable" };
  }
  if (used + 2 > ORACLE_DAILY_WRITES) return { ok: false, error: "closed" };
  bets[pid] = [named.name, bet.picks[0], bet.picks[1], bet.picks[2], bet.guess, now.getTime()];
  try {
    // counter first, so a failing counter can never let unbounded writes through
    await kv.put(counterKey, String(used + 2), { expirationTtl: COUNTER_TTL_SECONDS });
    await kv.put(key, JSON.stringify(bets), { expirationTtl: BETS_TTL_SECONDS });
  } catch {
    return { ok: false, error: "budget_unavailable" };
  }
  return { ok: true, day: target, crowd: crowdOf(bets), mine: myBetOf(bets[pid]) as MyBet };
}
