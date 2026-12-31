/**
 * Cashflow Cliff — Pure 90-Day Profitable Bankruptcy (흑자도산) & Working Capital Engine.
 *
 * Models true double-entry divergence between Accrual P&L (Book Profit, recognized immediately
 * on order shipment) and Cashflow Vault (delayed Accounts Receivable collection vs. upfront
 * supplier COGS, bi-weekly payroll, and quarterly VAT/Tax bombs).
 * Pure TypeScript, deterministic, zero DOM/WebGL dependencies.
 */

export type CashflowScenarioId = 'saas_boom' | 'factory_b2b' | 'cafe_retail' | 'cfo_lab';

export interface CashflowScenario {
  readonly id: CashflowScenarioId;
  readonly initialCash: number;         // M KRW
  readonly baseDailySales: number;      // M KRW/day at Day 1
  readonly dailyGrowthRate: number;     // fractional daily order surge (e.g. 0.018 = +1.8%/day)
  readonly grossMargin: number;         // 0..1 (COGS = 1 - grossMargin)
  readonly arDays: number;              // Accounts Receivable collection delay (days)
  readonly apDays: number;              // Accounts Payable supplier payment terms (days)
  readonly payrollAmount: number;       // M KRW drained every 15 days
  readonly vatRate: number;             // VAT/Tax rate settled on Day 45 & Day 80
  readonly isSandbox: boolean;
  readonly name: { readonly ko: string; readonly en: string };
  readonly subtitle: { readonly ko: string; readonly en: string };
}

export const TOTAL_DAYS = 90;
export const PAYROLL_INTERVAL = 15;
export const VAT_DAYS: readonly number[] = [45, 80];

export const CASHFLOW_SCENARIOS: readonly CashflowScenario[] = [
  {
    id: 'saas_boom',
    initialCash: 98,
    baseDailySales: 3.8,
    dailyGrowthRate: 0.022,
    grossMargin: 0.52,
    arDays: 52,
    apDays: 7,
    payrollAmount: 22,
    vatRate: 0.085,
    isSandbox: false,
    name: { ko: '폭풍 성장 스타트업', en: 'Hypergrowth Startup' },
    subtitle: {
      ko: '주문이 3배 폭증해 장부는 역대급 흑자인데, B2B 48일 후불 정산 때문에 통장이 말라갑니다!',
      en: 'Orders triple and Book Profit soars, yet 48-day enterprise Net terms drain your bank account dry.',
    },
  },
  {
    id: 'factory_b2b',
    initialCash: 118,
    baseDailySales: 5.2,
    dailyGrowthRate: 0.015,
    grossMargin: 0.34,
    arDays: 60,
    apDays: 10,
    payrollAmount: 28,
    vatRate: 0.075,
    isSandbox: false,
    name: { ko: '대기업 납품 제조사', en: 'B2B Factory & Notes' },
    subtitle: {
      ko: '대기업 60일 어음 결제 + 원자재 10일 선결제! 수주가 늘수록 현금이 빠르게 증발하는 운전자본의 늪입니다.',
      en: '60-day promissory notes vs. 10-day raw material bills — bigger orders accelerate the cash crunch.',
    },
  },
  {
    id: 'cafe_retail',
    initialCash: 64,
    baseDailySales: 2.9,
    dailyGrowthRate: 0.017,
    grossMargin: 0.48,
    arDays: 32,
    apDays: 3,
    payrollAmount: 22,
    vatRate: 0.1,
    isSandbox: false,
    name: { ko: '성수동 커머스·카페', en: 'Commerce & Cafe Boom' },
    subtitle: {
      ko: '오픈마켓 정산 지연(32일) + 원재료 즉시 결제 + 45일·80일 부가세 폭탄까지 버텨내세요!',
      en: '32-day marketplace payout lag + upfront inventory + Day 45 & Day 80 VAT bombs.',
    },
  },
  {
    id: 'cfo_lab',
    initialCash: 95,
    baseDailySales: 3.6,
    dailyGrowthRate: 0.018,
    grossMargin: 0.45,
    arDays: 45,
    apDays: 10,
    payrollAmount: 22,
    vatRate: 0.08,
    isSandbox: true,
    name: { ko: 'CFO 재무 실험실', en: 'CFO Sandbox Lab' },
    subtitle: {
      ko: '매출채권 회수일(AR)·성장률·마진율을 실시간으로 조절해 흑자도산 임계점을 직접 실험하세요.',
      en: 'Tune AR collection lag, growth rate, and gross margin live to observe the exact Cashflow Cliff.',
    },
  },
];

