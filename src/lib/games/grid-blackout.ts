/**
 * Grid Blackout — Pure National Power Grid 60.00 Hz Swing-Equation & Blackout Defense Engine.
 *
 * Models real-time generation vs. demand balance (Nuclear baseload, Solar Duck Curve, LNG Gas
 * Peakers with realistic ramp rate, Grid Battery ESS with SOC limits, Pumped Hydro reserve,
 * Metro / AI Data Center / Semiconductor Fab loads), rotational inertia H, Under-Frequency
 * Load Shedding (UFLS), and 59.00 Hz / 61.00 Hz cascade blackout trips. Pure TS, zero DOM.
 */

export type GridScenarioId = 'duck_curve' | 'ai_surge' | 'plant_trip' | 'grid_lab';

export type EssMode = 'standby' | 'discharge' | 'charge';

export interface GridScenario {
  readonly id: GridScenarioId;
  readonly startHour: number;       // 14.0 = 14:00
  readonly endHour: number;         // 20.0 = 20:00 (6-hour crisis shift)
  readonly hoursPerSec: number;     // simulation time rate (e.g. 0.10 hr/s = 60s shift)
  readonly nuclearMw: number;
  readonly solarPeakMw: number;
  readonly initialGasTargetMw: number;
  readonly initialEssSoc: number;   // 0..100%
  readonly tripAtHour: number | null;
  readonly tripLossMw: number;
  readonly aiSpikePeakMw: number;
  readonly isSandbox: boolean;
  readonly name: { readonly ko: string; readonly en: string };
  readonly subtitle: { readonly ko: string; readonly en: string };
}

export const NOMINAL_HZ = 60.0;
export const BLACKOUT_LOW_HZ = 59.0;
export const BLACKOUT_HIGH_HZ = 61.0;

export const GRID_SCENARIOS: readonly GridScenario[] = [
  {
    id: 'duck_curve',
    startHour: 14.0,
    endHour: 20.0,
    hoursPerSec: 0.1,
    nuclearMw: 1450,
    solarPeakMw: 1320,
    initialGasTargetMw: 350,
    initialEssSoc: 82,
    tripAtHour: null,
    tripLossMw: 0,
    aiSpikePeakMw: 120,
    isSandbox: false,
    name: { ko: '태양광 덕 커브', en: 'Solar Duck Curve' },
    subtitle: {
      ko: '오후 5시 일몰과 함께 태양광 1,300MW가 급락하고 저녁 부하가 치솟습니다! LNG 증발과 ESS 방전으로 60.00Hz를 사수하세요.',
      en: 'Sunset wipes out 1,300 MW of solar right as evening demand surges—ramp LNG and fire ESS to hold 60.00 Hz.',
    },
  },
  {
    id: 'ai_surge',
    startHour: 14.0,
    endHour: 20.0,
    hoursPerSec: 0.1,
    nuclearMw: 1350,
    solarPeakMw: 950,
    initialGasTargetMw: 650,
    initialEssSoc: 88,
    tripAtHour: null,
    tripLossMw: 0,
    aiSpikePeakMw: 780,
    isSandbox: false,
    name: { ko: 'AI 데이터센터 폭주', en: 'AI Data Center Surge' },
    subtitle: {
      ko: '초거대 AI 학습 클러스터가 +780MW 돌발 피크를 반복합니다! 밀리초 ESS 방전과 양수발전으로 주파수 붕괴를 막으세요.',
      en: 'Massive synchronized AI training clusters slam the grid with +780 MW step shocks—catch every dip with ESS.',
    },
  },
  {
    id: 'plant_trip',
    startHour: 14.0,
    endHour: 20.0,
    hoursPerSec: 0.1,
    nuclearMw: 1650,
    solarPeakMw: 780,
    initialGasTargetMw: 450,
    initialEssSoc: 85,
    tripAtHour: 15.35,
    tripLossMw: 1050,
    aiSpikePeakMw: 180,
    isSandbox: false,
    name: { ko: '원전 1기 불시 정지', en: 'N-1 Nuclear Trip' },
    subtitle: {
      ko: '15:20 원전 1기(1,050MW)가 갑자기 탈락합니다! ESS 비상 방전·양수발전·순환 단전으로 연쇄 대정전을 막으세요.',
      en: 'A 1,050 MW baseload nuclear unit trips offline at 15:20—deploy ESS, Pumped Hydro, and LNG fast to stop cascade collapse!',
    },
  },
  {
    id: 'grid_lab',
    startHour: 14.0,
    endHour: 20.0,
    hoursPerSec: 0.08,
    nuclearMw: 1400,
    solarPeakMw: 1200,
    initialGasTargetMw: 500,
    initialEssSoc: 90,
    tripAtHour: null,
    tripLossMw: 0,
    aiSpikePeakMw: 220,
    isSandbox: true,
    name: { ko: '전력계통 실험실', en: 'Grid Inertia Sandbox' },
    subtitle: {
      ko: '정전 종료 없는 자유 실험실 — 태양광 비중·AI 부하·LNG 출력·계통 관성(H)을 조절해 60Hz 주파수 물리를 실험하세요.',
      en: 'Blackout-free sandbox — tune renewable share, AI cluster load, LNG output, and rotational inertia H live.',
    },
  },
];

