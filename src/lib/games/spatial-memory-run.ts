/**
 * Spatial Memory runs: the daily sequence, the saved run in progress, the daily
 * record and the share line (indie bar 5 and 7, 2026-12-07). Pure and
 * deterministic apart from the small localStorage wrappers at the bottom, which
 * validate everything they read so a stale or hand-edited save never breaks a run.
 */
import { MAX_SPATIAL_LEVEL, generateSequence, judgeStep, spatialDifficulty } from "./spatial-memory";

export type SpatialMode = "free" | "daily";

/** FNV-1a: a stable 32-bit seed from the day key, so the same day key always gives the same daily. */
export function dailySeed(day: string): number {
  let hash = 0x811c9dc5;
  for (let i = 0; i < day.length; i += 1) {
    hash ^= day.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash >>> 0;
}

/** The seed of one daily round: the day's seed mixed with the level, never 0. */
export function dailyRoundSeed(day: string, level: number): number {
  const mixed = (dailySeed(day) ^ Math.imul(Math.max(1, Math.floor(level)), 0x9e3779b1)) >>> 0;
  return mixed === 0 ? 1 : mixed;
}

export function randomRoundSeed(random: () => number = Math.random): number {
  return 1 + Math.floor(random() * 0xfffffffe);
}

/** The daily is the ten-level curve, once, with fixed sequences. Clearing level ten finishes it. */
export const DAILY_LEVELS = MAX_SPATIAL_LEVEL;

// ── Bot proof ────────────────────────────────────────────────────────────────

/** Picks a marker for one step: sees the sequence (a perfect memory may use it) and the marker count. */
export type SpatialPicker = (sequence: readonly number[], step: number, markers: number) => number;

export interface SimulatedRun {
  /** Levels cleared before the first wrong pick. */
  cleared: number;
  score: number;
}

/** Plays a run with the real rules: same sequences, same judge, same score as the game. */
export function simulateRun(
  pick: SpatialPicker,
  seedFor: (level: number) => number,
  levels = MAX_SPATIAL_LEVEL,
  scoreFor: (level: number, streak: number) => number = () => 0,
): SimulatedRun {
  let score = 0;
  for (let level = 1; level <= levels; level += 1) {
    const sequence = generateSequence(level, seedFor(level));
    const { markers } = spatialDifficulty(level);
    for (let step = 0; step < sequence.length; step += 1) {
      const result = judgeStep(sequence, step, pick(sequence, step, markers));
      if (result === "wrong") return { cleared: level - 1, score };
    }
    score += scoreFor(level, level - 1);
  }
  return { cleared: levels, score };
}

// ── Saved run in progress ────────────────────────────────────────────────────

export const SPATIAL_RUN_KEY = "spatial-memory:run:v1";
export const SPATIAL_DAILY_KEY = "spatial-memory:daily:v1";
export const SPATIAL_MUTED_KEY = "spatial-memory:sound-muted:v1";

export interface SpatialRun {
  v: 1;
  mode: SpatialMode;
  /** The level of the round to play next (its playback restarts on resume). */
  level: number;
  score: number;
  streak: number;
  /** Seed of that round's sequence, so a resume replays the same sequence. */
  seed: number;
  /** Day key for a daily run; a daily from another day is dropped. */
  day?: string;
}

const isInt = (value: unknown, min: number, max: number): value is number =>
  typeof value === "number" && Number.isInteger(value) && value >= min && value <= max;

const DAY_RE = /^\d{4}-\d{2}-\d{2}$/;

/** Accepts a stored run only if every field is in range; returns null otherwise. */
export function parseSpatialRun(raw: unknown, today: string): SpatialRun | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  if (r.v !== 1) return null;
  if (r.mode !== "free" && r.mode !== "daily") return null;
  if (!isInt(r.level, 1, MAX_SPATIAL_LEVEL)) return null;
  if (!isInt(r.score, 0, 10_000_000)) return null;
  if (!isInt(r.streak, 0, 100_000)) return null;
  if (!isInt(r.seed, 0, 0xffffffff)) return null;
  if (r.mode === "daily") {
    if (typeof r.day !== "string" || !DAY_RE.test(r.day) || r.day !== today) return null;
    // A daily round's seed is fixed by the day; anything else was edited.
    if (r.seed !== dailyRoundSeed(r.day, r.level)) return null;
    return { v: 1, mode: "daily", level: r.level, score: r.score, streak: r.streak, seed: r.seed, day: r.day };
  }
  return { v: 1, mode: "free", level: r.level, score: r.score, streak: r.streak, seed: r.seed };
}

