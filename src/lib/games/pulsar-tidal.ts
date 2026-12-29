/**
 * Pulsar Tidal — Pure Neutron Star Pulsar & Tidal-Lock Rhythm Arcade Engine.
 *
 * Models a rotating millisecond neutron star pulsar with twin relativistic gamma-ray beams,
 * 3 discrete Keplerian resonant orbital shells (inner tidal Roche-proximity ×3, mid ×2, outer ×1),
 * radial Starquake crustal shockwaves (Magnetar mode), harmonic resonance nodes, and beat-synced
 * Phase-Shift orbital hops. Pure TypeScript, zero DOM/WebGL dependencies, fully deterministic.
 */

export type PulsarPresetId = 'crab' | 'millisecond' | 'magnetar' | 'zen';

export type JudgmentKind = 'PERFECT' | 'RESONANCE' | 'SUPER' | 'HIT' | null;

export interface PulsarPreset {
  readonly id: PulsarPresetId;
  readonly bpm: number;
  /** Half-width of each relativistic gamma beam cone in radians. */
  readonly beamHalfAngle: number;
  /** Magnetic dipole tilt relative to spin axis (visual obliquity in radians). */
  readonly magneticObliquity: number;
  /** Interval in beats between expanding Magnetar Starquake rings (0 = disabled). */
  readonly starquakeEveryBeats: number;
  /** Whether shield damage is disabled (Radio Telescope Lab sandbox). */
  readonly isSandbox: boolean;
  /** RGB theme palette [primary, secondary, nebulaAccent] in 0..1 linear space. */
  readonly palette: {
    readonly core: readonly [number, number, number];
    readonly beam: readonly [number, number, number];
    readonly nebulaA: readonly [number, number, number];
    readonly nebulaB: readonly [number, number, number];
    readonly shock: readonly [number, number, number];
  };
  readonly name: { readonly ko: string; readonly en: string };
  readonly subtitle: { readonly ko: string; readonly en: string };
}

export const ORBIT_RADII: readonly [number, number, number] = [0.34, 0.56, 0.78];
export const ORBIT_MULTIPLIERS: readonly [number, number, number] = [3, 2, 1];
/** Keplerian angular speeds (rad/s) proportional to r^(-3/2), tuned for crisp readability. */
export const ORBIT_ANGULAR_SPEEDS: readonly [number, number, number] = [1.45, 0.92, 0.62];
/** Relative tidal gravity gradient (g-factor) experienced at each orbital shell. */
export const ORBIT_TIDAL_STRAIN: readonly [number, number, number] = [8.4, 3.1, 1.2];

