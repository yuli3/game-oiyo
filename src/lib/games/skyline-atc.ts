/**
 * Skyline ATC — Pure Aviation Approach Radar, ILS Vectoring & ICAO Separation Engine.
 *
 * Models aircraft kinematics, user-drawn waypoint flight paths, ILS localizer glideslope
 * capture, holding patterns, speed control (180/220/270 kt), drifting convective Doppler
 * thunderstorm cells, MAYDAY low-fuel priority landings, and 3NM ICAO separation monitoring.
 * Pure TypeScript, deterministic, zero DOM/WebGL dependencies.
 */

export type AtcScenarioId = 'incheon_rush' | 'typhoon_cell' | 'mayday_cross' | 'radar_sandbox';

export type SpeedSetting = 'slow' | 'normal' | 'fast';

export interface Vec2 {
  x: number;
  y: number;
}

export interface RunwayDef {
  readonly id: string;
  readonly label: string;
  /** Threshold position in radar world coords [-1..1] where aircraft touch down. */
  readonly x: number;
  readonly y: number;
  /** Runway landing heading in radians (direction aircraft flies while landing). */
  readonly heading: number;
  /** Length of the visible runway strip in world units. */
  readonly length: number;
  /** Length of the glowing ILS localizer approach funnel extending back from threshold. */
  readonly ilsLength: number;
  /** Half-angle of ILS localizer capture cone in radians. */
  readonly ilsHalfAngle: number;
}

export interface StormCell {
  id: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  intensity: number; // 0.4..1.0
}

export interface Aircraft {
  id: number;
  callsign: string;
  kind: 'heavy' | 'regional' | 'mayday';
  x: number;
  y: number;
  heading: number;        // radians
  speedSetting: SpeedSetting;
  speedWorld: number;     // world units / sec
  altitudeFt: number;     // 4000 -> 0 on final
  fuelSec: number;        // critical for MAYDAY aircraft
  waypoints: Vec2[];
  holding: boolean;
  ilsRunwayId: string | null;
  inStorm: boolean;
  conflictLevel: 0 | 1 | 2; // 0=clear, 1=caution (<5.2NM), 2=TCAS conflict (<3NM)
  trail: Vec2[];
}

export interface ConflictPair {
  x: number;
  y: number;
  distNm: number;
  level: 1 | 2;
}

export interface AtcEvent {
  id: number;
  kind: 'landed' | 'ils' | 'conflict' | 'storm' | 'mayday' | 'goaround';
  textKo: string;
  textEn: string;
}

export interface AtcScenario {
  readonly id: AtcScenarioId;
  readonly runways: readonly RunwayDef[];
  readonly spawnIntervalSec: number;
  readonly maxAircraft: number;
  readonly stormCount: number;
  readonly maydayChance: number;
  readonly isSandbox: boolean;
  readonly name: { readonly ko: string; readonly en: string };
  readonly subtitle: { readonly ko: string; readonly en: string };
}

/** World radius 1.0 = 40 Nautical Miles (NM). */
export const RADAR_RANGE_NM = 40;
export const SEPARATION_CONFLICT_WORLD = 3.0 / RADAR_RANGE_NM; // 0.075 (3.0 NM ICAO min)
export const SEPARATION_CAUTION_WORLD = 5.4 / RADAR_RANGE_NM;  // 0.135 (5.4 NM TCAS caution)

export const SPEED_KNOTS: Record<SpeedSetting, number> = {
  slow: 180,
  normal: 220,
  fast: 270,
};

const SPEED_WORLD_BASE: Record<SpeedSetting, number> = {
  slow: 0.044,
  normal: 0.056,
  fast: 0.071,
};

const CALLSIGN_PREFIXES = ['KE', 'OZ', 'DL', 'JL', 'LH', 'SQ', 'CX', 'UA', 'NH', 'TW', 'LJ'];

