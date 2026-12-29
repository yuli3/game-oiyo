/**
 * ER Triage — Pure Deterministic Emergency Medicine & KTAS Triage Physiology Engine.
 *
 * Models real-time emergency room golden-hour survival:
 * - 4 Resuscitation/Trauma Bays + Ambulance Intake Queue (KTAS 1 Red -> KTAS 4 Green)
 * - Continuous multi-vital physiology (HR, SpO2, SBP, Cardiac Rhythm, Stability %)
 * - Hidden "Silent Killer" walk-ins (e.g., Aortic Dissection / STEMI) that punish naive FIFO
 * - 4 clinical interventions: Defib 200J, Intubate O2, O-Neg Blood, Epinephrine
 * - Zero DOM/WebGL imports for deterministic unit testing and frame-independent stepping.
 */

export type ErScenarioId =
  | 'highway-pileup'
  | 'concert-crowd'
  | 'winter-black-ice'
  | 'free-er-lab';

export type KtasLevel = 1 | 2 | 3 | 4;

export type CardiacRhythm = 'sinus' | 'tachy' | 'vfib' | 'brady' | 'flatline';

export type InterventionId = 'defib' | 'oxygen' | 'blood' | 'epi';

export type PatientConditionKey =
  | 'hemorrhage'
  | 'vfib-arrest'
  | 'smoke-hypoxia'
  | 'anaphylaxis'
  | 'stemi'
  | 'pneumothorax'
  | 'hypothermia'
  | 'silent-aorta'
  | 'fracture'
  | 'laceration';

export interface ErPatient {
  id: number;
  code: string;
  ktas: KtasLevel;
  /** True clinical severity; silent killers masquerade as KTAS 3 until triaged/admitted. */
  trueKtas: KtasLevel;
  revealed: boolean;
  condition: PatientConditionKey;
  hr: number;
  spo2: number;
  sbp: number;
  stability: number; // 0 (Code Blue death) .. 100 (Stabilized & transferred)
  rhythm: CardiacRhythm;
  bleedRate: number; // SBP drop per sec if untreated
  hypoxiaRate: number; // SpO2 drop per sec if untreated
  arrhythmiaRisk: number; // probability density per sec of slipping into vfib
  oxygenBoostTimer: number; // seconds remaining of O2 support
  bloodBoostTimer: number; // seconds remaining of active transfusion
  epiBoostTimer: number; // seconds remaining of vasopressor effect
  shockFlash: number; // 0..1 visual flash for Defib 200J
  admitTime: number | null;
  waitTime: number;
  arrivalTime: number;
  /** Recommended primary action to hint clinical reasoning. */
  primaryNeed: InterventionId;
}

export interface ErScenarioSpec {
  id: ErScenarioId;
  durationSec: number;
  startMinuteOfDay: number; // e.g., 22:00 = 1320
  arrivalIntervalSec: number;
  severityScale: number; // 0.7..1.5
  epiMaxStock: number;
  maxLosses: number;
  labelKo: string;
  labelEn: string;
  summaryKo: string;
  summaryEn: string;
}

export interface ErEvent {
  type:
    | 'admit'
    | 'defib'
    | 'oxygen'
    | 'blood'
    | 'epi'
    | 'stabilized'
    | 'code-blue'
    | 'arrest'
    | 'silent-reveal'
    | 'victory'
    | 'overload';
  bayIndex?: number;
  patientCode?: string;
  detail?: string;
}

export interface ErState {
  scenarioId: ErScenarioId;
  timeSec: number;
  durationSec: number;
  graceTimer: number;
  paused: boolean;
  status: 'running' | 'victory' | 'overload';
  selectedBay: number; // 0..3
  bays: (ErPatient | null)[];
  queue: ErPatient[];
  nextPatientId: number;
  spawnTimer: number;
  defibCooldown: number;
  epiStock: number;
  epiMaxStock: number;
  epiRegenTimer: number;
  savedCount: number;
  lostCount: number;
  maxLosses: number;
  triageCorrect: number;
  triageTotal: number;
  totalDoorToTreatSec: number;
  treatedCount: number;
  /** Rolling hospital stability index history [0..100] for lower WebGL ribbon. */
  survivalHistory: number[];
  historyAccum: number;
  /** Sandbox sliders (used in free-er-lab). */
  labArrivalRate: number; // 0.4..2.2
  labSeverity: number; // 0.5..1.8
  labTeamSpeed: number; // 0.6..2.0
  /** Deterministic PRNG seed. */
  rngState: number;
  /** Active alert banner code. */
  alertCode: 'none' | 'code-blue' | 'vfib' | 'queue-full' | 'silent-killer';
}

