/**
 * ETF Forge — build a virtual ETF from twelve fictional assets and list it on a weekly league.
 *
 * ## The market
 * Every asset's daily return is a mix of four shared factors (market, interest rates, growth
 * appetite, flight to safety) plus its own noise. A regime tilts the factors: a rate-hike week
 * lifts the bank and sinks the REIT and the bond, a risk-off week lifts gold, and so on. Prices
 * are a simulation and every name is invented.
 *
 * ## Missions (offline)
 * Ten fixed 30-day markets, each with a briefing that names the regime. One portfolio, no
 * rebalancing; the goal is a return floor, sometimes with a drawdown cap.
 *
 * ## The league (server)
 * Each Korean calendar day has one day of returns, seeded from the server-only secret that
 * Market Oracle already keeps in KV, so nothing in the browser can compute tomorrow. A listing
 * or a rebalance sent today takes effect from tomorrow, one change per day. A week's regime is
 * announced up front (it is the same for everyone); the daily noise is what nobody knows.
 * Returns compound over the days an ETF was live in the week (Monday to Sunday, KST) and a
 * rebalance costs 0.1% of what it trades. An ETF left alone carries into the next week once.
 *
 * ## KV cost
 * One listing or rebalance is one write into the week's book (plus the counter). Standings are
 * never stored: they are recomputed from the book and the revealed days on every read. The
 * book has its own ceiling, ETF_DAILY_WRITES, because SHARE_KV is shared (see vote-tally.ts).
 *
 * Play points only: no money, no prizes, not investment advice.
 */
import { hashString, isDayKey, kstDay, mulberry32 } from "./long-short";
import { PID_PATTERN, checkNickname, playerTag } from "./long-short-board";
import { addDays, loadSecret, type OracleKv } from "./market-oracle";

export const ETF_SLUG = "etf-forge";
export const ETF_ASSET_IDS = ["chip", "ev", "bio", "bank", "game", "ship", "def", "food", "reit", "bond", "gold", "coin"] as const;
export type EtfAssetId = (typeof ETF_ASSET_IDS)[number];
export const ASSET_COUNT = ETF_ASSET_IDS.length;

export const WEIGHT_STEP = 5;
export const WEIGHT_MAX = 40;
export const HOLDINGS_MIN = 3;
export const HOLDINGS_MAX = 8;
export const TRADE_COST_BP = 10; // 0.1% of the value a rebalance trades
export const MISSION_DAYS = 30;
export const MISSION_COUNT = 10;
export const HISTORY_DAYS = 30;

export const ETF_DAILY_WRITES = 120;
export const ETF_MAX_LISTINGS = 400; // per week; keeps the KV value small
export const ETF_BOARD_SIZE = 50;
const BOOK_TTL_SECONDS = 35 * 24 * 60 * 60;
const COUNTER_TTL_SECONDS = 2 * 24 * 60 * 60;

/** How one asset reacts: market beta, then rate, growth and safety factors, then its own daily noise (%). */
export type AssetSens = { ticker: string; beta: number; q: number; g: number; s: number; idio: number };

export const ETF_SPECS: Record<EtfAssetId, AssetSens> = {
  chip: { ticker: "HBSM", beta: 1.3, q: -0.2, g: 0.8, s: -0.2, idio: 1.6 },
  ev: { ticker: "NEOM", beta: 1.5, q: -0.4, g: 1.0, s: -0.3, idio: 2.4 },
  bio: { ticker: "SBIO", beta: 0.8, q: -0.3, g: 0.6, s: 0, idio: 3.0 },
  bank: { ticker: "DDBK", beta: 0.8, q: 1.0, g: -0.2, s: 0, idio: 1.0 },
  game: { ticker: "PXGM", beta: 1.1, q: -0.2, g: 0.7, s: -0.1, idio: 2.4 },
  ship: { ticker: "HBDS", beta: 1.0, q: 0.2, g: 0, s: 0, idio: 2.0 },
  def: { ticker: "BPDF", beta: 0.4, q: 0, g: 0, s: 0.7, idio: 1.6 },
  food: { ticker: "MNFD", beta: 0.4, q: 0, g: -0.1, s: 0.4, idio: 0.8 },
  reit: { ticker: "MRRT", beta: 0.6, q: -0.9, g: 0, s: 0.2, idio: 0.9 },
  bond: { ticker: "vKTB", beta: -0.1, q: -0.5, g: 0, s: 0.3, idio: 0.2 },
  gold: { ticker: "vGLD", beta: -0.15, q: -0.3, g: 0, s: 1.0, idio: 0.7 },
  coin: { ticker: "vBTC", beta: 1.4, q: -0.3, g: 0.8, s: -0.6, idio: 4.0 },
};

