// A hand in progress survives a refresh (indie bar 5, 2026-12-07).
// The table saves itself at the start of each of the player's turns, so a resumed hand never lands
// in the middle of a rival's move or a half-laid draft. A finished hand clears the save.

import type { AiLevel } from "./ai/types";
import { AUGMENTS, CHAOS, type AugmentId, type ChaosId } from "./tile-rummy-augments";
import type { OpponentCount, RummyState } from "./tile-rummy";

export const TILE_RUMMY_RESUME_KEY = "tile-rummy:hand-in-progress";

export interface TileRummySetupSnapshot {
  mode: "match" | "daily" | "run" | "league";
  opponents: OpponentCount;
  level: AiLevel;
}

export interface TileRummySnapshot {
  v: 1;
  setup: TileRummySetupSnapshot;
  game: RummyState;
  tableLevel: AiLevel;
  augment: AugmentId | null;
  chaos: ChaosId | null;
  owned: Partial<Record<AugmentId, number>>;
  streak: number;
  runIndex: number;
  league: number | null;
  mulliganUsed: boolean;
  pendingSeed: number;
  /** Play time before the save, so the result screen's time stays right. */
  elapsedMs: number;
}

const MODES = new Set(["match", "daily", "run", "league"]);
const AUGMENT_IDS = new Set<string>(AUGMENTS.map((a) => a.id));
const CHAOS_IDS = new Set<string>(Object.keys(CHAOS));

const isInt = (v: unknown, min: number, max: number): v is number => Number.isInteger(v) && (v as number) >= min && (v as number) <= max;
const isLevel = (v: unknown): v is AiLevel => v === 1 || v === 2 || v === 3;

function isTile(v: unknown): boolean {
  if (!v || typeof v !== "object") return false;
  const t = v as Record<string, unknown>;
  return Number.isInteger(t.id) && (t.kind === "number" || t.kind === "joker");
}

function isGame(v: unknown): v is RummyState {
  if (!v || typeof v !== "object") return false;
  const g = v as Record<string, unknown>;
  if (!isInt(g.seats, 2, 4) || g.status !== "playing" || !isInt(g.turn, 0, 3) || !isInt(g.turnCount, 0, 1e6)) return false;
  if (!Array.isArray(g.hands) || g.hands.length !== g.seats || !g.hands.every((h) => Array.isArray(h) && h.every(isTile))) return false;
  if (!Array.isArray(g.pool) || !g.pool.every(isTile)) return false;
  if (!Array.isArray(g.table) || !g.table.every((m) => m && typeof m === "object" && Array.isArray((m as { tiles?: unknown }).tiles) && (m as { tiles: unknown[] }).tiles.every(isTile))) return false;
  if (!Array.isArray(g.opened) || g.opened.length !== g.seats) return false;
  return g.mode === "match" || g.mode === "daily";
}

/** Reads a saved hand, or null when there is none, it is damaged, or (for the daily) it is from another day. */
export function parseTileRummySnapshot(raw: string | null, todayKey: string): TileRummySnapshot | null {
  if (!raw) return null;
  let data: unknown;
  try { data = JSON.parse(raw); } catch { return null; }
  if (!data || typeof data !== "object") return null;
  const s = data as Record<string, unknown>;
  const setup = s.setup as Record<string, unknown> | undefined;
  if (s.v !== 1 || !setup || !MODES.has(setup.mode as string) || !isInt(setup.opponents, 1, 3) || !isLevel(setup.level)) return null;
  if (!isGame(s.game) || s.game.turn !== 0 || !isLevel(s.tableLevel)) return null;
  if (s.game.mode === "daily" && s.game.dateKey !== todayKey) return null;
  if (s.augment !== null && !AUGMENT_IDS.has(s.augment as string)) return null;
  if (s.chaos !== null && !CHAOS_IDS.has(s.chaos as string)) return null;
  if (!s.owned || typeof s.owned !== "object" || !Object.entries(s.owned).every(([k, n]) => AUGMENT_IDS.has(k) && isInt(n, 0, 99))) return null;
  if (!isInt(s.streak, 0, 1e6) || !isInt(s.runIndex, 0, 1e6) || !(s.league === null || isInt(s.league, 0, 999))) return null;
  if (typeof s.mulliganUsed !== "boolean" || !isInt(s.pendingSeed, 0, 0xffffffff) || !isInt(s.elapsedMs, 0, 1e10)) return null;
  return data as TileRummySnapshot;
}

/** Whether this moment of play is one to save: the player's own turn, hand not over. */
export function shouldSaveHand(game: RummyState | null, playing: boolean): game is RummyState {
  return playing && game !== null && game.status === "playing" && game.turn === 0;
}