export const BAY_COUNT = 4;
export const MAX_QUEUE = 6;
export const DEFIB_COOLDOWN_SEC = 3.5;

export const ER_SCENARIOS: readonly ErScenarioSpec[] = [
  {
    id: 'highway-pileup',
    durationSec: 90,
    startMinuteOfDay: 22 * 60,
    arrivalIntervalSec: 11.5,
    severityScale: 1.0,
    epiMaxStock: 5,
    maxLosses: 3,
    labelKo: '고속도로 12중 추돌',
    labelEn: 'Highway Pileup',
    summaryKo: '대량 출혈·기흉·숨겨진 대동맥 박리가 동시에 쏟아지는 골든아워 트리아지',
    summaryEn: 'Mass-casualty hemorrhage, pneumothorax & silent aortic dissection wave',
  },
  {
    id: 'concert-crowd',
    durationSec: 90,
    startMinuteOfDay: 21 * 60 + 30,
    arrivalIntervalSec: 10.0,
    severityScale: 1.08,
    epiMaxStock: 6,
    maxLosses: 3,
    labelKo: '공연장 압사·저산소',
    labelEn: 'Concert Crush Wave',
    summaryKo: '기도 폐쇄·저산소증·아나필락시스 쇼크가 연쇄 발생하는 다수 사상자 대응',
    summaryEn: 'Rapid hypoxia, airway crush & anaphylaxis shock surge',
  },
  {
    id: 'winter-black-ice',
    durationSec: 90,
    startMinuteOfDay: 1 * 60 + 15,
    arrivalIntervalSec: 10.8,
    severityScale: 1.15,
    epiMaxStock: 5,
    maxLosses: 3,
    labelKo: '심야 한파·심정지 연쇄',
    labelEn: 'Midnight Cardiac Surge',
    summaryKo: '심실세동(V-Fib)·STEMI·저체온 서맥 환자가 잇따라 도착하는 심야 중환자실',
    summaryEn: 'Back-to-back V-Fib cardiac arrests, STEMI & severe hypothermia',
  },
  {
    id: 'free-er-lab',
    durationSec: 180,
    startMinuteOfDay: 23 * 60,
    arrivalIntervalSec: 11.0,
    severityScale: 0.95,
    epiMaxStock: 8,
    maxLosses: 5,
    labelKo: '자유 트리아지 랩',
    labelEn: 'Free ER Lab',
    summaryKo: '구급차 유입 속도·중증도·의료진 처치 속도를 실시간 조절하는 응급실 샌드박스',
    summaryEn: 'Tune ambulance cadence, acuity & trauma team speed in real time',
  },
] as const;

export function getErScenario(id: ErScenarioId): ErScenarioSpec {
  return ER_SCENARIOS.find((s) => s.id === id) ?? ER_SCENARIOS[0];
}

