import { describe, expect, it } from "vitest";
import {
  DAILY_BOARD,
  FREE_BOARD,
  TENTS_DIFFICULTIES,
  TENTS_SAVE_KEY,
  clearTentsSave,
  loadTentsSave,
  parseTentsSave,
  puzzleForTentsSave,
  serializeTentsSave,
  storeTentsSave,
  type CellMark,
} from "./tents-save";
import { generateUniqueTents, validateTents } from "./tents";
import { mulberry32 } from "./daily";
import { tentsStagePuzzle } from "./tents-stages";
import { CHAOS_SECONDS, chaosBoard, chaosEffects, type ChaosAugmentId } from "./tents-chaos";

/** Mirrors dayIndexFromKey()'s formula (not exported) so the test can derive
 * the exact seed puzzleForTentsSave("daily", ...) uses internally. */
function dayIndexFromKey(key: string): number {
  const [y, m, d] = key.split("-").map(Number);
  return Math.floor((Date.UTC(y, m - 1, d) - Date.UTC(2024, 0, 1)) / 86400000);
}

const NOW = 2_000_000;
const TODAY = "2026-08-05";

function emptyMarks(size: number): CellMark[][] {
  return Array.from({ length: size }, () => Array<CellMark>(size).fill("empty"));
}

function validDailySave() {
  return {
    mode: "daily" as const,
    dailyDate: TODAY,
    seed: 0,
    marks: emptyMarks(DAILY_BOARD.size),
    savedAtEpochMs: NOW - 1_000,
  };
}

function validFreeSave(seed: number) {
  return {
    mode: "free" as const,
    dailyDate: TODAY,
    seed,
    marks: emptyMarks(FREE_BOARD.size),
    savedAtEpochMs: NOW - 1_000,
  };
}

