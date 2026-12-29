/**
 * Phantom Jam — Pure Intelligent Driver Model (IDM) Ring-Road & Autonomous Pacemaker Engine.
 *
 * Reproduces the classic Sugiyama (2008) spontaneous phantom traffic jam wave using realistic
 * human perception-reaction lag (string instability) and demonstrates the Stern/Berkeley (2018)
 * "5% Autonomous Pacemaker" shockwave damping miracle. Pure TypeScript, deterministic, zero DOM.
 */

export type JamScenarioId = 'sugiyama_ring' | 'av_miracle' | 'cut_in_chaos' | 'traffic_lab';

export const RING_LENGTH_M = 620;
export const LANE_COUNT = 3;
export const LANE_RADII: readonly [number, number, number] = [0.54, 0.64, 0.74];
export const SECTOR_COUNT = 36;

export interface JamScenario {
  readonly id: JamScenarioId;
  readonly carCount: number;
  readonly initialAvCount: number;
  readonly speedLimitKmh: number;
  readonly aggressiveness: number; // 0.3..1.4 (human tailgating & jitter)
  readonly laneChangeRate: number; // 0..1
  readonly seedPerturbation: boolean;
  readonly isSandbox: boolean;
  readonly name: { readonly ko: string; readonly en: string };
  readonly subtitle: { readonly ko: string; readonly en: string };
}

export const JAM_SCENARIOS: readonly JamScenario[] = [
  {
    id: 'sugiyama_ring',
    carCount: 48,
    initialAvCount: 0,
    speedLimitKmh: 110,
    aggressiveness: 1.25,
    laneChangeRate: 0.14,
    seedPerturbation: true,
    isSandbox: false,
    name: { ko: '스기야마 유령 정체', en: 'Sugiyama Phantom Jam' },
    subtitle: {
      ko: '사고도 없는데 브레이크 1번이 뒤로 퍼지는 적색 충격파가 됩니다! 아무 차나 클릭해 브레이크를 밟아 보거나 자율주행차를 투입하세요.',
      en: 'Zero accidents—yet one brief brake tap triggers a crimson stop-and-go shockwave marching backward!',
    },
  },
  {
    id: 'av_miracle',
    carCount: 48,
    initialAvCount: 6,
    speedLimitKmh: 110,
    aggressiveness: 1.15,
    laneChangeRate: 0.08,
    seedPerturbation: false,
    isSandbox: false,
    name: { ko: '자율주행 파동 흡수', en: 'Autonomous Wave Damping' },
    subtitle: {
      ko: '자율주행 페이스메이커가 반응 지연 없는 쿠션 간격으로 뒤쪽 유령 정체 충격파를 마법처럼 흡수합니다!',
      en: 'Autonomous Pacemaker cars absorb the entire backward crimson shockwave with zero reaction lag!',
    },
  },
  {
    id: 'cut_in_chaos',
    carCount: 51,
    initialAvCount: 0,
    speedLimitKmh: 110,
    aggressiveness: 1.35,
    laneChangeRate: 0.9,
    seedPerturbation: true,
    isSandbox: false,
    name: { ko: '얌체 끼어들기 지옥', en: 'Cut-In & Weaving Chaos' },
    subtitle: {
      ko: '잦은 끼어들기가 3개 차선 전체에 연쇄 급제동을 일으킵니다. 가변 속도제한(80km/h)과 자율주행차로 도로를 구하세요!',
      en: 'Aggressive lane weaving triggers chain-reaction braking across all 3 lanes—deploy VSL & AV Pacemakers.',
    },
  },
  {
    id: 'traffic_lab',
    carCount: 48,
    initialAvCount: 3,
    speedLimitKmh: 100,
    aggressiveness: 1.1,
    laneChangeRate: 0.22,
    seedPerturbation: true,
    isSandbox: true,
    name: { ko: '교통공학 실험실', en: 'Traffic Engineering Lab' },
    subtitle: {
      ko: '차량 밀도·자율주행 비율·가변 속도제한(VSL)·급정거 성향을 직접 조절해 정체 임계점을 실험하세요.',
      en: 'Tune traffic density, Autonomous Pacemaker ratio, VSL speed limit, and human reaction lag live.',
    },
  },
];

