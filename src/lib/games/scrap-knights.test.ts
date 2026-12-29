import { describe, expect, it } from 'vitest';
import * as S from './scrap-knights';

/** The greedy test pilot: each step it takes the best move-and-shot among the mechs that still have an action. */
function playBattle(run: S.RunState, rng?: () => number): S.Battle {
  let b = S.startBattle(run);
  for (let turn = 0; turn < 40 && !S.outcome(b); turn += 1) {
    for (;;) {
      const ready = b.mechs.filter((m) => m.side === 'player' && S.alive(m) && !m.acted);
      if (!ready.length || S.outcome(b)) break;
      if (rng) {
        // random pilot: random reachable cell, random arm, random target in range (or hold)
        const m = ready[Math.floor(rng() * ready.length)];
        const cells = [...S.reachable(b, m).keys()];
        const k = cells[Math.floor(rng() * cells.length)];
        b = S.moveMech(b, m.id, k % S.BOARD_W, Math.floor(k / S.BOARD_W)).battle;
        const me = b.mechs.find((q) => q.id === m.id)!;
        const arm = rng() < 0.5 ? 'armL' : 'armR';
        const ts = S.targetsFrom(b, me, arm);
        if (ts.length) b = S.attack(b, me.id, arm, ts[Math.floor(rng() * ts.length)].id, S.PART_KEYS[Math.floor(rng() * 5)]).battle;
        else b = S.waitMech(b, me.id);
        continue;
      }
      const plans = ready.map((m) => S.bestPlan(b, m, { smart: true, caution: 1 }));
      plans.sort((a, c) => c.score - a.score);
      b = S.applyPlan(b, plans[0]).battle;
    }
    if (S.outcome(b)) break;
    b = S.endTurn(b).battle;
  }
  return b;
}

function playRun(seed: number, rng?: () => number) {
  let run = S.createRun(seed);
  const cleared: number[] = [];
  while (run.status === 'hangar') {
    if (run.supply.length) run = S.takeSupply(run, run.supply.slice().sort((a, c) => S.upgradeGain(run, c) - S.upgradeGain(run, a))[0]);
    if (!rng) run = S.autoFit(run);
    const b = playBattle(run, rng);
    if (S.outcome(b) === 'win') cleared.push(run.stage);
    run = S.finishBattle(run, b);
  }
  return { run, cleared };
}

function lcg(seed: number) {
  let s = seed >>> 0;
  return () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296);
}

describe('scrap-knights parts', () => {
  it('has 52 parts with unique ids, junk for every slot and four salvage tiers', () => {
    expect(S.PARTS).toHaveLength(52);
    expect(new Set(S.PARTS.map((p) => p.id)).size).toBe(52);
    for (const slot of ['head', 'core', 'arm', 'legs'] as const) {
      expect(S.part(S.JUNK[slot]).tier).toBe(0);
      for (const t of [1, 2, 3, 4]) expect(S.PARTS.some((p) => p.slot === slot && p.tier === t)).toBe(true);
    }
    for (const p of S.PARTS.filter((q) => q.slot === 'arm')) expect(p.weapon).toBeDefined();
  });
});

describe('scrap-knights yards', () => {
  it('the same seed and stage give the same yard; new runs give new yards', () => {
    const run = S.createRun(42);
    expect(S.battleText(S.startBattle(run))).toBe(S.battleText(S.startBattle(S.createRun(42))));
    const layouts = new Set<string>();
    for (let seed = 1; seed <= 30; seed += 1) layouts.add(S.battleText(S.startBattle(S.createRun(seed * 977))));
    expect(layouts.size).toBe(30);
  });

  it('enemies grow in number and part grade toward stage 12, with wardens on 6 and 12', () => {
    const avgTier = (stage: number) => {
      let sum = 0, n = 0;
      for (let seed = 1; seed <= 20; seed += 1) {
        const b = S.createBattle(seed, stage, S.START_SQUAD);
        for (const m of b.mechs.filter((q) => q.side === 'enemy')) for (const k of S.PART_KEYS) { sum += S.part(m.parts[k].id).tier; n += 1; }
      }
      return sum / n;
    };
    const tiers = [1, 4, 8, 12].map(avgTier);
    for (let i = 1; i < tiers.length; i += 1) expect(tiers[i]).toBeGreaterThan(tiers[i - 1]);
    expect(S.ENEMY_COUNT[S.STAGE_COUNT - 2]).toBeGreaterThan(S.ENEMY_COUNT[0]);
    expect(S.createBattle(5, 6, S.START_SQUAD).mechs.some((m) => m.boss)).toBe(true);
    expect(S.createBattle(5, 5, S.START_SQUAD).mechs.some((m) => m.boss)).toBe(false);
  });
});

