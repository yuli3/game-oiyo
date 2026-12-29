import { describe, expect, it } from "vitest";
import { getCell, isBuilding } from "./isometric-city";
import { CITY_FUSS_COPY, FUSS_FUNDS, FUSS_KINDS, FUSS_SCORE, FUSS_WISH, comboTip, countKind, planFuss } from "./isometric-city-fuss";
import { loadStageRun, storeStageRun } from "./isometric-city-save";
import {
  CITY_STAGE_COUNT,
  allStageObjectivesMet,
  applyStagePlace,
  applyStageUpgrade,
  chooseCityBotAction,
  scoreStageClear,
  startStageRun,
  tickStageRun,
  type CityStageRun,
} from "./isometric-city-stages";

/** 봇 검사와 같은 걸음: 4배속, 세 번 두고 3초 흐르기. */
function play(stage: number, seed: number, stop: (run: CityStageRun) => boolean): CityStageRun {
  let run = startStageRun(stage, seed);
  run = { ...run, city: { ...run.city, speed: 4 } };
  for (let i = 0; i < 600 && run.phase === "playing" && !stop(run); i += 1) {
    for (let step = 0; step < 3 && run.phase === "playing"; step += 1) {
      const action = chooseCityBotAction(run);
      if (action.type === "wait") break;
      if (action.type === "place") run = applyStagePlace(run, action.tool, action.x, action.z).run;
      else run = applyStageUpgrade(run, action.x, action.z).run;
    }
    if (run.phase === "playing") run = tickStageRun(run, 3);
  }
  return run;
}

describe("도시에 찾아오는 손님", () => {
  it("여섯 손님이 모두 나오고 같은 지도에는 같은 손님이 온다", () => {
    const seen = new Set<string>();
    for (let stage = 1; stage <= CITY_STAGE_COUNT; stage += 1) {
      for (const seed of [1, 77, 4021]) {
        const { fuss, city } = startStageRun(stage, seed);
        expect(planFuss(stage, seed, city)).toEqual(fuss);
        expect(getCell(city, fuss.at.x, fuss.at.z)?.kind).toBe("road");
        seen.add(fuss.kind);
      }
    }
    expect([...seen].sort()).toEqual([...FUSS_KINDS].sort());
  });

  it("두 채를 짓고 네 시간이 지나야 오고, 부탁을 들어주면 돈과 점수를 한 번만 준다", () => {
    const active = play(1, 5, (run) => run.fuss.state === "active");
    expect(active.fuss.state).toBe("active");
    expect(active.elapsedMinutes).toBeGreaterThanOrEqual(240);
    const wish = FUSS_WISH[active.fuss.kind];
    // 부탁받은 건물이 이미 다 지어진 것처럼 기준만 낮춰 다음 한 번의 흐름을 본다.
    const ready = { ...active, fuss: { ...active.fuss, base: countKind(active.city, wish.build) - wish.count } };
    const paused = { ...ready, city: { ...ready.city, funds: 5_000 } };
    const done = tickStageRun(paused, 0.01);
    expect(done.fuss.state).toBe("done");
    expect(done.city.funds - 5_000).toBeGreaterThanOrEqual(FUSS_FUNDS - 5);
    const again = tickStageRun(done, 0.01);
    expect(Math.abs(again.city.funds - done.city.funds)).toBeLessThan(50);
  });

  it("손님을 모른 척해도 단계는 깨지고, 들어줬을 때만 점수가 더 붙는다", () => {
    const kinds = new Set<string>();
    for (let stage = 1; stage <= CITY_STAGE_COUNT; stage += 1) {
      const run = play(stage, 5, () => false);
      expect(run.phase, `${stage}단계`).toBe("cleared");
      expect(allStageObjectivesMet(run.city, run.spec)).toBe(true);
      const bonus = run.fuss.state === "done" ? FUSS_SCORE : 0;
      expect(run.score).toBe(scoreStageClear(run).score + bonus);
      kinds.add(run.fuss.state);
    }
    expect([...kinds].some((state) => state !== "done")).toBe(true);
  });
});

describe("좋은 이웃 콤보", () => {
  it("둘째 집부터 돈을 모아 주고 여덟에서 멈춘다", () => {
    expect([0, 1, 2, 8, 30].map(comboTip)).toEqual([0, 0, 40, 160, 160]);
  });

  it("엉뚱한 자리에 지으면 끊기고, 도로를 놓을 때는 이어진다", () => {
    const run = { ...startStageRun(1, 5), combo: 3 };
    const nearHome = (x: number, z: number) =>
      [-1, 0, 1].some((dx) => [-1, 0, 1].some((dz) => getCell(run.city, x + dx, z + dz)?.kind === "residential"));
    let checkedRoad = false;
    let checkedBreak = false;
    for (const cell of run.city.cells) {
      if (cell.kind !== "grass") continue;
      if (!checkedRoad) {
        const road = applyStagePlace(run, "road", cell.x, cell.z);
        if (road.result.ok) {
          expect(road.run.combo).toBe(3);
          checkedRoad = true;
        }
      }
      if (!checkedBreak && !nearHome(cell.x, cell.z)) {
        const shop = applyStagePlace(run, "commercial", cell.x, cell.z);
        if (shop.result.ok) {
          expect(shop.run.combo).toBe(0);
          checkedBreak = true;
        }
      }
    }
    expect(checkedRoad && checkedBreak).toBe(true);
  });
});

describe("이어 하기와 여섯 언어", () => {
  it("손님과 콤보가 저장 뒤에도 그대로이고, 옛 저장은 손님을 기다리는 상태로 연다", () => {
    const run = { ...play(1, 5, (r) => r.fuss.state === "active"), combo: 4 };
    let raw = "";
    storeStageRun(run, { setItem: (_key, value) => { raw = value; } });
    const loaded = loadStageRun({ getItem: () => raw });
    expect(loaded?.fuss).toEqual(run.fuss);
    expect(loaded?.combo).toBe(4);
    const old = JSON.parse(raw) as Record<string, unknown>;
    delete old.fuss;
    delete old.fussBase;
    delete old.combo;
    const opened = loadStageRun({ getItem: () => JSON.stringify(old) });
    expect(opened?.fuss.state).toBe("waiting");
    expect(opened?.combo).toBe(0);
  });

  it("알림에 적힌 건물 수가 실제 부탁과 같고 말풍선이 언어마다 채워져 있다", () => {
    for (const [locale, copy] of Object.entries(CITY_FUSS_COPY)) {
      for (const kind of FUSS_KINDS) {
        // 프랑스어와 스페인어는 하나를 관사로 쓴다.
        if (FUSS_WISH[kind].count > 1) expect(copy.arrive[kind], `${locale} ${kind}`).toContain(String(FUSS_WISH[kind].count));
        expect(copy.done[kind].length).toBeGreaterThan(5);
      }
      for (const lines of Object.values(copy.chatter)) expect(lines.length).toBeGreaterThanOrEqual(2);
    }
    expect(isBuilding("park")).toBe(true);
  });
});
