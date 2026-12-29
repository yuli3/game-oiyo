/**
 * Epidemic Net — Pure Deterministic SEIR-V Network Topology & Super-Spreader Simulator.
 *
 * Models real-world urban & global epidemic dynamics:
 * - 22-node hub-and-spoke + small-world transit network (Airports, Mega-Hubs, Metro, Suburbs)
 * - Coupled per-node S-E-I-R-V differential equations with cross-edge transit transmission
 * - Real-time Effective Reproduction Number (Rt) & "Flatten the Curve" ICU Bed Ceiling
 * - 4 public health levers: Ring Vaccine, Hub Quarantine, Contact Trace, Field ICU Surge
 * - Zero DOM/WebGL imports for deterministic Vitest verification.
 */

export type EpiScenarioId =
  | 'airport-zero'
  | 'subway-rush'
  | 'stealth-variant'
  | 'free-epi-lab';

export type NodeRole = 'airport' | 'hub' | 'metro' | 'suburb';

export type EpiActionId = 'ring-vax' | 'quarantine' | 'trace' | 'field-icu';

export interface EpiNode {
  id: number;
  code: string;
  nameKo: string;
  nameEn: string;
  role: NodeRole;
  /** Normalized map position in [0.06..0.94] x [0.33..0.89] (bottom-up WebGL UV). */
  u: number;
  v: number;
  population: number; // relative weight (1.0 .. 4.0)
  degree: number;
  s: number; // Susceptible fraction [0..1]
  e: number; // Exposed (latent) fraction [0..1]
  i: number; // Infectious fraction [0..1]
  r: number; // Recovered fraction [0..1]
  vax: number; // Vaccinated fraction [0..1]
  quarantined: boolean;
  traceTimer: number; // active contact-tracing seconds remaining
  vaxFlash: number; // 0..1 emerald shockwave visual timer
  traceFlash: number; // 0..1 cyan radar sweep visual timer
}

export interface EpiEdge {
  from: number;
  to: number;
  weight: number; // transit volume multiplier (0.5 .. 1.6)
}

export interface EpiScenarioSpec {
  id: EpiScenarioId;
  durationDays: number;
  daysPerRealSec: number;
  baseBeta: number; // within-node transmission rate
  edgeBeta: number; // cross-hub spillover rate
  sigma: number; // incubation rate E -> I
  gamma: number; // recovery rate I -> R
  vaxRdDays: number; // days until steady vaccine supply ramps up
  initialVaxDoses: number;
  labelKo: string;
  labelEn: string;
  summaryKo: string;
  summaryEn: string;
}

export interface EpiEvent {
  type:
    | 'ring-vax'
    | 'quarantine-on'
    | 'quarantine-off'
    | 'trace'
    | 'field-icu'
    | 'vax-ready'
    | 'icu-breach'
    | 'contained'
    | 'collapse';
  nodeId?: number;
  detail?: string;
}

export interface EpiCurvePoint {
  day: number;
  exposedPct: number;
  infectedPct: number;
  vaxPct: number;
  icuPct: number;
}

export interface EpiState {
  scenarioId: EpiScenarioId;
  day: number;
  durationDays: number;
  graceTimer: number;
  paused: boolean;
  status: 'running' | 'contained' | 'collapse';
  selectedNode: number;
  nodes: EpiNode[];
  edges: EpiEdge[];
  vaxDoses: number;
  vaxMaxDoses: number;
  vaxRdProgress: number; // 0..1
  vaxRegenAccum: number;
  traceCooldown: number;
  fieldIcuDeployed: number;
  fieldIcuMax: number;
  /** ICU ceiling expressed as % of total population that can be actively infected simultaneously before beds overflow. */
  icuCapacityInfectedPct: number;
  icuLoadPct: number;
  icuPeakPct: number;
  icuOverloadDays: number;
  icuCollapseThresholdDays: number;
  publicTrust: number; // 0..100 (drops with excessive lockdowns)
  rt: number; // Effective reproduction number
  totalInfectedPct: number;
  totalExposedPct: number;
  totalVaxPct: number;
  totalRecoveredPct: number;
  cumulativeCasesPct: number;
  history: EpiCurvePoint[];
  historyAccum: number;
  /** Free lab tuning sliders */
  labBetaMult: number; // 0.4..2.0
  labIncubationMult: number; // 0.4..2.0
  labVaxSpeed: number; // 0.5..2.5
  alertCode: 'none' | 'super-spreader' | 'icu-overload' | 'stealth-wave';
}