export const PULSAR_PRESETS: readonly PulsarPreset[] = [
  {
    id: 'crab',
    bpm: 118,
    beamHalfAngle: 0.165,
    magneticObliquity: 0.66,
    starquakeEveryBeats: 0,
    isSandbox: false,
    palette: {
      core: [0.76, 0.96, 1.0],
      beam: [0.22, 0.88, 1.0],
      nebulaA: [0.07, 0.42, 0.62],
      nebulaB: [0.88, 0.48, 0.18],
      shock: [1.0, 0.76, 0.25],
    },
    name: { ko: '게 성운 펄서', en: 'Crab Nebula Pulsar' },
    subtitle: {
      ko: '118 BPM 초신성 잔해 속 쌍둥이 감마선 빔을 리듬 점프로 회피하고 공명 노드를 흡수하세요.',
      en: '118 BPM supernova remnant — hop across resonant rings on the beat to phase-dodge twin gamma beams.',
    },
  },
  {
    id: 'millisecond',
    bpm: 148,
    beamHalfAngle: 0.145,
    magneticObliquity: 0.82,
    starquakeEveryBeats: 8,
    isSandbox: false,
    palette: {
      core: [0.88, 0.92, 1.0],
      beam: [0.46, 0.56, 1.0],
      nebulaA: [0.24, 0.14, 0.64],
      nebulaB: [0.12, 0.78, 0.94],
      shock: [0.68, 0.42, 1.0],
    },
    name: { ko: '밀리초 펄서', en: 'Millisecond Pulsar' },
    subtitle: {
      ko: '148 BPM 초고속 자전 펄서! 안쪽 로슈 궤도(×3)에서 조석력을 견디며 극한 콤보를 쌓으세요.',
      en: '148 BPM hyper-spinning pulsar — surf the inner Roche-proximity ×3 ring for massive combo chains.',
    },
  },
  {
    id: 'magnetar',
    bpm: 126,
    beamHalfAngle: 0.16,
    magneticObliquity: 0.95,
    starquakeEveryBeats: 4,
    isSandbox: false,
    palette: {
      core: [1.0, 0.86, 0.92],
      beam: [1.0, 0.26, 0.58],
      nebulaA: [0.58, 0.08, 0.28],
      nebulaB: [0.96, 0.46, 0.16],
      shock: [1.0, 0.36, 0.18],
    },
    name: { ko: '마그네타 성진', en: 'Magnetar Starquake' },
    subtitle: {
      ko: '극초강력 자기장 성진(Starquake) 폭발! 4박마다 퍼져나가는 충격파 고리를 위상 점프로 뛰어넘으세요.',
      en: 'Extreme magnetosphere starquakes — phase-hop over expanding crustal shockwave rings every 4 beats.',
    },
  },
  {
    id: 'zen',
    bpm: 96,
    beamHalfAngle: 0.15,
    magneticObliquity: 0.72,
    starquakeEveryBeats: 6,
    isSandbox: true,
    palette: {
      core: [0.8, 1.0, 0.94],
      beam: [0.18, 0.94, 0.78],
      nebulaA: [0.06, 0.36, 0.42],
      nebulaB: [0.42, 0.24, 0.78],
      shock: [0.34, 0.96, 0.84],
    },
    name: { ko: '우주 라디오 관측실', en: 'Radio Telescope Lab' },
    subtitle: {
      ko: '피해 없는 자유 관측 모드 — BPM과 자기장 기울기를 직접 조절하며 실제 펄서 라디오 박동을 감상하세요.',
      en: 'Damage-free radio observatory — tune pulsar BPM, beam cone width, and magnetic tilt in real time.',
    },
  },
];

export interface ResonanceNode {
  id: number;
  ringIndex: 0 | 1 | 2;
  angle: number;
  /** Remaining lifetime in seconds. */
  ttl: number;
  maxTtl: number;
  collected: boolean;
}

export interface ShockwaveRing {
  id: number;
  radius: number;
  speed: number;
  /** Whether this shockwave has already resolved against the player (dodged or hit). */
  resolved: boolean;
  /** Visual category: 'starquake' causes damage if not phase-shifted; 'beat' is pure visual pulse; 'dodge' is player burst. */
  kind: 'starquake' | 'beat' | 'dodge';
  originX: number;
  originY: number;
  intensity: number;
}

export interface TrailSample {
  x: number;
  y: number;
  ringNorm: number;
}

export interface BurstEvent {
  x: number;
  y: number;
  kind: 'resonance' | 'perfect' | 'hit' | 'hop';
}

export interface PulsarState {
  presetId: PulsarPresetId;
  bpm: number;
  beamHalfAngle: number;
  magneticObliquity: number;
  elapsedSec: number;
  /** Pulsar beam sweep angle in radians (twin beams at beamAngle and beamAngle + PI). */
  beamAngle: number;
  /** Beat counter (increments every half-rotation = 1 beat). */
  beatCount: number;
  /** Fractional beat phase 0..1. */
  beatPhase: number;
  /** True on the exact step when a new beat triggers (used by Web Audio synth). */
  beatTriggered: boolean;
  /** Player probe discrete ring index 0 (inner) | 1 (mid) | 2 (outer). */
  ringIndex: 0 | 1 | 2;
  /** Smooth interpolated orbital radius. */
  probeRadius: number;
  /** Player probe polar angle in radians. */
  probeAngle: number;
  /** Remaining Phase-Shift invulnerability window in seconds. */
  phaseShiftTimer: number;
  /** Brief non-damaging sync-in grace period when loading a preset so players can read the beat first. */
  graceTimer: number;
  /** Remaining post-hit invulnerability / flash timer in seconds. */
  hitFlashTimer: number;
  /** Camera shake amplitude (decays smoothly). */
  shakeAmp: number;
  /** Current beam index cooldown so a single beam sweep only resolves once. */
  beamHitCooldown: number;
  /** Score & telemetry */
  score: number;
  combo: number;
  maxCombo: number;
  perfectCount: number;
  nodesCollected: number;
  shieldPct: number;
  tidalStrain: number;
  status: 'playing' | 'gameover';
  lastJudgment: JudgmentKind;
  judgmentTimer: number;
  nodes: ResonanceNode[];
  shockwaves: ShockwaveRing[];
  trail: TrailSample[];
  /** Ephemeral burst events consumed by the WebGL particle renderer each frame. */
  bursts: BurstEvent[];
  nextEntityId: number;
  rngState: number;
}