export interface ScheduledFlow {
  dueDay: number;
  amount: number;
}

export interface DaySnapshot {
  day: number;
  cash: number;
  bookProfit: number;
  arLocked: number;
  dailySales: number;
}

export interface CashflowEvent {
  day: number;
  kind: 'payroll' | 'vat' | 'factoring' | 'credit' | 'ap_extend' | 'throttle' | 'cliff' | 'survived';
  deltaCash: number;
  labelKo: string;
  labelEn: string;
}

export interface CashflowState {
  scenarioId: CashflowScenarioId;
  /** Continuous fractional day [0..90]. */
  dayFloat: number;
  /** Completed integer day [0..90]. */
  day: number;
  /** Live simulation speed in days per real second. */
  daysPerSec: number;
  paused: boolean;

  /** Tunable / active business parameters */
  baseDailySales: number;
  dailyGrowthRate: number;
  grossMargin: number;
  arDays: number;
  apDays: number;
  payrollAmount: number;
  vatRate: number;

  /** Live financial balances (M KRW) */
  cash: number;
  bookRevenue: number;
  bookProfit: number;
  arLocked: number;
  apPending: number;
  accruedVat: number;
  creditDebt: number;

  /** Instantaneous flow rates (M KRW / day) for GPU fluid velocity */
  lastInflow: number;
  lastOutflow: number;
  lastDailySales: number;
  lastCogsOut: number;

  /** CFO Tactical Levers */
  throttleActive: boolean;
  factoringCooldown: number;
  creditDrawsLeft: number;
  apExtended: boolean;

  /** Visual pulse timers (0..1) for GPU hydraulic bursts */
  factoringFlash: number;
  creditFlash: number;
  drainFlash: number;

  /** Outcome & Grade */
  status: 'running' | 'bankrupt_profitable' | 'bankrupt_loss' | 'survived';
  grade: 'S' | 'A' | 'B' | 'F' | null;

  /** Queues & history */
  arQueue: ScheduledFlow[];
  apQueue: ScheduledFlow[];
  history: DaySnapshot[];
  recentEvents: CashflowEvent[];
}

export interface CreateCashflowOptions {
  warmupDays?: number;
}

export function getScenario(id: CashflowScenarioId): CashflowScenario {
  return CASHFLOW_SCENARIOS.find((s) => s.id === id) ?? CASHFLOW_SCENARIOS[0];
}

export function createCashflowState(
  scenarioId: CashflowScenarioId,
  options: CreateCashflowOptions = {},
): CashflowState {
  const sc = getScenario(scenarioId);
  const state: CashflowState = {
    scenarioId: sc.id,
    dayFloat: 0,
    day: 0,
    daysPerSec: 2.6,
    paused: false,
    baseDailySales: sc.baseDailySales,
    dailyGrowthRate: sc.dailyGrowthRate,
    grossMargin: sc.grossMargin,
    arDays: sc.arDays,
    apDays: sc.apDays,
    payrollAmount: sc.payrollAmount,
    vatRate: sc.vatRate,
    cash: sc.initialCash,
    bookRevenue: 0,
    bookProfit: 0,
    arLocked: 0,
    apPending: 0,
    accruedVat: 0,
    creditDebt: 0,
    lastInflow: 0,
    lastOutflow: 0,
    lastDailySales: sc.baseDailySales,
    lastCogsOut: sc.baseDailySales * (1 - sc.grossMargin),
    throttleActive: false,
    factoringCooldown: 0,
    creditDrawsLeft: 2,
    apExtended: false,
    factoringFlash: 0,
    creditFlash: 0,
    drainFlash: 0,
    status: 'running',
    grade: null,
    arQueue: [],
    apQueue: [],
    history: [{ day: 0, cash: sc.initialCash, bookProfit: 0, arLocked: 0, dailySales: sc.baseDailySales }],
    recentEvents: [],
  };

  // Seed slight initial opening pipeline so Day 1 already has realistic working-capital motion
  const warmup = options.warmupDays ?? 0;
  for (let d = 0; d < warmup; d += 1) {
    if (state.status !== 'running') break;
    advanceOneDay(state);
  }
  state.dayFloat = state.day;

  return state;
}