export const EPI_SCENARIOS: readonly EpiScenarioSpec[] = [
  {
    id: 'airport-zero',
    durationDays: 60,
    daysPerRealSec: 0.72,
    baseBeta: 0.46,
    edgeBeta: 0.24,
    sigma: 0.28,
    gamma: 0.14,
    vaxRdDays: 10,
    initialVaxDoses: 4,
    labelKo: '국제공항 0번 환자',
    labelEn: 'Airport Patient Zero',
    summaryKo: '국제공항·철도 허브를 타고 폭증하는 슈퍼전파 — 허브 2곳 선제 봉쇄와 링 백신 승부',
    summaryEn: 'Hub-and-spoke super-spreader wave — cut transit hubs & deploy ring vaccination',
  },
  {
    id: 'subway-rush',
    durationDays: 60,
    daysPerRealSec: 0.72,
    baseBeta: 0.42,
    edgeBeta: 0.28,
    sigma: 0.24,
    gamma: 0.14,
    vaxRdDays: 12,
    initialVaxDoses: 3,
    labelKo: '출근길 지하철 환승망',
    labelEn: 'Subway Rush Cluster',
    summaryKo: '조밀한 수도권 환승역 스몰월드 네트워크 — 중환자실 곡선 평탄화(Flatten the Curve)',
    summaryEn: 'Dense commuter small-world transit web — flatten the ICU peak before beds overflow',
  },
  {
    id: 'stealth-variant',
    durationDays: 60,
    daysPerRealSec: 0.72,
    baseBeta: 0.52,
    edgeBeta: 0.26,
    sigma: 0.13,
    gamma: 0.13,
    vaxRdDays: 14,
    initialVaxDoses: 3,
    labelKo: '무증상 변이 바이러스',
    labelEn: 'Stealth Variant',
    summaryKo: '긴 잠복기(E) 뒤에 폭발하는 고전파 변이 — 선제 추적·격리와 백신 R&D 속도전',
    summaryEn: 'Long silent incubation followed by explosive Rt surge — trace Exposed hubs early',
  },
  {
    id: 'free-epi-lab',
    durationDays: 90,
    daysPerRealSec: 0.72,
    baseBeta: 0.44,
    edgeBeta: 0.24,
    sigma: 0.24,
    gamma: 0.14,
    vaxRdDays: 6,
    initialVaxDoses: 6,
    labelKo: '자유 역학 랩',
    labelEn: 'Free Epidemic Lab',
    summaryKo: '전파율(R0)·잠복기·백신 R&D 속도를 실시간 조작하는 네트워크 역학 샌드박스',
    summaryEn: 'Tune R0 transmission, latent incubation & vaccine rollout live on the network',
  },
] as const;

export function getEpiScenario(id: EpiScenarioId): EpiScenarioSpec {
  return EPI_SCENARIOS.find((s) => s.id === id) ?? EPI_SCENARIOS[0];
}

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

interface NodeBlueprint {
  code: string;
  nameKo: string;
  nameEn: string;
  role: NodeRole;
  u: number;
  v: number;
  population: number;
}

