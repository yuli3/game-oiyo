/**
 * Long Short Arena — a play-money trading game.
 *
 * Everything here is pure and deterministic: the same market seed and the same action
 * log always give the same final equity. The leaderboard endpoint
 * (functions/api/market-board.ts) relies on that: it never trusts a submitted score,
 * it replays the submitted actions against the day's market and ranks what it gets.
 *
 * Prices are a simulation, not market data. Tickers are fictional on purpose so a
 * chart here can never be read as the price of a real stock or coin.
 */

import { mixSeed } from "./stage-variety";

export const LS_SLUG = "long-short-arena";
export const HISTORY = 24; // candles shown before trading opens
export const TICKS = 60; // candles the player trades through
export const SUB = 4; // price steps inside one candle (for highs and lows)
export const START_CASH = 10_000_000; // play money, in won
export const FEE = 0.0005; // 0.05% of notional on every open and close
export const OPTION_SPREAD = 0.04; // buy 4% over mid, sell 4% under
export const MAINTENANCE = 0.1; // a position is liquidated when it has lost 90% of its margin
export const MIN_ORDER = 10_000;
export const MAX_ACTIONS = 300;
export const MAX_OPTIONS = 6;
export const FRACTIONS = [0.25, 0.5, 1] as const; // share of free cash an order uses
export const STAGE_COUNT = 10;

export type AssetId = "chip" | "ev" | "coin";
export const ASSET_IDS: AssetId[] = ["chip", "ev", "coin"];

export type AssetSpec = {
  id: AssetId;
  ticker: string;
  base: number; // starting price (won)
  vol: number; // per-candle volatility
  beta: number; // weight on the shared market factor
  levels: number[]; // leverage choices
  strikeStep: number;
  tailRate: number; // chance per step of a fat-tail move
};

export const ASSETS: Record<AssetId, AssetSpec> = {
  chip: { id: "chip", ticker: "HBSM", base: 72_000, vol: 0.014, beta: 0.6, levels: [1, 2, 5], strikeStep: 1_000, tailRate: 0.01 },
  ev: { id: "ev", ticker: "NEOM", base: 31_500, vol: 0.022, beta: 0.5, levels: [1, 2, 5], strikeStep: 500, tailRate: 0.02 },
  coin: { id: "coin", ticker: "vBTC", base: 128_000_000, vol: 0.03, beta: 0.3, levels: [1, 3, 10], strikeStep: 1_000_000, tailRate: 0.035 },
};

export type EventKind =
  | "earnings_soon" | "earnings_beat" | "earnings_miss"
  | "rate_soon" | "rate_cut" | "rate_hike"
  | "supply_deal" | "recall" | "regulation" | "etf_flow" | "hack" | "squeeze" | "rumor";

export type MarketEvent = { t: number; asset: AssetId | "all"; kind: EventKind; jump: number };

export type Regime = { drift: number; volMult: number };

export type Scenario = {
  seed: number;
  regimes: Record<AssetId, Regime>;
  /** Regime changes at a candle, e.g. a down-trend that turns. */
  shifts?: Array<{ t: number; asset: AssetId; drift: number; volMult?: number }>;
  events: MarketEvent[];
  /** Chart patterns the price is pulled along (random markets). Absent on the ten stages. */
  patterns?: PatternRun[];
};

/** v is traded volume, in arbitrary units: only its height against its neighbours matters. */
export type Candle = { o: number; h: number; l: number; c: number; v: number };

// ---------- chart patterns ----------

/**
 * The shapes traders look for on real charts. Each is a path of [u, level] points
 * (u = 0..1 through the pattern, level in units of the pattern's size), with a volume
 * profile and a noise multiplier. buildMarket pulls the price toward the path while
 * the usual random walk keeps it noisy, so no two runs of a shape look alike.
 */
export type PatternKind =
  | "uptrend" | "downtrend" | "range" | "breakout" | "breakdown"
  | "double_bottom" | "double_top" | "head_shoulders" | "inv_head_shoulders"
  | "v_rebound" | "spike_top" | "cup_handle" | "pump_dump" | "dead_cat"
  | "gap_fill" | "gap_down_fill" | "triangle_up" | "triangle_down" | "bull_flag" | "bear_flag" | "capitulation";

export type PatternRun = { asset: AssetId; kind: PatternKind; from: number; len: number; amp: number };

type Shape = { path: Array<[number, number]>; volume?: Array<[number, number]>; noise?: Array<[number, number]>; gapAt?: number };

const flip = (sh: Shape): Shape => ({ ...sh, path: sh.path.map(([u, y]) => [u, -y] as [number, number]) });