export type RegimeId = "bull" | "bear" | "rate_up" | "rate_down" | "growth" | "risk_off" | "sideways" | "coin_mania";
export const REGIME_IDS: RegimeId[] = ["bull", "bear", "rate_up", "rate_down", "growth", "risk_off", "sideways", "coin_mania"];

/** Factor means per day: market drift in %, the other three in standard deviations. */
type Regime = { m: number; q: number; g: number; s: number; vol: number; tilt?: Partial<Record<EtfAssetId, number>> };

export const REGIMES: Record<RegimeId, Regime> = {
  bull: { m: 0.28, q: 0, g: 0.25, s: -0.2, vol: 0.9 },
  bear: { m: -0.3, q: 0, g: -0.2, s: 0.35, vol: 1.3 },
  rate_up: { m: -0.05, q: 0.7, g: -0.2, s: 0, vol: 1 },
  rate_down: { m: 0.1, q: -0.7, g: 0.15, s: 0, vol: 1 },
  growth: { m: 0.08, q: 0, g: 0.75, s: -0.1, vol: 1 },
  risk_off: { m: -0.15, q: 0, g: -0.3, s: 0.8, vol: 1.15 },
  sideways: { m: 0, q: 0, g: 0, s: 0, vol: 0.75 },
  coin_mania: { m: 0.05, q: 0, g: 0.2, s: -0.2, vol: 1.1, tilt: { coin: 1.1 } },
};

const MARKET_SD = 0.9; // % per day
const FACTOR_UNIT = 0.5; // % per standard deviation of a style factor
const HOT_MULT = 2.5; // an asset with a scheduled announcement moves this much more on its own
const RETURN_LIMIT_BP = 2500;

/** Irwin–Hall normal: four uniforms, unit variance. */
function gauss(rand: () => number): number {
  return (rand() + rand() + rand() + rand() - 2) * Math.sqrt(3);
}

/** One day of returns for the twelve assets, in basis points. `hot` are asset indexes with an announcement. */
export function dayReturns(seed: number, regime: RegimeId, hot: number[] = []): number[] {
  const rand = mulberry32(seed >>> 0);
  const r = REGIMES[regime];
  const m = r.m + MARKET_SD * r.vol * gauss(rand);
  const q = r.q + gauss(rand);
  const g = r.g + gauss(rand);
  const s = r.s + gauss(rand);
  return ETF_ASSET_IDS.map((id, i) => {
    const a = ETF_SPECS[id];
    const noise = a.idio * r.vol * (hot.includes(i) ? HOT_MULT : 1) * gauss(rand);
    const pct = a.beta * m + FACTOR_UNIT * (a.q * q + a.g * g + a.s * s) + noise + (r.tilt?.[id] ?? 0);
    return Math.max(-RETURN_LIMIT_BP, Math.min(RETURN_LIMIT_BP, Math.round(pct * 100)));
  });
}

// ---------- portfolios ----------

export type Weights = number[]; // twelve whole percents

export function parseWeights(input: unknown): Weights | null {
  if (!Array.isArray(input) || input.length !== ASSET_COUNT) return null;
  let sum = 0;
  let held = 0;
  for (const w of input) {
    if (!Number.isInteger(w) || w < 0 || w > WEIGHT_MAX || w % WEIGHT_STEP !== 0) return null;
    sum += w;
    if (w > 0) held++;
  }
  if (sum !== 100 || held < HOLDINGS_MIN || held > HOLDINGS_MAX) return null;
  return input.slice() as Weights;
}