const NODE_BLUEPRINTS: readonly NodeBlueprint[] = [
  // 2 International Airports (West & South-East)
  { code: 'ICN', nameKo: '인천공항', nameEn: 'ICN Airport', role: 'airport', u: 0.16, v: 0.72, population: 3.4 },
  { code: 'PUS', nameKo: '부산항·공항', nameEn: 'Busan Port', role: 'airport', u: 0.84, v: 0.44, population: 3.0 },
  // 4 Mega Transit Hubs (Central Spine)
  { code: 'SEL', nameKo: '서울역 허브', nameEn: 'Seoul Hub', role: 'hub', u: 0.36, v: 0.76, population: 4.0 },
  { code: 'GNM', nameKo: '강남 환승', nameEn: 'Gangnam Hub', role: 'hub', u: 0.50, v: 0.65, population: 3.8 },
  { code: 'DJN', nameKo: '대전 분기점', nameEn: 'Daejeon Hub', role: 'hub', u: 0.54, v: 0.46, population: 2.8 },
  { code: 'PGY', nameKo: '판교 테크', nameEn: 'Pangyo Hub', role: 'hub', u: 0.66, v: 0.72, population: 3.0 },
  // 8 Metro Stations
  { code: 'GMP', nameKo: '김포', nameEn: 'Gimpo', role: 'metro', u: 0.24, v: 0.84, population: 2.0 },
  { code: 'HDG', nameKo: '홍대', nameEn: 'Hongdae', role: 'metro', u: 0.30, v: 0.63, population: 2.2 },
  { code: 'JMR', nameKo: '잠실', nameEn: 'Jamsil', role: 'metro', u: 0.60, v: 0.83, population: 2.1 },
  { code: 'SWN', nameKo: '수원', nameEn: 'Suwon', role: 'metro', u: 0.44, v: 0.52, population: 2.0 },
  { code: 'DGU', nameKo: '대구', nameEn: 'Daegu', role: 'metro', u: 0.73, v: 0.55, population: 2.3 },
  { code: 'GWJ', nameKo: '광주', nameEn: 'Gwangju', role: 'metro', u: 0.33, v: 0.39, population: 2.0 },
  { code: 'ULS', nameKo: '울산', nameEn: 'Ulsan', role: 'metro', u: 0.86, v: 0.60, population: 1.9 },
  { code: 'CJU', nameKo: '제주 링크', nameEn: 'Jeju Link', role: 'metro', u: 0.19, v: 0.40, population: 1.8 },
  // 8 Outer Suburbs / Industrial Districts
  { code: 'ILS', nameKo: '일산', nameEn: 'Ilsan', role: 'suburb', u: 0.13, v: 0.86, population: 1.4 },
  { code: 'SND', nameKo: '송도', nameEn: 'Songdo', role: 'suburb', u: 0.11, v: 0.55, population: 1.5 },
  { code: 'UJG', nameKo: '의정부', nameEn: 'Uijeongbu', role: 'suburb', u: 0.46, v: 0.88, population: 1.3 },
  { code: 'CCN', nameKo: '춘천', nameEn: 'Chuncheon', role: 'suburb', u: 0.76, v: 0.85, population: 1.2 },
  { code: 'GNG', nameKo: '강릉', nameEn: 'Gangneung', role: 'suburb', u: 0.90, v: 0.76, population: 1.2 },
  { code: 'CJG', nameKo: '청주', nameEn: 'Cheongju', role: 'suburb', u: 0.65, v: 0.39, population: 1.4 },
  { code: 'JNJ', nameKo: '전주', nameEn: 'Jeonju', role: 'suburb', u: 0.44, v: 0.36, population: 1.4 },
  { code: 'PHG', nameKo: '포항', nameEn: 'Pohang', role: 'suburb', u: 0.90, v: 0.49, population: 1.3 },
];

const EDGE_BLUEPRINTS: readonly [number, number, number][] = [
  // High-speed airport & hub backbone
  [0, 2, 1.55], [0, 6, 1.2], [0, 7, 1.15], [0, 15, 1.0], [0, 13, 1.25],
  [2, 3, 1.65], [2, 6, 1.1], [2, 7, 1.2], [2, 16, 1.0], [2, 9, 1.15],
  [3, 5, 1.55], [3, 8, 1.25], [3, 9, 1.25], [3, 4, 1.45],
  [4, 9, 1.1], [4, 10, 1.4], [4, 11, 1.2], [4, 19, 1.0], [4, 20, 1.0],
  [5, 8, 1.15], [5, 17, 0.95], [5, 10, 1.2],
  [1, 10, 1.45], [1, 12, 1.3], [1, 13, 1.15], [1, 19, 0.95], [1, 21, 1.0],
  // Regional commuter rings
  [6, 14, 0.95], [7, 15, 0.9], [8, 16, 0.9], [8, 17, 0.95], [17, 18, 0.9],
  [18, 12, 0.85], [10, 12, 1.1], [10, 21, 0.95], [12, 21, 0.9],
  [11, 13, 0.9], [11, 20, 1.0], [9, 19, 0.85],
];

