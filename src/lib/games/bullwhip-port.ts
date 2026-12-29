/**
 * Bullwhip Port — Pure Deterministic MIT Beer-Game & Maritime Port Bottleneck Engine.
 *
 * Models real-world global supply-chain Bullwhip amplification across 4 coupled tiers:
 *   Factory Foundry -> Mega Container Port (Suez/Busan/LA) -> Regional Distributor -> Retail Store
 *
 * Core SCM Physics:
 * - Multi-week transit pipelines & port crane throughput caps create natural oscillation lag
 * - Panic over-ordering amplifies a small +15% retail step into a 3x-5x factory Bullwhip wave!
 * - True textbook Bullwhip Ratio = Var(Factory Orders) / Var(Retail Demand)
 * - 4 real-time SCM levers: Boost Order (+20%), Dampen Order (-20%), Share POS Data (kills info lag),
 *   Emergency Air Freight / Reroute (bypasses congested maritime port directly to Retail!)
 * - Zero DOM/WebGL imports for deterministic Vitest verification.
 */

export type PortScenarioId =
  | 'suez-evergreen'
  | 'holiday-viral'
  | 'chip-shortage'
  | 'free-scm-lab';

export type PortActionId =
  | 'order-up'
  | 'order-down'
  | 'toggle-pos'
  | 'air-freight';

export interface SupplyTier {
  id: 'factory' | 'port' | 'distributor' | 'retail';
  nameKo: string;
  nameEn: string;
  inventory: number; // TEU containers on hand
  targetInventory: number;
  backlog: number; // unfulfilled orders (stockout)
  orderRate: number; // current outgoing order TEU/wk
  throughput: number; // actual delivered TEU/wk
}

export interface PortHistoryPoint {
  week: number;
  retailDemand: number;
  distOrder: number;
  portFlow: number;
  factoryOrder: number;
  shipsWaiting: number;
}

export interface PortScenarioSpec {
  id: PortScenarioId;
  durationWeeks: number;
  weeksPerRealSec: number;
  baseDemand: number;
  demandSpikePct: number; // e.g., 0.35 = +35%
  portCapacity: number; // normal TEU/wk through mega port
  blockageStartWeek: number;
  blockageEndWeek: number;
  blockageCapFactor: number; // 0.30 = 70% blocked!
  panicGain: number; // how aggressively tiers amplify backlog into panic orders
  airBudgetMax: number;
  labelKo: string;
  labelEn: string;
  summaryKo: string;
  summaryEn: string;
}

export interface PortEvent {
  type:
    | 'order-up'
    | 'order-down'
    | 'pos-on'
    | 'pos-off'
    | 'air-freight'
    | 'canal-blocked'
    | 'canal-cleared'
    | 'stabilized'
    | 'gridlock';
  detail?: string;
}

export interface PortState {
  scenarioId: PortScenarioId;
  week: number;
  durationWeeks: number;
  graceTimer: number;
  paused: boolean;
  status: 'running' | 'stabilized' | 'gridlock';
  /** 4 Tiers in upstream-to-downstream order: [0]=Factory, [1]=Port, [2]=Distributor, [3]=Retail */
  tiers: [SupplyTier, SupplyTier, SupplyTier, SupplyTier];
  /** In-transit pipeline queues (3 discrete transit slots between each pair of tiers) */
  pipeFactoryToPort: [number, number, number];
  pipePortToDist: [number, number];
  pipeDistToRetail: [number, number];
  /** Player-controlled order policy multiplier on top of automated replenishment [0.35 .. 2.2] */
  orderPolicyMult: number;
  /** Real-time POS data sharing toggle across all 4 tiers (crushes Bullwhip distortion!) */
  posShared: boolean;
  /** Emergency Air Freight budget remaining */
  airBudget: number;
  airBudgetMax: number;
  airFlightTimer: number; // visual golden jet arc timer (seconds)
  posPulseTimer: number; // visual cyan POS data sync pulse
  /** Physical container ships anchored outside congested port */
  shipsWaiting: number;
  maxShipsGridlock: number;
  canalBlocked: boolean;
  canalAlertFired: boolean;
  /** Live consumer retail demand (TEU/wk) */
  retailDemand: number;
  /** Live textbook Bullwhip Ratio: smoothed amplitude ratio Factory / Retail */
  bullwhipRatio: number;
  /** Cumulative supply-chain cost ($K: holding + stockout + demurrage) */
  totalCostK: number;
  /** Cumulative retail fill rate (%) */
  fillRatePct: number;
  totalDemanded: number;
  totalFulfilled: number;
  history: PortHistoryPoint[];
  historyAccum: number;
  weekStepAccum: number;
  /** Sandbox sliders */
  labDemandShock: number; // 0..1.0
  labPanicGain: number; // 0.3..1.8
  labPortCapMult: number; // 0.4..1.5
  alertCode: 'none' | 'canal-jam' | 'bullwhip' | 'stockout';
}

