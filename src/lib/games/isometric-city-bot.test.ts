import { describe, expect, it } from "vitest";
import { GRID_SIZE, citySummary, getCell, hasAdjacentRoad, type BuildableKind } from "./isometric-city";
import {
  CITY_STAGE_COUNT,
  applyStagePlace,
  applyStageUpgrade,
  buildChallengeQuery,
  chooseCityBotAction,
  parseChallengeQuery,
  stageObjectiveValue,
  startStageRun,
  tickStageRun,
  type CityStageRun,
} from "./isometric-city-stages";

function mulberry(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4_294_967_296;
  };
}

/** Plays one stage using the exact rule functions the UI invokes. */
function runPlannerBot(stageNumber: number, seed: number, placement: "smart" | "careless" = "smart"): CityStageRun {
  let run = startStageRun(stageNumber, seed);
  // Bot simulates at 4x speed, taking up to 3 decisions every 6 real seconds (4 game hours).
  run = { ...run, city: { ...run.city, speed: 4 } };
  for (let tick = 0; tick < 600 && run.phase === "playing"; tick += 1) {
    for (let step = 0; step < 3 && run.phase === "playing"; step += 1) {
      const action = chooseCityBotAction(run, placement);
      if (action.type === "wait") break;
      if (action.type === "place") {
        run = applyStagePlace(run, action.tool, action.x, action.z).run;
      } else if (action.type === "upgrade") {
        run = applyStageUpgrade(run, action.x, action.z).run;
      }
    }
    if (run.phase === "playing") {
      run = tickStageRun(run, 3);
    }
  }
  return run;
}

/** Careless random player: picks random tools & random road-adjacent cells. */
function runRandomPlayer(stageNumber: number, seed: number, rand: () => number): CityStageRun {
  const tools: BuildableKind[] = ["road", "residential", "commercial", "park", "civic", "power"];
  let run = startStageRun(stageNumber, seed);
  run = { ...run, city: { ...run.city, speed: 4 } };
  for (let tick = 0; tick < 400 && run.phase === "playing"; tick += 1) {
    if (rand() < 0.4) {
      const tool = tools[Math.floor(rand() * tools.length)]!;
      const x = Math.floor(rand() * GRID_SIZE);
      const z = Math.floor(rand() * GRID_SIZE);
      const cell = getCell(run.city, x, z);
      if (cell?.kind === "grass" && (tool === "road" || hasAdjacentRoad(run.city, x, z))) {
        run = applyStagePlace(run, tool, x, z).run;
      }
    }
    run = tickStageRun(run, 6);
  }
  return run;
}

describe("isometric city bot proof", () => {
  const sampleSeeds = [101, 4_209, 88_123, 7, 555, 9_090, 31_337, 24_680, 1_234, 70_001];

  it("clears all 12 progressively harder stages across randomized seeds using the game rules", () => {
    expect(CITY_STAGE_COUNT).toBeGreaterThanOrEqual(10);
    for (let stage = 1; stage <= CITY_STAGE_COUNT; stage += 1) {
      for (const seed of sampleSeeds) {
        const result = runPlannerBot(stage, seed);
        const sum = citySummary(result.city);
        const detail = result.spec.objectives
          .map((o) => `${o.metric}:${stageObjectiveValue(result.city, o.metric)}/${o.target}`)
          .join(" ");
        expect(
          result.phase,
          `stage ${stage} seed ${seed} funds=$${Math.round(result.city.funds)} pwr=${sum.powerDemand}/${sum.powerCapacity} cap=${sum.populationCapacity} ${detail}`,
        ).toBe("cleared");
        expect(result.stars, `stage ${stage} seed ${seed}`).toBeGreaterThanOrEqual(1);
        expect(["S", "A", "B", "C"]).toContain(result.rank);
        expect(result.score, `stage ${stage} seed ${seed}`).toBeGreaterThan(1_000);
      }
    }
  });

  it("produces deterministic layouts for the same seed and varied layouts for different seeds", () => {
    const a1 = startStageRun(3, 54_321);
    const a2 = startStageRun(3, 54_321);
    const b = startStageRun(3, 98_765);
    expect(a1.city.cells).toEqual(a2.city.cells);
    expect(a1.spec.hintCell).toEqual(a2.spec.hintCell);
    const sigA = a1.city.cells.map((c) => `${c.kind[0]}${c.level}`).join("");
    const sigB = b.city.cells.map((c) => `${c.kind[0]}${c.level}`).join("");
    expect(sigA).not.toBe(sigB);

    const query = buildChallengeQuery(7, 54_321);
    expect(parseChallengeQuery(query)).toEqual({ stage: 7, seed: 54_321 });
  });

  it("where you build decides the result: same plan, careless lots, fewer stars", () => {
    const seeds = [101, 4_209, 88_123, 7, 555, 9_090];
    let smartStars = 0;
    let carelessStars = 0;
    let carelessFails = 0;
    for (const stage of [6, 9, 10, 11, 12]) {
      for (const seed of seeds) {
        smartStars += runPlannerBot(stage, seed).stars;
        const careless = runPlannerBot(stage, seed, "careless");
        carelessStars += careless.stars;
        if (careless.phase === "failed") carelessFails += 1;
      }
    }
    expect(smartStars).toBeGreaterThanOrEqual(80);
    expect(carelessStars).toBeLessThan(smartStars - 15);
    expect(carelessFails).toBeGreaterThanOrEqual(3);
  });

  it("idle or random careless play fails to clear the campaign", () => {
    // Purely idle play fails every stage including Stage 1.
    for (let stage = 1; stage <= CITY_STAGE_COUNT; stage += 1) {
      let idle = startStageRun(stage, 777);
      idle = { ...idle, city: { ...idle.city, speed: 4 } };
      for (let i = 0; i < 400 && idle.phase === "playing"; i += 1) {
        idle = tickStageRun(idle, 10);
      }
      expect(idle.phase, `idle stage ${stage}`).toBe("failed");
      expect(idle.failReason).toBe("time");
    }

    // Random placement fails overwhelmingly across stages 2..12.
    const rand = mulberry(20261229);
    let randomClears = 0;
    let totalTrials = 0;
    for (let stage = 2; stage <= CITY_STAGE_COUNT; stage += 1) {
      for (let trial = 0; trial < 8; trial += 1) {
        totalTrials += 1;
        const r = runRandomPlayer(stage, 1_000 + stage * 31 + trial * 17, rand);
        if (r.phase === "cleared") randomClears += 1;
      }
    }
    expect(randomClears / totalTrials).toBeLessThan(0.1);
  });
});