export function createEpiState(scenarioId: EpiScenarioId = 'airport-zero'): EpiState {
  const spec = getEpiScenario(scenarioId);
  const edges: EpiEdge[] = EDGE_BLUEPRINTS.map(([from, to, weight]) => ({ from, to, weight }));
  const degrees = new Array(NODE_BLUEPRINTS.length).fill(0);
  for (const e of edges) {
    degrees[e.from] += 1;
    degrees[e.to] += 1;
  }

  const nodes: EpiNode[] = NODE_BLUEPRINTS.map((bp, id) => ({
    id,
    code: bp.code,
    nameKo: bp.nameKo,
    nameEn: bp.nameEn,
    role: bp.role,
    u: bp.u,
    v: bp.v,
    population: bp.population,
    degree: degrees[id],
    s: 1,
    e: 0,
    i: 0,
    r: 0,
    vax: 0,
    quarantined: false,
    traceTimer: 0,
    vaxFlash: 0,
    traceFlash: 0,
  }));

  // Seed dramatic Patient Zero outbreak right at frame 1 so player sees live network threat immediately
  if (scenarioId === 'subway-rush') {
    nodes[2].i = 0.22;
    nodes[2].e = 0.14;
    nodes[2].s = 0.64;
    nodes[3].e = 0.16;
    nodes[3].i = 0.06;
    nodes[3].s = 0.78;
    nodes[7].e = 0.10;
    nodes[7].s = 0.90;
  } else if (scenarioId === 'stealth-variant') {
    nodes[0].e = 0.28;
    nodes[0].i = 0.08;
    nodes[0].s = 0.64;
    nodes[2].e = 0.22;
    nodes[2].s = 0.78;
    nodes[3].e = 0.14;
    nodes[3].s = 0.86;
    nodes[1].e = 0.12;
    nodes[1].s = 0.88;
  } else {
    // airport-zero & free-epi-lab
    nodes[0].i = 0.28;
    nodes[0].e = 0.16;
    nodes[0].s = 0.56;
    nodes[2].e = 0.12;
    nodes[2].i = 0.05;
    nodes[2].s = 0.83;
    nodes[6].e = 0.08;
    nodes[6].s = 0.92;
  }

  const state: EpiState = {
    scenarioId,
    day: 0,
    durationDays: spec.durationDays,
    graceTimer: 2.5,
    paused: false,
    status: 'running',
    selectedNode: scenarioId === 'subway-rush' ? 2 : 0,
    nodes,
    edges,
    vaxDoses: spec.initialVaxDoses,
    vaxMaxDoses: 10,
    vaxRdProgress: scenarioId === 'free-epi-lab' ? 0.5 : 0.12,
    vaxRegenAccum: 0,
    traceCooldown: 0,
    fieldIcuDeployed: 0,
    fieldIcuMax: 3,
    icuCapacityInfectedPct: 16.5, // 16.5% active infected = 100% ICU beds full
    icuLoadPct: 0,
    icuPeakPct: 0,
    icuOverloadDays: 0,
    icuCollapseThresholdDays: 9.0,
    publicTrust: 94,
    rt: 2.15,
    totalInfectedPct: 0,
    totalExposedPct: 0,
    totalVaxPct: 0,
    totalRecoveredPct: 0,
    cumulativeCasesPct: 0,
    history: [],
    historyAccum: 0,
    labBetaMult: 1.0,
    labIncubationMult: 1.0,
    labVaxSpeed: 1.0,
    alertCode: 'super-spreader',
  };

  recomputeAggregates(state);
  state.history.push({
    day: 0,
    exposedPct: state.totalExposedPct,
    infectedPct: state.totalInfectedPct,
    vaxPct: state.totalVaxPct,
    icuPct: state.icuLoadPct,
  });

  return state;
}

export function selectNode(state: EpiState, nodeId: number): void {
  if (nodeId >= 0 && nodeId < state.nodes.length) {
    state.selectedNode = nodeId;
  }
}

