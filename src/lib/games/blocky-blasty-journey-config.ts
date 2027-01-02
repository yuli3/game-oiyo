import type { AugmentDef } from "./augment";

export type BBStage = {
  id: number;
  goal: number;
  limit: number;
  par: number;
  seed: number;
  rows?: number[];
  cols?: number[];
  holes?: [number, number][];
  hand?: number[];
};
// 2027-01-02 approved journey: keep every stage and office balance value together.
export const BB_STAGES: readonly BBStage[] = [
  {
    id: 0,
    goal: 1,
    limit: 3,
    par: 1,
    seed: 1101,
    rows: [7],
    holes: [
      [5, 7],
      [6, 7],
      [7, 7],
    ],
    hand: [3, 7, 8],
  },
  {
    id: 1,
    goal: 1,
    limit: 3,
    par: 1,
    seed: 1102,
    cols: [7],
    holes: [
      [7, 4],
      [7, 5],
      [7, 6],
      [7, 7],
    ],
    hand: [6, 5, 12],
  },
  {
    id: 2,
    goal: 2,
    limit: 4,
    par: 1,
    seed: 1103,
    rows: [6, 7],
    holes: [
      [6, 6],
      [7, 6],
      [6, 7],
      [7, 7],
    ],
    hand: [7, 3, 4],
  },
  {
    id: 3,
    goal: 2,
    limit: 4,
    par: 1,
    seed: 1104,
    rows: [3],
    cols: [3],
    holes: [[3, 3]],
    hand: [0, 7, 5],
  },
  {
    id: 4,
    goal: 2,
    limit: 4,
    par: 2,
    seed: 1105,
    rows: [5, 7],
    holes: [
      [0, 5],
      [1, 5],
      [2, 5],
      [5, 7],
      [6, 7],
      [7, 7],
    ],
    hand: [3, 3, 7],
  },
  {
    id: 5,
    goal: 3,
    limit: 5,
    par: 3,
    seed: 1106,
    rows: [4, 5, 7],
    holes: [
      [5, 4],
      [6, 4],
      [7, 4],
      [2, 5],
      [3, 5],
      [4, 5],
      [0, 7],
      [1, 7],
    ],
    hand: [3, 3, 1],
  },
  {
    id: 6,
    goal: 3,
    limit: 5,
    par: 1,
    seed: 1107,
    rows: [4, 5, 6],
    holes: [
      [6, 4],
      [6, 5],
      [6, 6],
      [7, 6],
    ],
    hand: [10, 7, 5],
  },
  {
    id: 7,
    goal: 4,
    limit: 4,
    par: 1,
    seed: 1108,
    rows: [4, 5, 6, 7],
    holes: [
      [7, 4],
      [7, 5],
      [7, 6],
      [7, 7],
    ],
    hand: [6, 5, 12],
  },
  { id: 8, goal: 6, limit: 26, par: 20, seed: 32 },
  { id: 9, goal: 12, limit: 44, par: 36, seed: 7 },
];
export const BB_PERKS = [
  { id: "deadline", tier: "silver", max: 1 },
  { id: "tea", tier: "gold", max: 1 },
  { id: "steady", tier: "silver", max: 1 },
  { id: "combo", tier: "gold", max: 1 },
  { id: "double", tier: "gold", max: 1 },
  { id: "perfect", tier: "prismatic", max: 1 },
  { id: "delivery", tier: "silver", max: 1 },
  { id: "forecast", tier: "prismatic", max: 1 },
] as const satisfies readonly AugmentDef[];
export type BBPerk = (typeof BB_PERKS)[number]["id"];
export const BB_OFFICE = {
  maxMoves: 128,
  eventPercent: 18,
  eventMoveBonus: 2,
  eventScoreBonus: 75,
  eventComboBonus: 1,
  deadlineMoves: 2,
  teaMoves: 4,
  steadyPoints: 20,
  comboPoints: 25,
  doublePoints: 80,
  perfectPoints: 100,
  deliveryPoints: 60,
  titleThresholds: [0, 3, 10],
} as const;