describe('scrap-knights part damage', () => {
  const base = () => S.createBattle(7, 1, S.START_SQUAD);
  it('a broken arm loses its weapon, broken legs crawl, a broken head loses reach and aim', () => {
    const b = base();
    const m = b.mechs[0];
    m.parts.armL.hp = 0;
    expect(S.weaponOf(m, 'armL')).toBeNull();
    m.parts.legs.hp = 0;
    expect(S.movePoints(m)).toBe(1);
    const before = S.weaponOf(m, 'armR')!;
    m.parts.head.hp = 0;
    expect(S.canAim(m)).toBe(false);
    expect(S.weaponOf(m, 'armR')!.max).toBe(Math.max(before.min, before.max - 1));
  });

  it('a hit on a broken part lands on the core, and a wreck turns to scrap and drops parts', () => {
    const b = base();
    const shooter = b.mechs[0];
    const target = b.mechs.find((m) => m.side === 'enemy')!;
    // put them two cells apart in the open with a rivet gun
    for (let i = 0; i < b.tiles.length; i += 1) b.tiles[i] = 'floor';
    shooter.x = 3; shooter.y = 5; target.x = 3; target.y = 3;
    target.parts.armL.hp = 0;
    const coreBefore = target.parts.core.hp;
    const r = S.attack(b, shooter.id, 'armL', target.id, 'armL');
    const hit = r.events.find((e) => e.type === 'hit');
    expect(hit && hit.type === 'hit' && hit.part).toBe('core');
    expect(r.battle.mechs.find((m) => m.id === target.id)!.parts.core.hp).toBeLessThan(coreBefore);
    const b2 = S.attack({ ...r.battle, mechs: r.battle.mechs.map((m) => (m.id === target.id ? { ...m, parts: { ...m.parts, core: { ...m.parts.core, hp: 1 } } } : m.id === shooter.id ? { ...m, acted: false, moved: false } : m)) }, shooter.id, 'armL', target.id, 'core').battle;
    expect(S.alive(b2.mechs.find((m) => m.id === target.id)!)).toBe(false);
    expect(b2.tiles[S.idx(3, 3)]).toBe('rubble');
    expect(b2.salvage.length).toBeGreaterThan(0);
  });

  it('the hammer shoves, and slamming into a wall hurts the core', () => {
    const b = base();
    const m = b.mechs[0];
    const t = b.mechs.find((q) => q.side === 'enemy')!;
    for (let i = 0; i < b.tiles.length; i += 1) b.tiles[i] = 'floor';
    m.x = 3; m.y = 5; t.x = 3; t.y = 4;
    const free = S.attack(b, m.id, 'armR', t.id).battle; // START_SQUAD[0] armR is a hammer
    const moved = free.mechs.find((q) => q.id === t.id)!;
    expect(S.alive(moved) ? moved.y : 3).toBe(3);
    b.tiles[S.idx(3, 3)] = 'wall';
    const r = S.attack(b, m.id, 'armR', t.id);
    expect(r.events.some((e) => e.type === 'push' && e.crash)).toBe(true);
  });

  it('idle enemies wait until they spot us', () => {
    const b = S.createBattle(11, 1, S.START_SQUAD);
    // keep our squad far back: nobody within 5 cells
    const far = { ...b, tiles: b.tiles.map(() => 'floor' as const), mechs: b.mechs.map((m) => (m.side === 'player' ? { ...m, y: 8 } : { ...m, y: 0 })) };
    const before = far.mechs.filter((m) => m.side === 'enemy').map((m) => `${m.x},${m.y}`);
    const after = S.endTurn(far).battle;
    expect(after.mechs.filter((m) => m.side === 'enemy').map((m) => `${m.x},${m.y}`)).toEqual(before);
    expect(after.mechs.every((m) => m.side === 'player' || !m.alert)).toBe(true);
    // walk one of ours up close: the alarm goes up, but they only turn to face us this turn
    const close = { ...far, mechs: far.mechs.map((m, i) => (i === 0 ? { ...m, x: far.mechs.find((e) => e.side === 'enemy')!.x, y: 3 } : m)) };
    const spotted = S.endTurn(close).battle;
    expect(spotted.mechs.some((m) => m.side === 'enemy' && m.alert)).toBe(true);
    expect(spotted.mechs.filter((m) => m.side === 'player').every((m) => S.PART_KEYS.every((k) => m.parts[k].hp === S.maxHp(m, k)))).toBe(true);
  });
});

