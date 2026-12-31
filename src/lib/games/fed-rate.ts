/**
 * Fed Rate & Inflation Rally — Pure Deterministic Central Bank FOMC & Yield Curve Engine.
 *
 * Models real-world New Keynesian monetary transmission with realistic policy lag:
 * - Dual Mandate: CPI Inflation Target (2.0%) + Unemployment Target (4.0%)
 * - Real transmission delay (effectivePolicyRate lags nominal Fed Funds Rate!)
 * - 6-tenor U.S. Treasury Yield Curve (3M, 1Y, 2Y, 5Y, 10Y, 30Y) & 10Y-2Y Inversion alert
 * - Bank Duration Stress, Market Equity Index (S&P 500), and FOMC Credibility Score
 * - 4 Policy Levers: +50bp Hike, -50bp Cut, QE/QT Balance Sheet Toggle, Forward Guidance Speech
 * - Zero DOM/WebGL imports for deterministic unit testing.
 */

export type FedScenarioId =
  | 'inflation-shock'
  | 'bank-crunch'
  | 'stagflation'
  | 'free-fomc-lab';

export type PolicyBalanceMode = 'qe' | 'neutral' | 'qt';
export type GuidanceStance = 'hawkish' | 'neutral' | 'dovish';

export type FedActionId =
  | 'hike-50'
  | 'cut-50'
  | 'toggle-qe-qt'
  | 'guidance-hawk'
  | 'guidance-dove';

export interface FedScenarioSpec {
  id: FedScenarioId;
  durationQuarters: number; // e.g., 24 quarters = 6-year term
  quartersPerRealSec: number;
  startYear: number;
  startFedFunds: number;
  startCpi: number;
  startUnemp: number;
  startBankStress: number;
  startSp500: number;
  supplyShockPeak: number; // exogenous inflation push
  labelKo: string;
  labelEn: string;
  summaryKo: string;
  summaryEn: string;
}

export interface FedHistoryPoint {
  quarter: number;
  fedFunds: number;
  cpi: number;
  unemp: number;
  spread10y2y: number;
  sp500: number;
}

export interface FedEvent {
  type:
    | 'hike'
    | 'cut'
    | 'balance-shift'
    | 'guidance'
    | 'inversion'
    | 'bank-warning'
    | 'soft-landing'
    | 'crash';
  detail?: string;
}

export interface FedState {
  scenarioId: FedScenarioId;
  quarter: number;
  durationQuarters: number;
  graceTimer: number;
  paused: boolean;
  status: 'running' | 'soft-landing' | 'crash';
  /** Nominal target Fed Funds Rate (%) [0.0 .. 12.0] */
  fedFunds: number;
  /** Lagged effective real-economy transmission rate (%) */
  effectiveRate: number;
  /** CPI YoY Inflation (%) */
  cpi: number;
  /** Long-run expected inflation (%) anchored near 2% unless FOMC loses credibility */
  expectedCpi: number;
  /** U3 Unemployment Rate (%) */
  unemp: number;
  /** Annualized real GDP growth (%) */
  gdpGrowth: number;
  /** Bank duration / liquidity stress (0..100; >= 98 triggers systemic crisis) */
  bankStress: number;
  /** Benchmark Equity Index */
  sp500: number;
  /** FOMC Institutional Credibility (0..100) */
  credibility: number;
  /** Cumulative Soft-Landing Quarters inside Dual-Mandate bullseye (CPI 1.3..3.1 & U3 3.2..5.2) */
  bullseyeQuarters: number;
  balanceMode: PolicyBalanceMode;
  guidance: GuidanceStance;
  guidanceCooldown: number;
  /** 6 Treasury Tenor Yields: [3M, 1Y, 2Y, 5Y, 10Y, 30Y] */
  yieldCurve: [number, number, number, number, number, number];
  /** 10Y - 2Y spread (%). Negative = Yield Curve Inversion! */
  spread10y2y: number;
  /** Visual shock pulse timers */
  hikeFlash: number;
  cutFlash: number;
  speechFlash: number;
  /** Rolling macro time-series history */
  history: FedHistoryPoint[];
  historyAccum: number;
  /** Sandbox tuning sliders (free-fomc-lab) */
  labSupplyShock: number; // 0..3.0
  labStickiness: number; // 0.4..1.8
  labAnimalSpirits: number; // 0.5..1.8
  alertCode: 'none' | 'inversion' | 'spiral' | 'bank-run' | 'recession';
  crashReason: 'none' | 'hyperinflation' | 'depression' | 'bank-collapse';
}