export type WeightIssue = null | "sum" | "few" | "many";
/** Why a draft can't be listed yet (the +/- buttons already keep each weight within range). */
export function weightIssue(weights: Weights): WeightIssue {
  const held = weights.filter((w) => w > 0).length;
  if (weights.reduce((a, b) => a + b, 0) !== 100) return "sum";
  if (held < HOLDINGS_MIN) return "few";
  if (held > HOLDINGS_MAX) return "many";
  return null;
}

/** The portfolio's return for one day, in basis points. */
export function blend(weights: Weights, returns: number[]): number {
  let total = 0;
  for (let i = 0; i < ASSET_COUNT; i++) total += weights[i] * returns[i];
  return total / 100;
}

/** Share of the portfolio a change of weights trades, 0..1. */
export function turnover(from: Weights, to: Weights): number {
  let moved = 0;
  for (let i = 0; i < ASSET_COUNT; i++) moved += Math.abs(from[i] - to[i]);
  return moved / 200;
}

export const topHoldings = (weights: Weights, n = 3): number[] =>
  weights.map((w, i) => [w, i]).filter(([w]) => w > 0).sort((a, b) => b[0] - a[0] || a[1] - b[1]).slice(0, n).map(([, i]) => i);

export type Backtest = { curve: number[]; bp: number; volBp: number; mddBp: number };

/** Holds one set of weights through a run of days. The curve starts at 1. */
export function backtest(weights: Weights, series: number[][]): Backtest {
  const curve = [1];
  let peak = 1;
  let mdd = 0;
  let sum = 0;
  let sq = 0;
  for (const day of series) {
    const r = blend(weights, day);
    const next = curve[curve.length - 1] * (1 + r / 10000);
    curve.push(next);
    peak = Math.max(peak, next);
    mdd = Math.max(mdd, 1 - next / peak);
    sum += r;
    sq += r * r;
  }
  const n = Math.max(1, series.length);
  const mean = sum / n;
  return {
    curve,
    bp: Math.round((curve[curve.length - 1] - 1) * 10000),
    volBp: Math.round(Math.sqrt(Math.max(0, sq / n - mean * mean))),
    mddBp: Math.round(mdd * 10000),
  };
}

export const EQUAL_INDEX: Weights = [10, 10, 5, 10, 5, 10, 10, 10, 10, 10, 5, 5];

// ---------- missions ----------

export type Mission = {
  stage: number;
  key: string;
  seed: number;
  phases: Array<{ regime: RegimeId; days: number }>;
  /** Return (bp) needed for one, two and three stars; the first is the goal. */
  stars: [number, number, number];
  /** Largest drawdown allowed, in bp (optional). */
  mddCapBp?: number;
};

// Seeds and thresholds were picked by measuring each market: the equal-weight index misses the
// goal, a portfolio that follows the briefing earns two stars, and three stars need a sharper mix.
export const ETF_MISSIONS: Mission[] = [
  { stage: 1, key: "bull", seed: 1101, phases: [{ regime: "bull", days: 30 }], stars: [700, 1000, 1300] },
  { stage: 2, key: "sideways", seed: 2003, phases: [{ regime: "sideways", days: 30 }], stars: [0, 80, 160], mddCapBp: 300 },
  { stage: 3, key: "rate_up", seed: 1303, phases: [{ regime: "rate_up", days: 30 }], stars: [300, 550, 700] },
  { stage: 4, key: "rate_down", seed: 4027, phases: [{ regime: "rate_down", days: 30 }], stars: [600, 900, 1200] },
  { stage: 5, key: "growth", seed: 1505, phases: [{ regime: "growth", days: 30 }], stars: [1000, 1500, 1900] },
  { stage: 6, key: "risk_off", seed: 1606, phases: [{ regime: "risk_off", days: 30 }], stars: [100, 350, 550] },
  { stage: 7, key: "bear", seed: 7021, phases: [{ regime: "bear", days: 30 }], stars: [100, 350, 550], mddCapBp: 400 },
  { stage: 8, key: "coin_mania", seed: 1808, phases: [{ regime: "coin_mania", days: 30 }], stars: [1800, 2500, 3200], mddCapBp: 500 },
  { stage: 9, key: "crash_rebound", seed: 9005, phases: [{ regime: "bear", days: 12 }, { regime: "bull", days: 18 }], stars: [150, 400, 700], mddCapBp: 500 },
  { stage: 10, key: "rotation", seed: 10045, phases: [{ regime: "growth", days: 10 }, { regime: "rate_up", days: 10 }, { regime: "risk_off", days: 10 }], stars: [300, 450, 600], mddCapBp: 500 },
];