export const PORT_SCENARIOS: readonly PortScenarioSpec[] = [
  {
    id: 'suez-evergreen',
    durationWeeks: 40,
    weeksPerRealSec: 0.52,
    baseDemand: 100,
    demandSpikePct: 0.25,
    portCapacity: 145,
    blockageStartWeek: 6,
    blockageEndWeek: 15,
    blockageCapFactor: 0.34,
    panicGain: 1.05,
    airBudgetMax: 4,
    labelKo: '수에즈 좌초 · 항만 마비',
    labelEn: 'Suez Canal Blockage',
    summaryKo: '6주차 운하 좌초로 항만 처리량이 1/3로 급감 — 패닉 발주와 선박 적체를 막아내세요',
    summaryEn: 'Canal blockage slashes port throughput by 66% — stop panic ordering & port gridlock',
  },
  {
    id: 'holiday-viral',
    durationWeeks: 40,
    weeksPerRealSec: 0.52,
    baseDemand: 100,
    demandSpikePct: 0.45,
    portCapacity: 190,
    blockageStartWeek: 99,
    blockageEndWeek: 99,
    blockageCapFactor: 1.0,
    panicGain: 1.38,
    airBudgetMax: 3,
    labelKo: '블랙프라이데이 채찍파동',
    labelEn: 'Holiday Bullwhip Wave',
    summaryKo: 'MIT 맥주게임 실사판 — 소매 수요 +45% 충격이 공장에 4배 채찍 파동으로 증폭됩니다',
    summaryEn: 'Classic MIT Beer Game — watch a +45% retail surge whip into a 4x factory swing',
  },
  {
    id: 'chip-shortage',
    durationWeeks: 40,
    weeksPerRealSec: 0.52,
    baseDemand: 100,
    demandSpikePct: 0.3,
    portCapacity: 120,
    blockageStartWeek: 4,
    blockageEndWeek: 13,
    blockageCapFactor: 0.45,
    panicGain: 1.25,
    airBudgetMax: 4,
    labelKo: '반도체 셧다운 · 이중발주',
    labelEn: 'Chip Double-Order Whip',
    summaryKo: '부품 부족 공포로 인한 이중 발주가 10주 뒤 창고 폭발로 돌아오는 공급망 역설',
    summaryEn: 'Shortage panic triggers double-ordering that boomerangs into warehouse glut',
  },
  {
    id: 'free-scm-lab',
    durationWeeks: 60,
    weeksPerRealSec: 0.52,
    baseDemand: 100,
    demandSpikePct: 0.3,
    portCapacity: 150,
    blockageStartWeek: 99,
    blockageEndWeek: 99,
    blockageCapFactor: 1.0,
    panicGain: 1.0,
    airBudgetMax: 6,
    labelKo: '자유 공급망 랩',
    labelEn: 'Free Supply-Chain Lab',
    summaryKo: '수요 충격·패닉 반응성·항만 처리력을 실시간 실험하는 SCM 시뮬레이션 랩',
    summaryEn: 'Tune demand shocks, panic gain & port capacity live on the Bullwhip oscilloscope',
  },
] as const;

export function getPortScenario(id: PortScenarioId): PortScenarioSpec {
  return PORT_SCENARIOS.find((s) => s.id === id) ?? PORT_SCENARIOS[0];
}

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

