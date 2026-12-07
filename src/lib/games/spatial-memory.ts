/**
 * Spatial Memory contracts.
 *
 * Markers sit on a sphere around the player. A sequence of them lights up, then
 * the space goes dark and the sequence must be reproduced — but some markers are
 * behind the camera, so recalling *where* is part of the task. That is the whole
 * reason this game is 3D: flatten it and it becomes an ordinary memory game.
 *
 * Everything here is pure and deterministic. The 3D layer only renders what these
 * functions decide, so the rules stay testable without a WebGL context — which
 * matters because a rAF/WebGL scene cannot be verified in a headless preview.
 *
 * Related: the psychology behind it is our own content (Atkinson–Shiffrin,
 * `education-psychology-ch8`), which is what this game cross-links to.
 */

export interface SpatialLevel {
  /** How many markers exist in the space. */
  markers: number;
  /** How many of them light up, in order. */
  sequence: number;
  /** Milliseconds each marker stays lit during playback. */
  showMs: number;
  /**
   * Fraction of the sphere the markers occupy, 0..1. At 1 they wrap fully
   * behind the player, so the view must be rotated to find them all.
   */
  spread: number;
}

/** Difficulty is data so it can be tuned and tested without touching the scene. Ten levels (stage range 10-50). */
export const SPATIAL_MEMORY_CURVE: readonly SpatialLevel[] = [
  { markers: 6, sequence: 3, showMs: 700, spread: 0.45 },
  { markers: 8, sequence: 4, showMs: 640, spread: 0.6 },
  { markers: 10, sequence: 5, showMs: 580, spread: 0.75 },
  { markers: 12, sequence: 6, showMs: 520, spread: 0.9 },
  { markers: 14, sequence: 7, showMs: 460, spread: 1 },
  { markers: 16, sequence: 8, showMs: 400, spread: 1 },
  { markers: 18, sequence: 9, showMs: 360, spread: 1 },
  { markers: 18, sequence: 10, showMs: 330, spread: 1 },
  { markers: 20, sequence: 11, showMs: 300, spread: 1 },
  { markers: 20, sequence: 12, showMs: 280, spread: 1 },
] as const;

export const MAX_SPATIAL_LEVEL = SPATIAL_MEMORY_CURVE.length;

export function spatialDifficulty(level: number): SpatialLevel {
  const index = Math.min(Math.max(Math.floor(level), 1), MAX_SPATIAL_LEVEL) - 1;
  return SPATIAL_MEMORY_CURVE[index];
}

export interface MarkerPosition {
  x: number;
  y: number;
  z: number;
}

const GOLDEN_ANGLE = Math.PI * (3 - Math.sqrt(5));

/**
 * Fibonacci sphere placement: markers stay evenly spaced at any count, so no
 * two ever overlap into an ambiguous target. `spread` compresses the band
 * toward the front, which is what makes early levels playable without rotating.
 */
export function markerPositions(level: number, radius = 5): MarkerPosition[] {
  const { markers, spread } = spatialDifficulty(level);
  const positions: MarkerPosition[] = [];
  for (let i = 0; i < markers; i += 1) {
    // y from +1 to -1, then scaled toward the equator so markers stay reachable.
    const t = markers === 1 ? 0 : i / (markers - 1);
    const y = (1 - 2 * t) * 0.85;
    const ringRadius = Math.sqrt(Math.max(0, 1 - y * y));
    const theta = GOLDEN_ANGLE * i * spread;
    positions.push({
      x: Math.cos(theta) * ringRadius * radius,
      y: y * radius,
      z: Math.sin(theta) * ringRadius * radius,
    });
  }
  return positions;
}