const UPTREND: Shape = { path: [[0, 0], [0.22, 0.35], [0.32, 0.27], [0.55, 0.65], [0.66, 0.57], [0.88, 0.95], [1, 1]], noise: [[0, 0.8], [1, 0.8]] };
const RANGE: Shape = { path: [[0, 0], [0.12, 0.5], [0.27, -0.45], [0.42, 0.5], [0.57, -0.45], [0.72, 0.5], [0.87, -0.45], [1, 0]], volume: [[0, 0.8], [1, 0.7]], noise: [[0, 0.6], [1, 0.6]] };
const BREAKOUT: Shape = {
  path: [[0, 0], [0.12, 0.3], [0.25, -0.2], [0.38, 0.3], [0.5, -0.18], [0.62, 0.3], [0.68, 0.22], [0.78, 0.95], [1, 1.15]],
  volume: [[0, 0.8], [0.62, 0.6], [0.72, 2.6], [0.85, 1.6], [1, 1]], noise: [[0, 0.6], [0.66, 0.6], [0.72, 1.2], [1, 1]],
};
const DOUBLE_BOTTOM: Shape = { path: [[0, 0], [0.2, -0.8], [0.38, -0.3], [0.58, -0.8], [0.8, -0.15], [1, 0.4]], volume: [[0, 1.2], [0.2, 1.6], [0.58, 1], [0.85, 1.8], [1, 1.2]] };
const HEAD_SHOULDERS: Shape = {
  path: [[0, 0], [0.14, 0.5], [0.27, 0.12], [0.44, 1], [0.6, 0.12], [0.74, 0.48], [0.87, 0.08], [1, -0.55]],
  volume: [[0, 1.2], [0.44, 1.1], [0.74, 0.7], [0.92, 1.8], [1, 1.4]],
};
const V_REBOUND: Shape = { path: [[0, 0], [0.42, -1], [0.48, -1.05], [1, -0.05]], volume: [[0, 1], [0.45, 2.2], [1, 1.2]] };
const CUP_HANDLE: Shape = {
  path: [[0, 0], [0.15, -0.45], [0.33, -0.75], [0.52, -0.45], [0.68, 0], [0.77, -0.2], [0.87, -0.12], [1, 0.45]],
  volume: [[0, 1], [0.33, 0.6], [0.68, 1.1], [0.8, 0.6], [0.92, 2], [1, 1.4]],
};
const PUMP_DUMP: Shape = {
  path: [[0, 0], [0.28, 0.08], [0.42, 0.75], [0.52, 1.25], [0.6, 0.45], [0.75, 0.05], [1, -0.15]],
  volume: [[0, 0.7], [0.3, 0.9], [0.45, 3], [0.55, 3.2], [0.65, 2.2], [1, 0.9]], noise: [[0, 0.7], [0.42, 1.4], [0.65, 1.3], [1, 0.9]],
};
const DEAD_CAT: Shape = { path: [[0, 0], [0.28, -1], [0.44, -0.6], [0.58, -0.66], [1, -1.3]], volume: [[0, 1.4], [0.28, 2.4], [0.44, 0.9], [1, 1.3]] };
const GAP_FILL: Shape = { path: [[0, 0], [0.08, 0.02], [0.1, 0.75], [0.3, 0.85], [0.7, 0.15], [1, 0]], volume: [[0, 0.8], [0.1, 3], [0.3, 1.2], [1, 0.9]], gapAt: 0.1 };
const TRIANGLE: Shape = {
  path: [[0, 0], [0.1, 0.6], [0.2, -0.5], [0.3, 0.45], [0.4, -0.35], [0.5, 0.3], [0.6, -0.2], [0.68, 0.12], [0.75, -0.04], [0.86, 0.75], [1, 1]],
  volume: [[0, 1.2], [0.72, 0.45], [0.8, 2.4], [1, 1.3]], noise: [[0, 1], [0.72, 0.35], [0.8, 1.1], [1, 1]],
};
const BULL_FLAG: Shape = {
  path: [[0, 0], [0.25, 0.85], [0.34, 0.76], [0.44, 0.68], [0.54, 0.72], [0.64, 0.62], [0.72, 0.66], [1, 1.45]],
  volume: [[0, 1.6], [0.25, 2.2], [0.35, 0.7], [0.7, 0.5], [0.8, 2], [1, 1.3]], noise: [[0, 1], [0.3, 0.55], [0.72, 0.55], [0.8, 1], [1, 1]],
};
const CAPITULATION: Shape = { path: [[0, 0], [0.3, -0.3], [0.44, -0.5], [0.5, -1.1], [0.56, -0.8], [1, -0.3]], volume: [[0, 0.9], [0.44, 1.3], [0.5, 3.4], [0.6, 1.8], [1, 1]] };

export const PATTERNS: Record<PatternKind, Shape> = {
  uptrend: UPTREND, downtrend: flip(UPTREND), range: RANGE, breakout: BREAKOUT, breakdown: flip(BREAKOUT),
  double_bottom: DOUBLE_BOTTOM, double_top: flip(DOUBLE_BOTTOM), head_shoulders: HEAD_SHOULDERS, inv_head_shoulders: flip(HEAD_SHOULDERS),
  v_rebound: V_REBOUND, spike_top: flip(V_REBOUND), cup_handle: CUP_HANDLE, pump_dump: PUMP_DUMP, dead_cat: DEAD_CAT,
  gap_fill: GAP_FILL, gap_down_fill: flip(GAP_FILL), triangle_up: TRIANGLE, triangle_down: flip(TRIANGLE),
  bull_flag: BULL_FLAG, bear_flag: flip(BULL_FLAG), capitulation: CAPITULATION,
};
export const PATTERN_KINDS = Object.keys(PATTERNS) as PatternKind[];

function along(points: Array<[number, number]> | undefined, u: number, fallback: number): number {
  if (!points || points.length === 0) return fallback;
  if (u <= points[0][0]) return points[0][1];
  for (let i = 1; i < points.length; i++) {
    const [u1, y1] = points[i];
    if (u <= u1) {
      const [u0, y0] = points[i - 1];
      return y0 + ((y1 - y0) * (u - u0)) / (u1 - u0 || 1);
    }
  }
  return points[points.length - 1][1];
}

