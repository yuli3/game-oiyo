/**
 * Tile rummy league, rebuilt 2026-11-30 after the stage-sameness audit. The first version was twenty tables
 * that only changed the rival count and level. The league is now thirty stages in six chapters, and each
 * chapter bends one rule you have not met yet:
 *   1-5   Table basics   the plain game against one rival
 *   6-10  Short pool     the pool is cut after the deal, so every draw counts
 *   11-15 Wild tiles     you start with a wild tile, or wild tiles sit near the top of the pool
 *   16-20 Race           win within a set number of your own turns
 *   21-25 High opener    your first meld must be worth 35-50 points instead of 30
 *   26-30 Grand tables   three sharp rivals with the rules combined
 * Every deal is pinned (seed + salt). Each one was checked with scripts/check-tile-rummy-league.ts: the
 * strongest AI playing your seat wins it, and from stage 6 the weakest AI playing your seat does not.
 */

import type { AiLevel } from "./ai/types";
import type { OpponentCount, RummyVariant } from "./tile-rummy";

export const TILE_RUMMY_LEAGUE_SLUG = "tile-rummy-league";

export type LeagueChapter = "basics" | "shortPool" | "wild" | "race" | "highOpener" | "grand";

export interface LeagueStage {
  readonly name: LeagueStageName;
  readonly chapter: LeagueChapter;
  readonly opponents: OpponentCount;
  readonly level: AiLevel;
  readonly seed: number;
  readonly variant: RummyVariant;
  /** Win within this many of your own turns (race chapter and some grand tables). */
  readonly turnLimit?: number;
}

export type LeagueStageName =
  | "firstTable" | "findRun" | "groupUp" | "sharperRival" | "basicsExam"
  | "thinPool" | "leanDraws" | "scarceTiles" | "dryWell" | "shortPoolExam"
  | "wildCard" | "fallingStars" | "crowdedWilds" | "doubleWild" | "wildExam"
  | "quickHands" | "twoRivalsRace" | "sharpRace" | "tightClock" | "raceExam"
  | "highBar" | "bigOpening" | "sharpOpening" | "heavyOpening" | "openerExam"
  | "threeSharks" | "lastTiles" | "sharkRace" | "highStakes" | "grandFinal";

type Row = readonly [LeagueStageName, LeagueChapter, OpponentCount, AiLevel, number, RummyVariant, number?];

/** [name, chapter, rivals, level, salt, rules, turn limit]. The salt picks the checked deal. */
const ROWS: readonly Row[] = [
  ["firstTable", "basics", 1, 1, 1, {}],
  ["findRun", "basics", 1, 1, 3, {}],
  ["groupUp", "basics", 1, 1, 0, {}],
  ["sharperRival", "basics", 1, 2, 0, {}],
  ["basicsExam", "basics", 1, 2, 0, {}],
  ["thinPool", "shortPool", 1, 1, 0, { poolLimit: 40 }],
  ["leanDraws", "shortPool", 2, 1, 0, { poolLimit: 32 }],
  ["scarceTiles", "shortPool", 1, 2, 0, { poolLimit: 28 }],
  ["dryWell", "shortPool", 2, 2, 1, { poolLimit: 24 }],
  ["shortPoolExam", "shortPool", 2, 2, 0, { poolLimit: 20 }],
  ["wildCard", "wild", 2, 2, 4, { startJoker: true }],
  ["fallingStars", "wild", 1, 3, 2, { jokersNearTop: true }],
  ["crowdedWilds", "wild", 3, 1, 1, { startJoker: true }],
  ["doubleWild", "wild", 2, 3, 0, { startJoker: true, jokersNearTop: true }],
  ["wildExam", "wild", 3, 2, 1, { jokersNearTop: true }],
  ["quickHands", "race", 1, 2, 1, { poolLimit: 36 }, 36],
  ["twoRivalsRace", "race", 2, 2, 0, { poolLimit: 34 }, 29],
  ["sharpRace", "race", 1, 3, 1, { poolLimit: 36 }, 36],
  ["tightClock", "race", 2, 3, 1, { poolLimit: 32 }, 27],
  ["raceExam", "race", 3, 2, 6, { poolLimit: 30 }, 26],
  ["highBar", "highOpener", 1, 2, 0, { firstMeld: 35 }],
  ["bigOpening", "highOpener", 2, 2, 7, { firstMeld: 40 }],
  ["sharpOpening", "highOpener", 1, 3, 0, { firstMeld: 40 }],
  ["heavyOpening", "highOpener", 2, 3, 3, { firstMeld: 45 }],
  ["openerExam", "highOpener", 3, 2, 3, { firstMeld: 50 }],
  ["threeSharks", "grand", 3, 3, 1, {}],
  ["lastTiles", "grand", 3, 3, 3, { poolLimit: 26 }],
  ["sharkRace", "grand", 3, 3, 4, {}, 32],
  ["highStakes", "grand", 3, 3, 1, { firstMeld: 40 }],
  ["grandFinal", "grand", 3, 3, 0, { poolLimit: 28, firstMeld: 40 }, 20],
];

