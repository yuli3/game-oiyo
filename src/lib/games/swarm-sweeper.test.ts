import { describe, expect, it } from "vitest";
import {
  CHAPTER_KIND,
  DT,
  META_MAX,
  STAGE_COUNT,
  SWARM_STAGES,
  WEAPON_MAX,
  buyMeta,
  cardOptions,
  chooseCard,
  emptyMeta,
  metaCost,
  newRun,
  parseMeta,
  simulate,
  starsFor,
  step,
  typicalMeta,
  type Run,
} from "./swarm-sweeper";

const T = 120_000;

function idle(run: Run, seconds: number): void {
  for (let k = 0; k < seconds / DT && !run.over; k++) {
    if (run.cards) chooseCard(run, 0);
    step(run);
  }
}

describe("swarm-sweeper stages", () => {
  it("has 30 stages in six chapters, each chapter bringing in its own kind of foe", () => {
    expect(SWARM_STAGES).toHaveLength(STAGE_COUNT);
    for (const s of SWARM_STAGES) {
      expect(s.mix[CHAPTER_KIND[s.chapter]]).toBeGreaterThan(0);
      // and no kind shows up before its chapter
      for (const later of CHAPTER_KIND.slice(s.chapter + 1)) expect(s.mix[later] ?? 0).toBe(0);
      expect(s.bigBoss).toBe(s.stage % 5 === 4);
    }
    expect(new Set(SWARM_STAGES.map((s) => s.chapter)).size).toBe(6);
    // later stages are longer and tougher
    expect(SWARM_STAGES[29].duration).toBeGreaterThan(SWARM_STAGES[0].duration);
    expect(SWARM_STAGES[29].hpScale).toBeGreaterThan(SWARM_STAGES[0].hpScale);
  });

  it("plays the same game for the same seed", () => {
    const a = simulate(SWARM_STAGES[3], emptyMeta(), 5);
    const b = simulate(SWARM_STAGES[3], emptyMeta(), 5);
    expect(a.kills).toBe(b.kills);
    expect(a.tick).toBe(b.tick);
    expect(a.hits).toBe(b.hits);
  }, T);

  it("lets a new player clear stage 1 with no upgrades, against a screen of hundreds", () => {
    for (const seed of [1, 2, 3, 4]) {
      const r = simulate(SWARM_STAGES[0], emptyMeta(), seed, 0.4);
      expect(r.won).toBe(true);
      expect(r.peakEnemies).toBeGreaterThanOrEqual(200);
      expect(r.kills).toBeGreaterThan(400);
      expect(r.level).toBeGreaterThanOrEqual(8);
    }
  }, T);

  it("clears every stage with the upgrades a regular player has bought by then", () => {
    for (const spec of SWARM_STAGES) {
      const r = simulate(spec, typicalMeta(spec.stage), 1, 0.5);
      expect(r.won, `stage ${spec.stage + 1}`).toBe(true);
    }
  }, T);

  it("makes upgrades matter: the last stage beats a pilot with none", () => {
    for (const seed of [1, 2, 3]) expect(simulate(SWARM_STAGES[29], emptyMeta(), seed, 0.5).won).toBe(false);
  }, T);

  it("pays enough coins over a run of stages to keep up with the regular upgrades", () => {
    let coins = 0;
    let spent = 0;
    for (const spec of SWARM_STAGES.slice(0, 15)) coins += Math.floor(simulate(spec, typicalMeta(spec.stage), 2, 0.5).coins);
    const m = typicalMeta(15);
    for (const [id, lv] of Object.entries(m.levels)) for (let k = 0; k < lv; k++) spent += metaCost(id as keyof typeof m.levels, k);
    expect(coins).toBeGreaterThan(spent);
  }, T);
});

