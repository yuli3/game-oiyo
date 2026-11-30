/**
 * Ember & Tide (모닥불과 밤바다) — pure rules for the campfire and shore scenes.
 *
 * Everything here is deterministic and free of DOM/WebGL so it can be tested:
 * - the fire's fuel (logs burn down slowly but never go fully out),
 * - toasting a marshmallow (white → golden → brown → on fire),
 * - flame-colour powders (real metal-salt flame colours),
 * - a skipping stone's flight over water,
 * - the shore's swash cycle shared by the picture and the sound,
 * - a pomodoro timer that hands focus over to a break and back.
 */

// ── Fire ────────────────────────────────────────────────────────────────────

export const FIRE = {
  /** Fuel a fresh scene starts with. */
  start: 0.7,
  /** Fuel one log adds. */
  log: 0.32,
  /** Fuel never climbs above this, so the flames stay in the pit. */
  max: 1.6,
  /** The fire never burns below this, so a page left open keeps a small fire. */
  floor: 0.28,
  /** Fuel burnt per second at full fuel. Lower fuel burns slower. */
  burnPerSecond: 0.0035,
} as const;

export interface FireState {
  fuel: number;
  logs: number;
}

export function createFire(): FireState {
  return { fuel: FIRE.start, logs: 0 };
}

export function addLog(state: FireState): FireState {
  return { fuel: Math.min(FIRE.max, state.fuel + FIRE.log), logs: state.logs + 1 };
}

export function burnFire(state: FireState, dt: number): FireState {
  if (dt <= 0) return state;
  const rate = FIRE.burnPerSecond * (0.4 + 0.6 * Math.min(1, state.fuel));
  const fuel = Math.max(FIRE.floor, state.fuel - rate * dt);
  return fuel === state.fuel ? state : { ...state, fuel };
}

/** Flame height multiplier the shader uses (about 0.6 at the floor, 1.5 at the top). */
export function flameIntensity(fuel: number): number {
  const f = Math.max(FIRE.floor, Math.min(FIRE.max, fuel));
  return 0.42 + f * 0.68;
}

/** Minutes until a fire with this fuel burns down to the floor (for the HUD). */
export function minutesLeft(fuel: number): number {
  let f = fuel;
  let seconds = 0;
  while (f > FIRE.floor + 1e-6 && seconds < 6 * 3600) {
    const next = burnFire({ fuel: f, logs: 0 }, 10).fuel;
    f = next;
    seconds += 10;
  }
  return Math.round(seconds / 60);
}

// ── Marshmallow ─────────────────────────────────────────────────────────────

export type ToastLevel = "raw" | "warm" | "golden" | "brown" | "charred";

/** Seconds over the fire to reach each level at intensity 1. */
export const TOAST_STEPS: readonly { level: ToastLevel; at: number }[] = [
  { level: "raw", at: 0 },
  { level: "warm", at: 2.5 },
  { level: "golden", at: 6 },
  { level: "brown", at: 10 },
  { level: "charred", at: 14 },
];

/** Toast value at which the marshmallow catches fire. */
export const MALLOW_IGNITES_AT = 15.5;

export interface MallowState {
  toast: number;
  burning: boolean;
}

export function createMallow(): MallowState {
  return { toast: 0, burning: false };
}

export function toastMallow(state: MallowState, dt: number, intensity: number): MallowState {
  if (dt <= 0) return state;
  // A burning marshmallow keeps charring faster.
  const speed = Math.max(0.3, intensity) * (state.burning ? 1.8 : 1);
  const toast = state.toast + dt * speed;
  return { toast, burning: state.burning || toast >= MALLOW_IGNITES_AT };
}

export function toastLevel(toast: number): ToastLevel {
  let level: ToastLevel = "raw";
  for (const step of TOAST_STEPS) if (toast >= step.at) level = step.level;
  return level;
}

/** 0..1 browning used by the shader (0 white, 0.5 golden, 1 black). */
export function toastShade(toast: number): number {
  return Math.max(0, Math.min(1, toast / 16));
}

/** Stars for an eaten marshmallow: golden is perfect. */
export function mallowStars(toast: number): 0 | 1 | 2 | 3 {
  const level = toastLevel(toast);
  if (level === "golden") return 3;
  if (level === "brown" || level === "warm") return 2;
  if (level === "raw") return 0;
  return 1;
}

// ── Flame powders ───────────────────────────────────────────────────────────

export type PowderId = "copper" | "lithium" | "potassium" | "sodium" | "boron";

/** Metal-salt flame colours (linear RGB) as in a flame test. */
export const POWDERS: Record<PowderId, { rgb: readonly [number, number, number]; salt: string }> = {
  copper: { rgb: [0.1, 0.95, 0.55], salt: "CuCl₂" },
  boron: { rgb: [0.35, 1.0, 0.15], salt: "H₃BO₃" },
  lithium: { rgb: [1.0, 0.08, 0.22], salt: "LiCl" },
  potassium: { rgb: [0.62, 0.32, 1.0], salt: "KCl" },
  sodium: { rgb: [1.0, 0.78, 0.12], salt: "NaCl" },
};

