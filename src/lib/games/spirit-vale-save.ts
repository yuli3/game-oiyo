import { SPIRITS, WORLD } from "./spirit-vale";

/* ────────────────────────────────────────────────────────────────────────────
 * Which spirits the wanderer has caught, kept in its own localStorage key.
 *
 * `records.ts` owns win/loss tallies and best scores for every game; a caught
 * list is neither, so it lives here under a separate namespaced key rather than
 * being bent into that schema. Nothing else in the arcade reads or writes it.
 *
 * localStorage is user-editable and may hold values from older builds, so the
 * reader validates instead of trusting — an edited entry drops out rather than
 * crashing the collection view.
 * ────────────────────────────────────────────────────────────────────────── */

const KEY = "oiyo:spirit-vale:v1";

export interface SpiritValeSave {
  caught: string[];
  /** Experience per spirit id, which drives its stage. */
  xp: Record<string, number>;
}

/** Ids that exist in the current roster — anything else is stale or forged. */
function knownIds(): Set<string> {
  return new Set(SPIRITS.map((s) => s.id));
}

export function loadSave(): SpiritValeSave {
  if (typeof localStorage === "undefined") return { caught: [], xp: {} };
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(KEY) || "{}");
    if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) {
      return { caught: [], xp: {} };
    }
    const obj = parsed as Record<string, unknown>;
    const valid = knownIds();

    const rawCaught = obj.caught;
    // De-duplicate as well as filter: a hand-edited file could repeat an id and
    // inflate the "n/12" counter past the roster size.
    const caught = Array.isArray(rawCaught)
      ? [...new Set(rawCaught.filter((id): id is string => typeof id === "string" && valid.has(id)))]
      : [];

    // `xp` was added after the first release, so a save written by the earlier
    // build simply has no field here — absent is normal, not corrupt.
    const xp: Record<string, number> = {};
    const rawXp = obj.xp;
    if (typeof rawXp === "object" && rawXp !== null && !Array.isArray(rawXp)) {
      for (const [id, value] of Object.entries(rawXp as Record<string, unknown>)) {
        if (valid.has(id) && typeof value === "number" && Number.isFinite(value) && value >= 0) {
          xp[id] = value;
        }
      }
    }

    return { caught, xp };
  } catch {
    return { caught: [], xp: {} };
  }
}

function persist(save: SpiritValeSave): SpiritValeSave {
  if (typeof localStorage === "undefined") return save;
  try {
    localStorage.setItem(KEY, JSON.stringify(save));
  } catch {
    // Private-browsing quota errors must not break a caught spirit mid-battle;
    // the run simply stops persisting.
  }
  return save;
}

/** Records a catch. Returns the new save; repeat catches are a no-op. */
export function recordCatch(id: string): SpiritValeSave {
  if (!knownIds().has(id)) return loadSave();
  const save = loadSave();
  if (save.caught.includes(id)) return save;
  return persist({ ...save, caught: [...save.caught, id] });
}

/** Adds experience to a spirit the player owns. Returns the new save. */
export function addXp(id: string, amount: number): SpiritValeSave {
  const save = loadSave();
  if (!knownIds().has(id) || !Number.isFinite(amount) || amount <= 0) return save;
  return persist({ ...save, xp: { ...save.xp, [id]: (save.xp[id] ?? 0) + amount } });
}

export function xpOf(save: SpiritValeSave, id: string): number {
  return save.xp[id] ?? 0;
}

export function clearSave(): SpiritValeSave {
  return persist({ caught: [], xp: {} });
}

export function completion(save: SpiritValeSave): { caught: number; total: number } {
  return { caught: save.caught.length, total: SPIRITS.length };
}

/* ────────────────────────────────────────────────────────────────────────────
 * The walk in progress (2026-12-07): which valley, where the wanderer stands,
 * and what this valley has given so far. A separate key, so the collection key
 * above keeps its exact shape; a missing or damaged run simply starts fresh.
 * ────────────────────────────────────────────────────────────────────────── */

const RUN_KEY = "oiyo:spirit-vale:run:v1";

export type ValleyMode = "free" | "daily";

export interface SpiritValeRun {
  mode: ValleyMode;
  seed: number;
  /** Local date (YYYY-MM-DD) the daily valley belongs to; empty for a free valley. */
  day: string;
  x: number;
  z: number;
  facing: number;
  /** Battles won and spirits caught in this valley. */
  wins: number;
  catches: number;
}

/** The local calendar day, so "today's valley" turns over at the player's midnight. */
export function valleyDayKey(date: Date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

/**
 * One valley per calendar date: an FNV-1a hash of the day key. "Today" is the
 * player's local date, so two players in different time zones can be on
 * different days; a shared link carries the date itself (see below).
 */
export function dailyValleySeed(dayKey: string): number {
  let h = 0x811c9dc5;
  const text = `spirit-vale:${dayKey}`;
  for (let i = 0; i < text.length; i += 1) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0) % 1_000_000;
}

/** Query parameter that carries a dated valley in a shared link. */
export const VALLEY_PARAM = "valley";

/** The dated valley a link asks for (?valley=YYYY-MM-DD, a real calendar date), or null. */
export function parseSharedValleyDay(search: string): string | null {
  let value: string | null = null;
  try {
    value = new URLSearchParams(search).get(VALLEY_PARAM);
  } catch {
    return null;
  }
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const [y, m, d] = value.split("-").map(Number);
  const date = new Date(y, m - 1, d);
  if (y < 2020 || y > 2100 || date.getFullYear() !== y || date.getMonth() !== m - 1 || date.getDate() !== d) return null;
  return value;
}

/** The page address with the dated valley set (or removed for a free valley), keeping every other parameter. */
export function valleyShareUrl(href: string, day: string | null): string {
  const url = new URL(href);
  if (day) url.searchParams.set(VALLEY_PARAM, day);
  else url.searchParams.delete(VALLEY_PARAM);
  url.hash = "";
  return url.toString();
}

const inWorld = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v) && Math.abs(v) <= WORLD.size;
const count = (v: unknown): number => (typeof v === "number" && Number.isInteger(v) && v >= 0 && v < 1e6 ? v : 0);

/** The saved walk, or null when there is none or it does not validate. */
export function loadRun(today: string = valleyDayKey()): SpiritValeRun | null {
  if (typeof localStorage === "undefined") return null;
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(RUN_KEY) || "null");
    if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) return null;
    const o = parsed as Record<string, unknown>;
    const mode: ValleyMode | null = o.mode === "daily" ? "daily" : o.mode === "free" ? "free" : null;
    if (!mode) return null;
    if (typeof o.seed !== "number" || !Number.isInteger(o.seed) || o.seed < 0 || o.seed > 0xffffffff) return null;
    if (!inWorld(o.x) || !inWorld(o.z)) return null;
    const day = typeof o.day === "string" ? o.day : "";
    // Yesterday's daily valley is over: tomorrow's player starts today's at the gate.
    if (mode === "daily" && (day !== today || o.seed !== dailyValleySeed(today))) return null;
    const facing = typeof o.facing === "number" && Number.isFinite(o.facing) ? o.facing : 0;
    return { mode, seed: o.seed, day: mode === "daily" ? day : "", x: o.x, z: o.z, facing, wins: count(o.wins), catches: count(o.catches) };
  } catch {
    return null;
  }
}

export function saveRun(run: SpiritValeRun): void {
  if (typeof localStorage === "undefined") return;
  try {
    localStorage.setItem(RUN_KEY, JSON.stringify(run));
  } catch {
    // Quota or private mode: the walk just won't resume.
  }
}
