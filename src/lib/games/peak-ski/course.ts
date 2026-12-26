// Peak Ski gate courses (2026-12-01). Courses are traced offline over the real terrain (bake.py).
import data from './courses.json';
import type { Heightfield, Kicker } from './terrain';

export type MapId = 'montblanc' | 'balwang';
export type CourseId = 'vallee-blanche' | 'north-face' | 'rainbow';

export interface MapInfo { id: MapId; size: number; n: number; far: number; farN: number }
export interface Course {
  id: CourseId; map: MapId;
  /** x, z, heading */
  start: [number, number, number];
  finish: [number, number, number];
  /** Gate centres: x, z, direction of travel. */
  gates: [number, number, number][];
  /** Centre line every 40 m, for the forest clearing and the progress read-out. */
  line: [number, number][];
  gateWidth: number; lengthM: number; dropM: number; topM: number;
  /** Target time in seconds for a clean run. */
  par: number;
  /** Width the tree corridor is cleared for (a stage can narrow the gates, not the corridor). */
  clearWidth?: number;
  /** Stage index 0-9 when the gates were rolled by stageCourse. */
  level?: number;
}

export const MAPS = data.maps as MapInfo[];
export const COURSES = data.courses as unknown as Course[];
export const courseById = (id: CourseId) => COURSES.find((c) => c.id === id)!;
export const mapById = (id: MapId) => MAPS.find((m) => m.id === id)!;

export const MISS_PENALTY = 3;
export const FINISH_HALF_WIDTH = 70;

export interface Run { next: number; passed: number; missed: number; streak: number; bestStreak: number; finished: boolean }
export type GateEvent = { kind: 'pass' | 'miss'; index: number } | { kind: 'finish' };

export const startRun = (): Run => ({ next: 0, passed: 0, missed: 0, streak: 0, bestStreak: 0, finished: false });

/** Signed distance past a gate's plane, and sideways offset from its centre. */
function relative(x: number, z: number, gate: readonly number[]): [number, number] {
  const dx = Math.cos(gate[2]), dz = Math.sin(gate[2]);
  const rx = x - gate[0], rz = z - gate[1];
  return [rx * dx + rz * dz, -rx * dz + rz * dx];
}

/** Checks the move from (px, pz) to (x, z) against the next gates and the finish line. */
export function stepRun(run: Run, course: Course, px: number, pz: number, x: number, z: number): GateEvent[] {
  const ev: GateEvent[] = [];
  if (run.finished) return ev;
  while (run.next < course.gates.length) {
    const gate = course.gates[run.next];
    const [a] = relative(px, pz, gate), [b, side] = relative(x, z, gate);
    if (!(a < 0 && b >= 0)) break;
    // Where the move crossed the plane, so a fast skier is judged on the crossing point.
    const f = a / (a - b);
    const [, sideAt] = relative(px + (x - px) * f, pz + (z - pz) * f, gate);
    const hit = Math.abs(Number.isFinite(sideAt) ? sideAt : side) <= course.gateWidth / 2;
    if (hit) { run.passed++; run.streak++; if (run.streak > run.bestStreak) run.bestStreak = run.streak; }
    else { run.missed++; run.streak = 0; }
    ev.push({ kind: hit ? 'pass' : 'miss', index: run.next });
    run.next++;
  }
  if (run.next >= course.gates.length) {
    const [a] = relative(px, pz, course.finish), [b, side] = relative(x, z, course.finish);
    if (a < 0 && b >= 0 && Math.abs(side) <= FINISH_HALF_WIDTH) { run.finished = true; ev.push({ kind: 'finish' }); }
  }
  return ev;
}

export const finalTime = (seconds: number, run: Run) => seconds + run.missed * MISS_PENALTY;

/** 0..1 along the course, from the nearest centre-line point. */
export function progressOf(course: Course, x: number, z: number): number {
  let best = 0, d = Infinity;
  for (let i = 0; i < course.line.length; i++) {
    const p = course.line[i], dd = (p[0] - x) ** 2 + (p[1] - z) ** 2;
    if (dd < d) { d = dd; best = i; }
  }
  return best / Math.max(1, course.line.length - 1);
}

