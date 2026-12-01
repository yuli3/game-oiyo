/**
 * Fund Tycoon — an idle game about growing a one-person asset manager into the world's largest.
 *
 * Everything runs in the browser and is saved in localStorage; there is no server and no
 * ranking. Money is play money in "man-won" units (1 = ₩10,000) and nothing can be redeemed.
 *
 * - Desks earn fees every second. Each costs 15% more than the last, and owning 10, 25, 50,
 *   100, 150 and 200 of one doubles that desk's income.
 * - The market turns every 60 seconds between bull, sideways and bear, which scales all income.
 *   Hedge upgrades soften the bear.
 * - A news flash appears now and then; tapping it in time pays a lump of income.
 * - Twenty firm ranks (the game's stages) are reached by what this firm has earned in total.
 * - From rank 10 the firm can be relisted (prestige): it starts over with reputation that
 *   raises all income for good.
 * - Time away earns at a reduced rate up to a cap; upgrades raise both.
 */
import { mulberry32 } from "./long-short";

export const FT_SLUG = "fund-tycoon";
export const DESK_COUNT = 8;
export const RANK_COUNT = 20;
export const COST_GROWTH = 1.15;
export const MILESTONES = [10, 25, 50, 100, 150, 200];
export const MARKET_SECONDS = 60;
export const NEWS_WINDOW_MS = 12_000;
export const RANK_BONUS = 0.05; // per rank above the first
export const REP_BONUS = 0.02; // per reputation point
export const PRESTIGE_RANK = 10;
/** A gap longer than this between two updates counts as time away. */
export const AWAY_AFTER_MS = 10_000;

export type DeskSpec = { key: string; cost: number; income: number };
export const DESKS: DeskSpec[] = [
  { key: "intern", cost: 15, income: 0.1 },
  { key: "bond", cost: 100, income: 1 },
  { key: "equity", cost: 1_100, income: 8 },
  { key: "etf", cost: 12_000, income: 47 },
  { key: "quant", cost: 130_000, income: 260 },
  { key: "global", cost: 1_400_000, income: 1_400 },
  { key: "alt", cost: 20_000_000, income: 7_800 },
  { key: "ai", cost: 330_000_000, income: 44_000 },
];

/** Earnings (this firm, since founding or relisting) needed for each rank; rank 1 is free. */
export const RANK_THRESHOLDS: number[] = Array.from({ length: RANK_COUNT }, (_, i) => (i === 0 ? 0 : Math.round(100 * 3.2 ** (i - 1))));

export type RegimeId = "bull" | "side" | "bear";
export const REGIME_MULT: Record<RegimeId, number> = { bull: 1.5, side: 1, bear: 0.6 };

export type UpgradeKind = "click" | "hedge" | "away" | "news";
export type UpgradeSpec = { id: string; kind: UpgradeKind; tier: number; cost: number; value: number; hours?: number };
/**
 * click: share of income per second added to each tap.
 * hedge: the bear-market multiplier. away: the share of income paid while away, for up to `hours`. news: seconds of income a flash pays.
 */
export const UPGRADES: UpgradeSpec[] = [
  { id: "click1", kind: "click", tier: 1, cost: 500, value: 0.02 },
  { id: "click2", kind: "click", tier: 2, cost: 25_000, value: 0.04 },
  { id: "click3", kind: "click", tier: 3, cost: 1_500_000, value: 0.07 },
  { id: "click4", kind: "click", tier: 4, cost: 90_000_000, value: 0.1 },
  { id: "hedge1", kind: "hedge", tier: 1, cost: 5_000, value: 0.75 },
  { id: "hedge2", kind: "hedge", tier: 2, cost: 600_000, value: 0.9 },
  { id: "hedge3", kind: "hedge", tier: 3, cost: 80_000_000, value: 1 },
  { id: "away1", kind: "away", tier: 1, cost: 10_000, value: 0.5, hours: 8 },
  { id: "away2", kind: "away", tier: 2, cost: 2_000_000, value: 0.75, hours: 12 },
  { id: "away3", kind: "away", tier: 3, cost: 400_000_000, value: 1, hours: 16 },
  { id: "news1", kind: "news", tier: 1, cost: 50_000, value: 120 },
  { id: "news2", kind: "news", tier: 2, cost: 30_000_000, value: 240 },
];
const BASE = { click: 0.01, hedge: REGIME_MULT.bear, awayRate: 0.25, awayHours: 4, news: 60 };

export type FirmState = {
  v: 1;
  cash: number;
  /** Earned by this firm since it was founded or last relisted; sets the rank. */
  run: number;
  /** Earned across every relisting. */
  lifetime: number;
  desks: number[];
  ups: string[];
  rep: number;
  relists: number;
  clicks: number;
  seed: number;
  born: number;
  last: number;
  /** When the next news flash appears (ms). It can be claimed until newsAt + NEWS_WINDOW_MS. */
  newsAt: number;
  newsCount: number;
};

export function newFirm(now: number, seed: number): FirmState {
  return {
    v: 1, cash: 0, run: 0, lifetime: 0, desks: new Array(DESK_COUNT).fill(0), ups: [], rep: 0, relists: 0, clicks: 0,
    seed: seed >>> 0, born: now, last: now, newsAt: now + 40_000, newsCount: 0,
  };
}