export const TENOR_LABELS = ['3M', '1Y', '2Y', '5Y', '10Y', '30Y'] as const;
export const CPI_TARGET = 2.0;
export const UNEMP_TARGET = 4.0;

export const FED_SCENARIOS: readonly FedScenarioSpec[] = [
  {
    id: 'inflation-shock',
    durationQuarters: 24,
    quartersPerRealSec: 0.34,
    startYear: 2022,
    startFedFunds: 1.5,
    startCpi: 7.4,
    startUnemp: 3.7,
    startBankStress: 18,
    startSp500: 4450,
    supplyShockPeak: 1.35,
    labelKo: '인플레 폭주 · 빅스텝',
    labelEn: 'Inflation Shock',
    summaryKo: 'CPI 7.4% 인플레 폭주를 금리 시차를 계산해 침체 없이 2%로 연착륙시키세요',
    summaryEn: 'Tame a 7.4% CPI surge back to 2.0% without triggering a hard landing',
  },
  {
    id: 'bank-crunch',
    durationQuarters: 24,
    quartersPerRealSec: 0.34,
    startYear: 2023,
    startFedFunds: 5.25,
    startCpi: 4.8,
    startUnemp: 3.9,
    startBankStress: 58,
    startSp500: 4120,
    supplyShockPeak: 0.55,
    labelKo: '고금리 · 은행 연쇄 위기',
    labelEn: 'Regional Bank Crunch',
    summaryKo: '장단기 금리 역전과 지역은행 채권 평가손 위기 속 유동성(QE)과 물가 사이 줄타기',
    summaryEn: 'Navigate an inverted yield curve and regional bank duration stress at 5.25%',
  },
  {
    id: 'stagflation',
    durationQuarters: 24,
    quartersPerRealSec: 0.34,
    startYear: 1979,
    startFedFunds: 4.0,
    startCpi: 6.6,
    startUnemp: 6.1,
    startBankStress: 28,
    startSp500: 3680,
    supplyShockPeak: 1.65,
    labelKo: '스태그플레이션 늪',
    labelEn: 'Stagflation Dilemma',
    summaryKo: '고물가(6.6%)와 고실업(6.1%)이 동시에 덮친 중앙은행 최악의 딜레마',
    summaryEn: 'Simultaneous 6.6% inflation & 6.1% unemployment — the hardest FOMC mandate',
  },
  {
    id: 'free-fomc-lab',
    durationQuarters: 40,
    quartersPerRealSec: 0.34,
    startYear: 2026,
    startFedFunds: 3.5,
    startCpi: 4.2,
    startUnemp: 4.3,
    startBankStress: 20,
    startSp500: 5400,
    supplyShockPeak: 0.8,
    labelKo: '자유 FOMC 거시 랩',
    labelEn: 'Free FOMC Lab',
    summaryKo: '공급 충격·임금 경직성·시장 심리를 실시간 조절하는 중앙은행 정책 실험실',
    summaryEn: 'Tune supply shocks, wage stickiness & animal spirits live on the yield curve',
  },
] as const;

export function getFedScenario(id: FedScenarioId): FedScenarioSpec {
  return FED_SCENARIOS.find((s) => s.id === id) ?? FED_SCENARIOS[0];
}

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

function computeYieldCurve(state: FedState): [number, number, number, number, number, number] {
  const ff = state.fedFunds;
  const exp = state.expectedCpi;
  const stanceBias = state.guidance === 'hawkish' ? 0.35 : state.guidance === 'dovish' ? -0.35 : 0;
  const qeBias = state.balanceMode === 'qe' ? -0.45 : state.balanceMode === 'qt' ? 0.35 : 0;
  const recessionPull = Math.max(0, state.unemp - 4.4) * 0.48 + Math.max(0, state.bankStress - 50) * 0.015;
  const neutralLong = 1.65 + exp * 0.85 + qeBias - recessionPull;

  const y3m = clamp(ff + stanceBias * 0.25, 0.1, 13.0);
  const y1y = clamp(ff * 0.86 + neutralLong * 0.14 + stanceBias * 0.45, 0.2, 13.0);
  const y2y = clamp(ff * 0.72 + neutralLong * 0.28 + stanceBias * 0.5, 0.3, 13.0);
  const y5y = clamp(ff * 0.42 + neutralLong * 0.58 + 0.18, 0.5, 13.0);
  const y10y = clamp(ff * 0.22 + neutralLong * 0.78 + 0.42, 0.7, 13.0);
  const y30y = clamp(ff * 0.12 + neutralLong * 0.88 + 0.72, 0.9, 13.0);

  return [y3m, y1y, y2y, y5y, y10y, y30y];
}