export function getNeighbors(state: EpiState, nodeId: number): number[] {
  const out: number[] = [];
  for (const e of state.edges) {
    if (e.from === nodeId) out.push(e.to);
    else if (e.to === nodeId) out.push(e.from);
  }
  return out;
}

/** Execute one of the 4 public health command levers on the selected node / hospital system. */
export function applyEpiAction(
  state: EpiState,
  action: EpiActionId,
  nodeId: number = state.selectedNode,
): EpiEvent | null {
  if (state.status !== 'running') return null;
  const node = state.nodes[nodeId];
  if (!node && action !== 'field-icu') return null;

  if (action === 'ring-vax' && node) {
    if (state.vaxDoses <= 0) return null;
    state.vaxDoses -= 1;

    // Ring Vaccination immunizes susceptible population in the target hub + immediate connected ring!
    const applyVaxTo = (target: EpiNode, fraction: number) => {
      const moved = target.s * fraction;
      target.s = clamp(target.s - moved, 0, 1);
      target.vax = clamp(target.vax + moved, 0, 1);
      target.vaxFlash = 1.0;
    };

    applyVaxTo(node, 0.72);
    for (const nbId of getNeighbors(state, node.id)) {
      applyVaxTo(state.nodes[nbId], 0.34);
    }
    state.publicTrust = clamp(state.publicTrust + 2.5, 0, 100);
    recomputeAggregates(state);
    return { type: 'ring-vax', nodeId: node.id, detail: node.code };
  }

  if (action === 'quarantine' && node) {
    node.quarantined = !node.quarantined;
    if (node.quarantined) {
      // Locking down a major hub costs public trust, but severs all transit spillover
      const cost = node.role === 'airport' || node.role === 'hub' ? 7 : 4;
      state.publicTrust = clamp(state.publicTrust - cost, 15, 100);
      recomputeAggregates(state);
      return { type: 'quarantine-on', nodeId: node.id, detail: node.code };
    } else {
      state.publicTrust = clamp(state.publicTrust + 3, 0, 100);
      recomputeAggregates(state);
      return { type: 'quarantine-off', nodeId: node.id, detail: node.code };
    }
  }

  if (action === 'trace' && node) {
    if (state.traceCooldown > 0) return null;
    state.traceCooldown = 2.6;
    node.traceTimer = 11.0;
    node.traceFlash = 1.0;
    // Isolate 58% of hidden Exposed carriers & 28% of early Infectious right away!
    const cutE = node.e * 0.58;
    const cutI = node.i * 0.28;
    node.e = clamp(node.e - cutE, 0, 1);
    node.i = clamp(node.i - cutI, 0, 1);
    node.r = clamp(node.r + cutE + cutI, 0, 1);

    for (const nbId of getNeighbors(state, node.id)) {
      const nb = state.nodes[nbId];
      const nbCut = nb.e * 0.25;
      nb.e = clamp(nb.e - nbCut, 0, 1);
      nb.r = clamp(nb.r + nbCut, 0, 1);
      nb.traceFlash = 0.7;
    }
    recomputeAggregates(state);
    return { type: 'trace', nodeId: node.id, detail: node.code };
  }

  if (action === 'field-icu') {
    if (state.fieldIcuDeployed >= state.fieldIcuMax) return null;
    state.fieldIcuDeployed += 1;
    state.icuCapacityInfectedPct += 5.5;
    state.publicTrust = clamp(state.publicTrust + 4, 0, 100);
    recomputeAggregates(state);
    return { type: 'field-icu', detail: `${state.fieldIcuDeployed}/${state.fieldIcuMax}` };
  }

  return null;
}