export function missionSeries(mission: Mission): number[][] {
  const out: number[][] = [];
  let day = 0;
  for (const phase of mission.phases) {
    for (let i = 0; i < phase.days; i++) out.push(dayReturns(hashString(`oiyo-etf-mission:${mission.seed}:${day++}`), phase.regime));
  }
  return out;
}

export type MissionResult = Backtest & { indexBp: number; pass: boolean; stars: number };

export function missionResult(mission: Mission, weights: Weights): MissionResult {
  const series = missionSeries(mission);
  const run = backtest(weights, series);
  const withinCap = mission.mddCapBp === undefined || run.mddBp <= mission.mddCapBp;
  const pass = withinCap && run.bp >= mission.stars[0];
  const stars = pass ? mission.stars.filter((need) => run.bp >= need).length : 0;
  return { ...run, indexBp: backtest(EQUAL_INDEX, series).bp, pass, stars };
}

// ---------- the league ----------

export const bookKey = (week: string) => `etf:book:v1:${week}`;
export const etfWritesKey = (utcDay: string) => `etf:writes:v1:${utcDay}`;

/** The Monday (KST calendar) of the week a day key falls in. */
export function weekOf(day: string): string {
  const dow = new Date(`${day}T00:00:00Z`).getUTCDay();
  return addDays(day, -((dow + 6) % 7));
}

export function weekRegime(secret: string, week: string): RegimeId {
  return REGIME_IDS[hashString(`oiyo-etf-regime:${secret}:${week}`) % REGIME_IDS.length];
}

/** Assets with a scheduled announcement that day (0 to 2): they swing harder, direction unknown. */
export function hotAssets(secret: string, day: string): number[] {
  const rand = mulberry32(hashString(`oiyo-etf-hot:${secret}:${day}`));
  const count = rand() < 0.3 ? 0 : rand() < 0.65 ? 1 : 2;
  const picked: number[] = [];
  // bond and gold have no earnings
  const pool = ETF_ASSET_IDS.map((id, i) => (id === "bond" || id === "gold" ? -1 : i)).filter((i) => i >= 0);
  while (picked.length < count) {
    const i = pool[Math.floor(rand() * pool.length)];
    if (!picked.includes(i)) picked.push(i);
  }
  return picked.sort((a, b) => a - b);
}

export function leagueDay(secret: string, day: string): number[] {
  return dayReturns(hashString(`oiyo-etf-day:${secret}:${day}`), weekRegime(secret, weekOf(day)), hotAssets(secret, day));
}

/** One ETF in a week's book: nickname, ETF name, and its weight changes as [effective day, ...weights]. */
export type Listing = { name: string; etf: string; rows: Array<{ day: string; weights: Weights }> };
export type Book = Record<string, Listing>;

export function parseBook(raw: string | null): Book {
  if (!raw) return {};
  try {
    const data = JSON.parse(raw) as unknown;
    if (!data || typeof data !== "object" || Array.isArray(data)) return {};
    const out: Book = {};
    for (const [pid, value] of Object.entries(data as Record<string, unknown>)) {
      if (!PID_PATTERN.test(pid) || !Array.isArray(value) || value.length !== 3) continue;
      const [name, etf, rows] = value as [unknown, unknown, unknown];
      if (typeof name !== "string" || typeof etf !== "string" || !Array.isArray(rows)) continue;
      const parsed: Listing["rows"] = [];
      for (const row of rows) {
        if (!Array.isArray(row) || typeof row[0] !== "string" || !isDayKey(row[0])) continue;
        const weights = parseWeights(row.slice(1));
        if (weights) parsed.push({ day: row[0], weights });
      }
      if (parsed.length) out[pid] = { name, etf, rows: parsed.sort((a, b) => (a.day < b.day ? -1 : 1)) };
    }
    return out;
  } catch {
    return {};
  }
}