export interface GridEvent {
  id: number;
  kind: 'trip' | 'surge' | 'sunset' | 'hydro' | 'shed' | 'blackout' | 'defended';
  textKo: string;
  textEn: string;
}

export interface GridState {
  scenarioId: GridScenarioId;
  hour: number;            // 14.0 .. 20.0
  elapsedSec: number;
  paused: boolean;

  /** Live 60Hz Grid State */
  frequencyHz: number;
  rocofHzPerSec: number;   // Rate of Change of Frequency (df/dt)
  inertiaH: number;        // System rotational inertia constant (2.5 .. 8.0)

  /** Generation MW */
  nuclearMw: number;
  nuclearTripped: boolean;
  solarMw: number;
  solarScale: number;      // sandbox tunable 0..1.5
  gasMw: number;
  gasTargetMw: number;     // 0 .. 2200 MW
  essMode: EssMode;
  essMw: number;           // + discharge, - charge
  essSocPct: number;       // 0 .. 100%
  hydroActiveSec: number;  // >0 when pumped hydro emergency boost is active
  hydroCooldownSec: number;
  hydroMw: number;

  /** Load MW */
  metroMw: number;
  aiDcMw: number;
  aiLoadScale: number;     // sandbox tunable 0.4..2.0
  fabMw: number;
  loadShedActive: boolean;

  /** Totals & Telemetry */
  totalGenMw: number;
  totalLoadMw: number;
  netBalanceMw: number;
  outOfBandSec: number;    // consecutive seconds outside 59.0..61.0 Hz
  stabilityScore: number;  // 0..100
  status: 'running' | 'blackout_low' | 'blackout_high' | 'defended';
  grade: 'S' | 'A' | 'B' | 'F' | null;

  freqHistory: number[];   // last 70 Hz samples
  events: GridEvent[];
  nextId: number;
  historyAccum: number;
}

export interface CreateGridOptions {
  warmupSec?: number;
}

export function getGridScenario(id: GridScenarioId): GridScenario {
  return GRID_SCENARIOS.find((s) => s.id === id) ?? GRID_SCENARIOS[0];
}

function pushEvent(state: GridState, kind: GridEvent['kind'], textKo: string, textEn: string): void {
  state.events.unshift({ id: state.nextId++, kind, textKo, textEn });
  if (state.events.length > 5) state.events.pop();
}

/** Smooth solar generation curve from 14:00 (bright afternoon) through 17:30 sunset cliff to 20:00 night. */
function computeSolarMw(hour: number, peakMw: number, scale: number): number {
  // Smooth sigmoid collapse centered around 17:10 (17.15)
  const sunsetDrop = 1 / (1 + Math.exp((hour - 17.15) * 2.45));
  const cloudRipple = 0.94 + 0.06 * Math.sin(hour * 7.5);
  return Math.max(25, peakMw * scale * sunsetDrop * cloudRipple);
}