export function createFedState(scenarioId: FedScenarioId = 'inflation-shock'): FedState {
  const spec = getFedScenario(scenarioId);
  const state: FedState = {
    scenarioId,
    quarter: 0,
    durationQuarters: spec.durationQuarters,
    graceTimer: 2.5,
    paused: false,
    status: 'running',
    fedFunds: spec.startFedFunds,
    effectiveRate: spec.startFedFunds,
    cpi: spec.startCpi,
    expectedCpi: spec.startCpi * 0.62 + CPI_TARGET * 0.38,
    unemp: spec.startUnemp,
    gdpGrowth: scenarioId === 'stagflation' ? 0.4 : 2.6,
    bankStress: spec.startBankStress,
    sp500: spec.startSp500,
    credibility: 78,
    bullseyeQuarters: 0,
    balanceMode: 'neutral',
    guidance: 'neutral',
    guidanceCooldown: 0,
    yieldCurve: [2, 2.2, 2.4, 2.8, 3.1, 3.5],
    spread10y2y: 0.7,
    hikeFlash: 0,
    cutFlash: 0,
    speechFlash: 0,
    history: [],
    historyAccum: 0,
    labSupplyShock: spec.supplyShockPeak,
    labStickiness: 1.0,
    labAnimalSpirits: 1.0,
    alertCode: 'none',
    crashReason: 'none',
  };

  state.yieldCurve = computeYieldCurve(state);
  state.spread10y2y = state.yieldCurve[4] - state.yieldCurve[2];

  // Seed 6 pre-opening historical quarters so the oscilloscope & Phillips comet have visual momentum on frame 1!
  for (let i = -5; i <= 0; i++) {
    const t = (i + 5) / 5;
    state.history.push({
      quarter: i,
      fedFunds: clamp(spec.startFedFunds - (1 - t) * 0.5, 0.25, 11),
      cpi: clamp(spec.startCpi - (1 - t) * 1.1, 1.0, 12),
      unemp: clamp(spec.startUnemp + (1 - t) * 0.25, 3.0, 10),
      spread10y2y: state.spread10y2y + (1 - t) * 0.25,
      sp500: spec.startSp500 * (0.97 + t * 0.03),
    });
  }

  return state;
}

export function applyFedAction(state: FedState, action: FedActionId): FedEvent | null {
  if (state.status !== 'running') return null;

  if (action === 'hike-50') {
    state.fedFunds = clamp(Math.round((state.fedFunds + 0.5) * 4) / 4, 0, 12.0);
    state.hikeFlash = 1.0;
    state.expectedCpi = clamp(state.expectedCpi - 0.32, 0.8, 12.0);
    state.sp500 = clamp(state.sp500 * 0.982, 1200, 12000);
    state.bankStress = clamp(state.bankStress + (state.fedFunds > 4.5 ? 5.5 : 2.0), 0, 100);
    state.credibility = clamp(state.credibility + (state.cpi > 3.2 ? 3.5 : -2.5), 10, 100);
    state.yieldCurve = computeYieldCurve(state);
    state.spread10y2y = state.yieldCurve[4] - state.yieldCurve[2];
    return { type: 'hike', detail: `${state.fedFunds.toFixed(2)}%` };
  }

  if (action === 'cut-50') {
    state.fedFunds = clamp(Math.round((state.fedFunds - 0.5) * 4) / 4, 0, 12.0);
    state.cutFlash = 1.0;
    state.expectedCpi = clamp(state.expectedCpi + 0.24, 0.8, 12.0);
    state.sp500 = clamp(state.sp500 * 1.022, 1200, 12000);
    state.bankStress = clamp(state.bankStress - 6.5, 0, 100);
    state.credibility = clamp(state.credibility + (state.cpi > 4.5 ? -3.5 : 2.5), 10, 100);
    state.yieldCurve = computeYieldCurve(state);
    state.spread10y2y = state.yieldCurve[4] - state.yieldCurve[2];
    return { type: 'cut', detail: `${state.fedFunds.toFixed(2)}%` };
  }

  if (action === 'toggle-qe-qt') {
    const next: PolicyBalanceMode =
      state.balanceMode === 'neutral'
        ? 'qe'
        : state.balanceMode === 'qe'
          ? 'qt'
          : 'neutral';
    state.balanceMode = next;
    state.speechFlash = 0.7;
    if (next === 'qe') {
      state.bankStress = clamp(state.bankStress - 10, 0, 100);
      state.sp500 = clamp(state.sp500 * 1.028, 1200, 12000);
    } else if (next === 'qt') {
      state.expectedCpi = clamp(state.expectedCpi - 0.25, 0.8, 12.0);
      state.sp500 = clamp(state.sp500 * 0.985, 1200, 12000);
    }
    state.yieldCurve = computeYieldCurve(state);
    state.spread10y2y = state.yieldCurve[4] - state.yieldCurve[2];
    return { type: 'balance-shift', detail: next.toUpperCase() };
  }

  if (action === 'guidance-hawk' || action === 'guidance-dove') {
    if (state.guidanceCooldown > 0) return null;
    state.guidanceCooldown = 2.8;
    state.speechFlash = 1.0;
    state.guidance = action === 'guidance-hawk' ? 'hawkish' : 'dovish';
    if (state.guidance === 'hawkish') {
      state.expectedCpi = clamp(state.expectedCpi - 0.55, 1.0, 12.0);
      state.sp500 = clamp(state.sp500 * 0.988, 1200, 12000);
      state.credibility = clamp(state.credibility + (state.cpi > 3.0 ? 4.0 : -1.5), 10, 100);
    } else {
      state.expectedCpi = clamp(state.expectedCpi + 0.32, 1.0, 12.0);
      state.bankStress = clamp(state.bankStress - 8.5, 0, 100);
      state.sp500 = clamp(state.sp500 * 1.024, 1200, 12000);
    }
    state.yieldCurve = computeYieldCurve(state);
    state.spread10y2y = state.yieldCurve[4] - state.yieldCurve[2];
    return { type: 'guidance', detail: state.guidance.toUpperCase() };
  }

  return null;
}

