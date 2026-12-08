import { describe, expect, it } from "vitest";
import { SPIRITS, damageMultiplier, generateTallGrassZones, mulberry32, rollSpirit, type Spirit } from "./spirit-vale";
import { bestAgainst, captureChance, createBattle, resolveTurn, skillsFor, type BattleAction, type BattleState } from "./spirit-vale-battle";
import { grownSpirit, stageOf, xpForWin } from "./spirit-vale-evolution";
import { dailyValleySeed } from "./spirit-vale-save";

/* Battle-sim bots (indie bar 8): a player who reads the 오행 matchups fills the
 * collection and wins most fights; one who presses buttons at random loses
 * some. Encounters are drawn the way the valley draws them: a thicket of the
 * seeded valley, then rollSpirit for that thicket. */

interface Strategy {
  pick(wild: Spirit, party: string[], rng: () => number): Spirit | null;
  act(state: BattleState, alreadyCaught: boolean, rng: () => number): BattleAction;
}

const smart: Strategy = {
  pick: (wild, party) => bestAgainst(wild, party),
  act(state, alreadyCaught) {
    const me = state.player;
    if (!me) return { type: "capture" };
    const chance = captureChance(state.wild, state.captureBonus);
    const hurt = me.hp / me.maxHp;
    if (!alreadyCaught && (chance >= 0.55 || hurt < 0.3)) return { type: "capture" };
    if (alreadyCaught && hurt < 0.2) return { type: "flee" };
    const skills = skillsFor(me.spirit, me.stage);
    const drain = skills.find((s) => s.effect === "drain");
    if (drain && hurt < 0.45) return { type: "skill", skillId: drain.id };
    // The best expected damage: power × matchup (typed moves only) × accuracy.
    const best = skills
      .filter((s) => s.power > 0)
      .map((s) => ({ s, ev: s.power * s.accuracy * (s.typed ? damageMultiplier(me.spirit.element, state.wild.spirit.element) : 1) }))
      .sort((a, b) => b.ev - a.ev)[0];
    return { type: "skill", skillId: best.s.id };
  },
};

const random: Strategy = {
  pick: (_wild, party, rng) => {
    if (party.length === 0) return null;
    return SPIRITS.find((s) => s.id === party[Math.floor(rng() * party.length)]) ?? null;
  },
  act(state, _alreadyCaught, rng) {
    const me = state.player;
    if (!me) return { type: "capture" };
    const options: BattleAction[] = [
      ...skillsFor(me.spirit, me.stage).map((s) => ({ type: "skill", skillId: s.id }) as BattleAction),
      { type: "capture" },
    ];
    return options[Math.floor(rng() * options.length)];
  },
};

interface Tally {
  encounters: number;
  won: number;
  lost: number;
  caught: number;
  fled: number;
  exhausted: number;
  /** Encounters it took to meet and catch all twelve, or null. */
  completedAt: number | null;
  party: string[];
}

function play(seed: number, strategy: Strategy, maxEncounters: number, stopWhenComplete = true): Tally {
  const zones = generateTallGrassZones(seed);
  const rng = mulberry32(seed ^ 0xbeef);
  const party: string[] = [];
  const xp: Record<string, number> = {};
  const tally: Tally = { encounters: 0, won: 0, lost: 0, caught: 0, fled: 0, exhausted: 0, completedAt: null, party };
  for (let n = 0; n < maxEncounters; n += 1) {
    const zone = zones[Math.floor(rng() * zones.length)];
    const wild = rollSpirit(zone, rng);
    const champion = strategy.pick(wild, party, rng);
    const stage = champion ? stageOf(xp[champion.id] ?? 0) : 1;
    let state = createBattle(wild, champion ? grownSpirit(champion, stage) : null, 1, stage);
    const alreadyCaught = party.includes(wild.id);
    while (state.phase === "active") state = resolveTurn(state, strategy.act(state, alreadyCaught, rng), rng);
    tally.encounters += 1;
    if (state.phase === "won") {
      tally.won += 1;
      if (champion) xp[champion.id] = (xp[champion.id] ?? 0) + xpForWin(wild);
    } else if (state.phase === "caught") {
      tally.caught += 1;
      if (!party.includes(wild.id)) party.push(wild.id);
    } else if (state.phase === "lost") tally.lost += 1;
    else if (state.phase === "fled") tally.fled += 1;
    else tally.exhausted += 1;
    if (tally.completedAt === null && party.length === SPIRITS.length) {
      tally.completedAt = tally.encounters;
      if (stopWhenComplete) break;
    }
  }
  return tally;
}

const SEEDS = [7, 101, 2026, 31337, dailyValleySeed("2026-12-07"), dailyValleySeed("2027-01-01")];

describe("spirit vale battle bots", () => {
  it("a matchup-reading player catches all twelve spirits in every sampled valley", () => {
    for (const seed of SEEDS) {
      const t = play(seed, smart, 400);
      expect(t.completedAt, `seed ${seed}`).not.toBeNull();
      expect(t.completedAt!, `seed ${seed}`).toBeLessThanOrEqual(250);
    }
  });

  it("a matchup-reading player wins far more fights than it loses", () => {
    for (const seed of SEEDS) {
      const t = play(seed, smart, 200, false);
      const decided = t.won + t.caught + t.lost;
      expect((t.won + t.caught) / decided, `seed ${seed}`).toBeGreaterThanOrEqual(0.85);
    }
  });

  it("random play loses sometimes, and more often than the matchup reader", () => {
    let randomLost = 0;
    let smartLost = 0;
    let randomDecided = 0;
    let smartDecided = 0;
    for (const seed of SEEDS) {
      const r = play(seed, random, 200, false);
      const s = play(seed, smart, 200, false);
      randomLost += r.lost;
      smartLost += s.lost;
      randomDecided += r.won + r.caught + r.lost;
      smartDecided += s.won + s.caught + s.lost;
    }
    expect(randomLost).toBeGreaterThan(0);
    expect(randomLost / randomDecided).toBeGreaterThan(smartLost / smartDecided);
    expect(randomLost / randomDecided).toBeGreaterThanOrEqual(0.08);
  });
});
