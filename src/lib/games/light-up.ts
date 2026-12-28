import { evaluateAkari, type AkariSpec } from './logic-puzzles';
import { forgeLightUp, lightUpSizeForLevel } from './logic-forge';
import { dayIndex } from './daily';

/** Smallest board size; boards grow with the level (see lightUpSizeForLevel). */
export const LIGHT_UP_SIZE = 6;
export { lightUpSizeForLevel };

/** Deterministic daily seed so every player gets the exact same Light Up puzzle each calendar day. */
export function dailyLightUpSeed(now: Date = new Date()): number {
  return (Math.imul(dayIndex(now) + 1, 0x9e3779b1) ^ 0x414b4152) >>> 0;
}

/** Today's shared daily Light Up puzzle (level 2 = 7x7 medium-challenge grid). */
export function createDailyLightUp(now: Date = new Date(), level = 2): LightUpState {
  return createLightUp(dailyLightUpSeed(now), level);
}

/** grid: null = open cell, -1 = plain wall, 0..4 = numbered wall. */
export type LightUpState = { seed: number; level: number; size: number; grid: AkariSpec; bulbs: boolean[][]; history: number[]; moves: number; hints: number; won: boolean };

/** A new random board. `seed` picks the board, `level` (1+) sets the size and how many clues stay. */
export function createLightUp(seed = 0, level = 1): LightUpState {
  const lv = Math.max(1, Math.floor(level));
  const board = forgeLightUp(seed >>> 0, lv);
  return { seed: seed >>> 0, level: lv, size: board.size, grid: board.grid, bulbs: Array.from({ length: board.size }, () => Array(board.size).fill(false)), history: [], moves: 0, hints: 0, won: false };
}
export function lightUpSolution(seed: number, level = 1) { return forgeLightUp(seed >>> 0, Math.max(1, Math.floor(level))).solution; }
export function toggleLightUp(state: LightUpState, index: number): LightUpState {
  const n = state.size, r = Math.floor(index / n), c = index % n;
  if (state.won || index < 0 || index >= n * n || state.grid[r][c] !== null) return state;
  const bulbs = state.bulbs.map(row => [...row]); bulbs[r][c] = !bulbs[r][c];
  return { ...state, bulbs, history: [...state.history, index], moves: state.moves + 1, won: evaluateAkari(state.grid, bulbs).solved };
}
export function undoLightUp(state: LightUpState): LightUpState {
  if (!state.history.length || state.won) return state;
  const n = state.size;
  const history = [...state.history], i = history.pop()!, bulbs = state.bulbs.map(row => [...row]); bulbs[Math.floor(i / n)][i % n] = !bulbs[Math.floor(i / n)][i % n];
  return { ...state, bulbs, history, moves: Math.max(0, state.moves - 1), won: false };
}
export type LightUpHint = { reason: 'clue' | 'conflict' | 'dark'; cells: number[] };
export function explainLightUpHint(state: LightUpState): LightUpHint {
  const n = state.size, ev = evaluateAkari(state.grid, state.bulbs);
  for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (ev.clueErrors[r][c]) return { reason: 'clue', cells: [r * n + c] };
  for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (ev.bulbErrors[r][c]) return { reason: 'conflict', cells: [r * n + c] };
  for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (state.grid[r][c] === null && !ev.lit[r][c]) return { reason: 'dark', cells: [r * n + c] };
  return { reason: 'dark', cells: [] };
}
export function hintLightUp(state: LightUpState): LightUpState { return state.won ? state : { ...state, hints: state.hints + 1 }; }
export function serializeLightUp(state: LightUpState) { return JSON.stringify({ v: 2, seed: state.seed, level: state.level, history: state.history }); }
export function parseLightUp(raw: string | null): LightUpState | null {
  try {
    const x = JSON.parse(raw ?? '');
    if (x?.v !== 2 || !Number.isInteger(x.seed) || x.seed < 0 || !Number.isInteger(x.level) || x.level < 1 || x.level > 999 || !Array.isArray(x.history)) return null;
    const start = createLightUp(x.seed, x.level);
    const cells = start.size * start.size;
    if (x.history.some((i: unknown) => !Number.isInteger(i) || Number(i) < 0 || Number(i) >= cells)) return null;
    return x.history.reduce((s: LightUpState, i: number) => toggleLightUp(s, i), start);
  } catch { return null; }
}