function pushEvent(state: CashflowState, ev: CashflowEvent): void {
  state.recentEvents.unshift(ev);
  if (state.recentEvents.length > 6) {
    state.recentEvents.pop();
  }
}

/** Advances exactly 1 business day of double-entry accrual + cashflow accounting. */
export function advanceOneDay(state: CashflowState): void {
  if (state.status !== 'running') return;

  state.day += 1;
  const d = state.day;
  const sc = getScenario(state.scenarioId);

  // 1. Daily Customer Orders (exponential boom wave, throttled if Growth Brake is engaged)
  const throttleFactor = state.throttleActive ? 0.55 : 1.0;
  const dailySales = state.baseDailySales * Math.pow(1 + state.dailyGrowthRate, d) * throttleFactor;
  const dailyCogs = dailySales * (1 - state.grossMargin);
  const dailyInterest = state.creditDebt * 0.0025; // ~0.25%/day high-rate emergency working-capital line

  // Accrual P&L updates immediately on order shipment!
  const dailyOpExAccrual = state.payrollAmount / PAYROLL_INTERVAL;
  state.bookRevenue += dailySales;
  state.bookProfit += dailySales - dailyCogs - dailyOpExAccrual - dailyInterest;
  state.accruedVat += (dailySales - dailyCogs) * state.vatRate;
  state.lastDailySales = dailySales;

  // Enqueue Accounts Receivable (cash arrives after arDays) & Accounts Payable (cash leaves after apDays)
  state.arQueue.push({ dueDay: d + Math.max(1, Math.round(state.arDays)), amount: dailySales });
  state.apQueue.push({ dueDay: d + Math.max(1, Math.round(state.apDays)), amount: dailyCogs });

  // 2. Collect matured Accounts Receivable into Cash Vault
  let inflow = 0;
  for (let i = state.arQueue.length - 1; i >= 0; i -= 1) {
    if (state.arQueue[i].dueDay <= d) {
      inflow += state.arQueue[i].amount;
      state.arQueue.splice(i, 1);
    }
  }

  // 3. Pay matured Accounts Payable (suppliers / raw materials / inventory)
  let cogsOut = 0;
  for (let i = state.apQueue.length - 1; i >= 0; i -= 1) {
    if (state.apQueue[i].dueDay <= d) {
      cogsOut += state.apQueue[i].amount;
      state.apQueue.splice(i, 1);
    }
  }

  let outflow = cogsOut + dailyInterest;

  // 4. Scheduled Payroll & Fixed Rent every 15 days
  if (d % PAYROLL_INTERVAL === 0) {
    outflow += state.payrollAmount;
    state.drainFlash = 1.0;
    pushEvent(state, {
      day: d,
      kind: 'payroll',
      deltaCash: -state.payrollAmount,
      labelKo: `Day ${d} 급여·임대료 정산 (-${state.payrollAmount.toFixed(0)}M)`,
      labelEn: `Day ${d} Payroll & Rent (-$${state.payrollAmount.toFixed(0)}K)`,
    });
  }

  // 5. Quarterly VAT / Tax Bomb on Day 45 & Day 80
  if (VAT_DAYS.includes(d) && state.accruedVat > 1) {
    const vatDue = Math.round(state.accruedVat * 10) / 10;
    outflow += vatDue;
    state.accruedVat = 0;
    state.drainFlash = 1.0;
    pushEvent(state, {
      day: d,
      kind: 'vat',
      deltaCash: -vatDue,
      labelKo: `Day ${d} 부가세·세금 납부 폭탄 (-${vatDue.toFixed(1)}M)`,
      labelEn: `Day ${d} VAT & Tax Settlement (-$${vatDue.toFixed(1)}K)`,
    });
  }

  // Apply cash flow delta
  state.cash += inflow - outflow;
  state.lastInflow = inflow;
  state.lastOutflow = outflow;
  state.lastCogsOut = cogsOut;

  // Recompute locked AR & pending AP totals
  state.arLocked = state.arQueue.reduce((acc, item) => acc + item.amount, 0);
  state.apPending = state.apQueue.reduce((acc, item) => acc + item.amount, 0);

  if (state.factoringCooldown > 0) {
    state.factoringCooldown = Math.max(0, state.factoringCooldown - 1);
  }

  state.history.push({
    day: d,
    cash: state.cash,
    bookProfit: state.bookProfit,
    arLocked: state.arLocked,
    dailySales,
  });

  // Check Cliff / Survival conditions (Sandbox never terminates so CFOs can explore negative cliffs freely)
  if (!sc.isSandbox && state.cash <= 0) {
    state.status = state.bookProfit > 0 ? 'bankrupt_profitable' : 'bankrupt_loss';
    state.grade = 'F';
    state.drainFlash = 1.0;
    pushEvent(state, {
      day: d,
      kind: 'cliff',
      deltaCash: 0,
      labelKo:
        state.bookProfit > 0
          ? `Day ${d} 흑자도산! 장부 +${state.bookProfit.toFixed(0)}M 흑자지만 현금 바닥`
          : `Day ${d} 현금 고갈로 부도 발생`,
      labelEn:
        state.bookProfit > 0
          ? `Day ${d} PROFITABLE BANKRUPTCY! +$${state.bookProfit.toFixed(0)}K profit, $0 cash`
          : `Day ${d} Cash depleted — insolvency`,
    });
    return;
  }

  if (d >= TOTAL_DAYS) {
    state.status = 'survived';
    const netWorthScore = state.cash + state.bookProfit - state.creditDebt * 1.15;
    state.grade = netWorthScore >= 240 && state.creditDebt === 0 ? 'S' : netWorthScore >= 130 ? 'A' : 'B';
    pushEvent(state, {
      day: d,
      kind: 'survived',
      deltaCash: 0,
      labelKo: `90일 생존 성공! (등급 ${state.grade} · 현금 ${state.cash.toFixed(0)}M)`,
      labelEn: `Survived 90 Days! (Grade ${state.grade} · Cash $${state.cash.toFixed(0)}K)`,
    });
  }
}