export function stepFedState(state: FedState, rawDt: number): FedEvent[] {
  const events: FedEvent[] = [];
  if (state.paused || state.status !== 'running') return events;

  const dt = clamp(rawDt, 0, 0.12);
  const spec = getFedScenario(state.scenarioId);
  const dQ = dt * spec.quartersPerRealSec;

  state.quarter += dQ;
  state.graceTimer = Math.max(0, state.graceTimer - dt);
  state.guidanceCooldown = Math.max(0, state.guidanceCooldown - dt);
  state.hikeFlash = Math.max(0, state.hikeFlash - dt * 2.2);
  state.cutFlash = Math.max(0, state.cutFlash - dt * 2.2);
  state.speechFlash = Math.max(0, state.speechFlash - dt * 1.8);

  const stickiness = state.scenarioId === 'free-fomc-lab' ? state.labStickiness : 1.0;
  const spirits = state.scenarioId === 'free-fomc-lab' ? state.labAnimalSpirits : 1.0;
  const shockAmp = state.scenarioId === 'free-fomc-lab' ? state.labSupplyShock : spec.supplyShockPeak;

  // Exogenous supply shock wave decays cleanly across the first half of the term
  const shockWave =
    shockAmp * Math.exp(-Math.pow((state.quarter - 2.5) / 5.5, 2));

  // Monetary transmission lag: effective rate slowly catches up to nominal Fed Funds (~2-3 quarters)
  state.effectiveRate += (state.fedFunds - state.effectiveRate) * Math.min(1, dQ * 0.55);

  // Real interest rate r = effectiveRate - expectedCpi (neutral r* ~ 1.2%)
  const realRate = state.effectiveRate - state.expectedCpi;
  const qeBoost = state.balanceMode === 'qe' ? 1.15 : state.balanceMode === 'qt' ? -0.95 : 0;

  // IS Curve: GDP growth responds to real interest rate gap + QE/QT + bank stress drag
  const targetGdp = clamp(
    2.4 - (realRate - 1.2) * 0.85 + qeBoost - Math.max(0, state.bankStress - 55) * 0.065,
    -5.5,
    6.5,
  );
  state.gdpGrowth += (targetGdp - state.gdpGrowth) * Math.min(1, dQ * 0.72);

  // Okun's Law: Unemployment moves inversely to GDP gap (potential growth ~ 2.0%)
  const unempDrift = -(state.gdpGrowth - 2.0) * 0.34;
  state.unemp = clamp(state.unemp + unempDrift * dQ, 2.4, 13.5);

  // Expectations anchor or unanchor depending on FOMC credibility & stance
  const stanceAnchor = state.guidance === 'hawkish' ? -0.25 : state.guidance === 'dovish' ? 0.25 : 0;
  const targetExp = clamp(
    CPI_TARGET * 0.45 + state.cpi * 0.55 + stanceAnchor + (100 - state.credibility) * 0.015,
    0.8,
    12.5,
  );
  state.expectedCpi += (targetExp - state.expectedCpi) * Math.min(1, dQ * 0.38);

  // New Keynesian Phillips Curve: CPI driven by expectations + labor tightness + QE + supply shock
  const laborHeat = (4.2 - state.unemp) * 0.42;
  const qeCpi = state.balanceMode === 'qe' ? 0.45 : state.balanceMode === 'qt' ? -0.35 : 0;
  const targetCpi = clamp(
    state.expectedCpi + laborHeat + qeCpi + shockWave - Math.max(0, realRate - 1.4) * 0.65,
    -1.0,
    14.0,
  );
  state.cpi += (targetCpi - state.cpi) * Math.min(1, (dQ * 0.58) / stickiness);

  // Bank Duration & Liquidity Stress
  const prevSpread = state.spread10y2y;
  state.yieldCurve = computeYieldCurve(state);
  state.spread10y2y = state.yieldCurve[4] - state.yieldCurve[2];
  if (prevSpread >= 0 && state.spread10y2y < -0.15) {
    events.push({ type: 'inversion', detail: `${state.spread10y2y.toFixed(2)}%` });
  }

  const ratePressure = Math.max(0, state.fedFunds - 4.4) * 3.4;
  const inversionPressure = state.spread10y2y < 0 ? Math.abs(state.spread10y2y) * 5.2 : -2.2;
  const qeRelief = state.balanceMode === 'qe' ? -7.5 : state.balanceMode === 'qt' ? 2.5 : -1.0;
  const stressDrift = ratePressure + inversionPressure + qeRelief;
  state.bankStress = clamp(state.bankStress + stressDrift * dQ, 4, 100);
  if (state.bankStress > 82 && state.graceTimer <= 0) {
    events.push({ type: 'bank-warning' });
  }

  // S&P 500 equity reaction
  const equityReturn =
    (state.gdpGrowth * 0.018 - Math.max(0, state.cpi - 3.5) * 0.012 + qeBoost * 0.014 -
      Math.max(0, state.bankStress - 60) * 0.0025) *
    spirits;
  state.sp500 = clamp(state.sp500 * (1 + equityReturn * dQ), 1200, 14000);

  // Track Dual Mandate Soft-Landing Bullseye!
  const inBullseye =
    state.cpi >= 1.3 && state.cpi <= 3.1 && state.unemp >= 3.0 && state.unemp <= 5.2;
  if (inBullseye) {
    state.bullseyeQuarters += dQ;
    state.credibility = clamp(state.credibility + 2.2 * dQ, 10, 100);
  } else if (state.cpi > 6.5 || state.unemp > 7.5) {
    state.credibility = clamp(state.credibility - 2.4 * dQ, 10, 100);
  }

  // Alert priority
  if (state.bankStress > 78) state.alertCode = 'bank-run';
  else if (state.cpi > 6.2) state.alertCode = 'spiral';
  else if (state.unemp > 7.2) state.alertCode = 'recession';
  else if (state.spread10y2y < -0.1) state.alertCode = 'inversion';
  else state.alertCode = 'none';

  // History sampling
  state.historyAccum += dQ;
  if (state.historyAccum >= 0.25) {
    state.historyAccum = 0;
    state.history.push({
      quarter: state.quarter,
      fedFunds: state.fedFunds,
      cpi: state.cpi,
      unemp: state.unemp,
      spread10y2y: state.spread10y2y,
      sp500: state.sp500,
    });
    if (state.history.length > 110) state.history.shift();
  }

  // Terminal states (blocked during grace timer)
  if (state.graceTimer <= 0) {
    if (state.cpi >= 11.5) {
      state.status = 'crash';
      state.crashReason = 'hyperinflation';
      events.push({ type: 'crash', detail: 'HYPERINFLATION' });
    } else if (state.unemp >= 10.5) {
      state.status = 'crash';
      state.crashReason = 'depression';
      events.push({ type: 'crash', detail: 'DEPRESSION' });
    } else if (state.bankStress >= 98) {
      state.status = 'crash';
      state.crashReason = 'bank-collapse';
      events.push({ type: 'crash', detail: 'BANK-COLLAPSE' });
    } else if (state.quarter >= state.durationQuarters) {
      state.status = 'soft-landing';
      events.push({ type: 'soft-landing' });
    }
  }

  return events;
}

export function formatFedQuarter(state: FedState): string {
  const spec = getFedScenario(state.scenarioId);
  const totalQ = Math.floor(state.quarter);
  const year = spec.startYear + Math.floor(totalQ / 4);
  const q = (totalQ % 4) + 1;
  return `${year} Q${q}`;
}
