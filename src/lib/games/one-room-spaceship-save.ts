// One-Room Spaceship save (2026-12-14): stars and best score per stage, the flight in progress, today's daily, the
// crew choice and the mute choice, under one key. Everything read back is validated; a flight is stored as its moves
// and the beat it reached, and replayed through the rules on load, so a save that no longer fits is dropped.
import { SHIP_DAY_PATTERN, SHIP_STAGE_COUNT, isShipAction, type ShipAction, type ShipCrewMode } from './one-room-spaceship';
import { SHIP_PACKS, type ShipLoadout } from './one-room-spaceship-config';

export const SHIP_SAVE_KEY = 'oiyo:one-room-spaceship:v1';

export type ShipSavedRun =
  | { mode: 'stage'; stage: number; crewMode: ShipCrewMode; beat: number; actions: ShipAction[]; loadout?: ShipLoadout }
  | { mode: 'daily'; day: string; crewMode: ShipCrewMode; beat: number; actions: ShipAction[]; loadout?: ShipLoadout };

export interface ShipSave {
  v: 1;
  /** Stars per stage (index 0 = stage 1), 0 = not cleared. */
  stars: number[];
  /** Best score per stage. */
  best: number[];
  muted: boolean;
  crewMode: ShipCrewMode;
  run: ShipSavedRun | null;
  /** The best daily result per date, newest 30 kept. */
  daily: Record<string, { stars: number; score: number }>;
}

export function emptyShipSave(): ShipSave {
  return { v: 1, stars: Array(SHIP_STAGE_COUNT).fill(0), best: Array(SHIP_STAGE_COUNT).fill(0), muted: false, crewMode: 'computer', run: null, daily: {} };
}

const int = (v: unknown, lo: number, hi: number): number | null => (Number.isInteger(v) && (v as number) >= lo && (v as number) <= hi ? (v as number) : null);
const crewModeOf = (v: unknown): ShipCrewMode | null => (v === 'computer' || v === 'partner' ? v : null);

function copyAction(a: ShipAction): ShipAction {
  return 'c' in a ? { b: a.b, c: a.c } : { b: a.b, w: a.w };
}

function parseRun(raw: unknown): ShipSavedRun | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  if (!Array.isArray(r.actions) || r.actions.length > 400 || !r.actions.every(isShipAction)) return null;
  const actions = (r.actions as ShipAction[]).map(copyAction);
  for (let i = 1; i < actions.length; i += 1) if (actions[i]!.b < actions[i - 1]!.b) return null;
  const beat = int(r.beat, 0, 400);
  const crewMode = crewModeOf(r.crewMode);
  if (beat === null || crewMode === null || actions.some((a) => a.b > beat)) return null;
  const loadoutRaw = r.loadout;
  const packId = loadoutRaw && typeof loadoutRaw === 'object' ? (loadoutRaw as Record<string, unknown>).packId : null;
  const loadout = typeof packId === 'string' && packId in SHIP_PACKS ? { packId: packId as ShipLoadout['packId'] } : null;
  const withLoadout = loadout ? { loadout } : {};
  if (r.mode === 'stage') {
    const stage = int(r.stage, 1, SHIP_STAGE_COUNT);
    return stage === null ? null : { mode: 'stage', stage, crewMode, beat, actions, ...withLoadout };
  }
  if (r.mode === 'daily' && typeof r.day === 'string' && SHIP_DAY_PATTERN.test(r.day)) return { mode: 'daily', day: r.day, crewMode, beat, actions, ...withLoadout };
  return null;
}

/** Reads anything and returns a valid save, keeping every part that checks out. */
export function parseShipSave(raw: unknown): ShipSave {
  const save = emptyShipSave();
  if (!raw || typeof raw !== 'object') return save;
  const r = raw as Record<string, unknown>;
  if (r.v !== 1) return save;
  for (let i = 0; i < SHIP_STAGE_COUNT; i += 1) {
    save.stars[i] = Array.isArray(r.stars) ? int(r.stars[i], 0, 3) ?? 0 : 0;
    save.best[i] = Array.isArray(r.best) ? int(r.best[i], 0, 10000) ?? 0 : 0;
  }
  save.muted = r.muted === true;
  save.crewMode = crewModeOf(r.crewMode) ?? 'computer';
  save.run = parseRun(r.run);
  if (r.daily && typeof r.daily === 'object') {
    for (const [day, value] of Object.entries(r.daily as Record<string, unknown>)) {
      if (!SHIP_DAY_PATTERN.test(day) || !value || typeof value !== 'object') continue;
      const v = value as Record<string, unknown>;
      const stars = int(v.stars, 1, 3);
      const score = int(v.score, 0, 10000);
      if (stars !== null && score !== null) save.daily[day] = { stars, score };
    }
  }
  return save;
}

/** The highest stage the player may open: one past the last cleared stage in a row from stage 1. */
export function shipUnlockedStage(save: ShipSave): number {
  let n = 1;
  while (n < SHIP_STAGE_COUNT && save.stars[n - 1]! > 0) n += 1;
  return n;
}

/** Records a flight home, keeping the better stars and score. */
export function recordShipStage(save: ShipSave, stage: number, stars: number, score: number): ShipSave {
  const i = stage - 1;
  if (i < 0 || i >= SHIP_STAGE_COUNT) return save;
  const next = { ...save, stars: [...save.stars], best: [...save.best] };
  next.stars[i] = Math.max(next.stars[i]!, stars);
  next.best[i] = Math.max(next.best[i]!, score);
  return next;
}

export function recordShipDaily(save: ShipSave, day: string, stars: number, score: number): ShipSave {
  const old = save.daily[day];
  const entry = { stars: Math.max(old?.stars ?? 0, stars), score: Math.max(old?.score ?? 0, score) };
  const days = Object.keys({ ...save.daily, [day]: entry }).sort().slice(-30);
  const daily: ShipSave['daily'] = {};
  for (const d of days) daily[d] = d === day ? entry : save.daily[d]!;
  return { ...save, daily };
}

export function totalShipStars(save: ShipSave): number {
  return save.stars.reduce((s, v) => s + v, 0);
}

export function loadShipSave(storage: Pick<Storage, 'getItem'> | null = safeStorage()): ShipSave {
  try {
    const text = storage?.getItem(SHIP_SAVE_KEY);
    return text ? parseShipSave(JSON.parse(text)) : emptyShipSave();
  } catch {
    return emptyShipSave();
  }
}

export function storeShipSave(save: ShipSave, storage: Pick<Storage, 'setItem'> | null = safeStorage()): void {
  try { storage?.setItem(SHIP_SAVE_KEY, JSON.stringify(save)); } catch { /* private mode or full storage */ }
}

function safeStorage(): Storage | null {
  try { return typeof window === 'undefined' ? null : window.localStorage; } catch { return null; }
}