export function createPortState(scenarioId: PortScenarioId = 'suez-evergreen'): PortState {
  const spec = getPortScenario(scenarioId);
  const d = spec.baseDemand;
  const tiers: [SupplyTier, SupplyTier, SupplyTier, SupplyTier] = [
    {
      id: 'factory',
      nameKo: '글로벌 공장',
      nameEn: 'Factory',
      inventory: 180,
      targetInventory: 180,
      backlog: 0,
      orderRate: d * 1.12,
      throughput: d,
    },
    {
      id: 'port',
      nameKo: '컨테이너 항만',
      nameEn: 'Mega Port',
      inventory: 150,
      targetInventory: 150,
      backlog: 0,
      orderRate: d * 1.08,
      throughput: d,
    },
    {
      id: 'distributor',
      nameKo: '광역 물류센터',
      nameEn: 'Distributor',
      inventory: 140,
      targetInventory: 140,
      backlog: 0,
      orderRate: d * 1.04,
      throughput: d,
    },
    {
      id: 'retail',
      nameKo: '리테일 매장',
      nameEn: 'Retail',
      inventory: 120,
      targetInventory: 120,
      backlog: 0,
      orderRate: d,
      throughput: d,
    },
  ];

  const state: PortState = {
    scenarioId,
    week: 0,
    durationWeeks: spec.durationWeeks,
    graceTimer: 2.5,
    paused: false,
    status: 'running',
    tiers,
    pipeFactoryToPort: [d, d, d],
    pipePortToDist: [d, d],
    pipeDistToRetail: [d, d],
    orderPolicyMult: 1.0,
    posShared: false,
    airBudget: spec.airBudgetMax,
    airBudgetMax: spec.airBudgetMax,
    airFlightTimer: 0,
    posPulseTimer: 0,
    shipsWaiting: scenarioId === 'suez-evergreen' ? 6 : 2,
    maxShipsGridlock: 48,
    canalBlocked: false,
    canalAlertFired: false,
    retailDemand: d,
    bullwhipRatio: 1.15,
    totalCostK: 0,
    fillRatePct: 100,
    totalDemanded: 100,
    totalFulfilled: 100,
    history: [],
    historyAccum: 0,
    weekStepAccum: 0,
    labDemandShock: spec.demandSpikePct,
    labPanicGain: spec.panicGain,
    labPortCapMult: 1.0,
    alertCode: 'none',
  };

  // Seed 8 clean baseline history samples so the Bullwhip wave oscilloscope looks alive on frame 1
  for (let i = -7; i <= 0; i++) {
    state.history.push({
      week: i,
      retailDemand: d,
      distOrder: d * 1.02,
      portFlow: d,
      factoryOrder: d * 1.05,
      shipsWaiting: state.shipsWaiting,
    });
  }

  return state;
}

export function applyPortAction(state: PortState, action: PortActionId): PortEvent | null {
  if (state.status !== 'running') return null;

  if (action === 'order-up') {
    state.orderPolicyMult = clamp(Math.round((state.orderPolicyMult + 0.2) * 10) / 10, 0.4, 2.2);
    return { type: 'order-up', detail: `${Math.round(state.orderPolicyMult * 100)}%` };
  }

  if (action === 'order-down') {
    state.orderPolicyMult = clamp(Math.round((state.orderPolicyMult - 0.2) * 10) / 10, 0.4, 2.2);
    return { type: 'order-down', detail: `${Math.round(state.orderPolicyMult * 100)}%` };
  }

  if (action === 'toggle-pos') {
    state.posShared = !state.posShared;
    state.posPulseTimer = 1.0;
    return { type: state.posShared ? 'pos-on' : 'pos-off' };
  }

  if (action === 'air-freight') {
    if (state.airBudget <= 0) return null;
    state.airBudget -= 1;
    state.airFlightTimer = 2.4;
    // Emergency Air Freight + Port Reroute bypasses jammed sea lane directly to Retail & clears 9 waiting ships!
    const retail = state.tiers[3];
    const port = state.tiers[1];
    const airUnits = 95;
    if (retail.backlog > 0) {
      const cleared = Math.min(retail.backlog, airUnits);
      retail.backlog -= cleared;
      retail.inventory += airUnits - cleared;
    } else {
      retail.inventory += airUnits;
    }
    port.backlog = Math.max(0, port.backlog - 75);
    state.shipsWaiting = Math.max(0, state.shipsWaiting - 9);
    state.totalCostK += 45;
    return { type: 'air-freight', detail: `${state.airBudget}/${state.airBudgetMax}` };
  }

  return null;
}