export const ATC_SCENARIOS: readonly AtcScenario[] = [
  {
    id: 'incheon_rush',
    runways: [
      { id: '33L', label: 'RWY 33L', x: -0.09, y: -0.06, heading: 2.18, length: 0.19, ilsLength: 0.44, ilsHalfAngle: 0.17 },
      { id: '33R', label: 'RWY 33R', x: 0.09, y: 0.02, heading: 2.18, length: 0.19, ilsLength: 0.44, ilsHalfAngle: 0.17 },
    ],
    spawnIntervalSec: 7.5,
    maxAircraft: 7,
    stormCount: 0,
    maydayChance: 0.08,
    isSandbox: false,
    name: { ko: '인천 평행 활주로', en: 'Incheon Parallel Rush' },
    subtitle: {
      ko: '항공기를 직접 드래그해 녹색 ILS 접근 콘으로 유도하세요. 3NM 수평 분리를 유지하며 착륙시키세요!',
      en: 'Drag any aircraft directly into the glowing ILS funnel while maintaining 3 NM horizontal separation.',
    },
  },
  {
    id: 'typhoon_cell',
    runways: [
      { id: '33L', label: 'RWY 33L', x: -0.06, y: -0.05, heading: 2.18, length: 0.2, ilsLength: 0.46, ilsHalfAngle: 0.18 },
      { id: '33R', label: 'RWY 33R', x: 0.11, y: 0.03, heading: 2.18, length: 0.2, ilsLength: 0.46, ilsHalfAngle: 0.18 },
    ],
    spawnIntervalSec: 8.2,
    maxAircraft: 7,
    stormCount: 3,
    maydayChance: 0.1,
    isSandbox: false,
    name: { ko: '태풍 도플러 뇌우', en: 'Typhoon Doppler Cells' },
    subtitle: {
      ko: '이동하는 적색 적란운(뇌우 셀)을 피해 우회 경로를 그려 안전하게 활주로로 착륙시키세요!',
      en: 'Vector arriving traffic cleanly around drifting crimson convective thunderstorm cells onto final.',
    },
  },
  {
    id: 'mayday_cross',
    runways: [
      { id: '33', label: 'RWY 33', x: -0.04, y: -0.07, heading: 2.18, length: 0.21, ilsLength: 0.45, ilsHalfAngle: 0.18 },
      { id: '24', label: 'RWY 24', x: 0.07, y: 0.07, heading: 3.62, length: 0.2, ilsLength: 0.44, ilsHalfAngle: 0.18 },
    ],
    spawnIntervalSec: 7.2,
    maxAircraft: 8,
    stormCount: 1,
    maydayChance: 0.3,
    isSandbox: false,
    name: { ko: '교차 활주로 비상착륙', en: 'Crosswind Mayday Hub' },
    subtitle: {
      ko: '교차 활주로 33·24! 연료가 바닥나는 MAYDAY 비상기에 최우선 직행 경로를 내어주세요.',
      en: 'Intersecting runways 33 & 24 — clear immediate direct finals for low-fuel MAYDAY priority jets.',
    },
  },
  {
    id: 'radar_sandbox',
    runways: [
      { id: '33L', label: 'RWY 33L', x: -0.08, y: -0.05, heading: 2.18, length: 0.2, ilsLength: 0.46, ilsHalfAngle: 0.18 },
      { id: '24', label: 'RWY 24', x: 0.09, y: 0.06, heading: 3.62, length: 0.19, ilsLength: 0.44, ilsHalfAngle: 0.18 },
    ],
    spawnIntervalSec: 8.5,
    maxAircraft: 8,
    stormCount: 2,
    maydayChance: 0.12,
    isSandbox: true,
    name: { ko: '관제 교육 시뮬레이터', en: 'TRACON Training Lab' },
    subtitle: {
      ko: '종료 없는 관제 실습 모드 — 교통량과 뇌우 강도를 조절하며 ILS 유도·보유 선회·속도 제어를 연습하세요.',
      en: 'Penalty-free training scope — adjust traffic density and storm intensity to practice ILS vectoring.',
    },
  },
];