export const POWDER_ORDER: readonly PowderId[] = ["copper", "lithium", "potassium", "boron", "sodium"];

/** How long a pinch of powder colours the flames (seconds). */
export const POWDER_SECONDS = 22;

/** Strength of the powder colour `elapsed` seconds after a pinch (fast in, slow out). */
export function powderMix(elapsed: number): number {
  if (elapsed < 0 || elapsed > POWDER_SECONDS) return 0;
  const fadeIn = Math.min(1, elapsed / 1.2);
  const fadeOut = Math.min(1, (POWDER_SECONDS - elapsed) / 6);
  return Math.max(0, Math.min(fadeIn, fadeOut)) * 0.85;
}

// ── Skipping stones ─────────────────────────────────────────────────────────

export interface Throw {
  /** Forward speed in m/s (along the view). */
  speed: number;
  /** Sideways angle in radians (negative = left). */
  yaw: number;
  /** Launch pitch in radians above the horizon (small is good). */
  pitch: number;
  /** Spin 0..1 — more spin keeps the stone flat for more skips. */
  spin: number;
}

export interface StoneBounce {
  x: number;
  z: number;
  t: number;
  /** true when the stone went under here. */
  sink: boolean;
}

export interface StoneFlight {
  bounces: StoneBounce[];
  skips: number;
  /** Sample positions [t, x, y, z] every `step` seconds for drawing. */
  path: [number, number, number, number][];
  duration: number;
}

export const STONE = {
  gravity: 9.81,
  /** Launch point: a hand on the rocks, 1.7 m above the water, 1 m in front of the eye. */
  start: [0.35, 1.7, 1.0] as const,
  /** A skip needs at least this forward speed (m/s)... */
  minSkipSpeed: 4.6,
  /** ...and to hit the water flatter than this (radians). */
  maxSkipAngle: 0.36,
  /** Forward speed kept on each skip (more spin keeps more). */
  keep: 0.76,
  /** Vertical rebound kept. */
  rebound: 0.55,
  maxSkips: 24,
  /** Distance from the eye where open water starts (closer is rock). */
  waterFrom: 0,
} as const;

/** Map a swipe on the screen to a throw. dx/dy are in screen heights, ms is the swipe time. */
export function throwFromSwipe(dx: number, dy: number, ms: number): Throw {
  const up = Math.max(0, -dy);
  const dur = Math.max(60, ms);
  const pace = Math.min(3.2, (Math.hypot(dx, up) / dur) * 1000);
  const speed = 5 + pace * 6.5;
  const yaw = Math.max(-0.5, Math.min(0.5, Math.atan2(dx, Math.max(0.05, up)) * 0.6));
  // A long slow drag lobs; a quick flick stays flat.
  const pitch = Math.max(0.04, Math.min(0.7, 0.08 + up * 0.25 - pace * 0.03));
  const spin = Math.max(0.2, Math.min(1, pace / 2.4));
  return { speed, yaw, pitch, spin };
}

export function simulateStone(input: Throw, step = 1 / 60): StoneFlight {
  let [x, y, z]: number[] = [...STONE.start];
  let vh = input.speed * Math.cos(input.pitch);
  let vy = input.speed * Math.sin(input.pitch);
  const dirX = Math.sin(input.yaw);
  const dirZ = Math.cos(input.yaw);
  let t = 0;
  const bounces: StoneBounce[] = [];
  const path: [number, number, number, number][] = [[0, x, y, z]];
  let skips = 0;
  let sunk = false;
  // Spin decays a little each skip; with no spin the stone wobbles and digs in.
  let spin = input.spin;
  while (!sunk && t < 20) {
    vy -= STONE.gravity * step;
    x += vh * dirX * step;
    z += vh * dirZ * step;
    y += vy * step;
    t += step;
    if (y <= 0) {
      y = 0;
      const angle = Math.atan2(-vy, vh);
      const onSand = z < STONE.waterFrom;
      const canSkip =
        !onSand && vh >= STONE.minSkipSpeed && angle <= STONE.maxSkipAngle + spin * 0.12 && skips < STONE.maxSkips;
      if (canSkip) {
        skips += 1;
        bounces.push({ x, z, t, sink: false });
        vh *= STONE.keep + spin * 0.06;
        vy = -vy * STONE.rebound * (0.75 + spin * 0.25);
        spin *= 0.93;
      } else {
        bounces.push({ x, z, t, sink: !onSand });
        sunk = true;
      }
    }
    path.push([t, x, y, z]);
  }
  return { bounces, skips, path, duration: t };
}

/** Where the stone is at time t (linear between samples). */
export function stoneAt(flight: StoneFlight, t: number): [number, number, number] | null {
  const { path } = flight;
  if (t < 0 || t > flight.duration) return null;
  let lo = 0;
  let hi = path.length - 1;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (path[mid][0] <= t) lo = mid;
    else hi = mid;
  }
  const a = path[lo];
  const b = path[hi];
  const k = b[0] === a[0] ? 0 : (t - a[0]) / (b[0] - a[0]);
  return [a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k, a[3] + (b[3] - a[3]) * k];
}