function computeBullwhipRatio(history: PortHistoryPoint[]): number {
  if (history.length < 4) return 1.0;
  const slice = history.slice(-28);
  const meanR = slice.reduce((a, p) => a + p.retailDemand, 0) / slice.length;
  const meanF = slice.reduce((a, p) => a + p.factoryOrder, 0) / slice.length;
  const varR = slice.reduce((a, p) => a + (p.retailDemand - meanR) ** 2, 0) / slice.length;
  const varF = slice.reduce((a, p) => a + (p.factoryOrder - meanF) ** 2, 0) / slice.length;
  // Smooth baseline floor so small demand variance still shows textbook ratio cleanly
  const stdR = Math.max(Math.sqrt(varR), 6.0);
  const stdF = Math.sqrt(varF);
  return clamp(Math.max(1.0, stdF / stdR), 1.0, 6.5);
}

export function stepPortState(state: PortState, rawDt: number): PortEvent[] {
  const events: PortEvent[] = [];
  if (state.paused || state.status !== 'running') return events;

  const dt = clamp(rawDt, 0, 0.12);
  const spec = getPortScenario(state.scenarioId);
  const dW = dt * spec.weeksPerRealSec;

  state.week += dW;
  state.graceTimer = Math.max(0, state.graceTimer - dt);
  state.airFlightTimer = Math.max(0, state.airFlightTimer - dt);
  state.posPulseTimer = Math.max(0, state.posPulseTimer - dt * 1.4);

  const shockPct = state.scenarioId === 'free-scm-lab' ? state.labDemandShock : spec.demandSpikePct;
  const panicGain = state.scenarioId === 'free-scm-lab' ? state.labPanicGain : spec.panicGain;
  const portMult = state.scenarioId === 'free-scm-lab' ? state.labPortCapMult : 1.0;

  // Canal / Port blockage window check
  const nowBlocked =
    state.week >= spec.blockageStartWeek && state.week <= spec.blockageEndWeek;
  if (nowBlocked && !state.canalBlocked) {
    state.canalBlocked = true;
    if (!state.canalAlertFired) {
      state.canalAlertFired = true;
      events.push({ type: 'canal-blocked' });
    }
  } else if (!nowBlocked && state.canalBlocked) {
    state.canalBlocked = false;
    events.push({ type: 'canal-cleared' });
  }

  // Consumer demand wave: starts steady, then steps up with seasonal pulse
  const stepOn = state.week >= 2.5 ? 1 : 0;
  const wave = Math.sin(state.week * 0.45) * 8;
  state.retailDemand = clamp(spec.baseDemand * (1 + shockPct * stepOn) + wave, 60, 260);

  // Advance discrete weekly supply-chain pipelines every 0.5 simulated weeks for crisp Beer-Game lag
  state.weekStepAccum += dW;
  while (state.weekStepAccum >= 0.5) {
    state.weekStepAccum -= 0.5;
    const stepFrac = 0.5;
    const [factory, port, dist, retail] = state.tiers;

    // 1. Arrivals from maritime & inland transit pipes
    const arriveRetail = state.pipeDistToRetail[1] * stepFrac;
    state.pipeDistToRetail[1] = state.pipeDistToRetail[0];

    const arriveDist = state.pipePortToDist[1] * stepFrac;
    state.pipePortToDist[1] = state.pipePortToDist[0];

    const arrivePort = state.pipeFactoryToPort[2] * stepFrac;
    state.pipeFactoryToPort[2] = state.pipeFactoryToPort[1];
    state.pipeFactoryToPort[1] = state.pipeFactoryToPort[0];

    retail.inventory += arriveRetail;
    dist.inventory += arriveDist;
    port.inventory += arrivePort;

    // 2. Retail fulfills consumer demand
    const demandStep = state.retailDemand * stepFrac;
    const retailTotalNeed = demandStep + retail.backlog;
    const retailShipped = Math.min(retail.inventory, retailTotalNeed);
    retail.inventory -= retailShipped;
    retail.backlog = Math.max(0, retailTotalNeed - retailShipped);
    retail.throughput = retailShipped / stepFrac;
    state.totalDemanded += demandStep;
    state.totalFulfilled += Math.min(demandStep, retailShipped);

    // 3. Ordering rules — POS Sharing eliminates panic over-amplification!
    const effPanic = state.posShared ? panicGain * 0.24 : panicGain;
    const baseSignal = state.posShared ? state.retailDemand : retail.orderRate;

    const retailGap = (retail.targetInventory - retail.inventory) + retail.backlog * (1.25 * effPanic);
    retail.orderRate = clamp(
      (state.retailDemand + retailGap * 0.36 * effPanic) * state.orderPolicyMult,
      25,
      420,
    );

    // Distributor fulfills Retail order
    const distNeed = retail.orderRate * stepFrac + dist.backlog;
    const distShip = Math.min(dist.inventory, distNeed);
    dist.inventory -= distShip;
    dist.backlog = Math.max(0, distNeed - distShip);
    dist.throughput = distShip / stepFrac;
    state.pipeDistToRetail[0] = dist.throughput;

    const distGap = (dist.targetInventory - dist.inventory) + dist.backlog * (1.35 * effPanic);
    dist.orderRate = clamp(
      (state.posShared ? state.retailDemand : retail.orderRate) + distGap * 0.42 * effPanic,
      25,
      480,
    );

    // Mega Port fulfills Distributor order — capped by physical crane / canal throughput!
    const effPortCap =
      spec.portCapacity * portMult * (state.canalBlocked ? spec.blockageCapFactor : 1.0);
    const portNeed = dist.orderRate * stepFrac + port.backlog;
    const portMaxShip = effPortCap * stepFrac;
    const portShip = Math.min(port.inventory, portNeed, portMaxShip);
    port.inventory -= portShip;
    port.backlog = Math.max(0, portNeed - portShip);
    port.throughput = portShip / stepFrac;
    state.pipePortToDist[0] = port.throughput;

    // Container ships queue outside Mega Port proportional to port backlog & severe berth overflow!
    const targetShips = clamp(
      (port.backlog * 0.14) + Math.max(0, port.inventory - 360) * 0.045 + (state.canalBlocked ? 12 : 1),
      0,
      60,
    );
    state.shipsWaiting += (targetShips - state.shipsWaiting) * 0.28;

    const portGap = (port.targetInventory - port.inventory) + port.backlog * (1.35 * effPanic);
    port.orderRate = clamp(
      (state.posShared ? baseSignal : dist.orderRate) + portGap * 0.44 * effPanic,
      20,
      540,
    );

    // Global Factory production order (whiplash apex!)
    const facGap = (factory.targetInventory - factory.inventory) + port.backlog * (0.45 * effPanic);
    factory.orderRate = clamp(
      (state.posShared ? baseSignal : port.orderRate) * (0.45 + 0.55 * state.orderPolicyMult) +
        facGap * 0.35 * effPanic,
      20,
      620,
    );
    factory.throughput = clamp(factory.orderRate, 20, 480);
    factory.inventory = clamp(
      factory.inventory + (factory.targetInventory - factory.inventory) * 0.15 + (factory.orderRate - dist.orderRate) * 0.08,
      30,
      700,
    );
    state.pipeFactoryToPort[0] = factory.throughput;

    // Operating costs ($K): holding + stockout + ship demurrage
    const holdCost =
      (factory.inventory + port.inventory + dist.inventory + retail.inventory) * 0.012;
    const stockoutCost = (retail.backlog * 0.12 + dist.backlog * 0.06);
    const demurrageCost = state.shipsWaiting * 0.85;
    state.totalCostK += (holdCost + stockoutCost + demurrageCost) * stepFrac;
    state.fillRatePct = clamp((state.totalFulfilled / Math.max(state.totalDemanded, 1)) * 100, 0, 100);
  }

  // Record history wave
  state.historyAccum += dW;
  if (state.historyAccum >= 0.4) {
    state.historyAccum = 0;
    state.history.push({
      week: state.week,
      retailDemand: state.retailDemand,
      distOrder: state.tiers[2].orderRate,
      portFlow: state.tiers[1].throughput,
      factoryOrder: state.tiers[0].orderRate,
      shipsWaiting: state.shipsWaiting,
    });
    if (state.history.length > 96) state.history.shift();
    state.bullwhipRatio = computeBullwhipRatio(state.history);
  }

  // Alert priority
  if (state.canalBlocked || state.shipsWaiting > 26) state.alertCode = 'canal-jam';
  else if (state.bullwhipRatio > 2.4) state.alertCode = 'bullwhip';
  else if (state.tiers[3].backlog > 80) state.alertCode = 'stockout';
  else state.alertCode = 'none';

  // End conditions
  if (state.graceTimer <= 0 && state.shipsWaiting >= state.maxShipsGridlock) {
    state.status = 'gridlock';
    events.push({ type: 'gridlock' });
  } else if (state.week >= state.durationWeeks) {
    state.status = 'stabilized';
    events.push({ type: 'stabilized' });
  }

  return events;
}