export function packBook(book: Book): string {
  const out: Record<string, unknown> = {};
  for (const [pid, l] of Object.entries(book)) out[pid] = [l.name, l.etf, l.rows.map((r) => [r.day, ...r.weights])];
  return JSON.stringify(out);
}

export type Standing = { bp: number; live: number; weights: Weights | null };

/**
 * An ETF's week: `carry` are the weights it held when the week began (from last week's book),
 * `days` the revealed days of the week in order.
 */
export function standing(rows: Listing["rows"], carry: Weights | null, days: Array<{ day: string; r: number[] }>): Standing {
  let held = carry;
  let value = 1;
  let live = 0;
  for (const { day, r } of days) {
    const change = rows.find((row) => row.day === day);
    let cost = 0;
    if (change) {
      if (held) cost = TRADE_COST_BP * turnover(held, change.weights);
      held = change.weights;
    }
    if (!held) continue;
    value *= 1 + (blend(held, r) - cost) / 10000;
    live++;
  }
  return { bp: Math.round((value - 1) * 10000), live, weights: held };
}

export type ForgeEntry = { name: string; tag: string; etf: string; bp: number; live: number; top: number[] };

export type ForgeState = {
  ok: true;
  today: string;
  week: string;
  regime: RegimeId;
  /** The last revealed days, oldest first; today is the newest. */
  history: Array<{ day: string; r: number[] }>;
  next: { day: string; regime: RegimeId; hot: number[]; mine: Weights | null; open: boolean };
  board: ForgeEntry[];
  listed: number;
  mine: (ForgeEntry & { rank: number; weights: Weights | null }) | null;
};

/** This week's book with last week's ETFs carried in: pid -> listing and the weights it starts the week with. */
function mergeBooks(current: Book, previous: Book): Record<string, { listing: Listing; carry: Weights | null }> {
  const out: Record<string, { listing: Listing; carry: Weights | null }> = {};
  for (const [pid, l] of Object.entries(previous)) out[pid] = { listing: { name: l.name, etf: l.etf, rows: [] }, carry: l.rows[l.rows.length - 1].weights };
  for (const [pid, l] of Object.entries(current)) out[pid] = { listing: l, carry: out[pid]?.carry ?? null };
  return out;
}

export async function readForge(kv: OracleKv | undefined, pid: string | null, now: Date = new Date()): Promise<ForgeState | { ok: false; error: "kv_unbound" }> {
  if (!kv) return { ok: false, error: "kv_unbound" };
  const me = pid && PID_PATTERN.test(pid) ? pid : null;
  const secret = await loadSecret(kv);
  const today = kstDay(now);
  const tomorrow = addDays(today, 1);
  const week = weekOf(today);
  const nextWeek = weekOf(tomorrow);

  const [current, previous, upcoming] = await Promise.all([
    kv.get(bookKey(week)).then(parseBook),
    kv.get(bookKey(addDays(week, -7))).then(parseBook),
    nextWeek === week ? Promise.resolve(null) : kv.get(bookKey(nextWeek)).then(parseBook),
  ]);

  const history: ForgeState["history"] = [];
  for (let i = HISTORY_DAYS - 1; i >= 0; i--) {
    const day = addDays(today, -i);
    history.push({ day, r: leagueDay(secret, day) });
  }
  const weekDays = history.filter((h) => h.day >= week);

  const merged = mergeBooks(current, previous);
  const ranked = Object.entries(merged)
    .map(([p, { listing, carry }]) => ({ pid: p, listing, ...standing(listing.rows, carry, weekDays) }))
    .filter((e) => e.live > 0)
    .sort((a, b) => b.bp - a.bp || b.live - a.live || (a.pid < b.pid ? -1 : 1));
  const toEntry = (e: (typeof ranked)[number]): ForgeEntry => ({
    name: e.listing.name, tag: playerTag(e.pid), etf: e.listing.etf, bp: e.bp, live: e.live, top: e.weights ? topHoldings(e.weights) : [],
  });
  const myIdx = me ? ranked.findIndex((e) => e.pid === me) : -1;

  // what the player has queued for tomorrow, else what they hold now
  const nextBook = upcoming ?? current;
  const queued = me ? nextBook[me]?.rows.find((r) => r.day === tomorrow)?.weights ?? null : null;
  const holding = me ? (myIdx >= 0 ? ranked[myIdx].weights : null) ?? merged[me]?.listing.rows.at(-1)?.weights ?? merged[me]?.carry ?? null : null;

  let writesLeft = true;
  try {
    const used = Number.parseInt((await kv.get(etfWritesKey(now.toISOString().slice(0, 10)))) ?? "0", 10);
    writesLeft = !(Number.isFinite(used) && used + 2 > ETF_DAILY_WRITES);
  } catch {
    writesLeft = false;
  }

  const mineListing = me ? nextBook[me] ?? merged[me]?.listing : undefined;
  return {
    ok: true,
    today,
    week,
    regime: weekRegime(secret, week),
    history,
    next: {
      day: tomorrow,
      regime: weekRegime(secret, nextWeek),
      hot: hotAssets(secret, tomorrow),
      mine: queued,
      open: writesLeft && (Boolean(me && nextBook[me]) || Object.keys(nextBook).length < ETF_MAX_LISTINGS),
    },
    board: ranked.slice(0, ETF_BOARD_SIZE).map(toEntry),
    listed: ranked.length,
    mine: myIdx >= 0
      ? { ...toEntry(ranked[myIdx]), rank: myIdx + 1, weights: holding }
      : me && mineListing && holding
        ? { name: mineListing.name, tag: playerTag(me), etf: mineListing.etf, bp: 0, live: 0, top: topHoldings(holding), rank: 0, weights: holding }
        : null,
  };
}