/** Computes realistic evening Metro + AI Data Center + Semiconductor Fab load curves. */
function computeLoads(
  hour: number,
  sc: GridScenario,
  aiScale: number,
  loadShedActive: boolean,
): { metroMw: number; aiDcMw: number; fabMw: number } {
  // Metro surges smoothly as workers return home & turn on AC/EV chargers (16:30 -> 19:30)
  const eveningPeak = 1 / (1 + Math.exp(-(hour - 16.9) * 1.8));
  let metroMw = 1480 + eveningPeak * 640 + Math.sin(hour * 5.2) * 35;
  if (loadShedActive) metroMw = Math.max(950, metroMw - 420);

  // AI Data Center step-training waves (sharp spikes in ai_surge!)
  const pulse1 = Math.exp(-Math.pow((hour - 15.6) * 3.8, 2));
  const pulse2 = Math.exp(-Math.pow((hour - 17.4) * 3.4, 2));
  const pulse3 = Math.exp(-Math.pow((hour - 18.8) * 3.6, 2));
  const aiDcMw = (580 + sc.aiSpikePeakMw * Math.max(pulse1, pulse2, pulse3)) * aiScale;

  const fabMw = 790 + Math.sin(hour * 3.1) * 28;
  return { metroMw, aiDcMw, fabMw };
}

export function createGridState(scenarioId: GridScenarioId, options: CreateGridOptions = {}): GridState {
  const sc = getGridScenario(scenarioId);
  const solar0 = computeSolarMw(sc.startHour, sc.solarPeakMw, 1);
  const loads0 = computeLoads(sc.startHour, sc, 1, false);
  const initialTotalLoad = loads0.metroMw + loads0.aiDcMw + loads0.fabMw;
  // Auto-balance starting Gas output so the shift always begins cleanly right at 60.00 Hz!
  const balancedGas = Math.max(200, Math.min(1800, Math.round(initialTotalLoad - sc.nuclearMw - solar0)));

  const state: GridState = {
    scenarioId: sc.id,
    hour: sc.startHour,
    elapsedSec: 0,
    paused: false,
    frequencyHz: NOMINAL_HZ,
    rocofHzPerSec: 0,
    inertiaH: 5.2,
    nuclearMw: sc.nuclearMw,
    nuclearTripped: false,
    solarMw: solar0,
    solarScale: 1.0,
    gasMw: balancedGas,
    gasTargetMw: balancedGas,
    essMode: 'standby',
    essMw: 0,
    essSocPct: sc.initialEssSoc,
    hydroActiveSec: 0,
    hydroCooldownSec: 0,
    hydroMw: 0,
    metroMw: loads0.metroMw,
    aiDcMw: loads0.aiDcMw,
    aiLoadScale: 1.0,
    fabMw: loads0.fabMw,
    loadShedActive: false,
    totalGenMw: sc.nuclearMw + solar0 + balancedGas,
    totalLoadMw: initialTotalLoad,
    netBalanceMw: 0,
    outOfBandSec: 0,
    stabilityScore: 100,
    status: 'running',
    grade: null,
    freqHistory: [NOMINAL_HZ],
    events: [],
    nextId: 1,
    historyAccum: 0,
  };

  const warm = options.warmupSec ?? 0;
  const steps = Math.round(warm / 0.05);
  for (let i = 0; i < steps; i += 1) {
    if (state.status !== 'running') break;
    stepGridState(state, 0.05);
  }
  return state;
}

/** Operator Action 1: Adjust LNG Gas Peaker Target Output (+/- 300 MW). */
export function adjustGasTarget(state: GridState, deltaMw: number): void {
  if (state.status !== 'running') return;
  state.gasTargetMw = Math.max(0, Math.min(2400, state.gasTargetMw + deltaMw));
}

/** Operator Action 2: Set Grid Battery ESS Mode (discharge +650MW / standby / charge -350MW). */
export function setEssMode(state: GridState, mode: EssMode): void {
  if (state.status !== 'running') return;
  state.essMode = mode;
}