// ---------- the market clock ----------

/** The regime of a 60-second block. Bull 35%, sideways 40%, bear 25%, never the same bear twice in a row. */
function blockRegime(seed: number, block: number): RegimeId {
  const roll = (b: number) => mulberry32((seed ^ Math.imul(b + 1, 0x9e3779b1)) >>> 0)();
  const pick = (x: number): RegimeId => (x < 0.35 ? "bull" : x < 0.75 ? "side" : "bear");
  const mine = pick(roll(block));
  return mine === "bear" && block > 0 && pick(roll(block - 1)) === "bear" ? "side" : mine;
}

export function regimeAt(state: FirmState, now: number): { id: RegimeId; endsAt: number } {
  const block = Math.max(0, Math.floor((now - state.born) / (MARKET_SECONDS * 1000)));
  return { id: blockRegime(state.seed, block), endsAt: state.born + (block + 1) * MARKET_SECONDS * 1000 };
}

// ---------- income ----------

function best(state: FirmState, kind: UpgradeKind): UpgradeSpec | null {
  let top: UpgradeSpec | null = null;
  for (const u of UPGRADES) if (u.kind === kind && state.ups.includes(u.id) && (!top || u.tier > top.tier)) top = u;
  return top;
}

export function rankOf(run: number): number {
  let rank = 1;
  for (let i = 1; i < RANK_COUNT; i++) if (run >= RANK_THRESHOLDS[i]) rank = i + 1;
  return rank;
}

export const milestoneMult = (owned: number): number => 2 ** MILESTONES.filter((m) => owned >= m).length;

export function deskIncome(state: FirmState, i: number): number {
  return DESKS[i].income * state.desks[i] * milestoneMult(state.desks[i]);
}

/** Income per second in a sideways market, with rank and reputation applied. */
export function baseIncome(state: FirmState): number {
  let total = 0;
  for (let i = 0; i < DESK_COUNT; i++) total += deskIncome(state, i);
  return total * (1 + RANK_BONUS * (rankOf(state.run) - 1)) * (1 + REP_BONUS * state.rep);
}

export function regimeMult(state: FirmState, regime: RegimeId): number {
  return regime === "bear" ? (best(state, "hedge")?.value ?? BASE.hedge) : REGIME_MULT[regime];
}

export function incomePerSec(state: FirmState, regime: RegimeId): number {
  return baseIncome(state) * regimeMult(state, regime);
}

export function clickValue(state: FirmState, regime: RegimeId): number {
  const share = best(state, "click")?.value ?? BASE.click;
  return (1 + share * baseIncome(state)) * regimeMult(state, regime) * (1 + REP_BONUS * state.rep);
}

export function awayTerms(state: FirmState): { rate: number; hours: number } {
  const u = best(state, "away");
  return u ? { rate: u.value, hours: u.hours ?? BASE.awayHours } : { rate: BASE.awayRate, hours: BASE.awayHours };
}

export const newsSeconds = (state: FirmState): number => best(state, "news")?.value ?? BASE.news;

function earn(state: FirmState, amount: number): void {
  state.cash += amount;
  state.run += amount;
  state.lifetime += amount;
}

// ---------- buying ----------

/** Cost of the next `n` desks of kind `i`. */
export function deskCost(i: number, owned: number, n = 1): number {
  const first = DESKS[i].cost * COST_GROWTH ** owned;
  return Math.ceil((first * (COST_GROWTH ** n - 1)) / (COST_GROWTH - 1));
}

/** How many of desk `i` the cash on hand buys right now. */
export function affordable(state: FirmState, i: number): number {
  const first = DESKS[i].cost * COST_GROWTH ** state.desks[i];
  if (state.cash < Math.ceil(first)) return 0;
  let n = Math.floor(Math.log((state.cash * (COST_GROWTH - 1)) / first + 1) / Math.log(COST_GROWTH));
  while (n > 0 && deskCost(i, state.desks[i], n) > state.cash) n--;
  return n;
}

/** A desk shows up in the shop once the one before it is owned (the first is always there). */
export const deskUnlocked = (state: FirmState, i: number): boolean => i === 0 || state.desks[i - 1] > 0 || state.desks[i] > 0;

export function buyDesk(state: FirmState, i: number, n = 1): boolean {
  if (!Number.isInteger(i) || i < 0 || i >= DESK_COUNT || !Number.isInteger(n) || n < 1 || !deskUnlocked(state, i)) return false;
  const cost = deskCost(i, state.desks[i], n);
  if (state.cash < cost) return false;
  state.cash -= cost;
  state.desks[i] += n;
  return true;
}

/** The next tier of each upgrade line the firm hasn't bought yet. */
export function nextUpgrades(state: FirmState): UpgradeSpec[] {
  const out: UpgradeSpec[] = [];
  for (const kind of ["click", "hedge", "away", "news"] as UpgradeKind[]) {
    const next = UPGRADES.filter((u) => u.kind === kind && !state.ups.includes(u.id)).sort((a, b) => a.tier - b.tier)[0];
    if (next) out.push(next);
  }
  return out;
}