function recomputeAggregates(state: EpiState): void {
  const spec = getEpiScenario(state.scenarioId);
  const betaMult = state.scenarioId === 'free-epi-lab' ? state.labBetaMult : 1.0;

  let popSum = 0;
  let sSum = 0;
  let eSum = 0;
  let iSum = 0;
  let rSum = 0;
  let vSum = 0;
  let rtWeightedNum = 0;
  let rtWeightedDen = 0;

  // Build open degree per node to compute accurate network effective Rt
  const openEdgeWeight = new Array(state.nodes.length).fill(0);
  for (const edge of state.edges) {
    if (!state.nodes[edge.from].quarantined && !state.nodes[edge.to].quarantined) {
      openEdgeWeight[edge.from] += edge.weight;
      openEdgeWeight[edge.to] += edge.weight;
    }
  }

  for (const n of state.nodes) {
    const w = n.population;
    popSum += w;
    sSum += n.s * w;
    eSum += n.e * w;
    iSum += n.i * w;
    rSum += n.r * w;
    vSum += n.vax * w;

    const traceFactor = n.traceTimer > 0 ? 0.52 : 1.0;
    const quarFactor = n.quarantined ? 0.55 : 1.0;
    const localBeta =
      (spec.baseBeta * betaMult * quarFactor +
        spec.edgeBeta * betaMult * openEdgeWeight[n.id] * 0.24) *
      traceFactor;
    const localRt = (localBeta * n.s) / Math.max(spec.gamma, 0.05);
    const activeW = (n.i + n.e * 0.5 + 0.02) * w;
    rtWeightedNum += localRt * activeW;
    rtWeightedDen += activeW;
  }

  const invPop = 1 / Math.max(popSum, 1);
  state.totalExposedPct = eSum * invPop * 100;
  state.totalInfectedPct = iSum * invPop * 100;
  state.totalRecoveredPct = rSum * invPop * 100;
  state.totalVaxPct = vSum * invPop * 100;
  state.cumulativeCasesPct = clamp((1 - (sSum + vSum) * invPop) * 100, 0, 100);
  state.rt = clamp(rtWeightedNum / Math.max(rtWeightedDen, 0.0001), 0, 5.5);

  state.icuLoadPct = (state.totalInfectedPct / Math.max(state.icuCapacityInfectedPct, 1)) * 100;
  if (state.icuLoadPct > state.icuPeakPct) {
    state.icuPeakPct = state.icuLoadPct;
  }
}