/** How hard the price is pulled toward the pattern path per candle. */
const PULL = 0.32;
export type Market = { scenario: Scenario; candles: Record<AssetId, Candle[]> };

// ---------- deterministic helpers ----------

export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function hashString(text: string): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function gauss(rand: () => number): number {
  // Irwin–Hall: sum of 12 uniforms minus 6. No log/cos, so every JS engine agrees bit for bit.
  let s = 0;
  for (let i = 0; i < 12; i++) s += rand();
  return s - 6;
}

/** Abramowitz–Stegun 7.1.26 — plenty for option prices in a game. */
export function normCdf(x: number): number {
  const sign = x < 0 ? -1 : 1;
  const z = Math.abs(x) / Math.SQRT2;
  const t = 1 / (1 + 0.3275911 * z);
  const y = 1 - (((((1.061405429 * t - 1.453152027) * t) + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-z * z);
  return 0.5 * (1 + sign * y);
}

// ---------- market ----------

export function buildMarket(scenario: Scenario): Market {
  const rand = mulberry32(scenario.seed);
  const total = HISTORY + TICKS;
  const price: Record<AssetId, number> = { chip: ASSETS.chip.base, ev: ASSETS.ev.base, coin: ASSETS.coin.base };
  const heat: Record<AssetId, number> = { chip: 1, ev: 1, coin: 1 };
  const regime: Record<AssetId, Regime> = {
    chip: { ...scenario.regimes.chip },
    ev: { ...scenario.regimes.ev },
    coin: { ...scenario.regimes.coin },
  };
  const candles: Record<AssetId, Candle[]> = { chip: [], ev: [], coin: [] };
  const patterns = scenario.patterns ?? [];
  const anchors = new Map<number, number>();
  const BASE_VOLUME: Record<AssetId, number> = { chip: 1_200_000, ev: 2_400_000, coin: 900 };

  for (let k = 0; k < total; k++) {
    const t = k - (HISTORY - 1); // trading time of this candle's close; history candles are t <= 0
    for (const s of scenario.shifts ?? []) {
      if (s.t === t) regime[s.asset] = { drift: s.drift, volMult: s.volMult ?? regime[s.asset].volMult };
    }
    const open: Record<AssetId, Candle> = {
      chip: { o: price.chip, h: price.chip, l: price.chip, c: price.chip, v: 0 },
      ev: { o: price.ev, h: price.ev, l: price.ev, c: price.ev, v: 0 },
      coin: { o: price.coin, h: price.coin, l: price.coin, c: price.coin, v: 0 },
    };
    const active: Record<AssetId, number> = { chip: -1, ev: -1, coin: -1 };
    for (let pi = 0; pi < patterns.length; pi++) {
      const p = patterns[pi];
      if (t - p.from >= 0 && t - p.from < p.len) active[p.asset] = pi;
    }
    const heatSum: Record<AssetId, number> = { chip: 0, ev: 0, coin: 0 };
    const news: Record<AssetId, boolean> = { chip: false, ev: false, coin: false };
    for (let s = 0; s < SUB; s++) {
      const zm = gauss(rand);
      for (const id of ASSET_IDS) {
        const spec = ASSETS[id];
        const zi = gauss(rand);
        const tail = rand() < spec.tailRate ? 2.5 : 1;
        const z = (spec.beta * zm + Math.sqrt(1 - spec.beta * spec.beta) * zi) * tail;
        const pi = active[id];
        const pat = pi >= 0 ? patterns[pi] : null;
        const shape = pat ? PATTERNS[pat.kind] : null;
        const u = pat ? (t - pat.from + (s + 1) / SUB) / pat.len : 0;
        const calm = shape ? along(shape.noise, u, 0.75) * 0.8 : 1;
        const sigma = (spec.vol * regime[id].volMult * heat[id] * calm) / Math.sqrt(SUB);
        let r = regime[id].drift / SUB + sigma * z;
        let jumped = 0;
        if (s === 0) {
          for (const e of scenario.events) {
            if (e.t === t && (e.asset === id || e.asset === "all")) {
              news[id] = true;
              if (e.jump !== 0) {
                r += e.jump;
                jumped += e.jump;
              }
            }
          }
        }
        if (pat && shape) {
          if (!anchors.has(pi)) anchors.set(pi, price[id]);
          // news moves the whole pattern, so the shape carries on from the new level
          if (jumped !== 0) anchors.set(pi, (anchors.get(pi) as number) * (1 + jumped));
          const target = (anchors.get(pi) as number) * Math.exp(pat.amp * along(shape.path, u, 0));
          const gap = shape.gapAt !== undefined && u >= shape.gapAt && u - 1 / (SUB * pat.len) < shape.gapAt;
          const pull = Math.log(target / price[id]);
          r += gap ? pull : (PULL / SUB) * pull;
        }
        // volatility clusters: big moves make the next ones bigger for a while
        heat[id] = Math.min(2.2, Math.max(0.6, 0.85 * heat[id] + 0.15 * (0.6 + Math.abs(z) * 0.5)));
        heatSum[id] += heat[id];
        const next = Math.max(spec.base * 0.02, Math.round(price[id] * (1 + Math.max(-0.6, Math.min(0.8, r)))));
        price[id] = next;
        const cdl = open[id];
        if (next > cdl.h) cdl.h = next;
        if (next < cdl.l) cdl.l = next;
        cdl.c = next;
      }
    }
    for (const id of ASSET_IDS) {
      const cdl = open[id];
      const pi = active[id];
      const u = pi >= 0 ? (t - patterns[pi].from + 0.5) / patterns[pi].len : 0;
      const profile = pi >= 0 ? along(PATTERNS[patterns[pi].kind].volume, u, 1) : 1;
      const range = (cdl.h - cdl.l) / cdl.o;
      const body = Math.abs(cdl.c / cdl.o - 1);
      const move = (range * 0.5 + body) / ASSETS[id].vol;
      cdl.v = Math.round(BASE_VOLUME[id] * (0.45 + 0.35 * (heatSum[id] / SUB)) * (0.6 + 0.4 * move) * profile * (news[id] ? 2.2 : 1));
      candles[id].push(cdl);
    }
  }
  return { scenario, candles };
}

/** The candle whose close is the price at trading time t (0..TICKS). */
export function candleAt(market: Market, id: AssetId, t: number): Candle {
  return market.candles[id][HISTORY - 1 + t];
}

export function priceAt(market: Market, id: AssetId, t: number): number {
  return candleAt(market, id, t).c;
}

export function eventsAt(market: Market, t: number): MarketEvent[] {
  return market.scenario.events.filter((e) => e.t === t);
}

// ---------- portfolio ----------

export type Position = { side: 1 | -1; qty: number; entry: number; margin: number; lev: number; liq: number };
export type OptionHolding = { id: number; asset: AssetId; type: "call" | "put"; strike: number; qty: number; cost: number };

export type Op = "long" | "short" | "close" | "call" | "put" | "sell";
/** [t, op, asset, arg] — arg is a FRACTIONS index for opens, a leverage index for long/short packed as frac*10+lev, or an option id for sell. */
export type Action = [number, Op, AssetId, number];

export type Run = {
  market: Market;
  t: number;
  cash: number;
  positions: Record<AssetId, Position | null>;
  options: OptionHolding[];
  nextOptionId: number;
  actions: Action[];
  liquidations: number;
  trades: number;
  equityCurve: number[];
  over: boolean;
  log: Array<{ t: number; kind: "liquidated" | "expired"; asset: AssetId; value: number }>;
};

export function newRun(market: Market): Run {
  return {
    market,
    t: 0,
    cash: START_CASH,
    positions: { chip: null, ev: null, coin: null },
    options: [],
    nextOptionId: 1,
    actions: [],
    liquidations: 0,
    trades: 0,
    equityCurve: [START_CASH],
    over: false,
    log: [],
  };
}

export function positionValue(p: Position, price: number): number {
  return Math.max(0, p.margin + p.side * p.qty * (price - p.entry));
}

/** Option fair value with zero rates; time is measured in candles left. */
export function optionMid(asset: AssetId, type: "call" | "put", spot: number, strike: number, candlesLeft: number): number {
  const intrinsic = type === "call" ? Math.max(0, spot - strike) : Math.max(0, strike - spot);
  if (candlesLeft <= 0) return intrinsic;
  const s = ASSETS[asset].vol * Math.sqrt(candlesLeft);
  const d1 = (Math.log(spot / strike) + 0.5 * s * s) / s;
  const d2 = d1 - s;
  const call = spot * normCdf(d1) - strike * normCdf(d2);
  const value = type === "call" ? call : call - spot + strike;
  return Math.max(intrinsic, value);
}

export function atmStrike(asset: AssetId, spot: number): number {
  const step = ASSETS[asset].strikeStep;
  return Math.round(spot / step) * step;
}

export function optionBid(run: Run, o: OptionHolding): number {
  const spot = priceAt(run.market, o.asset, run.t);
  const left = TICKS - run.t;
  if (left <= 0) return o.qty * optionMid(o.asset, o.type, spot, o.strike, 0);
  return o.qty * optionMid(o.asset, o.type, spot, o.strike, left) * (1 - OPTION_SPREAD);
}

export function optionAsk(run: Run, asset: AssetId, type: "call" | "put"): { strike: number; unit: number } {
  const spot = priceAt(run.market, asset, run.t);
  const strike = atmStrike(asset, spot);
  return { strike, unit: optionMid(asset, type, spot, strike, TICKS - run.t) * (1 + OPTION_SPREAD) };
}

export function equity(run: Run): number {
  let v = run.cash;
  for (const id of ASSET_IDS) {
    const p = run.positions[id];
    if (p) v += positionValue(p, priceAt(run.market, id, run.t));
  }
  for (const o of run.options) v += optionBid(run, o);
  return v;
}

export function packOpen(fracIndex: number, levIndex: number): number {
  return fracIndex * 10 + levIndex;
}

/** Why an action can't happen now, or null when it can. The UI greys buttons out with this. */
export function blockReason(run: Run, op: Op, asset: AssetId, arg: number): null | "over" | "busy" | "none" | "cash" | "late" | "full" {
  if (run.over || run.t >= TICKS) return "over";
  if (op === "long" || op === "short") {
    if (run.positions[asset]) return "busy";
    const frac = FRACTIONS[Math.floor(arg / 10)];
    const lev = ASSETS[asset].levels[arg % 10];
    if (frac === undefined || lev === undefined) return "none";
    if (run.cash * frac < MIN_ORDER) return "cash";
    return null;
  }
  if (op === "close") return run.positions[asset] ? null : "none";
  if (op === "call" || op === "put") {
    if (TICKS - run.t < 3) return "late";
    if (run.options.length >= MAX_OPTIONS) return "full";
    const frac = FRACTIONS[arg];
    if (frac === undefined) return "none";
    if (run.cash * frac < MIN_ORDER) return "cash";
    return null;
  }
  if (op === "sell") return run.options.some((o) => o.id === arg) ? null : "none";
  return "none";
}

function closePosition(run: Run, asset: AssetId): void {
  const p = run.positions[asset];
  if (!p) return;
  const price = priceAt(run.market, asset, run.t);
  const fee = p.qty * price * FEE;
  run.cash += Math.max(0, positionValue(p, price) - fee);
  run.positions[asset] = null;
  run.trades++;
}

/** Applies one action at the current time. Invalid actions do nothing and return false. */
export function act(run: Run, op: Op, asset: AssetId, arg: number): boolean {
  if (!ASSET_IDS.includes(asset) || !Number.isInteger(arg)) return false;
  if (blockReason(run, op, asset, arg) !== null) return false;
  const price = priceAt(run.market, asset, run.t);
  if (op === "long" || op === "short") {
    const frac = FRACTIONS[Math.floor(arg / 10)];
    const lev = ASSETS[asset].levels[arg % 10];
    const stake = run.cash * frac;
    const fee = stake * lev * FEE;
    const margin = stake - fee;
    const qty = (margin * lev) / price;
    const side: 1 | -1 = op === "long" ? 1 : -1;
    const liq = price - side * ((1 - MAINTENANCE) * margin) / qty;
    run.cash -= stake;
    run.positions[asset] = { side, qty, entry: price, margin, lev, liq };
  } else if (op === "close") {
    closePosition(run, asset);
  } else if (op === "call" || op === "put") {
    const { strike, unit } = optionAsk(run, asset, op);
    const stake = run.cash * FRACTIONS[arg];
    if (!(unit > 0)) return false;
    run.cash -= stake;
    run.options.push({ id: run.nextOptionId++, asset, type: op, strike, qty: stake / unit, cost: stake });
  } else if (op === "sell") {
    const o = run.options.find((x) => x.id === arg);
    if (!o) return false;
    run.cash += optionBid(run, o);
    run.options = run.options.filter((x) => x.id !== arg);
  }
  run.trades++;
  run.actions.push([run.t, op, asset, arg]);
  return true;
}

/** Moves to the next candle: checks liquidations against its range, then settles at the end. */
export function advance(run: Run): void {
  if (run.over) return;
  run.t++;
  for (const id of ASSET_IDS) {
    const p = run.positions[id];
    if (!p) continue;
    const cdl = candleAt(run.market, id, run.t);
    const hit = p.side === 1 ? cdl.l <= p.liq : cdl.h >= p.liq;
    if (hit) {
      // what is left of the margin after the 90% loss is the exchange's, as on a real venue
      run.positions[id] = null;
      run.liquidations++;
      run.log.push({ t: run.t, kind: "liquidated", asset: id, value: p.margin });
    }
  }
  if (run.t >= TICKS) {
    for (const id of ASSET_IDS) closePosition(run, id);
    for (const o of run.options) {
      const v = optionBid(run, o);
      run.cash += v;
      run.log.push({ t: run.t, kind: "expired", asset: o.asset, value: v });
    }
    run.options = [];
    run.over = true;
  }
  run.equityCurve.push(equity(run));
}

export function returnBp(run: Run): number {
  return Math.round((equity(run) / START_CASH - 1) * 10000);
}

/** Checks the shape of a submitted action log without trusting any of it. */
export function parseActions(input: unknown): Action[] | null {
  if (!Array.isArray(input) || input.length > MAX_ACTIONS) return null;
  const ops: Op[] = ["long", "short", "close", "call", "put", "sell"];
  const out: Action[] = [];
  let lastT = 0;
  for (const raw of input) {
    if (!Array.isArray(raw) || raw.length !== 4) return null;
    const [t, op, asset, arg] = raw as unknown[];
    if (!Number.isInteger(t) || (t as number) < 0 || (t as number) >= TICKS || (t as number) < lastT) return null;
    if (!ops.includes(op as Op) || !ASSET_IDS.includes(asset as AssetId)) return null;
    if (!Number.isInteger(arg) || (arg as number) < 0 || (arg as number) > 999) return null;
    lastT = t as number;
    out.push([t as number, op as Op, asset as AssetId, arg as number]);
  }
  return out;
}

export type Replay = { bp: number; equity: number; trades: number; liquidations: number; applied: number };

/** Replays an action log on a market. The leaderboard's only source of truth. */
export function replay(market: Market, actions: Action[]): Replay {
  const run = newRun(market);
  let applied = 0;
  let i = 0;
  while (!run.over) {
    while (i < actions.length && actions[i][0] === run.t) {
      const [, op, asset, arg] = actions[i];
      if (act(run, op, asset, arg)) applied++;
      i++;
    }
    while (i < actions.length && actions[i][0] < run.t) i++;
    advance(run);
  }
  return { bp: returnBp(run), equity: Math.round(equity(run)), trades: run.trades, liquidations: run.liquidations, applied };
}

// ---------- scenarios ----------

const flat = (drift = 0, volMult = 1): Regime => ({ drift, volMult });

export type StageSpec = { stage: number; key: string; goalBp: number; scenario: Scenario };

/** Ten practice markets, each with a lesson. Goals are checked in tests against a simple honest player. */
export const LS_STAGES: StageSpec[] = [
  { stage: 1, key: "bull", goalBp: 500, scenario: { seed: 1101, regimes: { chip: flat(0.004, 0.8), ev: flat(0.002), coin: flat(0.001) }, events: [{ t: 25, asset: "chip", kind: "supply_deal", jump: 0.05 }] } },
  { stage: 2, key: "bear", goalBp: 500, scenario: { seed: 2202, regimes: { chip: flat(-0.004, 0.9), ev: flat(-0.003), coin: flat(-0.001) }, events: [{ t: 30, asset: "chip", kind: "earnings_miss", jump: -0.07 }] } },
  {
    stage: 3, key: "earnings", goalBp: 800,
    scenario: { seed: 3303, regimes: { chip: flat(0, 0.6), ev: flat(0.001), coin: flat(0) }, events: [{ t: 19, asset: "chip", kind: "earnings_soon", jump: 0 }, { t: 21, asset: "chip", kind: "earnings_beat", jump: 0.14 }] },
  },
  { stage: 4, key: "coaster", goalBp: 1000, scenario: { seed: 4404, regimes: { chip: flat(0), ev: flat(0), coin: flat(0.003, 1.5) }, events: [{ t: 18, asset: "coin", kind: "etf_flow", jump: 0.12 }, { t: 40, asset: "coin", kind: "regulation", jump: -0.15 }] } },
  {
    stage: 5, key: "rates", goalBp: 600,
    scenario: { seed: 5505, regimes: { chip: flat(0.001), ev: flat(0.001), coin: flat(0.001) }, events: [{ t: 28, asset: "all", kind: "rate_soon", jump: 0 }, { t: 30, asset: "all", kind: "rate_hike", jump: -0.08 }], shifts: [{ t: 31, asset: "ev", drift: -0.004 }, { t: 31, asset: "chip", drift: -0.002 }] },
  },
  {
    stage: 6, key: "squeeze", goalBp: 800,
    scenario: { seed: 6606, regimes: { chip: flat(0), ev: flat(-0.006, 1.1), coin: flat(0) }, events: [{ t: 26, asset: "ev", kind: "rumor", jump: 0.04 }, { t: 28, asset: "ev", kind: "squeeze", jump: 0.3 }], shifts: [{ t: 29, asset: "ev", drift: 0.003 }] },
  },
  { stage: 7, key: "quiet", goalBp: 300, scenario: { seed: 7707, regimes: { chip: flat(0, 0.7), ev: flat(0, 0.8), coin: flat(0, 0.8) }, events: [{ t: 35, asset: "ev", kind: "earnings_soon", jump: 0 }, { t: 37, asset: "ev", kind: "earnings_miss", jump: -0.12 }] } },
  { stage: 8, key: "hack", goalBp: 800, scenario: { seed: 8808, regimes: { chip: flat(0), ev: flat(0), coin: flat(0.002, 1.2) }, events: [{ t: 22, asset: "coin", kind: "rumor", jump: -0.03 }, { t: 24, asset: "coin", kind: "hack", jump: -0.25 }], shifts: [{ t: 25, asset: "coin", drift: -0.009, volMult: 1.2 }, { t: 45, asset: "coin", drift: 0.005 }] } },
  {
    stage: 9, key: "rotation", goalBp: 1200,
    scenario: { seed: 9909, regimes: { chip: flat(0.002), ev: flat(-0.001), coin: flat(0) }, events: [{ t: 15, asset: "ev", kind: "supply_deal", jump: 0.18 }, { t: 33, asset: "chip", kind: "earnings_soon", jump: 0 }, { t: 35, asset: "chip", kind: "earnings_miss", jump: -0.11 }], shifts: [{ t: 16, asset: "ev", drift: 0.004 }, { t: 36, asset: "chip", drift: -0.003 }] },
  },
  {
    stage: 10, key: "swan", goalBp: 1500,
    scenario: { seed: 10010, regimes: { chip: flat(0.002), ev: flat(0.002), coin: flat(0.002) }, events: [{ t: 20, asset: "all", kind: "rate_hike", jump: -0.12 }, { t: 21, asset: "coin", kind: "hack", jump: -0.15 }, { t: 42, asset: "all", kind: "rate_cut", jump: 0.09 }], shifts: [{ t: 21, asset: "chip", drift: -0.005, volMult: 1.5 }, { t: 21, asset: "ev", drift: -0.006, volMult: 1.5 }, { t: 43, asset: "chip", drift: 0.004 }, { t: 43, asset: "ev", drift: 0.005 }] },
  },
];

/**
 * Chart variants per stage, found offline: on each, the stage's lesson in long-short.test.ts still clears it
 * and the hindsight player still reaches three times the goal.
 */
export const LS_VARIANTS: readonly (readonly number[])[] = [
  [211, 264, 317, 370, 423, 476, 529, 582],
  [211, 264, 317, 370, 423, 476, 529, 582],
  [211, 264, 317, 370, 423, 476, 529, 582],
  [370, 423, 476, 635, 741, 900, 1006, 1112],
  [211, 264, 317, 370, 423, 476, 529, 582],
  [211, 264, 317, 370, 423, 476, 529, 582],
  [211, 264, 317, 370, 423, 476, 529, 582],
  [211, 264, 317, 370, 423, 476, 529, 582],
  [211, 264, 317, 370, 423, 476, 529, 582],
  [264, 370, 423, 476, 529, 582, 635, 741],
];

/**
 * A stage's chart for one play. The trend, headlines and shifts that teach the lesson stay; `variant` (stage-variety)
 * re-rolls the noise between them. 0 is the original chart. Only variants from LS_VARIANTS are dealt to players.
 */
export function stageScenario(stage: number, variant = 0): Scenario {
  const base = LS_STAGES[stage].scenario;
  return variant ? { ...base, seed: mixSeed(base.seed, variant) } : base;
}


export function starsFor(bp: number, goalBp: number): number {
  if (bp >= goalBp * 3) return 3;
  if (bp >= goalBp * 2) return 2;
  if (bp >= goalBp) return 1;
  return 0;
}

// ---------- the daily market (leaderboard) ----------

/** Korea's calendar day; everyone plays the same market until midnight KST. */
export function kstDay(now: Date = new Date()): string {
  return new Date(now.getTime() + 9 * 3600_000).toISOString().slice(0, 10);
}

export function isDayKey(day: string): boolean {
  return /^\d{4}-\d{2}-\d{2}$/.test(day) && !Number.isNaN(Date.parse(`${day}T00:00:00Z`));
}

const DAILY_KINDS: Array<{ kind: EventKind; sign: 1 | -1 | 0; size: number; coinOnly?: boolean; stockOnly?: boolean }> = [
  { kind: "earnings_beat", sign: 1, size: 0.1, stockOnly: true },
  { kind: "earnings_miss", sign: -1, size: 0.1, stockOnly: true },
  { kind: "supply_deal", sign: 1, size: 0.09, stockOnly: true },
  { kind: "recall", sign: -1, size: 0.1, stockOnly: true },
  { kind: "etf_flow", sign: 1, size: 0.1, coinOnly: true },
  { kind: "hack", sign: -1, size: 0.16, coinOnly: true },
  { kind: "regulation", sign: -1, size: 0.1 },
  { kind: "squeeze", sign: 1, size: 0.18 },
  { kind: "rumor", sign: 0, size: 0.05 },
];

/** From this KST day on, the daily market is a pattern market like the free mode. */
export const PATTERN_DAILY_FROM = "2026-12-02";

export function dailyScenario(day: string): Scenario {
  if (day >= PATTERN_DAILY_FROM) return randomScenario(hashString(`oiyo-long-short:v2:${day}`));
  return legacyDailyScenario(day);
}

function legacyDailyScenario(day: string): Scenario {
  const seed = hashString(`oiyo-long-short:${day}`);
  const rand = mulberry32(seed ^ 0x9e3779b9);
  const drift = () => (rand() - 0.5) * 0.008;
  const volMult = () => 0.8 + rand() * 0.6;
  const regimes = {
    chip: { drift: drift(), volMult: volMult() },
    ev: { drift: drift(), volMult: volMult() },
    coin: { drift: drift(), volMult: volMult() },
  };
  const events: MarketEvent[] = [];
  const shifts: NonNullable<Scenario["shifts"]> = [];
  const used = new Set<number>();
  const count = 3 + Math.floor(rand() * 3);
  for (let i = 0; i < count; i++) {
    let t = 8 + Math.floor(rand() * (TICKS - 14));
    while (used.has(t) || used.has(t - 1) || used.has(t + 1)) t = 8 + ((t - 8 + 3) % (TICKS - 14));
    used.add(t);
    const pick = DAILY_KINDS[Math.floor(rand() * DAILY_KINDS.length)];
    let asset: AssetId;
    if (pick.coinOnly) asset = "coin";
    else if (pick.stockOnly) asset = rand() < 0.5 ? "chip" : "ev";
    else asset = ASSET_IDS[Math.floor(rand() * 3)];
    const sign = pick.sign === 0 ? (rand() < 0.5 ? -1 : 1) : pick.sign;
    const jump = sign * pick.size * (0.7 + rand() * 0.6);
    // earnings get a heads-up two candles before, so an options play is possible
    if ((pick.kind === "earnings_beat" || pick.kind === "earnings_miss") && t > 3) events.push({ t: t - 2, asset, kind: "earnings_soon", jump: 0 });
    events.push({ t, asset, kind: pick.kind, jump });
    if (rand() < 0.5) shifts.push({ t: t + 1, asset, drift: sign * 0.003 });
  }
  if (rand() < 0.5) {
    const t = 10 + Math.floor(rand() * 40);
    const sign = rand() < 0.5 ? -1 : 1;
    events.push({ t: t - 2, asset: "all", kind: "rate_soon", jump: 0 });
    events.push({ t, asset: "all", kind: sign > 0 ? "rate_cut" : "rate_hike", jump: sign * 0.05 });
  }
  events.sort((a, b) => a.t - b.t);
  return { seed, regimes, shifts, events };
}

// ---------- pattern markets (free mode and the daily market from 12-02) ----------

export const SEED_MAX = 0xffffffff;
export const isSeed = (n: unknown): n is number => Number.isInteger(n) && (n as number) >= 0 && (n as number) <= SEED_MAX;

/** Size of a pattern, as a log move, for each asset: coins draw bigger shapes. */
const PATTERN_AMP: Record<AssetId, number> = { chip: 0.09, ev: 0.13, coin: 0.18 };

/** The headline a pattern's sharp turn comes with, so the news feed explains the chart. */
const PATTERN_NEWS: Partial<Record<PatternKind, { at: number; up: EventKind }>> = {
  gap_fill: { at: 0.1, up: "supply_deal" },
  gap_down_fill: { at: 0.1, up: "recall" },
  pump_dump: { at: 0.38, up: "rumor" },
  breakout: { at: 0.7, up: "etf_flow" },
  breakdown: { at: 0.7, up: "regulation" },
  capitulation: { at: 0.46, up: "rumor" },
};

/**
 * A market made of chained chart patterns plus random headlines. Pure in its seed, so
 * the server can rebuild exactly the chart a player saw.
 */
export function randomScenario(seed: number): Scenario {
  const rand = mulberry32((seed ^ 0x51ed270b) >>> 0);
  const regimes = {
    chip: { drift: (rand() - 0.5) * 0.002, volMult: 0.85 + rand() * 0.4 },
    ev: { drift: (rand() - 0.5) * 0.002, volMult: 0.85 + rand() * 0.4 },
    coin: { drift: (rand() - 0.5) * 0.002, volMult: 0.85 + rand() * 0.4 },
  };
  const patterns: PatternRun[] = [];
  const events: MarketEvent[] = [];
  const busy = new Set<number>();
  for (const asset of ASSET_IDS) {
    let t = -(HISTORY - 4) + Math.floor(rand() * 4);
    let last: PatternKind | null = null;
    while (t < TICKS - 6) {
      let kind = PATTERN_KINDS[Math.floor(rand() * PATTERN_KINDS.length)];
      if (kind === last) kind = PATTERN_KINDS[(PATTERN_KINDS.indexOf(kind) + 1 + Math.floor(rand() * 5)) % PATTERN_KINDS.length];
      const len = 14 + Math.floor(rand() * (asset === "coin" ? 14 : 18));
      const amp = PATTERN_AMP[asset] * (0.7 + rand() * 0.6);
      patterns.push({ asset, kind, from: t, len, amp });
      const hook = PATTERN_NEWS[kind];
      const at = hook ? t + Math.round(hook.at * len) : -1;
      if (hook && at >= 1 && at < TICKS && !busy.has(at)) {
        busy.add(at);
        const kind2: EventKind = asset === "coin" && hook.up === "supply_deal" ? "etf_flow" : asset === "coin" && hook.up === "recall" ? "hack" : hook.up;
        events.push({ t: at, asset, kind: kind2, jump: 0 });
      }
      last = kind;
      t += len + Math.floor(rand() * 5);
    }
  }
  // a few headlines with real jumps on top, as in the first daily markets
  const count = 2 + Math.floor(rand() * 3);
  for (let i = 0; i < count; i++) {
    let t = 8 + Math.floor(rand() * (TICKS - 14));
    let guard = 0;
    while ((busy.has(t) || busy.has(t - 1) || busy.has(t + 1) || busy.has(t - 2)) && guard++ < 40) t = 8 + ((t - 8 + 3) % (TICKS - 14));
    busy.add(t);
    const pick = DAILY_KINDS[Math.floor(rand() * DAILY_KINDS.length)];
    let asset: AssetId;
    if (pick.coinOnly) asset = "coin";
    else if (pick.stockOnly) asset = rand() < 0.5 ? "chip" : "ev";
    else asset = ASSET_IDS[Math.floor(rand() * 3)];
    const sign = pick.sign === 0 ? (rand() < 0.5 ? -1 : 1) : pick.sign;
    const jump = sign * pick.size * (0.6 + rand() * 0.5);
    if ((pick.kind === "earnings_beat" || pick.kind === "earnings_miss") && t > 3) {
      busy.add(t - 2);
      events.push({ t: t - 2, asset, kind: "earnings_soon", jump: 0 });
    }
    events.push({ t, asset, kind: pick.kind, jump });
  }
  if (rand() < 0.4) {
    const t = 12 + Math.floor(rand() * 38);
    const sign = rand() < 0.5 ? -1 : 1;
    events.push({ t: t - 2, asset: "all", kind: "rate_soon", jump: 0 });
    events.push({ t, asset: "all", kind: sign > 0 ? "rate_cut" : "rate_hike", jump: sign * 0.04 });
  }
  events.sort((a, b) => a.t - b.t);
  return { seed, regimes, events, patterns };
}

/** The patterns a finished player saw, clipped to the visible chart. */
export function visiblePatterns(scenario: Scenario): Array<{ asset: AssetId; kind: PatternKind; from: number; to: number }> {
  return (scenario.patterns ?? [])
    .map((p) => ({ asset: p.asset, kind: p.kind, from: Math.max(p.from, 1 - HISTORY), to: Math.min(p.from + p.len - 1, TICKS) }))
    .filter((p) => p.to - p.from >= 6 && p.to >= 1);
}

/** Simple moving average of closes ending at each candle index (null until there are n). */
export function movingAverage(candles: Candle[], n: number): Array<number | null> {
  const out: Array<number | null> = [];
  let sum = 0;
  for (let i = 0; i < candles.length; i++) {
    sum += candles[i].c;
    if (i >= n) sum -= candles[i - n].c;
    out.push(i >= n - 1 ? sum / n : null);
  }
  return out;
}

/** A fresh seed for a free-mode run (browser only). */
export function newSeed(): number {
  const a = new Uint32Array(1);
  crypto.getRandomValues(a);
  return a[0];
}