export interface Vehicle {
  id: number;
  lane: 0 | 1 | 2;
  /** Smoothly animated radial lane value [0..2] for crisp visual lane changes. */
  laneFloat: number;
  /** Longitudinal position along ring in meters [0..RING_LENGTH_M). */
  s: number;
  /** Current forward velocity in m/s. */
  v: number;
  /** Instantaneous acceleration in m/s^2. */
  acc: number;
  isAv: boolean;
  /** Forced brake tap timer in seconds (user-triggered perturbation). */
  brakeTapTimer: number;
  /** Delayed perceived bumper-to-bumper gap & lead speed (human reaction lag!). */
  perceivedGap: number;
  perceivedLeadV: number;
  laneCooldown: number;
  jitterPhase: number;
}

export interface JamState {
  scenarioId: JamScenarioId;
  elapsedSec: number;
  paused: boolean;

  /** Live tunable engineering parameters */
  speedLimitKmh: number;
  aggressiveness: number;
  laneChangeRate: number;

  vehicles: Vehicle[];
  /** Per-sector normalized speed [0..1] around the 360-degree ring for GPU asphalt heatmap. */
  sectorSpeeds: Float32Array;
  /** Per-sector braking intensity [0..1] for GPU crimson shockwave pulse. */
  sectorBraking: Float32Array;

  /** Live metrics */
  avgSpeedKmh: number;
  throughputPerMin: number;
  jammedCount: number;
  brakingCount: number;
  avCount: number;
  flowScore: number; // 0..100 smooth-flow efficiency index
  speedHistory: number[]; // last 60 avgSpeedKmh samples

  nextId: number;
  rngState: number;
  historyAccum: number;
}

export interface CreateJamOptions {
  warmupSec?: number;
  seed?: number;
}

export function getJamScenario(id: JamScenarioId): JamScenario {
  return JAM_SCENARIOS.find((s) => s.id === id) ?? JAM_SCENARIOS[0];
}

