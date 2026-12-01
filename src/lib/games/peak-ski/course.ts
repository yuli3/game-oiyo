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