/** Smooth continuous frame step (advances fractional dayFloat and visual flashes). */
export function stepCashflowState(state: CashflowState, rawDt: number): void {
  const dt = Math.min(Math.max(rawDt, 0), 0.05);
  state.factoringFlash = Math.max(0, state.factoringFlash - dt * 1.8);
  state.creditFlash = Math.max(0, state.creditFlash - dt * 1.8);
  state.drainFlash = Math.max(0, state.drainFlash - dt * 1.6);

  if (state.paused || state.status !== 'running') return;

  state.dayFloat = Math.min(TOTAL_DAYS, state.dayFloat + state.daysPerSec * dt);
  while (state.day < Math.floor(state.dayFloat) && state.status === 'running') {
    advanceOneDay(state);
  }
}

/** CFO Lever 1: Early-Payment Discount / AR Factoring — convert 45% of locked AR to cash at a 4.5% haircut. */
export function applyEarlyPayFactoring(state: CashflowState): boolean {
  if (state.status !== 'running' || state.factoringCooldown > 0 || state.arLocked < 10) return false;
  let pulled = 0;
  for (let i = 0; i < state.arQueue.length; i += 1) {
    const slice = state.arQueue[i].amount * 0.45;
    state.arQueue[i].amount -= slice;
    pulled += slice;
  }
  const fee = pulled * 0.045;
  const netCash = pulled - fee;
  state.cash += netCash;
  state.bookProfit -= fee;
  state.arLocked = state.arQueue.reduce((acc, item) => acc + item.amount, 0);
  state.factoringCooldown = 12;
  state.factoringFlash = 1.0;
  pushEvent(state, {
    day: state.day,
    kind: 'factoring',
    deltaCash: netCash,
    labelKo: `조기결제 할인 실행 (+${netCash.toFixed(1)}M 즉시 회수 · 수수료 -${fee.toFixed(1)}M)`,
    labelEn: `AR Factoring Executed (+$${netCash.toFixed(1)}K cash · -$${fee.toFixed(1)}K fee)`,
  });
  return true;
}