export interface CreatePulsarOptions {
  warmup?: boolean;
  seed?: number;
}

export function getPreset(id: PulsarPresetId): PulsarPreset {
  return PULSAR_PRESETS.find((p) => p.id === id) ?? PULSAR_PRESETS[0];
}

/** Fast deterministic Mulberry32 PRNG step for reproducible tests & smooth gameplay. */
function nextRand(state: PulsarState): number {
  state.rngState = (state.rngState + 0x6d2b79f5) | 0;
  let t = Math.imul(state.rngState ^ (state.rngState >>> 15), 1 | state.rngState);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

/** Shortest signed angular distance between two angles in [-PI, PI]. */
export function shortestAngleDiff(a: number, b: number): number {
  let d = (a - b) % (Math.PI * 2);
  if (d > Math.PI) d -= Math.PI * 2;
  if (d < -Math.PI) d += Math.PI * 2;
  return d;
}

/** Minimum angular distance from `probeAngle` to either of the twin opposite pulsar beams. */
export function distanceToTwinBeams(probeAngle: number, beamAngle: number): number {
  const d1 = Math.abs(shortestAngleDiff(probeAngle, beamAngle));
  const d2 = Math.abs(shortestAngleDiff(probeAngle, beamAngle + Math.PI));
  return Math.min(d1, d2);
}

function spawnNode(state: PulsarState, preferredRing?: 0 | 1 | 2): void {
  const ring = preferredRing ?? (Math.floor(nextRand(state) * 3) as 0 | 1 | 2);
  // Spawn ahead of the player probe along its counter-clockwise orbital path so it's always reachable.
  const aheadOffset = 0.75 + nextRand(state) * 2.4;
  const angle = (state.probeAngle + aheadOffset) % (Math.PI * 2);
  const ttl = 11.0;
  state.nodes.push({
    id: state.nextEntityId++,
    ringIndex: ring,
    angle,
    ttl,
    maxTtl: ttl,
    collected: false,
  });
}

export function createPulsarState(
  presetId: PulsarPresetId,
  options: CreatePulsarOptions = {},
): PulsarState {
  const preset = getPreset(presetId);
  const state: PulsarState = {
    presetId: preset.id,
    bpm: preset.bpm,
    beamHalfAngle: preset.beamHalfAngle,
    magneticObliquity: preset.magneticObliquity,
    elapsedSec: 0,
    beamAngle: 0.42,
    beatCount: 0,
    beatPhase: 0,
    beatTriggered: false,
    ringIndex: 1,
    probeRadius: ORBIT_RADII[1],
    probeAngle: 1.85,
    phaseShiftTimer: 0,
    graceTimer: 3.2,
    hitFlashTimer: 0,
    shakeAmp: 0,
    beamHitCooldown: 0,
    score: 0,
    combo: 0,
    maxCombo: 0,
    perfectCount: 0,
    nodesCollected: 0,
    shieldPct: 100,
    tidalStrain: ORBIT_TIDAL_STRAIN[1],
    status: 'playing',
    lastJudgment: null,
    judgmentTimer: 0,
    nodes: [],
    shockwaves: [],
    trail: [],
    bursts: [],
    nextEntityId: 1,
    rngState: options.seed ?? 0x51f29a31,
  };

  // Pre-seed 4 golden resonance nodes distributed across all 3 orbital shells.
  spawnNode(state, 0);
  spawnNode(state, 1);
  spawnNode(state, 2);
  spawnNode(state, 0);

  if (options.warmup) {
    // Pre-warm probe orbital plasma trail + subtle visual beat ring while keeping 100% shield & clean score.
    const warmupSteps = 44;
    const dt = 1 / 60;
    for (let i = 0; i < warmupSteps; i += 1) {
      stepPulsarState(state, dt, true);
    }
    // Add one scenic mid-flight shockwave on Magnetar / Zen so frame 1 immediately showcases the signature mechanic.
    if (preset.starquakeEveryBeats > 0) {
      state.shockwaves.push({
        id: state.nextEntityId++,
        radius: 0.44,
        speed: 0.46,
        resolved: true,
        kind: 'starquake',
        originX: 0,
        originY: 0,
        intensity: 1.0,
      });
    }
    state.shockwaves.push({
      id: state.nextEntityId++,
      radius: 0.24,
      speed: 0.68,
      resolved: true,
      kind: 'beat',
      originX: 0,
      originY: 0,
      intensity: 0.72,
    });
    state.bursts.length = 0;
  }

  return state;
}

/**
 * Player input: Phase-Hop between orbital shells.
 * - `direction === 'cycle'`: cycles 1 -> 0 -> 2 -> 1 (or 0 -> 1 -> 2 -> 0) for effortless one-tap play.
 * - `direction === 'in'`: moves toward inner high-multiplier ring (down to 0).
 * - `direction === 'out'`: moves toward outer safe ring (up to 2).
 */
export function triggerPhaseHop(
  state: PulsarState,
  direction: 'cycle' | 'in' | 'out' = 'cycle',
): void {
  if (state.status !== 'playing') return;

  if (direction === 'in') {
    state.ringIndex = Math.max(0, state.ringIndex - 1) as 0 | 1 | 2;
  } else if (direction === 'out') {
    state.ringIndex = Math.min(2, state.ringIndex + 1) as 0 | 1 | 2;
  } else {
    state.ringIndex = ((state.ringIndex + 1) % 3) as 0 | 1 | 2;
  }

  // First intentional hop ends the opening sync-in grace window immediately.
  state.graceTimer = 0;

  // Grant crisp 0.28s Phase-Shift invulnerability shield so rhythmic hops slice right through gamma beams & starquakes!
  state.phaseShiftTimer = 0.28;

  const px = Math.cos(state.probeAngle) * state.probeRadius;
  const py = Math.sin(state.probeAngle) * state.probeRadius;
  state.bursts.push({ x: px, y: py, kind: 'hop' });

  // Reward immediate proactive phase-hop right before a beam sweep!
  const beamDist = distanceToTwinBeams(state.probeAngle, state.beamAngle);
  if (beamDist < state.beamHalfAngle * 1.9 && state.beamHitCooldown <= 0) {
    awardPerfectDodge(state, px, py);
    state.beamHitCooldown = 0.42;
  }
}

function awardPerfectDodge(state: PulsarState, px: number, py: number): void {
  const mult = ORBIT_MULTIPLIERS[state.ringIndex];
  state.combo += 1;
  state.maxCombo = Math.max(state.maxCombo, state.combo);
  state.perfectCount += 1;
  state.score += Math.round(150 * mult * (1 + Math.min(state.combo, 20) * 0.15));
  state.shieldPct = Math.min(100, state.shieldPct + 3);
  state.lastJudgment = 'PERFECT';
  state.judgmentTimer = 0.95;
  state.bursts.push({ x: px, y: py, kind: 'perfect' });
  state.shockwaves.push({
    id: state.nextEntityId++,
    radius: 0.04,
    speed: 0.72,
    resolved: true,
    kind: 'dodge',
    originX: px,
    originY: py,
    intensity: 1.0,
  });
}

function applyShieldHit(state: PulsarState, damage: number, px: number, py: number): void {
  const preset = getPreset(state.presetId);
  if (preset.isSandbox) return;
  state.shieldPct = Math.max(0, state.shieldPct - damage);
  state.combo = 0;
  state.hitFlashTimer = 0.48;
  state.shakeAmp = 0.028;
  state.lastJudgment = 'HIT';
  state.judgmentTimer = 0.9;
  state.bursts.push({ x: px, y: py, kind: 'hit' });
  if (state.shieldPct <= 0) {
    state.status = 'gameover';
  }
}

/**
 * Advances simulation by `dt` seconds (clamped for stability).
 * When `warmup` is true, trails & motion evolve naturally while score, shield, and combat remain untouched.
 */
export function stepPulsarState(state: PulsarState, rawDt: number, warmup = false): void {
  const dt = Math.min(Math.max(rawDt, 0), 0.05);
  state.beatTriggered = false;
  if (state.status !== 'playing') {
    state.shakeAmp = Math.max(0, state.shakeAmp - dt * 0.08);
    state.hitFlashTimer = Math.max(0, state.hitFlashTimer - dt);
    return;
  }

  const preset = getPreset(state.presetId);
  const beatsPerSec = state.bpm / 60;
  // Twin opposite beams sweep PI radians per beat (1 full rotation = 2 beats).
  const beamAngularVel = Math.PI * beatsPerSec;

  const prevTotalBeats = Math.floor(state.elapsedSec * beatsPerSec);
  state.elapsedSec += dt;
  const nextTotalBeats = Math.floor(state.elapsedSec * beatsPerSec);
  state.beatPhase = (state.elapsedSec * beatsPerSec) % 1;

  // Beams sweep clockwise while probe orbits counter-clockwise for exhilarating readable intersections!
  state.beamAngle = (state.beamAngle - beamAngularVel * dt + Math.PI * 20) % (Math.PI * 2);

  if (nextTotalBeats > prevTotalBeats) {
    state.beatCount += 1;
    state.beatTriggered = !warmup;

    // Emit subtle radio-telescope visual pulse ring on every beat
    state.shockwaves.push({
      id: state.nextEntityId++,
      radius: 0.09,
      speed: 0.72,
      resolved: true,
      kind: 'beat',
      originX: 0,
      originY: 0,
      intensity: 0.65,
    });

    // Magnetar / Millisecond Starquake Crustal Shockwave!
    if (!warmup && preset.starquakeEveryBeats > 0 && state.beatCount % preset.starquakeEveryBeats === 0) {
      state.shockwaves.push({
        id: state.nextEntityId++,
        radius: 0.11,
        speed: 0.44 + (state.bpm - 100) * 0.0014,
        resolved: false,
        kind: 'starquake',
        originX: 0,
        originY: 0,
        intensity: 1.0,
      });
    }
  }

  // Smooth spring interpolation toward target orbital shell
  const targetR = ORBIT_RADII[state.ringIndex];
  state.probeRadius += (targetR - state.probeRadius) * Math.min(1, dt * 15);
  state.tidalStrain += (ORBIT_TIDAL_STRAIN[state.ringIndex] - state.tidalStrain) * Math.min(1, dt * 8);

  // Keplerian angular speed increases smoothly as probe moves inward
  const omega = ORBIT_ANGULAR_SPEEDS[state.ringIndex];
  state.probeAngle = (state.probeAngle + omega * dt) % (Math.PI * 2);

  const px = Math.cos(state.probeAngle) * state.probeRadius;
  const py = Math.sin(state.probeAngle) * state.probeRadius;

  // Update probe glowing plasma trail (cap at 56 samples)
  state.trail.push({ x: px, y: py, ringNorm: (2 - state.ringIndex) / 2 });
  if (state.trail.length > 56) {
    state.trail.shift();
  }

  // Timers decay
  state.phaseShiftTimer = Math.max(0, state.phaseShiftTimer - dt);
  if (!warmup) {
    state.graceTimer = Math.max(0, state.graceTimer - dt);
  }
  state.hitFlashTimer = Math.max(0, state.hitFlashTimer - dt);
  state.beamHitCooldown = Math.max(0, state.beamHitCooldown - dt);
  state.shakeAmp = Math.max(0, state.shakeAmp - dt * 0.075);
  state.judgmentTimer = Math.max(0, state.judgmentTimer - dt);
  if (state.judgmentTimer <= 0) {
    state.lastJudgment = null;
  }

  // Advance shockwave rings & check Starquake collision/dodge
  for (let i = state.shockwaves.length - 1; i >= 0; i -= 1) {
    const sw = state.shockwaves[i];
    sw.radius += sw.speed * dt;
    if (sw.kind === 'dodge') {
      sw.intensity = Math.max(0, sw.intensity - dt * 2.2);
    } else if (sw.kind === 'beat') {
      sw.intensity = Math.max(0, 1 - sw.radius / 1.05) * 0.6;
    } else {
      sw.intensity = Math.max(0, 1 - sw.radius / 1.18);
    }

    if (!warmup && sw.kind === 'starquake' && !sw.resolved) {
      if (Math.abs(sw.radius - state.probeRadius) < 0.042) {
        sw.resolved = true;
        if (state.phaseShiftTimer > 0) {
          awardPerfectDodge(state, px, py);
        } else if (state.graceTimer <= 0) {
          applyShieldHit(state, 20, px, py);
        }
      }
    }

    if (sw.radius > 1.25 || sw.intensity <= 0.01) {
      state.shockwaves.splice(i, 1);
    }
  }

  if (warmup) {
    return;
  }

  // Check twin relativistic gamma-ray beam intersection
  const beamDist = distanceToTwinBeams(state.probeAngle, state.beamAngle);
  // Inner shell has narrower arc tolerance, outer shell slightly wider visually — scale slightly by radius
  const effectiveHalfWidth = state.beamHalfAngle * (0.85 + state.probeRadius * 0.22);
  if (beamDist < effectiveHalfWidth && state.beamHitCooldown <= 0) {
    state.beamHitCooldown = 0.42;
    if (state.phaseShiftTimer > 0) {
      awardPerfectDodge(state, px, py);
    } else if (state.graceTimer <= 0) {
      applyShieldHit(state, 18, px, py);
    }
  }

  // Update Resonance Nodes & detect capture
  for (let i = state.nodes.length - 1; i >= 0; i -= 1) {
    const node = state.nodes[i];
    node.ttl -= dt;
    // Nodes drift very slowly forward along their ring
    node.angle = (node.angle + ORBIT_ANGULAR_SPEEDS[node.ringIndex] * 0.14 * dt) % (Math.PI * 2);

    const nodeR = ORBIT_RADII[node.ringIndex];
    const radialDiff = Math.abs(state.probeRadius - nodeR);
    const angularDiff = Math.abs(shortestAngleDiff(state.probeAngle, node.angle));

    if (!node.collected && radialDiff < 0.085 && angularDiff < 0.17) {
      node.collected = true;
      state.nodesCollected += 1;
      state.combo += 1;
      state.maxCombo = Math.max(state.maxCombo, state.combo);
      const mult = ORBIT_MULTIPLIERS[node.ringIndex];
      const isSuper = state.phaseShiftTimer > 0 || beamDist < effectiveHalfWidth * 2.1;
      const basePts = isSuper ? 240 : 120;
      state.score += Math.round(basePts * mult * (1 + Math.min(state.combo, 20) * 0.15));
      state.shieldPct = Math.min(100, state.shieldPct + 4);
      state.lastJudgment = isSuper ? 'SUPER' : 'RESONANCE';
      state.judgmentTimer = 0.9;
      const nx = Math.cos(node.angle) * nodeR;
      const ny = Math.sin(node.angle) * nodeR;
      state.bursts.push({ x: nx, y: ny, kind: isSuper ? 'perfect' : 'resonance' });
    }

    if (node.collected || node.ttl <= 0) {
      state.nodes.splice(i, 1);
    }
  }

  // Maintain 4 active resonance nodes for continuous rhythmic flow
  while (state.nodes.length < 4) {
    spawnNode(state);
  }
}