export function buyUpgrade(state: FirmState, id: string): boolean {
  const next = nextUpgrades(state).find((u) => u.id === id);
  if (!next || state.cash < next.cost) return false;
  state.cash -= next.cost;
  state.ups.push(id);
  return true;
}

// ---------- time ----------

export function click(state: FirmState, now: number): number {
  const gain = clickValue(state, regimeAt(state, now).id);
  earn(state, gain);
  state.clicks++;
  return gain;
}

function scheduleNews(state: FirmState, from: number): void {
  const rand = mulberry32((state.seed ^ Math.imul(state.newsCount + 7, 0x85ebca6b)) >>> 0);
  state.newsAt = from + 45_000 + Math.floor(rand() * 45_000);
}

export const newsActive = (state: FirmState, now: number): boolean => now >= state.newsAt && now < state.newsAt + NEWS_WINDOW_MS;

/** Claims the news flash on screen. Returns what it paid, or 0 if there was none. */
export function claimNews(state: FirmState, now: number): number {
  if (!newsActive(state, now)) return 0;
  const gain = Math.max(10, newsSeconds(state) * baseIncome(state));
  earn(state, gain);
  state.newsCount++;
  scheduleNews(state, now);
  return gain;
}

export type Advance = { earned: number; away: null | { seconds: number; earned: number; capped: boolean } };

/**
 * Moves the firm to `now`: income accrues block by block through the market clock. A long gap
 * is time away, paid at the away rate up to the away cap.
 */
export function advance(state: FirmState, now: number): Advance {
  if (!(now > state.last)) {
    state.last = Math.max(state.last, now);
    return { earned: 0, away: null };
  }
  const gap = now - state.last;
  const isAway = gap > AWAY_AFTER_MS;
  const terms = awayTerms(state);
  const capMs = terms.hours * 3600_000;
  const paidMs = isAway ? Math.min(gap, capMs) : gap;
  // away time is paid from the moment the player left
  let t = state.last;
  const end = state.last + paidMs;
  let earned = 0;
  const base = baseIncome(state);
  while (t < end) {
    const regime = regimeAt(state, t);
    const until = Math.min(end, regime.endsAt);
    earned += (base * regimeMult(state, regime.id) * (until - t)) / 1000;
    t = until;
  }
  if (isAway) earned *= terms.rate;
  earn(state, earned);
  state.last = now;
  // a flash nobody tapped is replaced by the next one
  if (now >= state.newsAt + NEWS_WINDOW_MS) {
    state.newsCount++;
    scheduleNews(state, now);
  }
  return { earned, away: isAway ? { seconds: Math.floor(gap / 1000), earned, capped: gap > capMs } : null };
}

// ---------- relisting (prestige) ----------

export function repGain(state: FirmState): number {
  if (rankOf(state.run) < PRESTIGE_RANK) return 0;
  return Math.floor(Math.cbrt(state.run / 1e4));
}

export function relist(state: FirmState, now: number): number {
  const gain = repGain(state);
  if (gain <= 0) return 0;
  state.rep += gain;
  state.relists++;
  state.cash = 0;
  state.run = 0;
  state.desks = new Array(DESK_COUNT).fill(0);
  state.ups = [];
  state.born = now;
  state.last = now;
  state.newsAt = now + 40_000;
  return gain;
}

// ---------- saving ----------

const finite = (n: unknown, max = 1e30): n is number => typeof n === "number" && Number.isFinite(n) && n >= 0 && n <= max;

export function parseFirm(raw: string | null, now: number): FirmState | null {
  if (!raw) return null;
  try {
    const s = JSON.parse(raw) as Partial<FirmState>;
    if (!s || s.v !== 1) return null;
    if (!finite(s.cash) || !finite(s.run) || !finite(s.lifetime) || !finite(s.rep, 1e9) || !finite(s.relists, 1e6) || !finite(s.clicks, 1e12)) return null;
    if (!Array.isArray(s.desks) || s.desks.length !== DESK_COUNT || !s.desks.every((d) => Number.isInteger(d) && d >= 0 && d <= 5000)) return null;
    if (!Array.isArray(s.ups) || !s.ups.every((id) => UPGRADES.some((u) => u.id === id))) return null;
    if (!finite(s.seed, 0xffffffff) || !finite(s.born, 1e14) || !finite(s.last, 1e14) || !finite(s.newsAt, 1e14) || !finite(s.newsCount, 1e9)) return null;
    // a clock set back must not freeze the firm
    const last = Math.min(s.last, now);
    return {
      v: 1, cash: s.cash, run: s.run, lifetime: Math.max(s.lifetime, s.run), desks: s.desks.slice(), ups: Array.from(new Set(s.ups)),
      rep: Math.floor(s.rep), relists: Math.floor(s.relists), clicks: Math.floor(s.clicks), seed: Math.floor(s.seed),
      born: Math.min(s.born, last), last, newsAt: s.newsAt, newsCount: Math.floor(s.newsCount),
    };
  } catch {
    return null;
  }
}