describe("tents & trees save v1 parser", () => {
  it("round-trips a valid in-progress daily board", () => {
    const save = validDailySave();
    const parsed = parseTentsSave(serializeTentsSave(save), TODAY, NOW);
    expect(parsed).not.toBeNull();
    expect(parsed?.mode).toBe("daily");
    expect(parsed?.marks).toEqual(save.marks);
  });

  it("round-trips a valid in-progress free board using its stored seed", () => {
    const save = validFreeSave(12345);
    const parsed = parseTentsSave(serializeTentsSave(save), TODAY, NOW);
    expect(parsed).not.toBeNull();
    expect(parsed?.seed).toBe(12345);
  });

  it("round-trips a stage board on any day and rejects a stage index outside 0-49", () => {
    const stageSave = { mode: "stage" as const, dailyDate: "2026-08-01", seed: 30, marks: emptyMarks(tentsStagePuzzle(30).size), savedAtEpochMs: NOW - 1_000 };
    const parsed = parseTentsSave(serializeTentsSave(stageSave), TODAY, NOW);
    expect(parsed?.mode).toBe("stage");
    expect(parsed?.seed).toBe(30);
    expect(puzzleForTentsSave("stage", TODAY, 30)).toBe(tentsStagePuzzle(30));
    expect(parseTentsSave(serializeTentsSave({ ...stageSave, seed: 50 }), TODAY, NOW)).toBeNull();
    expect(parseTentsSave(serializeTentsSave({ ...stageSave, marks: emptyMarks(5) }), TODAY, NOW)).toBeNull();
    // A turned stage board comes back turned; a bad turn or a turn on a non-stage save is rejected. 2026-12-26
    const turned = parseTentsSave(serializeTentsSave({ ...stageSave, stageVariant: 5 }), TODAY, NOW);
    expect(turned?.stageVariant).toBe(5);
    expect(puzzleForTentsSave("stage", TODAY, 30, "easy", 5)).toEqual(tentsStagePuzzle(30, 5));
    expect(parseTentsSave(serializeTentsSave({ ...stageSave, stageVariant: 8 }), TODAY, NOW)).toBeNull();
    expect(parseTentsSave(serializeTentsSave({ ...stageSave, mode: "free", seed: 7, marks: emptyMarks(5), stageVariant: 2 }), TODAY, NOW)).toBeNull();
  });

  it("rejects malformed, missing or future-dated payloads", () => {
    expect(parseTentsSave(null, TODAY, NOW)).toBeNull();
    expect(parseTentsSave("not json", TODAY, NOW)).toBeNull();
    expect(parseTentsSave(JSON.stringify({ ...validDailySave(), version: 2 }), TODAY, NOW)).toBeNull();
    expect(
      parseTentsSave(serializeTentsSave({ ...validDailySave(), savedAtEpochMs: NOW + 1_000_000 }), TODAY, NOW),
    ).toBeNull();
  });

  it("rejects a daily save from a different day than expected", () => {
    const save = validDailySave();
    expect(parseTentsSave(serializeTentsSave({ ...save, dailyDate: "2026-08-04" }), TODAY, NOW)).toBeNull();
  });

  it("accepts a free save regardless of dailyDate mismatch (mode is not daily)", () => {
    const save = validFreeSave(7);
    const parsed = parseTentsSave(serializeTentsSave({ ...save, dailyDate: "2020-01-01" }), TODAY, NOW);
    expect(parsed).not.toBeNull();
  });

  it("rejects marks claiming a tent or grass on a tree cell", () => {
    const save = validDailySave();
    const puzzle = puzzleForTentsSave("daily", TODAY, 0);
    const [tr, tc] = puzzle.trees[0];
    const tampered = save.marks.map((row) => [...row]);
    tampered[tr][tc] = "tent";
    expect(parseTentsSave(serializeTentsSave({ ...save, marks: tampered }), TODAY, NOW)).toBeNull();
  });

  it("rejects marks with the wrong grid size for the board", () => {
    const save = validDailySave();
    expect(
      parseTentsSave(serializeTentsSave({ ...save, marks: emptyMarks(FREE_BOARD.size) }), TODAY, NOW),
    ).toBeNull();
  });

  it("rejects an already-complete board as not resumable", () => {
    const dayIndex = dayIndexFromKey(TODAY);
    const { puzzle, solution } = generateUniqueTents(
      DAILY_BOARD.size,
      DAILY_BOARD.pairs,
      mulberry32(0x74656e ^ Math.imul(dayIndex + 1, 2654435761)),
    );
    expect(puzzle).toEqual(puzzleForTentsSave("daily", TODAY, 0)); // same seed derivation as production
    expect(validateTents(solution, puzzle).complete).toBe(true);

    const marks = emptyMarks(DAILY_BOARD.size);
    for (const [r, c] of solution) marks[r][c] = "tent";
    const save = { ...validDailySave(), marks };
    expect(parseTentsSave(serializeTentsSave(save), TODAY, NOW)).toBeNull();
  });

  it("round-trips a chaos save and rejects a tampered or expired one", () => {
    const started = NOW - 1_000;
    const chaos = {
      mode: "chaos" as const,
      dailyDate: TODAY,
      seed: 0,
      marks: emptyMarks(DAILY_BOARD.size),
      savedAtEpochMs: started,
      chaosAugment: "fog" as ChaosAugmentId,
      chaosStartedAtEpochMs: started,
    };
    const parsed = parseTentsSave(serializeTentsSave(chaos), TODAY, NOW);
    expect(parsed?.mode).toBe("chaos");
    expect(parsed?.chaosAugment).toBe("fog");
    expect(puzzleForTentsSave("chaos", TODAY, 0)).toEqual(chaosBoard(dayIndexFromKey(TODAY)).puzzle);

    const effects = chaosEffects(dayIndexFromKey(TODAY));
    const bannedMarks = emptyMarks(DAILY_BOARD.size);
    const [br, bc] = effects.banned[0];
    bannedMarks[br][bc] = "tent";
    expect(
      parseTentsSave(serializeTentsSave({ ...chaos, chaosAugment: "banned", marks: bannedMarks }), TODAY, NOW),
    ).toBeNull();

    const trail = parseTentsSave(serializeTentsSave({ ...chaos, chaosAugment: "trailhead" }), TODAY, NOW);
    const [tr, tc] = effects.trailhead;
    expect(trail?.marks[tr][tc]).toBe("tent");

    const safe = parseTentsSave(serializeTentsSave({ ...chaos, chaosAugment: "safeGrass" }), TODAY, NOW);
    const [sr, sc] = effects.safeGrass;
    expect(safe?.marks[sr][sc]).toBe("grass");

    const expiredStart = NOW - CHAOS_SECONDS * 1000 - 5;
    expect(
      parseTentsSave(
        serializeTentsSave({
          ...chaos,
          chaosAugment: "hourglass",
          chaosStartedAtEpochMs: expiredStart,
          chaosDeadlineMs: expiredStart + CHAOS_SECONDS * 1000,
          savedAtEpochMs: expiredStart,
        }),
        TODAY,
        NOW,
      ),
    ).toBeNull();

    expect(parseTentsSave(serializeTentsSave({ ...chaos, dailyDate: "2026-08-04" }), TODAY, NOW)).toBeNull();
    expect(
      parseTentsSave(JSON.stringify({ version: 1, ...chaos, chaosAugment: "ghost" }), TODAY, NOW),
    ).toBeNull();
  });

  it("round-trips through storage and clears on demand", () => {
    const calls: Record<string, string> = {};
    const storage = {
      getItem: (key: string) => calls[key] ?? null,
      setItem: (key: string, value: string) => { calls[key] = value; },
      removeItem: (key: string) => { delete calls[key]; },
    };
    storeTentsSave(validDailySave(), storage);
    expect(loadTentsSave(TODAY, NOW, storage)?.mode).toBe("daily");
    expect(calls[TENTS_SAVE_KEY]).toBeDefined();
    clearTentsSave(storage);
    expect(loadTentsSave(TODAY, NOW, storage)).toBeNull();
  });

  it("round-trips a valid in-progress free board with difficulty (easy, medium, hard)", () => {
    for (const diff of ["easy", "medium", "hard"] as const) {
      const cfg = TENTS_DIFFICULTIES[diff];
      const save = {
        mode: "free" as const,
        difficulty: diff,
        dailyDate: TODAY,
        seed: 42,
        marks: emptyMarks(cfg.size),
        savedAtEpochMs: NOW - 1_000,
      };
      const parsed = parseTentsSave(serializeTentsSave(save), TODAY, NOW);
      expect(parsed).not.toBeNull();
      expect(parsed?.difficulty).toBe(diff);
      expect(parsed?.marks).toHaveLength(cfg.size);
    }
  });
});