describe('scrap-knights hangar', () => {
  it('equip swaps a part in and puts the old one back; junk is thrown away', () => {
    const run = { ...S.createRun(3), hangar: ['R-20', 'C-20'] };
    const next = S.equip(run, 0, 'armL', 'R-20');
    expect(next.squad[0].armL).toBe('R-20');
    expect(next.hangar).toContain('R-10');
    expect(S.equip(run, 0, 'armL', 'C-20')).toBe(run);
    const junked = { ...run, squad: run.squad.map((l, i) => (i === 1 ? { ...l, core: 'C-01' } : l)) };
    expect(S.equip(junked, 1, 'core', 'C-20').hangar).not.toContain('C-01');
  });

  it('a mech that went down loses its broken limbs to junk; the rest are mended; a crate offers three parts', () => {
    const run = S.createRun(9);
    const b = S.startBattle(run);
    const won = { ...b, mechs: b.mechs.map((m) => (m.side === 'enemy' ? { ...m, parts: { ...m.parts, core: { ...m.parts.core, hp: 0 } } } : m)) };
    won.mechs[0].parts.core.hp = 0;
    won.mechs[0].parts.armL.hp = 0;
    won.mechs[1].parts.armR.hp = 0;
    const next = S.finishBattle(run, won);
    expect(next.stage).toBe(2);
    expect(next.squad[0].armL).toBe(S.JUNK.arm);
    expect(next.squad[0].core).toBe(run.squad[0].core);
    expect(next.squad[1].armR).toBe(run.squad[1].armR);
    expect(next.supply).toHaveLength(3);
    expect(S.takeSupply(next, next.supply[0]).hangar).toContain(next.supply[0]);
  });
});

describe('scrap-knights test pilots', () => {
  it('the greedy pilot clears every one of the 12 yards and finishes whole runs', () => {
    const clears = new Array(S.STAGE_COUNT + 1).fill(0);
    let wins = 0;
    for (let seed = 1; seed <= 30; seed += 1) {
      const { run, cleared } = playRun(seed * 104729);
      for (const s of cleared) clears[s] += 1;
      if (run.status === 'won') wins += 1;
    }
    process.stderr.write(`scrap-knights greedy pilot: clears per yard ${clears.slice(1).join(',')} · full runs ${wins}/30\n`);
    for (let s = 1; s <= S.STAGE_COUNT; s += 1) expect(clears[s]).toBeGreaterThan(0);
    expect(wins).toBeGreaterThanOrEqual(3);
    // it gets harder: yard 1 is almost always cleared, the last yards far less often
    expect(clears[1]).toBeGreaterThanOrEqual(28);
    expect(clears[S.STAGE_COUNT]).toBeLessThan(clears[1]);
  });

  it('random tapping never finishes a run and mostly falls early', () => {
    const reached: number[] = [];
    for (let seed = 1; seed <= 20; seed += 1) {
      const { run } = playRun(seed * 7907, lcg(seed));
      expect(run.status).toBe('lost');
      reached.push(S.runScore(run));
    }
    reached.sort((a, b) => a - b);
    process.stderr.write(`scrap-knights random pilot: yards reached ${reached.join(',')}\n`);
    expect(reached[10]).toBeLessThanOrEqual(3);
  });
});