describe("swarm-sweeper rules", () => {
  it("breaks a rock into two pebbles", () => {
    const r = newRun(SWARM_STAGES[5], emptyMeta(), 1);
    r.enemies.push({ kind: "rock", x: 180, y: 200, vx: 0, vy: 0, r: 10, hp: 0.5, maxHp: 5, t: 0, phase: 0, mode: 0, flash: 0, bladeCd: 0, dead: false });
    r.shots.push({ x: 180, y: 204, vx: 0, vy: -1, dmg: 1, pierce: 0, type: 0, target: null, life: 1, dead: false });
    r.spawnAcc = -999;
    r.waveAcc = 999;
    step(r);
    expect(r.enemies.filter((e) => e.kind === "pebble")).toHaveLength(2);
  });

  it("sets off a chain when a crowd of bombers goes up", () => {
    const r = newRun(SWARM_STAGES[20], emptyMeta(), 1);
    r.spawnAcc = -999;
    r.waveAcc = 999;
    for (let k = 0; k < 8; k++) r.enemies.push({ kind: "bomber", x: 60 + k * 30, y: 150, vx: 0, vy: 0, r: 9, hp: k === 0 ? 0.1 : 6, maxHp: 6, t: 0, phase: 9, mode: 0, flash: 0, bladeCd: 0, dead: false });
    r.shots.push({ x: 60, y: 154, vx: 0, vy: -1, dmg: 1, pierce: 0, type: 0, target: null, life: 1, dead: false });
    step(r);
    expect(r.kills).toBe(8);
  });

  it("blows up every foe left on screen when the boss falls, then ends the stage", () => {
    const r = newRun(SWARM_STAGES[0], emptyMeta(), 1);
    idle(r, 10);
    expect(r.enemies.length).toBeGreaterThan(20);
    r.time = r.spec.duration;
    step(r);
    expect(r.boss).not.toBeNull();
    r.boss!.hp = 0.01;
    r.boss!.y = 100;
    r.shots.push({ x: r.boss!.x, y: r.boss!.y, vx: 0, vy: -1, dmg: 1, pierce: 0, type: 0, target: null, life: 1, dead: false });
    step(r);
    expect(r.won).toBe(true);
    expect(r.enemies).toHaveLength(0);
    idle(r, 2);
    expect(r.over).toBe(true);
    expect(starsFor(r)).toBeGreaterThan(0);
  });

  it("costs a heart on a bump, blasts the foes around the ship, and keeps coins after a loss", () => {
    const r = newRun(SWARM_STAGES[29], emptyMeta(), 1);
    r.spawnAcc = -999;
    r.waveAcc = 999;
    r.coins = 12.7;
    for (let k = 0; k < 6; k++) r.enemies.push({ kind: "blob", x: r.x + (k - 3) * 8, y: r.y - 4, vx: 0, vy: 0, r: 7, hp: 1, maxHp: 1, t: 0, phase: 0, mode: 0, flash: 0, bladeCd: 0, dead: false });
    const hearts = r.hearts;
    step(r);
    expect(r.hearts).toBe(hearts - 1);
    expect(r.enemies.filter((e) => Math.abs(e.y - r.y) < 20)).toHaveLength(0);
    r.hearts = 0;
    step(r);
    expect(r.over && !r.won).toBe(true);
    expect(Math.floor(r.coins)).toBeGreaterThanOrEqual(12);
  });

  it("offers three different cards and applies the one picked", () => {
    const r = newRun(SWARM_STAGES[0], emptyMeta(), 3);
    for (let k = 0; k < 40; k++) {
      const opts = cardOptions(r);
      expect(opts).toHaveLength(3);
      expect(new Set(opts.map((o) => `${o.id}`)).size).toBe(3);
    }
    r.pendingLevels = 2;
    r.cards = [{ id: "laser", level: 1 }, { id: "orbit", level: 1 }, { id: "power", level: 1 }];
    chooseCard(r, 0);
    expect(r.weapons.laser).toBe(1);
    expect(r.cards).not.toBeNull();
    chooseCard(r, 0);
    expect(r.cards).toBeNull();
    expect(r.pendingLevels).toBe(0);
    // a maxed-out ship still gets cards
    for (const id of Object.keys(WEAPON_MAX) as Array<keyof typeof WEAPON_MAX>) r.weapons[id] = WEAPON_MAX[id];
    r.passives = { power: 6, rapid: 5, magnet: 3, heal: 4 };
    expect(cardOptions(r).map((c) => c.id)).toEqual(["coins", "coins", "coins"]);
  });
});

describe("swarm-sweeper upgrades", () => {
  it("buys a level only with enough coins, and stops at the cap", () => {
    let m = emptyMeta();
    expect(buyMeta(m, "power")).toBe(m);
    m = { ...m, coins: 100_000 };
    for (let k = 0; k < 20; k++) m = buyMeta(m, "hull");
    expect(m.levels.hull).toBe(META_MAX.hull);
    expect(m.coins).toBe(100_000 - [0, 1, 2, 3, 4].reduce((s, l) => s + metaCost("hull", l), 0));
    expect(metaCost("power", 3)).toBeGreaterThan(metaCost("power", 2));
  });

  it("starts runs stronger with upgrades", () => {
    const m = emptyMeta();
    m.levels = { power: 3, rapid: 2, hull: 2, magnet: 1, start: 2, luck: 1 };
    const r = newRun(SWARM_STAGES[0], m);
    expect(r.hearts).toBe(7);
    expect(r.powerMul).toBeCloseTo(1.3);
    expect(r.weapons.orbit + r.weapons.wing).toBe(2);
  });

  it("reads saved upgrades safely", () => {
    expect(parseMeta(null)).toEqual(emptyMeta());
    expect(parseMeta("not json")).toEqual(emptyMeta());
    const m = parseMeta(JSON.stringify({ coins: 55.9, levels: { power: 99, rapid: -3, hull: "x" } }));
    expect(m.coins).toBe(55);
    expect(m.levels.power).toBe(META_MAX.power);
    expect(m.levels.rapid).toBe(0);
    expect(m.levels.hull).toBe(0);
  });
});