// ── Daily record ─────────────────────────────────────────────────────────────

export interface SpatialDailyRecord {
  day: string;
  /** Levels cleared in the best attempt today. */
  cleared: number;
  score: number;
}

export function parseSpatialDaily(raw: unknown, today: string): SpatialDailyRecord | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  if (r.day !== today) return null;
  if (!isInt(r.cleared, 0, DAILY_LEVELS) || !isInt(r.score, 0, 10_000_000)) return null;
  return { day: today, cleared: r.cleared, score: r.score };
}

/** The better of two daily attempts: more levels first, then more points. */
export function betterDaily(a: SpatialDailyRecord | null, b: SpatialDailyRecord): SpatialDailyRecord {
  if (!a || a.day !== b.day) return b;
  if (b.cleared !== a.cleared) return b.cleared > a.cleared ? b : a;
  return b.score > a.score ? b : a;
}

/** One line to paste anywhere: the day, a bar of levels cleared, the score and the link. */
export function dailyShareLine(title: string, day: string, cleared: number, score: number, url: string): string {
  const n = Math.max(0, Math.min(DAILY_LEVELS, Math.floor(cleared)));
  const bar = "■".repeat(n) + "□".repeat(DAILY_LEVELS - n);
  return `${title} ${day} · ${n}/${DAILY_LEVELS} ${bar} · ${Math.max(0, Math.floor(score))} · ${url}`;
}

/**
 * The share link carries the day, so a friend who opens it plays that exact daily even when their
 * local date differs. The day is the player's local date (todayKey), not a worldwide one.
 */
export function dailyShareUrl(base: string, day: string): string {
  return DAY_RE.test(day) ? `${base}?day=${day}` : base;
}

/** The day a shared link asks for, or null. A real calendar day, never more than one day ahead of `today`. */
export function parseDailyLinkDay(search: string, today: string): string | null {
  const day = new URLSearchParams(search).get("day");
  if (!day || !DAY_RE.test(day)) return null;
  const at = Date.parse(`${day}T00:00:00Z`);
  const now = Date.parse(`${today}T00:00:00Z`);
  if (!Number.isFinite(at) || !Number.isFinite(now)) return null;
  if (new Date(at).toISOString().slice(0, 10) !== day) return null; // 2026-02-31 and friends
  if (at - now > 86_400_000) return null;
  return day;
}

// ── Storage (validated) ──────────────────────────────────────────────────────

function readJson(key: string): unknown {
  try {
    const text = window.localStorage.getItem(key);
    return text ? JSON.parse(text) : null;
  } catch {
    return null;
  }
}

function writeJson(key: string, value: unknown): void {
  try { window.localStorage.setItem(key, JSON.stringify(value)); } catch { /* private mode */ }
}

export function loadSpatialRun(today: string): SpatialRun | null {
  return parseSpatialRun(readJson(SPATIAL_RUN_KEY), today);
}

export function saveSpatialRun(run: SpatialRun): void {
  writeJson(SPATIAL_RUN_KEY, run);
}

export function clearSpatialRun(): void {
  try { window.localStorage.removeItem(SPATIAL_RUN_KEY); } catch { /* private mode */ }
}

export function loadSpatialDaily(today: string): SpatialDailyRecord | null {
  return parseSpatialDaily(readJson(SPATIAL_DAILY_KEY), today);
}

export function saveSpatialDaily(record: SpatialDailyRecord): SpatialDailyRecord {
  const kept = betterDaily(loadSpatialDaily(record.day), record);
  writeJson(SPATIAL_DAILY_KEY, kept);
  return kept;
}

export function readSpatialMuted(): boolean {
  try { return window.localStorage.getItem(SPATIAL_MUTED_KEY) === "1"; } catch { return false; }
}

export function writeSpatialMuted(muted: boolean): void {
  try { window.localStorage.setItem(SPATIAL_MUTED_KEY, muted ? "1" : "0"); } catch { /* private mode */ }
}