function nextRand(state: ErState): number {
  // Deterministic Mulberry32 step so replays & tests stay reproducible.
  let t = (state.rngState + 0x6d2b79f5) | 0;
  state.rngState = t;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

function makePatientFromTemplate(
  id: number,
  condition: PatientConditionKey,
  arrivalTime: number,
  severityScale: number,
): ErPatient {
  const code = `PT-${String(id).padStart(2, '0')}`;
  const s = clamp(severityScale, 0.6, 1.8);

  switch (condition) {
    case 'vfib-arrest':
      return {
        id,
        code,
        ktas: 1,
        trueKtas: 1,
        revealed: true,
        condition,
        hr: 178,
        spo2: 81,
        sbp: 68,
        stability: 46,
        rhythm: 'vfib',
        bleedRate: 0.35 * s,
        hypoxiaRate: 1.05 * s,
        arrhythmiaRisk: 0.04,
        oxygenBoostTimer: 0,
        bloodBoostTimer: 0,
        epiBoostTimer: 0,
        shockFlash: 0,
        admitTime: null,
        waitTime: 0,
        arrivalTime,
        primaryNeed: 'defib',
      };
    case 'hemorrhage':
      return {
        id,
        code,
        ktas: 1,
        trueKtas: 1,
        revealed: true,
        condition,
        hr: 136,
        spo2: 92,
        sbp: 74,
        stability: 54,
        rhythm: 'tachy',
        bleedRate: 1.9 * s,
        hypoxiaRate: 0.35 * s,
        arrhythmiaRisk: 0.014 * s,
        oxygenBoostTimer: 0,
        bloodBoostTimer: 0,
        epiBoostTimer: 0,
        shockFlash: 0,
        admitTime: null,
        waitTime: 0,
        arrivalTime,
        primaryNeed: 'blood',
      };
    case 'smoke-hypoxia':
      return {
        id,
        code,
        ktas: 1,
        trueKtas: 1,
        revealed: true,
        condition,
        hr: 128,
        spo2: 77,
        sbp: 102,
        stability: 52,
        rhythm: 'tachy',
        bleedRate: 0.2 * s,
        hypoxiaRate: 1.75 * s,
        arrhythmiaRisk: 0.015 * s,
        oxygenBoostTimer: 0,
        bloodBoostTimer: 0,
        epiBoostTimer: 0,
        shockFlash: 0,
        admitTime: null,
        waitTime: 0,
        arrivalTime,
        primaryNeed: 'oxygen',
      };
    case 'anaphylaxis':
      return {
        id,
        code,
        ktas: 2,
        trueKtas: 1,
        revealed: true,
        condition,
        hr: 142,
        spo2: 84,
        sbp: 78,
        stability: 56,
        rhythm: 'tachy',
        bleedRate: 1.1 * s,
        hypoxiaRate: 1.15 * s,
        arrhythmiaRisk: 0.012 * s,
        oxygenBoostTimer: 0,
        bloodBoostTimer: 0,
        epiBoostTimer: 0,
        shockFlash: 0,
        admitTime: null,
        waitTime: 0,
        arrivalTime,
        primaryNeed: 'epi',
      };
    case 'stemi':
      return {
        id,
        code,
        ktas: 2,
        trueKtas: 1,
        revealed: true,
        condition,
        hr: 118,
        spo2: 91,
        sbp: 94,
        stability: 60,
        rhythm: 'tachy',
        bleedRate: 0.45 * s,
        hypoxiaRate: 0.55 * s,
        arrhythmiaRisk: 0.038 * s,
        oxygenBoostTimer: 0,
        bloodBoostTimer: 0,
        epiBoostTimer: 0,
        shockFlash: 0,
        admitTime: null,
        waitTime: 0,
        arrivalTime,
        primaryNeed: 'defib',
      };
    case 'pneumothorax':
      return {
        id,
        code,
        ktas: 2,
        trueKtas: 2,
        revealed: true,
        condition,
        hr: 124,
        spo2: 83,
        sbp: 88,
        stability: 60,
        rhythm: 'tachy',
        bleedRate: 0.7 * s,
        hypoxiaRate: 1.35 * s,
        arrhythmiaRisk: 0.01 * s,
        oxygenBoostTimer: 0,
        bloodBoostTimer: 0,
        epiBoostTimer: 0,
        shockFlash: 0,
        admitTime: null,
        waitTime: 0,
        arrivalTime,
        primaryNeed: 'oxygen',
      };
    case 'hypothermia':
      return {
        id,
        code,
        ktas: 2,
        trueKtas: 2,
        revealed: true,
        condition,
        hr: 42,
        spo2: 89,
        sbp: 84,
        stability: 58,
        rhythm: 'brady',
        bleedRate: 0.55 * s,
        hypoxiaRate: 0.65 * s,
        arrhythmiaRisk: 0.025 * s,
        oxygenBoostTimer: 0,
        bloodBoostTimer: 0,
        epiBoostTimer: 0,
        shockFlash: 0,
        admitTime: null,
        waitTime: 0,
        arrivalTime,
        primaryNeed: 'epi',
      };
    case 'silent-aorta':
      // Looks like KTAS 3 chest discomfort on arrival — reveals true KTAS 1 lethal bleed!
      return {
        id,
        code,
        ktas: 3,
        trueKtas: 1,
        revealed: false,
        condition,
        hr: 108,
        spo2: 95,
        sbp: 96,
        stability: 64,
        rhythm: 'sinus',
        bleedRate: 1.75 * s,
        hypoxiaRate: 0.35 * s,
        arrhythmiaRisk: 0.016 * s,
        oxygenBoostTimer: 0,
        bloodBoostTimer: 0,
        epiBoostTimer: 0,
        shockFlash: 0,
        admitTime: null,
        waitTime: 0,
        arrivalTime,
        primaryNeed: 'blood',
      };
    case 'fracture':
      return {
        id,
        code,
        ktas: 3,
        trueKtas: 3,
        revealed: true,
        condition,
        hr: 96,
        spo2: 97,
        sbp: 118,
        stability: 78,
        rhythm: 'sinus',
        bleedRate: 0.18 * s,
        hypoxiaRate: 0.1 * s,
        arrhythmiaRisk: 0.001,
        oxygenBoostTimer: 0,
        bloodBoostTimer: 0,
        epiBoostTimer: 0,
        shockFlash: 0,
        admitTime: null,
        waitTime: 0,
        arrivalTime,
        primaryNeed: 'blood',
      };
    case 'laceration':
    default:
      return {
        id,
        code,
        ktas: 4,
        trueKtas: 4,
        revealed: true,
        condition: 'laceration',
        hr: 84,
        spo2: 98,
        sbp: 122,
        stability: 84,
        rhythm: 'sinus',
        bleedRate: 0.1 * s,
        hypoxiaRate: 0.05 * s,
        arrhythmiaRisk: 0,
        oxygenBoostTimer: 0,
        bloodBoostTimer: 0,
        epiBoostTimer: 0,
        shockFlash: 0,
        admitTime: null,
        waitTime: 0,
        arrivalTime,
        primaryNeed: 'blood',
      };
  }
}

function pickConditionForScenario(state: ErState): PatientConditionKey {
  const r = nextRand(state);
  if (state.scenarioId === 'concert-crowd') {
    if (r < 0.32) return 'smoke-hypoxia';
    if (r < 0.54) return 'anaphylaxis';
    if (r < 0.72) return 'vfib-arrest';
    if (r < 0.86) return 'pneumothorax';
    return 'fracture';
  }
  if (state.scenarioId === 'winter-black-ice') {
    if (r < 0.32) return 'vfib-arrest';
    if (r < 0.56) return 'stemi';
    if (r < 0.76) return 'hypothermia';
    if (r < 0.88) return 'silent-aorta';
    return 'fracture';
  }
  // highway-pileup & free-er-lab balanced high-stakes mix
  if (r < 0.24) return 'hemorrhage';
  if (r < 0.42) return 'pneumothorax';
  if (r < 0.58) return 'vfib-arrest';
  if (r < 0.72) return 'silent-aorta';
  if (r < 0.84) return 'anaphylaxis';
  if (r < 0.93) return 'fracture';
  return 'laceration';
}

export function createErState(scenarioId: ErScenarioId = 'highway-pileup'): ErState {
  const spec = getErScenario(scenarioId);
  const seedMap: Record<ErScenarioId, number> = {
    'highway-pileup': 20261229,
    'concert-crowd': 20261230,
    'winter-black-ice': 20261231,
    'free-er-lab': 20270101,
  };

  const state: ErState = {
    scenarioId,
    timeSec: 0,
    durationSec: spec.durationSec,
    graceTimer: 2.8,
    paused: false,
    status: 'running',
    selectedBay: 0,
    bays: [null, null, null, null],
    queue: [],
    nextPatientId: 1,
    spawnTimer: spec.arrivalIntervalSec * 0.65,
    defibCooldown: 0,
    epiStock: spec.epiMaxStock,
    epiMaxStock: spec.epiMaxStock,
    epiRegenTimer: 0,
    savedCount: 0,
    lostCount: 0,
    maxLosses: spec.maxLosses,
    triageCorrect: 0,
    triageTotal: 0,
    totalDoorToTreatSec: 0,
    treatedCount: 0,
    survivalHistory: new Array(72).fill(74),
    historyAccum: 0,
    labArrivalRate: 1.0,
    labSeverity: 1.0,
    labTeamSpeed: 1.0,
    rngState: seedMap[scenarioId],
    alertCode: 'none',
  };

  // Pre-populate 3 live trauma bays + 2 incoming ambulances so frame 1 is immediately rich and dramatic.
  const openingBays: PatientConditionKey[] =
    scenarioId === 'concert-crowd'
      ? ['smoke-hypoxia', 'anaphylaxis', 'vfib-arrest']
      : scenarioId === 'winter-black-ice'
        ? ['vfib-arrest', 'hypothermia', 'stemi']
        : ['hemorrhage', 'vfib-arrest', 'pneumothorax'];

  openingBays.forEach((cond, idx) => {
    const p = makePatientFromTemplate(state.nextPatientId++, cond, 0, spec.severityScale);
    p.admitTime = 0;
    // Give opening V-Fib a thrilling 12-15s reaction window so player can inspect before acting.
    if (cond === 'vfib-arrest') {
      p.stability = 70;
    }
    state.bays[idx] = p;
  });

  const openingQueue: PatientConditionKey[] =
    scenarioId === 'concert-crowd'
      ? ['pneumothorax', 'laceration']
      : scenarioId === 'winter-black-ice'
        ? ['silent-aorta', 'fracture']
        : ['silent-aorta', 'fracture'];

  for (const cond of openingQueue) {
    state.queue.push(
      makePatientFromTemplate(state.nextPatientId++, cond, 0, spec.severityScale),
    );
  }

  return state;
}

export function selectBay(state: ErState, bayIndex: number): void {
  if (bayIndex >= 0 && bayIndex < BAY_COUNT) {
    state.selectedBay = bayIndex;
  }
}

/** Reveal hidden vital signs of a queued patient (detects Silent Killer KTAS 1 masquerading as KTAS 3). */
export function triageQueuePatient(state: ErState, patientId: number): ErEvent | null {
  const p = state.queue.find((q) => q.id === patientId);
  if (!p) return null;
  if (!p.revealed) {
    p.revealed = true;
    p.ktas = p.trueKtas;
    state.alertCode = 'silent-killer';
    return {
      type: 'silent-reveal',
      patientCode: p.code,
      detail: `KTAS ${p.trueKtas}`,
    };
  }
  return null;
}

/** Admit a patient from the ambulance queue into an empty bay (or swap out a stable KTAS 3/4 patient). */
export function admitFromQueue(
  state: ErState,
  patientId: number,
  preferredBay?: number,
): ErEvent | null {
  if (state.status !== 'running') return null;
  const qIdx = state.queue.findIndex((p) => p.id === patientId);
  if (qIdx < 0) return null;

  let targetBay =
    preferredBay !== undefined && preferredBay >= 0 && preferredBay < BAY_COUNT && !state.bays[preferredBay]
      ? preferredBay
      : state.bays.findIndex((b) => b === null);

  const incoming = state.queue[qIdx];

  // If all 4 bays are full, allow swapping with the most stable KTAS 3/4 patient if incoming is more urgent.
  if (targetBay < 0) {
    let bestSwap = -1;
    let highestStab = -1;
    for (let i = 0; i < BAY_COUNT; i++) {
      const b = state.bays[i];
      if (b && b.trueKtas >= 3 && b.stability >= 65 && b.stability > highestStab) {
        highestStab = b.stability;
        bestSwap = i;
      }
    }
    if (bestSwap >= 0 && incoming.trueKtas <= 2) {
      const displaced = state.bays[bestSwap]!;
      displaced.admitTime = null;
      state.queue.splice(qIdx, 1, displaced);
      targetBay = bestSwap;
    } else {
      return null;
    }
  } else {
    state.queue.splice(qIdx, 1);
  }

  // Evaluate triage prioritization accuracy against other queued patients.
  const mostUrgentInQueue = state.queue.reduce(
    (minKtas, other) => Math.min(minKtas, other.revealed ? other.trueKtas : other.ktas),
    4,
  );
  state.triageTotal += 1;
  const incomingEffective = incoming.revealed ? incoming.trueKtas : incoming.ktas;
  if (incomingEffective <= mostUrgentInQueue) {
    state.triageCorrect += 1;
  }

  // Admitting automatically hooks up full ICU monitor -> reveals hidden silent killers!
  const wasHidden = !incoming.revealed;
  incoming.revealed = true;
  incoming.ktas = incoming.trueKtas;
  incoming.admitTime = state.timeSec;
  state.bays[targetBay] = incoming;
  state.selectedBay = targetBay;
  state.totalDoorToTreatSec += incoming.waitTime;
  state.treatedCount += 1;

  if (wasHidden) {
    state.alertCode = 'silent-killer';
    return {
      type: 'silent-reveal',
      bayIndex: targetBay,
      patientCode: incoming.code,
      detail: 'KTAS 1',
    };
  }

  return {
    type: 'admit',
    bayIndex: targetBay,
    patientCode: incoming.code,
  };
}

/** Apply a clinical intervention to the selected (or given) trauma bay. */
export function applyIntervention(
  state: ErState,
  action: InterventionId,
  bayIndex: number = state.selectedBay,
): ErEvent | null {
  if (state.status !== 'running') return null;
  if (bayIndex < 0 || bayIndex >= BAY_COUNT) return null;
  const p = state.bays[bayIndex];
  if (!p) return null;

  state.selectedBay = bayIndex;

  if (action === 'defib') {
    if (state.defibCooldown > 0) return null;
    state.defibCooldown = DEFIB_COOLDOWN_SEC;
    p.shockFlash = 1.0;

    if (p.rhythm === 'vfib' || p.rhythm === 'flatline') {
      p.rhythm = 'sinus';
      p.hr = 94;
      p.sbp = Math.max(p.sbp + 18, 92);
      p.spo2 = Math.max(p.spo2 + 6, 88);
      p.stability = clamp(p.stability + 24, 0, 99);
      p.arrhythmiaRisk *= 0.28;
      return { type: 'defib', bayIndex, patientCode: p.code, detail: 'ROSC' };
    } else {
      // Shocking a normal sinus rhythm causes minor myocardial stun!
      p.stability = clamp(p.stability - 8, 5, 100);
      p.hr = clamp(p.hr + 18, 60, 165);
      return { type: 'defib', bayIndex, patientCode: p.code, detail: 'INAPPROPRIATE' };
    }
  }

  if (action === 'oxygen') {
    p.oxygenBoostTimer = 11.0;
    p.spo2 = clamp(p.spo2 + 16, 40, 100);
    p.hypoxiaRate *= 0.32;
    p.stability = clamp(p.stability + (p.spo2 < 92 ? 14 : 7), 0, 99);
    return { type: 'oxygen', bayIndex, patientCode: p.code };
  }

  if (action === 'blood') {
    p.bloodBoostTimer = 11.0;
    p.sbp = clamp(p.sbp + 24, 45, 132);
    p.bleedRate *= 0.28;
    p.hr = clamp(p.hr - 16, 62, 180);
    p.stability = clamp(p.stability + (p.sbp < 100 ? 15 : 8), 0, 99);
    return { type: 'blood', bayIndex, patientCode: p.code };
  }

  if (action === 'epi') {
    if (state.epiStock <= 0) return null;
    state.epiStock -= 1;
    p.epiBoostTimer = 10.0;
    if (p.rhythm === 'brady' || p.rhythm === 'tachy') {
      p.rhythm = 'sinus';
    }
    p.hr = p.hr < 65 ? 88 : clamp(p.hr - 10, 74, 150);
    p.sbp = clamp(p.sbp + 18, 55, 135);
    p.spo2 = clamp(p.spo2 + 8, 50, 100);
    p.bleedRate *= 0.55;
    p.hypoxiaRate *= 0.55;
    p.stability = clamp(p.stability + 17, 0, 99);
    return { type: 'epi', bayIndex, patientCode: p.code };
  }

  return null;
}

export function computeHospitalIndex(state: ErState): number {
  const active = state.bays.filter((b): b is ErPatient => b !== null);
  const queued = state.queue;
  if (active.length === 0 && queued.length === 0) return 96;
  const bayAvg =
    active.length > 0
      ? active.reduce((acc, p) => acc + p.stability, 0) / active.length
      : 92;
  const queuePenalty = queued.reduce((acc, q) => acc + (q.trueKtas === 1 ? 6 : q.trueKtas === 2 ? 3 : 1), 0);
  return clamp(bayAvg - queuePenalty, 0, 100);
}

export function stepErState(state: ErState, rawDt: number): ErEvent[] {
  const events: ErEvent[] = [];
  if (state.paused || state.status !== 'running') return events;

  const dt = clamp(rawDt, 0, 0.12);
  const spec = getErScenario(state.scenarioId);
  const severityMult =
    state.scenarioId === 'free-er-lab' ? state.labSeverity : spec.severityScale;
  const teamSpeed = state.scenarioId === 'free-er-lab' ? state.labTeamSpeed : 1.0;
  const arrivalMult = state.scenarioId === 'free-er-lab' ? state.labArrivalRate : 1.0;

  state.timeSec += dt;
  state.graceTimer = Math.max(0, state.graceTimer - dt);
  state.defibCooldown = Math.max(0, state.defibCooldown - dt);

  // Slowly restock hospital epinephrine syringes.
  if (state.epiStock < state.epiMaxStock) {
    state.epiRegenTimer += dt * teamSpeed;
    if (state.epiRegenTimer >= 16.0) {
      state.epiRegenTimer = 0;
      state.epiStock = Math.min(state.epiMaxStock, state.epiStock + 1);
    }
  }

  // Spawn incoming 119 ambulances.
  state.spawnTimer -= dt * arrivalMult;
  if (state.spawnTimer <= 0 && state.timeSec < state.durationSec - 10) {
    state.spawnTimer = spec.arrivalIntervalSec * (0.85 + nextRand(state) * 0.35);
    if (state.queue.length < MAX_QUEUE) {
      const cond = pickConditionForScenario(state);
      state.queue.push(
        makePatientFromTemplate(
          state.nextPatientId++,
          cond,
          state.timeSec,
          severityMult,
        ),
      );
    }
  }

  let hasVfib = false;
  let hasCritical = false;

  // Step active trauma bays.
  for (let i = 0; i < BAY_COUNT; i++) {
    const p = state.bays[i];
    if (!p) continue;

    p.shockFlash = Math.max(0, p.shockFlash - dt * 2.6);
    p.oxygenBoostTimer = Math.max(0, p.oxygenBoostTimer - dt);
    p.bloodBoostTimer = Math.max(0, p.bloodBoostTimer - dt);
    p.epiBoostTimer = Math.max(0, p.epiBoostTimer - dt);

    // Vital sign drift
    if (p.oxygenBoostTimer > 0) {
      p.spo2 = clamp(p.spo2 + 2.4 * teamSpeed * dt, 40, 100);
    } else {
      p.spo2 = clamp(p.spo2 - p.hypoxiaRate * dt, 45, 100);
    }

    if (p.bloodBoostTimer > 0) {
      p.sbp = clamp(p.sbp + 3.2 * teamSpeed * dt, 40, 132);
    } else {
      p.sbp = clamp(p.sbp - p.bleedRate * dt, 42, 145);
    }

    if (p.epiBoostTimer > 0) {
      p.sbp = clamp(p.sbp + 1.4 * dt, 40, 138);
      p.spo2 = clamp(p.spo2 + 0.6 * dt, 45, 100);
    }

    // Cardiac arrest progression check (blocked during opening grace period)
    if (
      state.graceTimer <= 0 &&
      p.rhythm !== 'vfib' &&
      p.rhythm !== 'flatline' &&
      (p.spo2 < 78 || p.sbp < 66 || p.arrhythmiaRisk > 0.02)
    ) {
      const stressBonus = (p.spo2 < 78 ? 0.025 : 0) + (p.sbp < 66 ? 0.025 : 0);
      if (nextRand(state) < (p.arrhythmiaRisk + stressBonus) * dt) {
        p.rhythm = 'vfib';
        p.hr = 182;
        events.push({ type: 'arrest', bayIndex: i, patientCode: p.code });
      }
    }

    // Heart rate response to rhythm & shock
    if (p.rhythm === 'vfib') {
      p.hr = clamp(174 + Math.sin(state.timeSec * 9 + i) * 14, 155, 200);
      hasVfib = true;
    } else if (p.rhythm === 'flatline') {
      p.hr = 0;
      hasVfib = true;
    } else if (p.rhythm === 'brady') {
      const targetHr = p.epiBoostTimer > 0 ? 78 : 44;
      p.hr += (targetHr - p.hr) * Math.min(1, dt * 1.4);
    } else {
      const shockDrive = Math.max(0, 98 - p.sbp) * 0.9 + Math.max(0, 94 - p.spo2) * 1.1;
      const targetHr = clamp(76 + shockDrive, 68, 152);
      p.hr += (targetHr - p.hr) * Math.min(1, dt * 1.6);
      p.rhythm = p.hr > 122 ? 'tachy' : 'sinus';
    }

    // Golden-hour stability derivative
    let stabDelta = 0;
    if (p.rhythm === 'vfib') stabDelta -= 3.6;
    else if (p.rhythm === 'flatline') stabDelta -= 6.5;
    else if (p.rhythm === 'brady') stabDelta -= 1.3;

    if (p.spo2 < 88) stabDelta -= (88 - p.spo2) * 0.16;
    if (p.sbp < 88) stabDelta -= (88 - p.sbp) * 0.15;

    // Active stabilization recovery when vitals are brought into safe window
    const vitalsSafe =
      (p.rhythm === 'sinus' || p.rhythm === 'tachy') && p.spo2 >= 91 && p.sbp >= 94;
    if (vitalsSafe) {
      const activeCareBonus =
        (p.oxygenBoostTimer > 0 ? 2.2 : 0) +
        (p.bloodBoostTimer > 0 ? 2.2 : 0) +
        (p.epiBoostTimer > 0 ? 1.8 : 0);
      stabDelta += (3.6 + activeCareBonus) * teamSpeed;
    } else if (p.oxygenBoostTimer > 0 || p.bloodBoostTimer > 0 || p.epiBoostTimer > 0) {
      stabDelta += 1.6 * teamSpeed;
    }

    // Opening grace keeps bays safe from accidental death in first 2.8s
    if (state.graceTimer > 0 && p.stability + stabDelta * dt < 28) {
      stabDelta = Math.max(0, stabDelta);
    }

    p.stability = clamp(p.stability + stabDelta * dt, 0, 100);
    if (p.stability < 32) hasCritical = true;

    if (p.stability >= 100) {
      state.savedCount += 1;
      state.bays[i] = null;
      events.push({ type: 'stabilized', bayIndex: i, patientCode: p.code });
    } else if (p.stability <= 0) {
      p.rhythm = 'flatline';
      p.hr = 0;
      state.lostCount += 1;
      state.bays[i] = null;
      events.push({ type: 'code-blue', bayIndex: i, patientCode: p.code });
    }
  }

  // Step waiting queue (critical patients deteriorate slower while EMS maintains CPR/IV, but still worsen!)
  for (let q = state.queue.length - 1; q >= 0; q--) {
    const p = state.queue[q];
    p.waitTime += dt;
    // Hidden silent-aorta auto-reveals if SBP drops below 82 in waiting room!
    if (!p.revealed && p.waitTime > 12) {
      p.revealed = true;
      p.ktas = p.trueKtas;
      events.push({ type: 'silent-reveal', patientCode: p.code, detail: 'WAIT-DETERIORATION' });
    }
    const queueDecay =
      p.trueKtas === 1 ? 1.45 : p.trueKtas === 2 ? 0.85 : p.trueKtas === 3 ? 0.22 : 0.06;
    if (state.graceTimer <= 0) {
      p.stability = clamp(p.stability - queueDecay * severityMult * dt, 0, 100);
      p.spo2 = clamp(p.spo2 - p.hypoxiaRate * 0.28 * dt, 55, 100);
      p.sbp = clamp(p.sbp - p.bleedRate * 0.28 * dt, 52, 140);
    }
    if (p.stability <= 0) {
      state.lostCount += 1;
      state.queue.splice(q, 1);
      events.push({ type: 'code-blue', patientCode: p.code, detail: 'QUEUE' });
    }
  }

  // Alert priority
  if (hasVfib) state.alertCode = 'vfib';
  else if (hasCritical) state.alertCode = 'code-blue';
  else if (state.queue.length >= MAX_QUEUE - 1) state.alertCode = 'queue-full';
  else state.alertCode = 'none';

  // History sampling for lower WebGL hospital pulse ribbon
  state.historyAccum += dt;
  if (state.historyAccum >= 0.35) {
    state.historyAccum = 0;
    state.survivalHistory.push(computeHospitalIndex(state));
    if (state.survivalHistory.length > 72) state.survivalHistory.shift();
  }

  // End conditions
  if (state.lostCount >= state.maxLosses) {
    state.status = 'overload';
    events.push({ type: 'overload' });
  } else if (state.timeSec >= state.durationSec) {
    state.status = 'victory';
    events.push({ type: 'victory' });
  }

  return events;
}

export function formatErClock(state: ErState): string {
  const spec = getErScenario(state.scenarioId);
  // 90 real seconds = 180 simulated ER minutes (3-hour Golden Hour shift)
  const simMinutes = Math.floor((state.timeSec / 90) * 180);
  const totalMin = (spec.startMinuteOfDay + simMinutes) % (24 * 60);
  const hh = Math.floor(totalMin / 60);
  const mm = totalMin % 60;
  return `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
}

export function computeTriageAccuracy(state: ErState): number {
  if (state.triageTotal === 0) return 100;
  return Math.round((state.triageCorrect / state.triageTotal) * 100);
}