/** Medal from the penalised time against the course par. */
export function medalFor(course: Course, seconds: number): 'gold' | 'silver' | 'bronze' | 'none' {
  if (seconds <= course.par) return 'gold';
  if (seconds <= course.par * 1.18) return 'silver';
  if (seconds <= course.par * 1.45) return 'bronze';
  return 'none';
}


/**
 * Snow jumps on the centre line, about one every 600 m, only where the slope keeps falling beyond the lip
 * (a jump onto a flat is a guaranteed fall, which is no fun).
 */
export function kickersFor(course: Course, hf: Heightfield, every = 15): Kicker[] {
  const out: Kicker[] = [], line = course.line;
  for (let i = 9; i < line.length - 8; i += every) {
    const a = line[i - 1], b = line[i + 1], dir = Math.atan2(b[1] - a[1], b[0] - a[0]);
    const [x, z] = line[i];
    const fall = (hf.heightAt(x, z) - hf.heightAt(x + Math.cos(dir) * 60, z + Math.sin(dir) * 60)) / 60;
    const turn = Math.abs(Math.atan2(Math.sin(dir - Math.atan2(line[i + 4][1] - b[1], line[i + 4][0] - b[0])), Math.cos(dir - Math.atan2(line[i + 4][1] - b[1], line[i + 4][0] - b[0]))));
    if (fall < 0.16 || fall > 0.62 || turn > 0.35) continue;
    out.push({ x, z, dir, len: 14, width: 12, height: 2 });
  }
  return out;
}

/** Stages per course (세운 2026-12-26: "스키도 스테이지를 나누든 길게 만들든"). 3 courses × 10 = 30. */
export const STAGES_PER_COURSE = 10;

function mulberry(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Stage `level` (0-9) of a course, with gates rolled fresh for every run. The real mountain and
 * the centre line stay; what changes is where the gates stand. Higher stages set more gates, swing
 * them further off the line (a slalom instead of a cruise), narrow them and tighten the par.
 * Gates stay inside the cleared corridor (scene keeps `clearWidth / 2 + 27` m free of trees).
 */
export function stageCourse(base: Course, level: number, seed: number): Course {
  const lv = Math.max(0, Math.min(STAGES_PER_COURSE - 1, Math.floor(level)));
  const rng = mulberry(seed * 2654435761 + lv * 97 + 13);
  const line = base.line;
  const every = Math.max(3, 6 - Math.floor(lv / 3)); // a gate every 240 m on stage 1, every 120 m on stage 10
  const swing = 1.5 + lv * 1.15; // metres off the centre line, up to ~12 m
  const gateWidth = Math.max(12, Math.round((base.gateWidth - lv * 1.3) * 10) / 10);
  const gates: [number, number, number][] = [];
  let side = rng() < 0.5 ? -1 : 1;
  for (let i = 4 + Math.floor(rng() * 2); i < line.length - 3; i += every - (rng() < 0.25 ? 1 : 0)) {
    const a = line[i - 1], b = line[i + 1];
    const dir = Math.atan2(b[1] - a[1], b[0] - a[0]);
    const off = side * swing * (0.55 + rng() * 0.45);
    if (rng() > 0.15) side = -side; // mostly alternating, sometimes two on one side
    gates.push([line[i][0] - Math.sin(dir) * off, line[i][1] + Math.cos(dir) * off, dir]);
  }
  // more gates and narrower ones cost time; the clock also asks a little more each stage
  const gateTime = (gates.length - base.gates.length) * 0.35 + lv * 0.25 * (base.gateWidth - gateWidth) / 10;
  const par = Math.round((base.par * (1.06 - lv * 0.012) + Math.max(0, gateTime)) * 10) / 10;
  return { ...base, gates, gateWidth, clearWidth: base.gateWidth, par, level: lv };
}
