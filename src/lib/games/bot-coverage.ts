/**
 * Bot clear coverage (docs/indie-bar.md, "Where stages exist, a bot clears every stage").
 *
 * Convention:
 * - A game is an indie-bar game when it has `src/lib/games/<slug>-sfx.audit.test.ts`.
 * - Its bot proof lives in a file named `<slug>-bot.test.ts` anywhere under `src/`. The proof plays
 *   every stage (or a sample from each chapter, and the daily if there is one) through the same rule
 *   functions the game uses, and shows that random or careless play fails at least sometimes.
 * - A game whose proof already lives in a differently named test file is listed in BOT_PROOF_FILES,
 *   with the title of the test that holds the clear assertion. Do not rename those files.
 * - A game with no stages, levels or daily to clear is listed in NO_STAGES with the reason.
 *
 * `npm run test:bots` (CI job "Bot clear") runs every `*-bot.test.ts`, every file below and the
 * coverage gate in bot-coverage.test.ts, which fails when a bar game has none of the three.
 */

export interface BotProofFile {
  /** Path from the repo root. */
  readonly file: string;
  /** Title (or part of it) of the test in that file that clears the stages. */
  readonly test: string;
  readonly reason: string;
}

export const BOT_PROOF_FILES: Readonly<Record<string, BotProofFile>> = {
  "scrap-knights": {
    file: "src/lib/games/scrap-knights.test.ts",
    test: "the greedy pilot clears every one of the 12 yards and finishes whole runs",
    reason:
      "A greedy pilot plays 30 seeded runs through the rule functions, clears each of the 12 yards and wins whole runs; the next test shows a random pilot never wins and stalls by yard 3.",
  },
  gomoku: {
    file: "src/lib/games/gomoku-puzzles.test.ts",
    test: "the solver bot clears all 30 stages",
    reason:
      "The continuous-four solver plays all 30 puzzle stages through playPuzzle; the next test shows random fours lose most stages of 3+ moves.",
  },
  sudoku: {
    file: "src/lib/games/sudoku-logic.test.ts",
    test: "clears graded puzzles of every difficulty using only the hints a player sees",
    reason:
      "The hint bot clears graded puzzles of every tier using only player-visible hints; the next test shows random digits never solve a puzzle.",
  },
  "tile-rummy": {
    file: "src/lib/games/tile-rummy-league-bot.test.ts",
    test: "a master-level bot clears all 30 stages",
    reason: "The league is the staged mode, so its bot file is named after the league rather than the slug.",
  },
  "spatial-memory": {
    file: "src/lib/games/spatial-memory-run.test.ts",
    test: "a player with perfect recall clears all ten levels, free play and daily",
    reason:
      "The run module holds the levels and the daily, so its proof sits in the run tests; the next test shows a random picker fails almost every run.",
  },
  snake: {
    file: "src/lib/games/snake-daily.test.ts",
    test: "a bot clears the daily goal on every sampled day",
    reason:
      "Snake has no stages; its goal is the daily garden, so the proof sits in the daily tests: a greedy bot reaches the daily apple goal on every sampled day through the game's own step rules, and the next test shows random play fails the daily.",
  },
  aim: {
    file: "src/lib/games/aim-trainer.test.ts",
    test: "ships 30 stages whose target score lands exactly on the required rank",
    reason:
      "The 30-stage aim course is a reflex drill: a stage clears when a 30-second run reaches a score, so no bot can stand in for a hand. The proof checks every stage through aimCoursePassed, the game's own rule: the target score passes and one point less fails.",
  },
};

export const NO_STAGES: Readonly<Record<string, string>> = {
  chess:
    "Play against the engine at a chosen level with a rating (chess-rating.ts); there are no fixed stages, puzzles or daily to clear.",
};