/** CFO Lever 2: Draw Emergency Working-Capital Credit Line (+42M instant cash, adds daily interest). */
export function applyCreditLineDraw(state: CashflowState): boolean {
  if (state.status !== 'running' || state.creditDrawsLeft <= 0) return false;
  const draw = 42;
  state.cash += draw;
  state.creditDebt += draw;
  state.creditDrawsLeft -= 1;
  state.creditFlash = 1.0;
  pushEvent(state, {
    day: state.day,
    kind: 'credit',
    deltaCash: draw,
    labelKo: `운전자본 마이너스 통장 인출 (+${draw}M · 일 이자 발생)`,
    labelEn: `Working-Capital Credit Line Drawn (+$${draw}K · daily interest)`,
  });
  return true;
}

/** CFO Lever 3: Toggle Growth Brake — cuts order intake & upfront COGS outflow by 45%. */
export function toggleGrowthThrottle(state: CashflowState): void {
  if (state.status !== 'running') return;
  state.throttleActive = !state.throttleActive;
  pushEvent(state, {
    day: state.day,
    kind: 'throttle',
    deltaCash: 0,
    labelKo: state.throttleActive ? '성장 브레이크 ON (선결제 출혈 45% 감축)' : '성장 브레이크 해제 (정상 수주 복귀)',
    labelEn: state.throttleActive ? 'Growth Brake ON (45% less upfront COGS)' : 'Growth Brake OFF (full order intake)',
  });
}

/** CFO Lever 4: Negotiate Supplier AP Terms (+18 days payment extension, once per run). */
export function applySupplierExtension(state: CashflowState): boolean {
  if (state.status !== 'running' || state.apExtended) return false;
  state.apExtended = true;
  state.apDays += 18;
  // Also defer existing unpaid supplier invoices by 10 days
  for (let i = 0; i < state.apQueue.length; i += 1) {
    state.apQueue[i].dueDay += 10;
  }
  state.creditFlash = 0.7;
  pushEvent(state, {
    day: state.day,
    kind: 'ap_extend',
    deltaCash: 0,
    labelKo: `공급사 결제일 협상 완료 (AP +18일 연장)`,
    labelEn: `Supplier Terms Extended (AP +18 days)`,
  });
  return true;
}

/** Returns the Cash Conversion Cycle (AR Days - AP Days): positive = working capital cash trap! */
export function getCashConversionCycle(state: CashflowState): number {
  return Math.round(state.arDays - state.apDays);
}

/** Days remaining until next Payroll or VAT drain. */
export function getNextDrainDays(state: CashflowState): { payrollIn: number; vatIn: number | null } {
  const nextPayroll = Math.ceil((state.day + 1) / PAYROLL_INTERVAL) * PAYROLL_INTERVAL;
  const payrollIn = Math.max(0, nextPayroll - state.day);
  const nextVat = VAT_DAYS.find((vd) => vd > state.day) ?? null;
  return {
    payrollIn,
    vatIn: nextVat !== null ? nextVat - state.day : null,
  };
}