function nextRand(state: JamState): number {
  state.rngState = (state.rngState + 0x6d2b79f5) | 0;
  let t = Math.imul(state.rngState ^ (state.rngState >>> 15), 1 | state.rngState);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

/** Converts vehicle `(s, laneFloat)` into WebGL world `(x, y)` and forward tangent heading. */
export function vehicleToWorld(v: Pick<Vehicle, 's' | 'laneFloat'>): {
  x: number;
  y: number;
  angle: number;
  heading: number;
  radius: number;
} {
  const angle = (v.s / RING_LENGTH_M) * Math.PI * 2;
  const r = LANE_RADII[0] + (v.laneFloat / 2) * (LANE_RADII[2] - LANE_RADII[0]);
  return {
    x: Math.cos(angle) * r,
    y: Math.sin(angle) * r,
    angle,
    heading: angle + Math.PI / 2, // counter-clockwise motion
    radius: r,
  };
}

function populateVehicles(state: JamState, totalCars: number, avCount: number): void {
  state.vehicles = [];
  const perLane = Math.max(4, Math.round(totalCars / LANE_COUNT));
  const v0 = (state.speedLimitKmh / 3.6) * 0.84;

  let avAssigned = 0;
  for (let lane = 0; lane < LANE_COUNT; lane += 1) {
    const laneSpacing = RING_LENGTH_M / perLane;
    for (let i = 0; i < perLane; i += 1) {
      const s = (i * laneSpacing + lane * 11 + (nextRand(state) - 0.5) * 4 + RING_LENGTH_M) % RING_LENGTH_M;
      // Distribute AV pacemakers evenly across lanes (1 per lane first!)
      const wantAv = avAssigned < avCount && i % Math.max(1, Math.floor(perLane / Math.max(1, Math.ceil(avCount / LANE_COUNT)))) === 0;
      const isAv = wantAv && avAssigned < avCount;
      if (isAv) avAssigned += 1;

      state.vehicles.push({
        id: state.nextId++,
        lane: lane as 0 | 1 | 2,
        laneFloat: lane,
        s,
        v: v0 * (0.94 + nextRand(state) * 0.1),
        acc: 0,
        isAv,
        brakeTapTimer: 0,
        perceivedGap: laneSpacing - 5,
        perceivedLeadV: v0,
        laneCooldown: 2 + nextRand(state) * 4,
        jitterPhase: nextRand(state) * Math.PI * 2,
      });
    }
  }
  state.avCount = state.vehicles.filter((v) => v.isAv).length;
}

export function createJamState(scenarioId: JamScenarioId, options: CreateJamOptions = {}): JamState {
  const sc = getJamScenario(scenarioId);
  const state: JamState = {
    scenarioId: sc.id,
    elapsedSec: 0,
    paused: false,
    speedLimitKmh: sc.speedLimitKmh,
    aggressiveness: sc.aggressiveness,
    laneChangeRate: sc.laneChangeRate,
    vehicles: [],
    sectorSpeeds: new Float32Array(SECTOR_COUNT).fill(0.85),
    sectorBraking: new Float32Array(SECTOR_COUNT).fill(0),
    avgSpeedKmh: sc.speedLimitKmh * 0.85,
    throughputPerMin: 75,
    jammedCount: 0,
    brakingCount: 0,
    avCount: sc.initialAvCount,
    flowScore: 85,
    speedHistory: [],
    nextId: 1,
    rngState: options.seed ?? 0x31415927,
    historyAccum: 0,
  };

  populateVehicles(state, sc.carCount, sc.initialAvCount);

  if (sc.seedPerturbation && state.vehicles.length > 0) {
    // Seed a single brief braking cluster across lanes to ignite an unmistakable backward Sugiyama wave
    for (let l = 0; l < LANE_COUNT; l += 1) {
      const victim = state.vehicles.find((v) => !v.isAv && v.lane === l);
      if (victim) victim.brakeTapTimer = 2.6;
    }
  }

  const warm = options.warmupSec ?? 0;
  const steps = Math.round(warm / 0.05);
  for (let i = 0; i < steps; i += 1) {
    stepJamState(state, 0.05);
  }

  return state;
}

/** Triggers a brief 1.3s brake tap on a specific vehicle (or a random fast human car) to test shockwave amplification. */
export function triggerBrakeTap(state: JamState, vehicleId?: number): Vehicle | null {
  let target: Vehicle | undefined;
  if (vehicleId !== undefined) {
    target = state.vehicles.find((v) => v.id === vehicleId);
  } else {
    // Pick a fast-moving human car so the wave contrast is dramatic
    const humans = state.vehicles.filter((v) => !v.isAv && v.v > 12);
    target = humans[Math.floor(nextRand(state) * humans.length)] ?? state.vehicles[0];
  }
  if (!target) return null;
  target.brakeTapTimer = 1.4;
  return target;
}

/** Sets the number of Autonomous Pacemaker vehicles live (preserving all positions & velocities!). */
export function setAutonomousCount(state: JamState, targetCount: number): void {
  const clamped = Math.max(0, Math.min(state.vehicles.length, Math.round(targetCount)));
  // Reset all then evenly pick across lanes so every lane gets shockwave damping
  for (let i = 0; i < state.vehicles.length; i += 1) {
    state.vehicles[i].isAv = false;
  }
  if (clamped > 0) {
    const byLane: Vehicle[][] = [[], [], []];
    for (let i = 0; i < state.vehicles.length; i += 1) {
      byLane[state.vehicles[i].lane].push(state.vehicles[i]);
    }
    let assigned = 0;
    let pass = 0;
    while (assigned < clamped && pass < 25) {
      for (let l = 0; l < LANE_COUNT && assigned < clamped; l += 1) {
        const list = byLane[l];
        if (list.length === 0) continue;
        const idx = Math.floor(((pass * 0.6180339) % 1) * list.length);
        const cand = list[idx];
        if (cand && !cand.isAv) {
          cand.isAv = true;
          assigned += 1;
        }
      }
      pass += 1;
    }
  }
  state.avCount = state.vehicles.filter((v) => v.isAv).length;
}

/** Rebuilds vehicle count live in Traffic Lab while keeping current AV ratio. */
export function setTotalVehicles(state: JamState, totalCars: number): void {
  const ratio = state.vehicles.length > 0 ? state.avCount / state.vehicles.length : 0;
  const clamped = Math.max(18, Math.min(60, Math.round(totalCars)));
  populateVehicles(state, clamped, Math.round(clamped * ratio));
}

/** Advances the IDM + MOBIL + AV Shockwave-Damping simulation by `rawDt` seconds. */
export function stepJamState(state: JamState, rawDt: number): void {
  const dt = Math.min(Math.max(rawDt, 0), 0.05);
  if (state.paused) return;
  state.elapsedSec += dt;

  const vLimitMs = state.speedLimitKmh / 3.6;
  const carLen = 5.2;

  // Group and sort vehicles along each lane for O(N log N) exact leader lookup
  const lanes: Vehicle[][] = [[], [], []];
  for (let i = 0; i < state.vehicles.length; i += 1) {
    lanes[state.vehicles[i].lane].push(state.vehicles[i]);
  }
  for (let l = 0; l < LANE_COUNT; l += 1) {
    lanes[l].sort((a, b) => a.s - b.s);
  }

  // Compute IDM / FollowerStopper accelerations
  for (let l = 0; l < LANE_COUNT; l += 1) {
    const list = lanes[l];
    const n = list.length;
    if (n === 0) continue;

    // Mean lane speed helps Autonomous Pacemakers smoothly damp downstream jams
    let laneAvgV = 0;
    for (let i = 0; i < n; i += 1) laneAvgV += list[i].v;
    laneAvgV /= n;

    for (let i = 0; i < n; i += 1) {
      const car = list[i];
      const lead = list[(i + 1) % n];
      let rawGap = lead.s - car.s - carLen;
      if (rawGap < 0) rawGap += RING_LENGTH_M;
      rawGap = Math.max(1.2, rawGap);

      if (car.brakeTapTimer > 0) {
        car.brakeTapTimer = Math.max(0, car.brakeTapTimer - dt);
        car.acc = -6.8;
        continue;
      }

      if (car.isAv) {
        // Autonomous Pacemaker (Zero reaction lag + smooth wave-absorbing headway)
        car.perceivedGap = rawGap;
        car.perceivedLeadV = lead.v;
        const eqV = Math.max(vLimitMs * 0.72, Math.min(vLimitMs * 0.96, laneAvgV * 1.15 + 4.5));
        const vDes = rawGap > 24 ? vLimitMs * 0.96 : eqV;
        const s0 = 2.4;
        const T = 0.76;
        const aMax = 2.6;
        const bComf = 3.0;
        const dv = car.v - lead.v;
        const sStar = s0 + Math.max(0, car.v * T + (car.v * dv) / (2 * Math.sqrt(aMax * bComf)));
        const idm = aMax * (1 - Math.pow(car.v / Math.max(2, vDes), 4) - Math.pow(sStar / rawGap, 2));
        car.acc = Math.max(-3.6, Math.min(aMax, idm));
      } else {
        // Human Driver with authentic perception-reaction lag (string-unstable Sugiyama stop-and-go wave!)
        const reactRate = Math.max(0.62, 1.55 - state.aggressiveness * 0.65);
        const alpha = Math.min(1, dt * reactRate);
        car.perceivedGap += (rawGap - car.perceivedGap) * alpha;
        car.perceivedLeadV += (lead.v - car.perceivedLeadV) * alpha;

        const gap = Math.max(1.0, car.perceivedGap);
        const vDes = vLimitMs * (0.98 + 0.08 * Math.sin(car.jitterPhase + state.elapsedSec * 0.22));
        const s0 = 2.8;
        const T = Math.max(0.85, 1.35 - state.aggressiveness * 0.25);
        const aMax = 1.25 + state.aggressiveness * 0.15;
        const bComf = 1.5;
        const dv = car.v - car.perceivedLeadV;
        const sStar = s0 + Math.max(0, car.v * T + (car.v * dv) / (2 * Math.sqrt(aMax * bComf)));
        let idm = aMax * (1 - Math.pow(car.v / Math.max(2, vDes), 4) - Math.pow(sStar / gap, 2));
        // Over-reaction panic braking when actual physical gap shrinks abruptly!
        if (rawGap < 15.0 && car.v > lead.v + 1.2) {
          idm = Math.min(idm, -7.2);
        }
        if (rawGap < 8.5) {
          idm = Math.min(idm, -8.0);
        }
        idm += Math.sin(state.elapsedSec * 2.1 + car.jitterPhase * 5) * 0.25 * state.aggressiveness;
        car.acc = Math.max(-8.2, Math.min(aMax, idm));
      }
    }
  }

  // Integrate velocity & position + optional aggressive MOBIL lane weaving
  let sumSpeedMs = 0;
  let jammed = 0;
  let braking = 0;

  for (let i = 0; i < state.vehicles.length; i += 1) {
    const car = state.vehicles[i];
    car.v = Math.max(0, Math.min(vLimitMs * 1.15, car.v + car.acc * dt));
    car.s = (car.s + car.v * dt + RING_LENGTH_M) % RING_LENGTH_M;
    car.laneFloat += (car.lane - car.laneFloat) * Math.min(1, dt * 6.5);
    car.laneCooldown = Math.max(0, car.laneCooldown - dt);

    // Aggressive human lane weaving when stuck behind slow traffic
    if (!car.isAv && state.laneChangeRate > 0.05 && car.laneCooldown <= 0 && car.v < vLimitMs * 0.58) {
      if (nextRand(state) < state.laneChangeRate * dt * 1.4) {
        const candidateLane = (car.lane === 0 ? 1 : car.lane === 2 ? 1 : nextRand(state) < 0.5 ? 0 : 2) as 0 | 1 | 2;
        // Check minimum physical clearance (13m) so cars never overlap
        let clear = true;
        for (let k = 0; k < state.vehicles.length; k += 1) {
          const other = state.vehicles[k];
          if (other.lane !== candidateLane) continue;
          let ds = Math.abs(other.s - car.s);
          if (ds > RING_LENGTH_M * 0.5) ds = RING_LENGTH_M - ds;
          if (ds < 13.5) {
            clear = false;
            break;
          }
        }
        if (clear) {
          car.lane = candidateLane;
          car.laneCooldown = 4.5;
        }
      }
    }

    sumSpeedMs += car.v;
    if (car.v * 3.6 < 32) jammed += 1;
    if (car.acc < -1.1 || car.brakeTapTimer > 0) braking += 1;
  }

  // Enforce non-overlap safety bumper per lane
  for (let l = 0; l < LANE_COUNT; l += 1) {
    const list = lanes[l];
    list.sort((a, b) => a.s - b.s);
    for (let i = 0; i < list.length; i += 1) {
      const car = list[i];
      const lead = list[(i + 1) % list.length];
      let gap = lead.s - car.s - carLen;
      if (gap < 0) gap += RING_LENGTH_M;
      if (gap < 1.2) {
        car.v = Math.min(car.v, lead.v * 0.85);
        car.acc = Math.min(car.acc, -5.0);
      }
    }
  }

  // Update 36-sector angular speed & braking heatmaps for WebGL 2 asphalt shader
  const secSpeedSum = new Float32Array(SECTOR_COUNT);
  const secBrakeSum = new Float32Array(SECTOR_COUNT);
  const secCount = new Float32Array(SECTOR_COUNT);
  for (let i = 0; i < state.vehicles.length; i += 1) {
    const car = state.vehicles[i];
    const idx = Math.floor((car.s / RING_LENGTH_M) * SECTOR_COUNT) % SECTOR_COUNT;
    secSpeedSum[idx] += Math.min(1, car.v / Math.max(5, vLimitMs));
    secBrakeSum[idx] += car.acc < -1.0 || car.v * 3.6 < 30 ? 1 : 0;
    secCount[idx] += 1;
  }
  for (let s = 0; s < SECTOR_COUNT; s += 1) {
    const targetSpd = secCount[s] > 0 ? secSpeedSum[s] / secCount[s] : 0.85;
    const targetBrk = secCount[s] > 0 ? secBrakeSum[s] / secCount[s] : 0;
    state.sectorSpeeds[s] += (targetSpd - state.sectorSpeeds[s]) * Math.min(1, dt * 4.5);
    state.sectorBraking[s] += (targetBrk - state.sectorBraking[s]) * Math.min(1, dt * 5.0);
  }

  const nTotal = Math.max(1, state.vehicles.length);
  const avgMs = sumSpeedMs / nTotal;
  state.avgSpeedKmh = Math.round(avgMs * 3.6);
  // Ring highway throughput: cars passing a fixed gantry per minute
  state.throughputPerMin = Math.round((nTotal * avgMs * 60) / RING_LENGTH_M);
  state.jammedCount = jammed;
  state.brakingCount = braking;
  state.flowScore = Math.round(Math.min(100, Math.max(0, (avgMs / Math.max(5, vLimitMs)) * 108 - (jammed / nTotal) * 32)));

  state.historyAccum += dt;
  if (state.historyAccum >= 0.45) {
    state.historyAccum = 0;
    state.speedHistory.push(state.avgSpeedKmh);
    if (state.speedHistory.length > 60) state.speedHistory.shift();
  }
}