export interface AtcState {
  scenarioId: AtcScenarioId;
  elapsedSec: number;
  /** Rotating radar sweep arm angle in radians. */
  sweepAngle: number;
  paused: boolean;
  speedMult: 1 | 2;
  /** Tunable sandbox parameters */
  spawnIntervalSec: number;
  stormIntensityScale: number;

  runways: RunwayDef[];
  aircraft: Aircraft[];
  storms: StormCell[];
  conflicts: ConflictPair[];
  events: AtcEvent[];
  touchdownBursts: { x: number; y: number; life: number }[];

  selectedId: number | null;
  spawnTimer: number;
  landedCount: number;
  score: number;
  streak: number;
  safetyPct: number;
  status: 'running' | 'gameover';
  gameOverReason: 'conflict' | 'fuel' | null;

  nextId: number;
  rngState: number;
}

export interface CreateAtcOptions {
  warmup?: boolean;
  seed?: number;
}

export function getAtcScenario(id: AtcScenarioId): AtcScenario {
  return ATC_SCENARIOS.find((s) => s.id === id) ?? ATC_SCENARIOS[0];
}

function nextRand(state: AtcState): number {
  state.rngState = (state.rngState + 0x6d2b79f5) | 0;
  let t = Math.imul(state.rngState ^ (state.rngState >>> 15), 1 | state.rngState);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

export function angleDiff(a: number, b: number): number {
  let d = (a - b) % (Math.PI * 2);
  if (d > Math.PI) d -= Math.PI * 2;
  if (d < -Math.PI) d += Math.PI * 2;
  return d;
}

function pushEvent(state: AtcState, kind: AtcEvent['kind'], textKo: string, textEn: string): void {
  state.events.unshift({ id: state.nextId++, kind, textKo, textEn });
  if (state.events.length > 5) state.events.pop();
}

/** Checks if point `(x, y)` lies inside a runway's glowing ILS approach cone. */
export function pointInIlsCone(x: number, y: number, rwy: RunwayDef): boolean {
  // Approach vector points backward from runway threshold opposite landing heading
  const backX = -Math.cos(rwy.heading);
  const backY = -Math.sin(rwy.heading);
  const dx = x - rwy.x;
  const dy = y - rwy.y;
  const along = dx * backX + dy * backY;
  if (along < 0.02 || along > rwy.ilsLength) return false;
  const perp = Math.abs(-dx * backY + dy * backX);
  const maxPerp = Math.max(0.032, along * Math.tan(rwy.ilsHalfAngle));
  return perp <= maxPerp;
}

export function spawnAircraft(state: AtcState, forceMayday = false, forceAngle?: number): Aircraft {
  const sc = getAtcScenario(state.scenarioId);
  const entryAngle = forceAngle ?? nextRand(state) * Math.PI * 2;
  const spawnR = 0.89;
  const x = Math.cos(entryAngle) * spawnR;
  const y = Math.sin(entryAngle) * spawnR;
  // Aim inward with slight offset so jets naturally enter controlled airspace without colliding at (0,0)
  const towardCenter = Math.atan2(-y, -x) + (nextRand(state) - 0.5) * 0.42;
  const isMayday = forceMayday || nextRand(state) < sc.maydayChance;
  const kind: Aircraft['kind'] = isMayday ? 'mayday' : nextRand(state) < 0.45 ? 'heavy' : 'regional';
  const prefix = CALLSIGN_PREFIXES[Math.floor(nextRand(state) * CALLSIGN_PREFIXES.length)];
  const num = 100 + Math.floor(nextRand(state) * 890);

  const ac: Aircraft = {
    id: state.nextId++,
    callsign: `${prefix}${num}`,
    kind,
    x,
    y,
    heading: towardCenter,
    speedSetting: kind === 'mayday' ? 'fast' : 'normal',
    speedWorld: SPEED_WORLD_BASE[kind === 'mayday' ? 'fast' : 'normal'],
    altitudeFt: 4000,
    fuelSec: kind === 'mayday' ? 58 : 260,
    waypoints: [],
    holding: false,
    ilsRunwayId: null,
    inStorm: false,
    conflictLevel: 0,
    trail: [{ x, y }],
  };

  state.aircraft.push(ac);
  if (kind === 'mayday') {
    pushEvent(
      state,
      'mayday',
      `🚨 ${ac.callsign} MAYDAY 연료 비상! 최우선 착륙 유도 필요`,
      `🚨 ${ac.callsign} MAYDAY LOW FUEL — Priority landing required`,
    );
  }
  return ac;
}

export function createAtcState(scenarioId: AtcScenarioId, options: CreateAtcOptions = {}): AtcState {
  const sc = getAtcScenario(scenarioId);
  const state: AtcState = {
    scenarioId: sc.id,
    elapsedSec: 0,
    sweepAngle: 0.8,
    paused: false,
    speedMult: 1,
    spawnIntervalSec: sc.spawnIntervalSec,
    stormIntensityScale: 1.0,
    runways: sc.runways.map((r) => ({ ...r })),
    aircraft: [],
    storms: [],
    conflicts: [],
    events: [],
    touchdownBursts: [],
    selectedId: null,
    spawnTimer: 2.5,
    landedCount: 0,
    score: 0,
    streak: 0,
    safetyPct: 100,
    status: 'running',
    gameOverReason: null,
    nextId: 1,
    rngState: options.seed ?? 0x41c64e6d,
  };

  // Seed Doppler thunderstorm cells away from runway thresholds
  const stormSlots: readonly [number, number, number][] = [
    [-0.42, 0.34, 0.21],
    [0.44, -0.28, 0.23],
    [-0.36, -0.44, 0.19],
  ];
  for (let i = 0; i < sc.stormCount && i < stormSlots.length; i += 1) {
    const [sx, sy, sr] = stormSlots[i];
    state.storms.push({
      id: state.nextId++,
      x: sx,
      y: sy,
      vx: (nextRand(state) - 0.5) * 0.018,
      vy: (nextRand(state) - 0.5) * 0.018,
      radius: sr,
      intensity: 0.78 + nextRand(state) * 0.22,
    });
  }

  // Spawn an authentic initial radar wave spaced cleanly around the compass
  const initialAngles = [0.42, 1.85, 3.35, 4.65, 5.55];
  for (let i = 0; i < initialAngles.length; i += 1) {
    const forceMayday = sc.id === 'mayday_cross' && i === 1;
    const ac = spawnAircraft(state, forceMayday, initialAngles[i]);
    if (i === 0) {
      // Place one lead jet smoothly lined up on ILS final for immediate radar clarity
      const rwy = state.runways[0];
      const backX = -Math.cos(rwy.heading);
      const backY = -Math.sin(rwy.heading);
      ac.x = rwy.x + backX * 0.34;
      ac.y = rwy.y + backY * 0.34;
      ac.heading = rwy.heading;
      ac.ilsRunwayId = rwy.id;
      ac.altitudeFt = 2100;
      ac.trail = [{ x: ac.x, y: ac.y }];
    }
  }
  state.selectedId = state.aircraft[1]?.id ?? null;

  if (options.warmup) {
    // Advance gently to build lush glowing phosphor breadcrumb trails while keeping 100% safety
    for (let i = 0; i < 65; i += 1) {
      stepAtcState(state, 0.05, true);
    }
    state.safetyPct = 100;
    state.status = 'running';
  }

  return state;
}

/** Assigns a user-drawn waypoint path to an aircraft; auto-locks ILS if the end point sits inside a runway funnel. */
export function assignAircraftPath(state: AtcState, aircraftId: number, rawPath: readonly Vec2[]): void {
  const ac = state.aircraft.find((a) => a.id === aircraftId);
  if (!ac || rawPath.length === 0) return;

  // Downsample path cleanly so turns stay smooth and realistic
  const filtered: Vec2[] = [];
  for (let i = 0; i < rawPath.length; i += 1) {
    const p = rawPath[i];
    const prev = filtered[filtered.length - 1];
    if (!prev || Math.hypot(p.x - prev.x, p.y - prev.y) >= 0.045) {
      filtered.push({ x: p.x, y: p.y });
    }
  }
  const last = rawPath[rawPath.length - 1];
  if (filtered.length === 0 || Math.hypot(last.x - filtered[filtered.length - 1].x, last.y - filtered[filtered.length - 1].y) > 0.015) {
    filtered.push({ x: last.x, y: last.y });
  }

  ac.holding = false;
  ac.ilsRunwayId = null;
  ac.waypoints = filtered;

  // Snap to ILS localizer if endpoint lands inside a runway approach funnel
  for (let i = 0; i < state.runways.length; i += 1) {
    const rwy = state.runways[i];
    if (pointInIlsCone(last.x, last.y, rwy) || Math.hypot(last.x - rwy.x, last.y - rwy.y) < 0.07) {
      // Add an alignment lead-in waypoint on the extended centerline then the threshold
      const backX = -Math.cos(rwy.heading);
      const backY = -Math.sin(rwy.heading);
      const alignPt = { x: rwy.x + backX * 0.24, y: rwy.y + backY * 0.24 };
      ac.waypoints.push(alignPt, { x: rwy.x, y: rwy.y });
      ac.ilsRunwayId = rwy.id;
      pushEvent(
        state,
        'ils',
        `${ac.callsign} → ${rwy.label} ILS 접근 인가`,
        `${ac.callsign} cleared ILS ${rwy.label}`,
      );
      break;
    }
  }
}

export function toggleHoldOrbit(state: AtcState, aircraftId: number): void {
  const ac = state.aircraft.find((a) => a.id === aircraftId);
  if (!ac) return;
  ac.holding = !ac.holding;
  if (ac.holding) {
    ac.ilsRunwayId = null;
    ac.waypoints = [];
  }
}

export function cycleAircraftSpeed(state: AtcState, aircraftId: number): void {
  const ac = state.aircraft.find((a) => a.id === aircraftId);
  if (!ac) return;
  ac.speedSetting = ac.speedSetting === 'slow' ? 'normal' : ac.speedSetting === 'normal' ? 'fast' : 'slow';
  ac.speedWorld = SPEED_WORLD_BASE[ac.speedSetting];
}

export function triggerGoAround(state: AtcState, aircraftId: number): void {
  const ac = state.aircraft.find((a) => a.id === aircraftId);
  if (!ac) return;
  ac.ilsRunwayId = null;
  ac.holding = false;
  ac.altitudeFt = Math.max(ac.altitudeFt, 3200);
  // Climb straight ahead 0.26 units then bank right onto downwind
  const aheadX = ac.x + Math.cos(ac.heading) * 0.26;
  const aheadY = ac.y + Math.sin(ac.heading) * 0.26;
  const turnAng = ac.heading + 1.35;
  ac.waypoints = [
    { x: Math.max(-0.82, Math.min(0.82, aheadX)), y: Math.max(-0.82, Math.min(0.82, aheadY)) },
    {
      x: Math.max(-0.82, Math.min(0.82, aheadX + Math.cos(turnAng) * 0.28)),
      y: Math.max(-0.82, Math.min(0.82, aheadY + Math.sin(turnAng) * 0.28)),
    },
  ];
  pushEvent(state, 'goaround', `${ac.callsign} 복행(Go-Around) 실시`, `${ac.callsign} executing Go-Around`);
}

/** Advances radar simulation by `rawDt` seconds. */
export function stepAtcState(state: AtcState, rawDt: number, warmup = false): void {
  const dt = Math.min(Math.max(rawDt, 0), 0.05) * (warmup ? 1 : state.speedMult);
  if (!warmup && (state.paused || state.status !== 'running')) return;

  const sc = getAtcScenario(state.scenarioId);
  state.elapsedSec += dt;
  // Classic TRACON 12-RPM radar sweep (1 full sweep every 5 seconds)
  state.sweepAngle = (state.sweepAngle - dt * 1.25 + Math.PI * 20) % (Math.PI * 2);

  // Decay touchdown celebration bursts
  for (let i = state.touchdownBursts.length - 1; i >= 0; i -= 1) {
    state.touchdownBursts[i].life -= dt;
    if (state.touchdownBursts[i].life <= 0) state.touchdownBursts.splice(i, 1);
  }

  // Drift Doppler storm cells gently inside the radar scope
  for (let i = 0; i < state.storms.length; i += 1) {
    const st = state.storms[i];
    st.x += st.vx * dt;
    st.y += st.vy * dt;
    if (Math.hypot(st.x, st.y) > 0.68) {
      st.vx = -st.vx;
      st.vy = -st.vy;
    }
  }

  // Spawn arriving aircraft periodically
  if (!warmup) {
    state.spawnTimer -= dt;
    if (state.spawnTimer <= 0 && state.aircraft.length < sc.maxAircraft) {
      spawnAircraft(state);
      state.spawnTimer = Math.max(3.6, state.spawnIntervalSec);
    }
  }

  // Move aircraft & resolve ILS approaches + touchdowns
  for (let i = state.aircraft.length - 1; i >= 0; i -= 1) {
    const ac = state.aircraft[i];
    const maxTurnRate = ac.kind === 'heavy' ? 0.92 : 1.22;

    if (ac.holding) {
      ac.heading = (ac.heading + 0.78 * dt + Math.PI * 2) % (Math.PI * 2);
    } else if (ac.waypoints.length > 0) {
      const target = ac.waypoints[0];
      const dx = target.x - ac.x;
      const dy = target.y - ac.y;
      const dist = Math.hypot(dx, dy);
      if (dist < 0.042) {
        ac.waypoints.shift();
      } else {
        const desired = Math.atan2(dy, dx);
        const diff = angleDiff(desired, ac.heading);
        ac.heading = (ac.heading + Math.max(-maxTurnRate * dt, Math.min(maxTurnRate * dt, diff)) + Math.PI * 2) % (Math.PI * 2);
      }
    } else if (ac.ilsRunwayId) {
      const rwy = state.runways.find((r) => r.id === ac.ilsRunwayId);
      if (rwy) {
        const desired = Math.atan2(rwy.y - ac.y, rwy.x - ac.x);
        const diff = angleDiff(desired, ac.heading);
        ac.heading = (ac.heading + Math.max(-maxTurnRate * 1.4 * dt, Math.min(maxTurnRate * 1.4 * dt, diff)) + Math.PI * 2) % (Math.PI * 2);
      }
    } else {
      // Auto-capture ILS if flying naturally into an approach cone aligned within 38 deg
      for (let r = 0; r < state.runways.length; r += 1) {
        const rwy = state.runways[r];
        if (pointInIlsCone(ac.x, ac.y, rwy) && Math.abs(angleDiff(ac.heading, rwy.heading)) < 0.68) {
          ac.ilsRunwayId = rwy.id;
          ac.waypoints = [{ x: rwy.x, y: rwy.y }];
          break;
        }
      }
    }

    // Keep aircraft gently inside outer airspace boundary (auto-turn back if drifting out)
    const rDist = Math.hypot(ac.x, ac.y);
    if (rDist > 0.94) {
      const backIn = Math.atan2(-ac.y, -ac.x);
      const diff = angleDiff(backIn, ac.heading);
      ac.heading = (ac.heading + Math.max(-1.4 * dt, Math.min(1.4 * dt, diff)) + Math.PI * 2) % (Math.PI * 2);
    }

    // Advance position
    const spd = ac.ilsRunwayId ? ac.speedWorld * 0.86 : ac.speedWorld;
    ac.x += Math.cos(ac.heading) * spd * dt;
    ac.y += Math.sin(ac.heading) * spd * dt;

    // Record phosphor breadcrumb trail
    const lastTr = ac.trail[ac.trail.length - 1];
    if (!lastTr || Math.hypot(ac.x - lastTr.x, ac.y - lastTr.y) >= 0.014) {
      ac.trail.push({ x: ac.x, y: ac.y });
      if (ac.trail.length > 26) ac.trail.shift();
    }

    // Altitude glideslope descent when locked on ILS
    if (ac.ilsRunwayId) {
      const rwy = state.runways.find((r) => r.id === ac.ilsRunwayId);
      if (rwy) {
        const dToThr = Math.hypot(ac.x - rwy.x, ac.y - rwy.y);
        ac.altitudeFt = Math.min(4000, Math.max(0, Math.round((dToThr / rwy.ilsLength) * 3800)));
        if (dToThr < 0.036) {
          // Safe Touchdown!
          if (!warmup) {
            state.landedCount += 1;
            state.streak += 1;
            const bonus = ac.kind === 'mayday' ? 450 : ac.kind === 'heavy' ? 280 : 220;
            state.score += bonus + state.streak * 25;
            state.safetyPct = Math.min(100, state.safetyPct + 4);
            state.touchdownBursts.push({ x: rwy.x, y: rwy.y, life: 0.9 });
            pushEvent(
              state,
              'landed',
              `✓ ${ac.callsign} ${rwy.label} 안전 착륙 (+${bonus})`,
              `✓ ${ac.callsign} landed safely on ${rwy.label} (+${bonus})`,
            );
          }
          if (state.selectedId === ac.id) state.selectedId = null;
          state.aircraft.splice(i, 1);
          continue;
        }
      }
    }

    // Storm turbulence check
    ac.inStorm = false;
    if (state.stormIntensityScale > 0.1) {
      for (let s = 0; s < state.storms.length; s += 1) {
        const st = state.storms[s];
        const effR = st.radius * 0.62 * state.stormIntensityScale;
        if (Math.hypot(ac.x - st.x, ac.y - st.y) < effR) {
          ac.inStorm = true;
          if (!warmup && !sc.isSandbox) {
            state.safetyPct = Math.max(0, state.safetyPct - dt * 5.5);
          }
          break;
        }
      }
    }

    // Fuel countdown (critical on MAYDAY aircraft)
    if (!warmup) {
      ac.fuelSec = Math.max(0, ac.fuelSec - dt);
      if (ac.kind === 'mayday' && ac.fuelSec <= 0 && !sc.isSandbox) {
        state.status = 'gameover';
        state.gameOverReason = 'fuel';
        return;
      }
    }
  }

  // ICAO 3NM Horizontal Separation & TCAS Conflict Evaluation
  state.conflicts = [];
  for (let i = 0; i < state.aircraft.length; i += 1) {
    state.aircraft[i].conflictLevel = 0;
  }

  for (let i = 0; i < state.aircraft.length; i += 1) {
    const a = state.aircraft[i];
    for (let j = i + 1; j < state.aircraft.length; j += 1) {
      const b = state.aircraft[j];
      // Vertical separation (>= 1200 ft difference) keeps aircraft safely separated
      if (Math.abs(a.altitudeFt - b.altitudeFt) >= 1200) continue;
      const dist = Math.hypot(a.x - b.x, a.y - b.y);
      if (dist < SEPARATION_CAUTION_WORLD) {
        const level: 1 | 2 = dist < SEPARATION_CONFLICT_WORLD ? 2 : 1;
        a.conflictLevel = Math.max(a.conflictLevel, level) as 0 | 1 | 2;
        b.conflictLevel = Math.max(b.conflictLevel, level) as 0 | 1 | 2;
        state.conflicts.push({
          x: (a.x + b.x) * 0.5,
          y: (a.y + b.y) * 0.5,
          distNm: Math.round(dist * RADAR_RANGE_NM * 10) / 10,
          level,
        });

        if (!warmup && level === 2 && !sc.isSandbox) {
          state.safetyPct = Math.max(0, state.safetyPct - dt * 14);
          state.streak = 0;
        }
      }
    }
  }

  if (!warmup && !sc.isSandbox && state.safetyPct <= 0) {
    state.status = 'gameover';
    state.gameOverReason = 'conflict';
  }
}