/** Operator Action 3: Trigger Pumped Hydro Emergency Reserve (+420 MW for 16s). */
export function triggerPumpedHydro(state: GridState): boolean {
  if (state.status !== 'running' || state.hydroActiveSec > 0 || state.hydroCooldownSec > 0) return false;
  state.hydroActiveSec = 16;
  state.hydroCooldownSec = 26;
  pushEvent(state, 'hydro', '💧 양수발전 비상 투입 (+420MW · 16초)', '💧 Pumped Hydro Reserve online (+420 MW)');
  return true;
}

/** Operator Action 4: Toggle Emergency Rolling Load Shedding (-420 MW Metro). */
export function toggleLoadShedding(state: GridState): void {
  if (state.status !== 'running') return;
  state.loadShedActive = !state.loadShedActive;
  pushEvent(
    state,
    'shed',
    state.loadShedActive ? '✂️ 수도권 긴급 순환 단전 실시 (-420MW)' : '⚡ 수도권 순환 단전 해제 (전력 복구)',
    state.loadShedActive ? '✂️ Emergency Rolling Load Shedding ON (-420 MW)' : '⚡ Metro Load Restored',
  );
}

/** Formats decimal hour (e.g. 17.5) as "17:30". */
export function formatGridClock(hour: number): string {
  const h = Math.floor(hour) % 24;
  const m = Math.floor((hour - Math.floor(hour)) * 60);
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

/** Advances the 60Hz Swing-Equation Power Grid simulation by `rawDt` seconds. */
export function stepGridState(state: GridState, rawDt: number): void {
  const dt = Math.min(Math.max(rawDt, 0), 0.05);
  if (state.paused || state.status !== 'running') return;

  const sc = getGridScenario(state.scenarioId);
  const prevHour = state.hour;
  state.elapsedSec += dt;
  state.hour = Math.min(sc.endHour, state.hour + sc.hoursPerSec * dt);

  // Check N-1 Nuclear Trip Event
  if (sc.tripAtHour !== null && !state.nuclearTripped && state.hour >= sc.tripAtHour) {
    state.nuclearTripped = true;
    state.nuclearMw = Math.max(250, sc.nuclearMw - sc.tripLossMw);
    pushEvent(
      state,
      'trip',
      `☢️ 원전 1기 불시 정지! (-${sc.tripLossMw}MW 즉시 탈락)`,
      `☢️ N-1 Nuclear Unit Trip! (-${sc.tripLossMw} MW lost)`,
    );
  }

  // Sunset alert cue on Duck Curve
  if (prevHour < 16.8 && state.hour >= 16.8 && sc.solarPeakMw >= 1000) {
    pushEvent(state, 'sunset', '🌅 일몰 덕 커브 진입 — 태양광 발전 급감!', '🌅 Sunset Duck Curve — Solar collapsing rapidly!');
  }

  // 1. Update Generation Sources
  state.solarMw = computeSolarMw(state.hour, sc.solarPeakMw, state.solarScale);

  // Realistic LNG turbine ramp rate (240 MW / real sec)
  const maxGasStep = 240 * dt;
  const gasDiff = state.gasTargetMw - state.gasMw;
  state.gasMw += Math.max(-maxGasStep, Math.min(maxGasStep, gasDiff));

  // Millisecond Grid Battery ESS with State-of-Charge tracking
  if (state.essMode === 'discharge' && state.essSocPct > 0.5) {
    state.essMw = 650;
    state.essSocPct = Math.max(0, state.essSocPct - dt * 5.2);
    if (state.essSocPct <= 0.5) {
      state.essMode = 'standby';
      state.essMw = 0;
    }
  } else if (state.essMode === 'charge' && state.essSocPct < 99.5) {
    state.essMw = -360;
    state.essSocPct = Math.min(100, state.essSocPct + dt * 3.4);
    if (state.essSocPct >= 99.5) {
      state.essMode = 'standby';
      state.essMw = 0;
    }
  } else {
    state.essMw = 0;
  }

  // Pumped Hydro Emergency Reserve
  if (state.hydroActiveSec > 0) {
    state.hydroActiveSec = Math.max(0, state.hydroActiveSec - dt);
    state.hydroMw = 420;
  } else {
    state.hydroMw = 0;
    state.hydroCooldownSec = Math.max(0, state.hydroCooldownSec - dt);
  }

  // 2. Update Loads
  const loads = computeLoads(state.hour, sc, state.aiLoadScale, state.loadShedActive);
  state.metroMw = loads.metroMw;
  state.aiDcMw = loads.aiDcMw;
  state.fabMw = loads.fabMw;

  state.totalGenMw = state.nuclearMw + state.solarMw + state.gasMw + state.essMw + state.hydroMw;
  state.totalLoadMw = state.metroMw + state.aiDcMw + state.fabMw;
  state.netBalanceMw = state.totalGenMw - state.totalLoadMw;

  // 3. Rotational Inertia H drops when zero-inertia solar makes up a high share of generation!
  const syncShare = Math.min(1, (state.nuclearMw + state.gasMw + state.hydroMw) / Math.max(500, state.totalGenMw));
  state.inertiaH = 2.4 + syncShare * 4.4;

  // 4. Generator Swing Equation: df/dt = (P_gen - P_load) / (2 * H * S_scale) - D * (f - 60)
  const damping = 0.42 * (state.frequencyHz - NOMINAL_HZ);
  const rocof = state.netBalanceMw / (2 * state.inertiaH * 235) - damping;
  state.rocofHzPerSec = rocof;
  state.frequencyHz = Math.max(58.4, Math.min(61.6, state.frequencyHz + rocof * dt));

  // Track stability score (penalizes wide frequency drift & load shedding)
  const drift = Math.abs(state.frequencyHz - NOMINAL_HZ);
  if (drift > 0.25) {
    state.stabilityScore = Math.max(0, state.stabilityScore - (drift - 0.25) * dt * 8);
  }
  if (state.loadShedActive) {
    state.stabilityScore = Math.max(0, state.stabilityScore - dt * 1.4);
  }

  // Record frequency history for oscilloscope
  state.historyAccum += dt;
  if (state.historyAccum >= 0.28) {
    state.historyAccum = 0;
    state.freqHistory.push(state.frequencyHz);
    if (state.freqHistory.length > 70) state.freqHistory.shift();
  }

  // Check Cascade Blackout thresholds (disabled in Sandbox Lab so users can experiment freely)
  if (!sc.isSandbox) {
    if (state.frequencyHz <= BLACKOUT_LOW_HZ || state.frequencyHz >= BLACKOUT_HIGH_HZ) {
      state.outOfBandSec += dt;
      if (state.outOfBandSec >= 0.85) {
        state.status = state.frequencyHz <= BLACKOUT_LOW_HZ ? 'blackout_low' : 'blackout_high';
        state.grade = 'F';
        pushEvent(
          state,
          'blackout',
          state.status === 'blackout_low'
            ? '💥 59.00Hz 붕괴 — 전국 연쇄 대정전(Blackout) 발생!'
            : '💥 61.00Hz 과주파수 — 발전기 보호 트립 대정전!',
          state.status === 'blackout_low'
            ? '💥 59.00 Hz BREACH — Nationwide Cascade Blackout!'
            : '💥 61.00 Hz OVER-FREQUENCY — Turbine Trip Blackout!',
        );
        return;
      }
    } else {
      state.outOfBandSec = Math.max(0, state.outOfBandSec - dt * 1.5);
    }

    if (state.hour >= sc.endHour) {
      state.status = 'defended';
      state.grade = state.stabilityScore >= 85 ? 'S' : state.stabilityScore >= 65 ? 'A' : 'B';
      pushEvent(
        state,
        'defended',
        `🏆 60.00Hz 대정전 방어 성공! (등급 ${state.grade})`,
        `🏆 Grid Defended at 60.00 Hz! (Grade ${state.grade})`,
      );
    }
  }
}