export function leagueSeed(index: number, salt: number): number {
  return ((0x7472_6c00 ^ Math.imul(index + 1, 2654435761)) + salt * 0x9e3779b9) >>> 0;
}

export const TILE_RUMMY_LEAGUE: readonly LeagueStage[] = ROWS.map(([name, chapter, opponents, level, salt, variant, turnLimit], index) => ({
  name,
  chapter,
  opponents,
  level,
  seed: leagueSeed(index, salt),
  variant,
  ...(turnLimit !== undefined ? { turnLimit } : {}),
}));

export const TILE_RUMMY_LEAGUE_COUNT = TILE_RUMMY_LEAGUE.length;

/**
 * Five more checked deals per stage (2026-12-26, same check as above: the strongest AI clears it, and from
 * stage 6 the weakest does not). A play picks one of the six, so a rematch is a new deal at the same step.
 */
const EXTRA_SALTS: readonly (readonly number[])[] = [
  [3, 4, 5, 6, 7],
  [5, 8, 9, 10, 11],
  [2, 3, 4, 5, 6],
  [2, 4, 5, 6, 7],
  [1, 2, 4, 7, 9],
  [1, 2, 3, 5, 11],
  [5, 12, 14, 18, 21],
  [2, 3, 7, 11, 13],
  [4, 11, 16, 18, 19],
  [2, 4, 6, 7, 11],
  [15, 16, 17, 22, 26],
  [17, 18, 22, 23, 25],
  [7, 9, 10, 12, 15],
  [13, 15, 19, 21, 24],
  [2, 3, 5, 6, 7],
  [2, 4, 8, 11, 12],
  [1, 4, 5, 14, 21],
  [3, 7, 11, 15, 17],
  [4, 6, 11, 14, 18],
  [8, 20, 21, 31, 36],
  [1, 7, 10, 14, 15],
  [12, 19, 20, 21, 23],
  [1, 6, 9, 10, 17],
  [7, 9, 11, 13, 15],
  [4, 13, 14, 17, 20],
  [6, 9, 11, 19, 22],
  [14, 18, 19, 24, 25],
  [7, 9, 12, 15, 24],
  [10, 27, 30, 31, 33],
  [1, 6, 7, 14, 16],
];

export const TILE_RUMMY_DEALS_PER_STAGE = 1 + EXTRA_SALTS[0].length;

/** Stage `index` with deal `variant` (0 = the original deal; wraps around). */
export function leagueDeal(index: number, variant = 0): LeagueStage | null {
  const stage = leagueStage(index);
  if (!stage) return null;
  const v = Math.abs(Math.trunc(Number.isFinite(variant) ? variant : 0)) % TILE_RUMMY_DEALS_PER_STAGE;
  return v === 0 ? stage : { ...stage, seed: leagueSeed(index, EXTRA_SALTS[index][v - 1]) };
}

export function leagueStage(index: number): LeagueStage | null {
  return Number.isInteger(index) ? TILE_RUMMY_LEAGUE[index] ?? null : null;
}

/** Your own turns so far: seat 0 moves first, so it has had ceil(turns / seats). */
export function ownTurns(turnCount: number, seats: number): number {
  return Math.ceil(turnCount / seats);
}

/** A league stage is cleared by a win, inside the turn limit when the stage has one. */
export function leagueCleared(stage: LeagueStage, outcome: "w" | "l" | "d" | null, turnCount: number, seats: number): boolean {
  if (outcome !== "w") return false;
  return stage.turnLimit === undefined || ownTurns(turnCount, seats) <= stage.turnLimit;
}
