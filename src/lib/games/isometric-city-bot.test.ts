import { describe, expect, it } from "vitest";
import { GRID_SIZE, citySummary, connectedRoadCount, getCell, hasAdjacentRoad, isBuilding, type BuildableKind } from "./isometric-city";
import {
  CITY_STAGE_COUNT,
  THREE_STAR_THRESHOLDS,
  applyStagePlace,
  applyStageUpgrade,
  buildChallengeQuery,
  chooseCityBotAction,
  findOnboardingParkCell,
  getThreeStarStatus,
  isCellFrontClear,
  parseChallengeQuery,
  scoreStageClear,
  stageDayLimitMinutes,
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

  it("gives Stage 5-12 distinct deterministic terrains (river, hills, broken roads) and the bot repairs broken networks", () => {
    for (let stage = 1; stage <= 4; stage += 1) {
      const run = startStageRun(stage, 101);
      expect(run.spec.terrain, `stage ${stage}`).toBe("open");
      expect(run.city.cells.some((c) => c.kind === "water" || c.kind === "hill")).toBe(false);
      expect(connectedRoadCount(run.city)).toBe(citySummary(run.city).roadCells);
    }

    const terrains = new Set<string>();
    for (let stage = 5; stage <= CITY_STAGE_COUNT; stage += 1) {
      const a1 = startStageRun(stage, 4_209);
      const a2 = startStageRun(stage, 4_209);
      const b = startStageRun(stage, 88_123);
      expect(a1.city.cells, `deterministic stage ${stage}`).toEqual(a2.city.cells);
      expect(a1.spec.terrain).not.toBe("open");
      terrains.add(a1.spec.terrain);

      const sigA = a1.city.cells.map((c) => c.kind[0]).join("");
      const sigB = b.city.cells.map((c) => c.kind[0]).join("");
      expect(sigA, `varied seeds stage ${stage}`).not.toBe(sigB);
    }
    expect(terrains.size).toBe(8);

    // River stages have water cells; hill stages have hill cells; broken-road stages start disconnected and get repaired.
    for (const stage of [6, 8, 10, 12]) {
      const run = startStageRun(stage, 4_209);
      expect(run.city.cells.filter((c) => c.kind === "water").length, `river stage ${stage}`).toBeGreaterThanOrEqual(10);
    }
    for (const stage of [7, 9, 11, 12]) {
      const run = startStageRun(stage, 4_209);
      expect(run.city.cells.filter((c) => c.kind === "hill").length, `hill stage ${stage}`).toBeGreaterThanOrEqual(6);
    }
    for (const stage of [5, 8, 11, 12]) {
      const start = startStageRun(stage, 4_209);
      expect(connectedRoadCount(start.city), `disconnected start stage ${stage}`).toBeLessThan(citySummary(start.city).roadCells);
      const cleared = runPlannerBot(stage, 4_209);
      expect(cleared.phase, `repaired clear stage ${stage}`).toBe("cleared");
      expect(connectedRoadCount(cleared.city), `reconnected stage ${stage}`).toBe(citySummary(cleared.city).roadCells);
    }
  });

  it("picks an unobstructed first-guide tile and an adjacent unobstructed park tile for step 2", () => {
    const seeds = [1, 7, 42, 101, 555, 1_234, 4_209, 9_090, 24_680, 31_337, 70_001, 88_123];
    for (const seed of seeds) {
      const run = startStageRun(1, seed);
      const hint = run.spec.hintCell;
      expect(getCell(run.city, hint.x, hint.z)?.kind, `seed ${seed}`).toBe("grass");
      expect(hasAdjacentRoad(run.city, hint.x, hint.z), `seed ${seed}`).toBe(true);
      expect(isCellFrontClear(run.city, hint.x, hint.z, false), `hint front clear seed ${seed}`).toBe(true);
      for (const [dx, dz] of [[1, 0], [0, 1], [1, 1]] as const) {
        const front = getCell(run.city, hint.x + dx, hint.z + dz);
        expect(front ? isBuilding(front.kind) : false, `no building in front seed ${seed}`).toBe(false);
      }

      // Build first home at hintCell -> step 2 park hint should sit beside a home and be clear in front.
      const step2 = applyStagePlace(run, "residential", hint.x, hint.z).run;
      const parkHint = findOnboardingParkCell(step2.city, hint);
      expect(parkHint, `park hint seed ${seed}`).not.toBeNull();
      expect(getCell(step2.city, parkHint!.x, parkHint!.z)?.kind).toBe("grass");
      expect(hasAdjacentRoad(step2.city, parkHint!.x, parkHint!.z)).toBe(true);
      let touchesHome = false;
      for (let dz = -1; dz <= 1; dz += 1) {
        for (let dx = -1; dx <= 1; dx += 1) {
          if ((dx !== 0 || dz !== 0) && getCell(step2.city, parkHint!.x + dx, parkHint!.z + dz)?.kind === "residential") {
            touchesHome = true;
          }
        }
      }
      expect(touchesHome, `park hint beside home seed ${seed}`).toBe(true);
      expect(isCellFrontClear(step2.city, parkHint!.x, parkHint!.z, false), `park hint front clear seed ${seed}`).toBe(true);
    }
  });

  it("reports exact 3-star numeric gaps matching scoreStageClear thresholds", () => {
    const base = startStageRun(1, 101);
    const initial = getThreeStarStatus(base);
    expect(THREE_STAR_THRESHOLDS).toEqual({ happiness: 75, timeLeftPercent: 35, powerPercent: 99 });
    expect(initial.happinessGap).toBe(Math.max(0, 75 - citySummary(base.city).happiness));
    expect(initial.allMet).toBe(scoreStageClear(base).stars === 3);

    // Push elapsed past 70% (30% left < 35%) -> timeLeftMet must be false with positive gap.
    const late = { ...base, elapsedMinutes: stageDayLimitMinutes(base.spec) * 0.7 };
    const lateStatus = getThreeStarStatus(late);
    expect(lateStatus.timeLeftMet).toBe(false);
    expect(lateStatus.timeLeftGap).toBeGreaterThanOrEqual(5);
    expect(lateStatus.allMet).toBe(false);
    expect(scoreStageClear(late).stars).toBeLessThan(3);

    // Cleared bot runs always satisfy allMet === (stars === 3).
    for (const stage of [1, 5, 8, 12]) {
      const done = runPlannerBot(stage, 101);
      expect(getThreeStarStatus(done).allMet, `stage ${stage}`).toBe(done.stars === 3);
    }
  });
});
