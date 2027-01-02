import { BB } from "./blocky-blasty-config";
import { rollAugmentOffer } from "./augment";
import {
  bbNext,
  bbLegal,
  bbParseMoves,
  bbPlace,
  createBB,
  type BBMove,
  type BBPlaced,
  type BBState,
} from "./blocky-blasty";

import {
  BB_STAGES,
  BB_PERKS,
  BB_OFFICE,
  type BBStage,
  type BBPerk,
} from "./blocky-blasty-journey-config";
export { BB_STAGES, BB_PERKS } from "./blocky-blasty-journey-config";
export type { BBStage, BBPerk } from "./blocky-blasty-journey-config";
export type BBJourneyStyle = { perk: BBPerk | null; surprise: boolean };
export const BB_PLAIN_STYLE: BBJourneyStyle = { perk: null, surprise: false };
export const BB_JOURNEY_MAX_MOVES = BB_OFFICE.maxMoves;
export function bbStyle(raw: unknown): BBJourneyStyle | null {
  if (raw === undefined || raw === null) return { ...BB_PLAIN_STYLE };
  if (typeof raw !== "object" || Array.isArray(raw)) return null;
  const r = raw as Record<string, unknown>;
  if (
    typeof r.surprise !== "boolean" ||
    (r.perk !== null && !BB_PERKS.some((p) => p.id === r.perk))
  )
    return null;
  return { perk: r.perk as BBPerk | null, surprise: r.surprise };
}
export function bbPerkOffer(id: number): BBPerk[] {
  return rollAugmentOffer(BB_PERKS, {}, BB_STAGES[id].seed).offer;
}
export function bbSurprise(
  id: number,
  turn: number,
  style: BBJourneyStyle = BB_PLAIN_STYLE,
): number | null {
  if (!style.surprise || turn < 1) return null;
  const salt = BB_PERKS.findIndex((p) => p.id === style.perk) + 1;
  const roll = bbNext(
    (BB_STAGES[id].seed ^
      Math.imul(turn, 0x9e3779b1) ^
      Math.imul(salt, 0x85ebca6b)) >>>
      0,
  );
  return roll % 100 < BB_OFFICE.eventPercent ? (roll >>> 8) % 3 : null;
}
export function bbStageBudget(
  id: number,
  turn: number,
  style: BBJourneyStyle = BB_PLAIN_STYLE,
): number {
  let extra =
    style.perk === "deadline"
      ? BB_OFFICE.deadlineMoves
      : style.perk === "tea"
        ? BB_OFFICE.teaMoves
        : 0;
  if (style.surprise)
    for (let n = 1; n <= turn; n++)
      if (bbSurprise(id, n, style) === 0) extra += BB_OFFICE.eventMoveBonus;
  return Math.min(BB_JOURNEY_MAX_MOVES, BB_STAGES[id].limit + extra);
}
export function bbCareerTier(cleared: number): number {
  return cleared >= BB_OFFICE.titleThresholds[2]
    ? 2
    : cleared >= BB_OFFICE.titleThresholds[1]
      ? 1
      : 0;
}
export const BB_JOURNEY_SAVE = "oiyo:blocky-blasty:journey-active:v1";
export const BB_JOURNEY_PROGRESS = "oiyo:blocky-blasty:journey-progress:v1";
export function bbStage(id: number): BBStage | undefined {
  return Number.isInteger(id) ? BB_STAGES[id] : undefined;
}
export function createBBStage(id: number): BBState {
  const def = bbStage(id);
  if (!def) throw new Error("Invalid stage");
  const state = createBB(def.seed);
  for (let i = 0; i < 64; i++)
    if (def.rows?.includes(Math.floor(i / 8)) || def.cols?.includes(i % 8))
      state.board[i] = 1 + (i % 5);
  for (const [x, y] of def.holes ?? []) state.board[y * 8 + x] = 0;
  if (def.hand)
    state.hand = def.hand.map((shape, i) => ({ shape, color: i + 1 }));
  return state;
}
export function bbStageWon(id: number, state: BBState): boolean {
  return state.lines >= (bbStage(id)?.goal ?? Infinity);
}
export function bbStagePlace(
  id: number,
  state: BBState,
  move: BBMove,
  style: BBJourneyStyle = BB_PLAIN_STYLE,
): BBPlaced | null {
  const def = bbStage(id);
  if (!def) return null;
  const result = bbPlace(state, move);
  if (!result) return null;
  // Office bonuses stay in this optional journey profile and never enter competitive v1 replays.
  let bonus = 0;
  const event = bbSurprise(id, result.state.moves.length, style);
  if (event === 1) bonus += BB_OFFICE.eventScoreBonus;
  if (event === 2) {
    const old = Math.min(result.state.combo, 8);
    result.state.combo += BB_OFFICE.eventComboBonus;
    bonus +=
      result.lines * BB.linePoints * (Math.min(result.state.combo, 8) - old);
  }
  if (style.perk === "steady") bonus += BB_OFFICE.steadyPoints;
  if (style.perk === "combo" && result.lines)
    bonus += BB_OFFICE.comboPoints * result.state.combo;
  if (style.perk === "double" && result.lines >= 2)
    bonus += BB_OFFICE.doublePoints;
  if (style.perk === "perfect" && result.perfect)
    bonus += BB_OFFICE.perfectPoints;
  if (style.perk === "delivery" && state.hand.filter(Boolean).length === 1)
    bonus += BB_OFFICE.deliveryPoints;
  result.gained += bonus;
  result.state.score += bonus;
  result.state.over ||=
    bbStageWon(id, result.state) ||
    result.state.moves.length >=
      bbStageBudget(id, result.state.moves.length, style);
  return result;
}
export function bbStageReplay(
  id: number,
  input: unknown,
  style: BBJourneyStyle = BB_PLAIN_STYLE,
): BBState | null {
  const def = bbStage(id);
  if (!def) return null;
  const moves = bbParseMoves(
    input,
    style.perk || style.surprise ? BB_JOURNEY_MAX_MOVES : def.limit,
  );
  if (!moves) return null;
  let state = createBBStage(id);
  for (const move of moves) {
    const next = bbStagePlace(id, state, move, style);
    if (!next) return null;
    state = next.state;
  }
  return state;
}
export function bbStageMedal(id: number, state: BBState): number {
  const def = bbStage(id);
  return !def || !bbStageWon(id, state)
    ? 0
    : state.moves.length <= def.par
      ? 3
      : state.moves.length <= def.par + 2
        ? 2
        : 1;
}
export function bbJourneyProgress(raw: unknown): number[] {
  if (!Array.isArray(raw) || raw.length !== BB_STAGES.length)
    return Array(10).fill(0);
  return raw.map((x) => (Number.isInteger(x) && x >= 0 && x <= 3 ? x : 0));
}
export function bbJourneyUnlocked(medals: readonly number[]): number {
  const first = medals.findIndex((x) => x === 0);
  return first < 0 ? 9 : Math.min(first, 9);
}
// A deterministic legal-move bot proves each authored level; it never submits a ranking score.
export function solveBBStage(
  id: number,
  style: BBJourneyStyle = BB_PLAIN_STYLE,
): BBState {
  let state = createBBStage(id);
  while (!state.over) {
    let best: BBState | null = null,
      quality = -Infinity;
    for (const move of bbLegal(state)) {
      const next = bbStagePlace(id, state, move, style)!.state;
      let holes = 0;
      for (let i = 0; i < 64; i++)
        if (!next.board[i]) {
          const x = i % 8,
            y = Math.floor(i / 8),
            ns = [
              x > 0 ? i - 1 : -1,
              x < 7 ? i + 1 : -1,
              y > 0 ? i - 8 : -1,
              y < 7 ? i + 8 : -1,
            ];
          if (ns.every((j) => j < 0 || next.board[j] > 0)) holes++;
        }
      const q =
        next.lines * 10000 +
        next.score * 3 -
        holes * 75 -
        next.board.filter(Boolean).length;
      if (q > quality) {
        quality = q;
        best = next;
      }
    }
    if (!best) break;
    state = best;
  }
  return state;
}