export function stepEpiState(state: EpiState, rawDt: number): EpiEvent[] {
  const events: EpiEvent[] = [];
  if (state.paused || state.status !== 'running') return events;

  const dt = clamp(rawDt, 0, 0.12);
  const spec = getEpiScenario(state.scenarioId);
  const dDays = dt * spec.daysPerRealSec;
  const betaMult = state.scenarioId === 'free-epi-lab' ? state.labBetaMult : 1.0;
  const incMult = state.scenarioId === 'free-epi-lab' ? state.labIncubationMult : 1.0;
  const vaxSpeed = state.scenarioId === 'free-epi-lab' ? state.labVaxSpeed : 1.0;

  state.day += dDays;
  state.graceTimer = Math.max(0, state.graceTimer - dt);
  state.traceCooldown = Math.max(0, state.traceCooldown - dt);

  // Vaccine R&D and automatic dose replenishment
  const prevRd = state.vaxRdProgress;
  state.vaxRdProgress = clamp(
    state.vaxRdProgress + (dDays / Math.max(spec.vaxRdDays, 2)) * vaxSpeed,
    0,
    1,
  );
  if (prevRd < 1 && state.vaxRdProgress >= 1) {
    state.vaxDoses = Math.min(state.vaxMaxDoses, state.vaxDoses + 3);
    events.push({ type: 'vax-ready' });
  }
  const regenPeriod = state.vaxRdProgress >= 1 ? 3.2 : 6.2;
  state.vaxRegenAccum += dDays * vaxSpeed;
  if (state.vaxRegenAccum >= regenPeriod) {
    state.vaxRegenAccum = 0;
    if (state.vaxDoses < state.vaxMaxDoses) {
      state.vaxDoses += 1;
    }
  }

  // Compute incoming cross-edge infection pressure simultaneously
  const incomingForce = new Array(state.nodes.length).fill(0);
  for (const edge of state.edges) {
    const a = state.nodes[edge.from];
    const b = state.nodes[edge.to];
    if (a.quarantined || b.quarantined) continue;
    const fA = (a.i + a.e * 0.32) * edge.weight;
    const fB = (b.i + b.e * 0.32) * edge.weight;
    incomingForce[edge.to] += fA;
    incomingForce[edge.from] += fB;
  }

  // Public trust slowly erodes when many hubs are locked down; recovers when open
  const quarCount = state.nodes.filter((n) => n.quarantined).length;
  const trustDrift = quarCount > 3 ? -(quarCount - 3) * 0.85 : quarCount === 0 ? 0.5 : -0.1;
  state.publicTrust = clamp(state.publicTrust + trustDrift * dDays, 15, 100);
  const complianceFactor = 1.0 + (100 - state.publicTrust) * 0.0045;

  // Step coupled SEIR-V ODE per node
  let activeQuarInfectedHub = false;
  for (let idx = 0; idx < state.nodes.length; idx++) {
    const n = state.nodes[idx];
    n.vaxFlash = Math.max(0, n.vaxFlash - dt * 1.9);
    n.traceFlash = Math.max(0, n.traceFlash - dt * 1.8);
    n.traceTimer = Math.max(0, n.traceTimer - dt);

    const traceCut = n.traceTimer > 0 ? 0.45 : 1.0;
    const quarCut = n.quarantined ? 0.58 : 1.0;

    const internalInf = spec.baseBeta * betaMult * complianceFactor * quarCut * traceCut * n.i;
    const externalInf =
      spec.edgeBeta * betaMult * complianceFactor * traceCut * incomingForce[idx] * 0.24;

    const newExposed = Math.min(n.s, (internalInf + externalInf) * n.s * dDays);
    const newInfected = Math.min(n.e, spec.sigma * incMult * n.e * dDays);
    const newRecovered = Math.min(n.i, spec.gamma * (n.traceTimer > 0 ? 1.35 : 1.0) * n.i * dDays);

    n.s = clamp(n.s - newExposed, 0, 1);
    n.e = clamp(n.e + newExposed - newInfected, 0, 1);
    n.i = clamp(n.i + newInfected - newRecovered, 0, 1);
    n.r = clamp(n.r + newRecovered, 0, 1);

    // Normalize minor floating drift
    const sum = n.s + n.e + n.i + n.r + n.vax;
    if (sum > 0) {
      n.s /= sum;
      n.e /= sum;
      n.i /= sum;
      n.r /= sum;
      n.vax /= sum;
    }

    if ((n.role === 'airport' || n.role === 'hub') && !n.quarantined && n.i > 0.14) {
      activeQuarInfectedHub = true;
    }
  }

  recomputeAggregates(state);

  // Track ICU overload breach
  if (state.graceTimer <= 0 && state.icuLoadPct > 100) {
    const wasZero = state.icuOverloadDays === 0;
    state.icuOverloadDays += dDays;
    if (wasZero) events.push({ type: 'icu-breach' });
  } else if (state.icuOverloadDays > 0) {
    state.icuOverloadDays = Math.max(0, state.icuOverloadDays - dDays * 0.35);
  }

  // Alert priority
  if (state.icuLoadPct > 100) state.alertCode = 'icu-overload';
  else if (state.totalExposedPct > 8.5) state.alertCode = 'stealth-wave';
  else if (activeQuarInfectedHub) state.alertCode = 'super-spreader';
  else state.alertCode = 'none';

  // Record history curve for lower Flatten-the-Curve WebGL oscilloscope
  state.historyAccum += dDays;
  if (state.historyAccum >= 0.45) {
    state.historyAccum = 0;
    state.history.push({
      day: state.day,
      exposedPct: state.totalExposedPct,
      infectedPct: state.totalInfectedPct,
      vaxPct: state.totalVaxPct,
      icuPct: state.icuLoadPct,
    });
    if (state.history.length > 140) state.history.shift();
  }

  // Win / Loss conditions
  if (state.icuOverloadDays >= state.icuCollapseThresholdDays) {
    state.status = 'collapse';
    events.push({ type: 'collapse' });
  } else if (
    state.day >= state.durationDays ||
    (state.day >= 14 && state.totalInfectedPct < 0.7 && state.totalExposedPct < 0.7)
  ) {
    state.status = 'contained';
    events.push({ type: 'contained' });
  }

  return events;
}