/** Mulberry32 — small, deterministic, and good enough for picking markers. */
function rng(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * The sequence to reproduce. The same marker may repeat, but never twice in a
 * row — a double-flash on one marker is indistinguishable from a single one.
 */
export function generateSequence(level: number, seed: number): number[] {
  const { markers, sequence } = spatialDifficulty(level);
  const next = rng(seed);
  const result: number[] = [];
  while (result.length < sequence) {
    const pick = Math.floor(next() * markers) % markers;
    if (result[result.length - 1] === pick) continue;
    result.push(pick);
  }
  return result;
}

export type StepResult = "correct" | "wrong" | "complete";

/** Judges one selection against the expected sequence. */
export function judgeStep(
  sequence: readonly number[],
  step: number,
  selected: number,
): StepResult {
  if (sequence[step] !== selected) return "wrong";
  return step + 1 >= sequence.length ? "complete" : "correct";
}

/**
 * Longer sequences are worth disproportionately more, because recall difficulty
 * grows faster than length does.
 */
export function scoreForRound(level: number, streak: number): number {
  const { sequence } = spatialDifficulty(level);
  return sequence * sequence * 10 + streak * 25;
}

/** Total milliseconds the playback of one round takes, used for the timer copy. */
export function playbackMilliseconds(level: number): number {
  const { sequence, showMs } = spatialDifficulty(level);
  return sequence * showMs;
}

export function nextLevel(level: number, cleared: boolean): number {
  if (!cleared) return Math.min(Math.max(level, 1), MAX_SPATIAL_LEVEL);
  return Math.min(level + 1, MAX_SPATIAL_LEVEL);
}

export function spatialRecordExtra(level: number, streak: number): string {
  return `L${Math.max(1, Math.floor(level))}S${Math.max(0, Math.floor(streak))}`;
}

export function levelFromSpatialRecord(extra: string | undefined): number {
  const match = /^L(\d+)/.exec(extra ?? "");
  if (!match) return 1;
  return Math.min(Math.max(Number(match[1]), 1), MAX_SPATIAL_LEVEL);
}

/**
 * Keyboard access: markers are ordered so that Tab/arrow cycling walks them in a
 * stable, predictable order rather than in scene-graph order. Without this the
 * game is unplayable without a mouse.
 */
export function keyboardOrder(level: number): number[] {
  const positions = markerPositions(level);
  return positions
    .map((position, index) => ({ index, position }))
    .sort((a, b) => {
      // Top to bottom, then left to right — how a reader scans a space.
      if (Math.abs(a.position.y - b.position.y) > 0.001) return b.position.y - a.position.y;
      return a.position.x - b.position.x;
    })
    .map((entry) => entry.index);
}

/**
 * Art direction "a night planetarium: ink-blue glass and brass" (2026-12-07). One palette and one
 * material for the whole game: the dome is deep ink blue, the beacons are faceted glass, and every
 * rim, frame and focus mark is warm brass. The 3D field (SpatialMemoryScene), the HUD, the title
 * and the round-clear / game-over panels (SpatialMemory) all read from this object. The DOM side
 * reaches the same values through the --color-planetarium-* tokens in src/styles/global.css,
 * which spatial-memory.test.ts keeps equal to this object.
 *
 * Beacons: idle beacons are cool indigo glass, a lit one burns lime, a confirmed one keeps a low
 * lime glow, a wrong pick turns rose and the beacon that was due glows amber, so a miss always
 * shows the answer.
 */
export const PLANETARIUM = {
  name: "night planetarium: ink-blue glass and brass",
  /** The dome: board background and the darkest panel tone. */
  ink: "#0b1430",
  /** The sky gradient behind the beacons, top to horizon. */
  dome: ["#03040c", "#070c22", "#0b1430", "#131d48"] as [string, string, string, string],
  /** Glass panels over the dome (HUD tiles, result screens). */
  glass: "#1a2656",
  /** Brass: rims, frames, the keyboard focus ring, headings. */
  brass: "#d4a94e",
  /** Starlight: text on ink. */
  star: "#f1ead2",
  beacon: {
    idle: "#6366f1",
    lit: "#a3e635",
    entered: "#65a30d",
    wrong: "#f43f5e",
    expected: "#fbbf24",
  },
  /** The material: glass beacons (low roughness, faceted) on brass rims (metallic). */
  material: {
    glassRoughness: 0.12,
    glassMetalness: 0.05,
    brassRoughness: 0.32,
    brassMetalness: 0.9,
  },
} as const;

export const SPATIAL_BEACON_COLORS = PLANETARIUM.beacon;

export type SpatialBeaconState = keyof typeof SPATIAL_BEACON_COLORS;

/** One beacon's look: the miss states win over the round states, so the answer is never hidden. */
export function spatialBeaconState(index: number, view: { lit: number | null; entered: readonly number[]; wrong: number | null; expected: number | null }): SpatialBeaconState {
  if (view.wrong === index) return "wrong";
  if (view.expected === index) return "expected";
  if (view.lit === index) return "lit";
  if (view.entered.includes(index)) return "entered";
  return "idle";
}

// ── Keyboard grid (indie bar line 11, 2026-12-07) ───────────────────────────
// The 3D field has a visually hidden role="grid" laid over it. Its rows follow
// keyboardOrder (top to bottom), each row read left to right, so arrow keys walk
// the beacons the way the eye scans the dome.

/** Beacons per grid row: a near-square grid for any beacon count. */
export function spatialGridColumns(markers: number): number {
  return Math.max(1, Math.ceil(Math.sqrt(markers)));
}

/** The beacon indices laid out as grid rows. Every beacon appears exactly once. */
export function spatialGridRows(level: number): number[][] {
  const positions = markerPositions(level);
  const order = keyboardOrder(level);
  const columns = spatialGridColumns(order.length);
  const rows: number[][] = [];
  for (let start = 0; start < order.length; start += columns) {
    rows.push(order.slice(start, start + columns).sort((a, b) => positions[a].x - positions[b].x));
  }
  return rows;
}

export type SpatialGridKey = "ArrowUp" | "ArrowDown" | "ArrowLeft" | "ArrowRight" | "Home" | "End";

export function isSpatialGridKey(key: string): key is SpatialGridKey {
  return key === "ArrowUp" || key === "ArrowDown" || key === "ArrowLeft" || key === "ArrowRight" || key === "Home" || key === "End";
}

/** Where focus goes from `current` on one key. Stops at the edges; a short last row clamps the column. */
export function moveSpatialFocus(rows: readonly (readonly number[])[], current: number, key: SpatialGridKey): number {
  const r = rows.findIndex((row) => row.includes(current));
  if (r < 0) return rows[0]?.[0] ?? current;
  const c = rows[r].indexOf(current);
  switch (key) {
    case "ArrowLeft": return rows[r][Math.max(0, c - 1)];
    case "ArrowRight": return rows[r][Math.min(rows[r].length - 1, c + 1)];
    case "Home": return rows[r][0];
    case "End": return rows[r][rows[r].length - 1];
    case "ArrowUp": {
      if (r === 0) return current;
      const row = rows[r - 1];
      return row[Math.min(row.length - 1, c)];
    }
    case "ArrowDown": {
      if (r === rows.length - 1) return current;
      const row = rows[r + 1];
      return row[Math.min(row.length - 1, c)];
    }
  }
}

/** Depth of a beacon toward the camera after the dome is turned by `yaw` (three.js rotation about y). */
export function facingDepth(position: MarkerPosition, yaw: number): number {
  return -position.x * Math.sin(yaw) + position.z * Math.cos(yaw);
}

/**
 * The yaw, nearest to `current`, that turns `position` to face the camera. Used when the keyboard
 * focus lands on a beacon behind the player, so the focus ring is always on screen.
 */
export function yawToFace(position: MarkerPosition, current: number): number {
  const target = -Math.atan2(position.x, position.z);
  const turns = Math.round((current - target) / (Math.PI * 2));
  return target + turns * Math.PI * 2;
}