export type ListError = "kv_unbound" | "invalid_payload" | "bad_name" | "bad_etf" | "bad_day" | "bad_weights" | "already_set" | "closed" | "budget_unavailable";
export type ListResult = { ok: true; day: string; weights: Weights } | { ok: false; error: ListError; detail?: string };

/** Lists an ETF or rebalances it. Takes effect tomorrow (KST); one change per player per day. */
export async function listEtf(kv: OracleKv | undefined, input: unknown, now: Date = new Date()): Promise<ListResult> {
  if (!kv) return { ok: false, error: "kv_unbound" };
  if (!input || typeof input !== "object") return { ok: false, error: "invalid_payload" };
  const { day, pid, name, etf, weights } = input as Record<string, unknown>;
  const target = addDays(kstDay(now), 1);
  if (typeof day !== "string" || !isDayKey(day) || day !== target) return { ok: false, error: "bad_day" };
  if (typeof pid !== "string" || !PID_PATTERN.test(pid)) return { ok: false, error: "invalid_payload", detail: "pid" };
  const named = checkNickname(name);
  if (!named.ok) return { ok: false, error: "bad_name", detail: named.reason };
  const fund = checkNickname(etf);
  if (!fund.ok) return { ok: false, error: "bad_etf", detail: fund.reason };
  const parsed = parseWeights(weights);
  if (!parsed) return { ok: false, error: "bad_weights" };

  const key = bookKey(weekOf(target));
  const book = parseBook(await kv.get(key));
  const mine = book[pid];
  if (mine?.rows.some((r) => r.day === target)) return { ok: false, error: "already_set" };
  if (!mine && Object.keys(book).length >= ETF_MAX_LISTINGS) return { ok: false, error: "closed" };

  const counterKey = etfWritesKey(now.toISOString().slice(0, 10));
  let used: number;
  try {
    used = Number.parseInt((await kv.get(counterKey)) ?? "0", 10);
    if (!Number.isFinite(used) || used < 0) used = 0;
  } catch {
    return { ok: false, error: "budget_unavailable" };
  }
  if (used + 2 > ETF_DAILY_WRITES) return { ok: false, error: "closed" };
  book[pid] = { name: named.name, etf: fund.name, rows: [...(mine?.rows ?? []), { day: target, weights: parsed }] };
  try {
    // counter first, so a failing counter can never let unbounded writes through
    await kv.put(counterKey, String(used + 2), { expirationTtl: COUNTER_TTL_SECONDS });
    await kv.put(key, packBook(book), { expirationTtl: BOOK_TTL_SECONDS });
  } catch {
    return { ok: false, error: "budget_unavailable" };
  }
  return { ok: true, day: target, weights: parsed };
}
