import { describe, expect, it } from "vitest";
import * as Q from "./quiet-hunt";
import * as K from "./screen-kingdom";
import * as L from "./subway-conductor";
import * as W from "./emotion-weather";
import { FORGE_BASE, RUN, forgePar, nextForgeSeed, startRun } from "./strip-forge";
import { shortestWins } from "./variety-search";

type Game = {
  name: string;
  create: (seed: number) => { puzzleId: string; status: "play" | "win" | "lose"; cells: readonly number[] };
  step: (state: never, act: never) => unknown;
  acts: readonly string[];
  key: (state: never) => string;
  freshSeed: (roll: number) => number;
  nextSeed: (seed: number) => number;
};

const GAMES: Game[] = [
  { name: "quiet-hunt", create: Q.createHunt, step: Q.stepHunt as never, acts: Q.ACTS, key: ((s: Q.HuntState) => `${s.cells.join("")}:${s.wind}`) as never, freshSeed: Q.freshSeed, nextSeed: Q.nextSeed },
  { name: "screen-kingdom", create: K.createKingdom, step: K.stepKingdom as never, acts: K.ACTS, key: ((s: K.KingdomState) => `${s.cells.join("")}:${s.mark}`) as never, freshSeed: K.freshSeed, nextSeed: K.nextSeed },
  { name: "emotion-weather", create: W.createTown, step: W.stepTown as never, acts: W.ACTS, key: ((s: W.TownState) => s.cells.join("")) as never, freshSeed: W.freshSeed, nextSeed: W.nextSeed },
  { name: "subway-conductor", create: L.createLine, step: L.stepLine as never, acts: L.ACTS, key: ((s: L.LineState) => s.cells.join("")) as never, freshSeed: L.freshSeed, nextSeed: L.nextSeed },
];

describe("strip-forge seeds", () => {
  it("runs climb from 3 to 6 moves and stay inside one run", () => {
    const first = startRun(12345);
    expect(first).toBeGreaterThanOrEqual(FORGE_BASE);
    expect(forgePar(first)).toBe(3);
    const pars: number[] = [];
    let s = first;
    for (let i = 0; i < 10; i += 1) { pars.push(forgePar(s)); s = nextForgeSeed(s, (n) => n * 7 + 1); }
    expect(pars).toEqual([3, 3, 4, 4, 5, 5, 6, 6, 6, 6]);
    for (let i = 1; i < pars.length; i += 1) expect(pars[i]).toBeGreaterThanOrEqual(pars[i - 1]);
    expect(nextForgeSeed(5, (n) => n) % RUN).toBe((FORGE_BASE) % RUN);
  });
});

for (const game of GAMES) {
  describe(`${game.name} forged boards`, () => {
    it("every board in a run is won by one shortest line of the promised length", () => {
      const step = game.step as (s: unknown, a: string) => unknown;
      const key = game.key as (s: unknown) => string;
      for (let r = 0; r < 12; r += 1) {
        let seed = game.freshSeed(r * 2_654_435_761);
        for (let k = 0; k < 8; k += 1) {
          const board = game.create(seed);
          expect(board.puzzleId).toBe(`forged-${seed}`);
          const wins = shortestWins(board, game.acts, step, key, (s) => (s as { status: "play" | "win" | "lose" }).status);
          expect(wins.length).toBe(forgePar(seed));
          expect(wins.ways).toBe(1);
          seed = game.nextSeed(seed);
        }
      }
    });

    it("the same seed makes the same board, and new runs differ", () => {
      const a = game.freshSeed(1), b = game.freshSeed(2);
      expect(game.create(a)).toEqual(game.create(a));
      const starts = new Set(Array.from({ length: 10 }, (_, i) => JSON.stringify(game.create(game.freshSeed(i * 977 + 3)).cells)));
      expect(starts.size).toBeGreaterThanOrEqual(6);
      expect(a).not.toBe(b);
    });

    it("hand-made seeds still name the hand-made boards", () => {
      expect(game.create(0).puzzleId.startsWith("forged")).toBe(false);
      expect(game.nextSeed(0)).toBeGreaterThanOrEqual(FORGE_BASE);
    });
  });
}