// ── Shore swash (shared by the picture and the sound) ───────────────────────

/** Seconds between waves reaching the sand. */
export const SWASH_PERIOD = 9.5;

/**
 * Swash phase 0..1 at time t, and how far up the sand the water is (0 = back, 1 = highest).
 * The run-up is quick (about a third of the cycle) and the backwash slow.
 */
export function swash(t: number): { phase: number; reach: number } {
  const phase = (((t / SWASH_PERIOD) % 1) + 1) % 1;
  const up = 0.34;
  let reach: number;
  if (phase < up) {
    const k = phase / up;
    reach = Math.sin((k * Math.PI) / 2);
  } else {
    const k = (phase - up) / (1 - up);
    reach = 1 - k * k * (3 - 2 * k);
  }
  return { phase, reach };
}

// ── Pomodoro ────────────────────────────────────────────────────────────────

export type PomodoroMode = "focus" | "break";

export interface PomodoroState {
  mode: PomodoroMode;
  focusMin: number;
  breakMin: number;
  /** Seconds left in the current block. */
  left: number;
  running: boolean;
  /** Finished focus blocks today (in this tab). */
  rounds: number;
}

export const FOCUS_CHOICES = [15, 25, 45, 50] as const;
export const BREAK_CHOICES = [5, 10, 15] as const;

export function createPomodoro(focusMin = 25, breakMin = 5): PomodoroState {
  return { mode: "focus", focusMin, breakMin, left: focusMin * 60, running: false, rounds: 0 };
}

export interface PomodoroTick {
  state: PomodoroState;
  /** Set when a block ended during this tick. */
  switched: PomodoroMode | null;
}

/** Advance the timer; when a block ends it moves straight on to the other one. */
export function tickPomodoro(state: PomodoroState, dt: number): PomodoroTick {
  if (!state.running || dt <= 0) return { state, switched: null };
  let left = state.left - dt;
  if (left > 0) return { state: { ...state, left }, switched: null };
  const nextMode: PomodoroMode = state.mode === "focus" ? "break" : "focus";
  const nextLen = (nextMode === "focus" ? state.focusMin : state.breakMin) * 60;
  left = Math.max(1, nextLen + left);
  return {
    state: {
      ...state,
      mode: nextMode,
      left,
      rounds: state.mode === "focus" ? state.rounds + 1 : state.rounds,
    },
    switched: nextMode,
  };
}

export function setPomodoroLengths(state: PomodoroState, focusMin: number, breakMin: number): PomodoroState {
  const len = (state.mode === "focus" ? focusMin : breakMin) * 60;
  return { ...state, focusMin, breakMin, left: state.running ? Math.min(state.left, len) : len };
}

export function resetPomodoro(state: PomodoroState): PomodoroState {
  return { ...createPomodoro(state.focusMin, state.breakMin), rounds: state.rounds };
}

export function formatClock(seconds: number): string {
  const s = Math.max(0, Math.ceil(seconds));
  const m = Math.floor(s / 60);
  return `${String(m).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;
}

// ── Saved preferences ───────────────────────────────────────────────────────

export const EMBER_TIDE_PREFS_KEY = "oiyo:ember-tide:prefs:v1";
export const EMBER_TIDE_BEST_KEY = "oiyo:ember-tide:best-skips:v1";

export interface EmberTidePrefs {
  scene: "fire" | "sea";
  sky: "sunset" | "night";
  focusMin: number;
  breakMin: number;
  volumes: Record<SoundLayer, number>;
}

export type SoundLayer = "main" | "crickets" | "rain" | "wind";

export const DEFAULT_PREFS: EmberTidePrefs = {
  scene: "fire",
  sky: "sunset",
  focusMin: 25,
  breakMin: 5,
  volumes: { main: 0.8, crickets: 0, rain: 0, wind: 0 },
};

function clamp01(v: unknown, fallback: number): number {
  return typeof v === "number" && Number.isFinite(v) ? Math.max(0, Math.min(1, v)) : fallback;
}

export function parsePrefs(raw: string | null): EmberTidePrefs {
  if (!raw) return DEFAULT_PREFS;
  try {
    const p = JSON.parse(raw) as Partial<EmberTidePrefs>;
    const v = (p.volumes ?? {}) as Partial<Record<SoundLayer, number>>;
    return {
      scene: p.scene === "sea" ? "sea" : "fire",
      sky: p.sky === "night" ? "night" : "sunset",
      focusMin: (FOCUS_CHOICES as readonly number[]).includes(p.focusMin as number) ? (p.focusMin as number) : 25,
      breakMin: (BREAK_CHOICES as readonly number[]).includes(p.breakMin as number) ? (p.breakMin as number) : 5,
      volumes: {
        main: clamp01(v.main, DEFAULT_PREFS.volumes.main),
        crickets: clamp01(v.crickets, 0),
        rain: clamp01(v.rain, 0),
        wind: clamp01(v.wind, 0),
      },
    };
  } catch {
    return DEFAULT_PREFS;
  }
}
