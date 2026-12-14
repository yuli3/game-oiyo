import {recordShipArrival, getBestForConditions} from './one-room-spaceship-client';
import {describe, expect, it, vi} from 'vitest';
import {SYSTEMS, assignShip, assignCrew, createShip, crewChoice, startShip, stepShip, shipIncident} from './one-room-spaceship';
describe('one room spaceship', () => {
  it('persists an arrival through the validated records contract and isolates modes', () => {
    const store = new Map<string, string>();
    vi.stubGlobal('localStorage', {getItem: (key: string) => store.get(key) ?? null,
      setItem: (key: string, value: string) => store.set(key, value)});
    try {
      const conditions = {seed: 'voyage-v2', difficulty: 'computer', assist: 'hint' as const};
      expect(recordShipArrival(createShip(), conditions)).toBeNull();
      recordShipArrival({...createShip(), status: 'arrived', distance: 82.5}, conditions);
      expect(getBestForConditions('one-room-spaceship', conditions)?.value).toBe(82.5);
      recordShipArrival({...createShip(), status: 'arrived', distance: 70}, conditions);
      expect(getBestForConditions('one-room-spaceship', conditions)?.value).toBe(82.5);
      expect(getBestForConditions('one-room-spaceship', {...conditions, difficulty: 'human'})).toBeNull();
    } finally {vi.unstubAllGlobals();}
  });
  it('requires the captain, not the crew, at the incident deadline', () => {
    const s = {...startShip(createShip('human')), elapsed: 19, heat: 25,
      primary: 'thrust' as const, secondary: 'cooling' as const};
    expect(stepShip(s).status).toBe('lost');
    const handedOver = assignShip(assignCrew(s, 'oxygen'), 'cooling');
    expect(stepShip(handedOver).status).toBe('flying');
  });
  it('does not resolve an incident by briefly visiting the station before the deadline', () => {
    let s = {...startShip(createShip('human')), elapsed: 18};
    s = stepShip(assignShip(s, 'cooling'));
    expect(s.status).toBe('flying');
    expect(stepShip(assignShip(s, 'thrust')).status).toBe('lost');
  });
  it('cannot refresh the computer decision by spamming the same station', () => {
    const s = {...startShip(createShip()), elapsed: 5, oxygen: 1, secondary: 'power' as const};
    expect(assignShip(s, s.primary)).toBe(s);
  });
  it('admits a human crew solution using actual station handovers', () => {
    let s = startShip(createShip('human'));
    while (s.status === 'flying') {
      const primary = shipIncident(s.elapsed) ?? (s.heat > 70 ? 'cooling' : s.oxygen < 30 ? 'oxygen' : s.power < 25 ? 'power' : 'thrust');
      if (s.secondary === primary) s = assignCrew(s, SYSTEMS.find(k => k !== s.primary && k !== primary)!);
      s = assignShip(s, primary);
      if (s.elapsed % 10 === 0) s = assignCrew(s, crewChoice(s));
      s = stepShip(s);
    }
    expect(s.status).toBe('arrived'); expect(s.elapsed).toBe(90);
  });
  it('keeps human crew assignments at ten-second boundaries and prevents duplicate stations', () => {
    const s = startShip(createShip('human'));
    const assigned = assignCrew(s, 'power');
    expect(stepShip(assigned).secondary).toBe('power');
    expect(assignCrew(s, 'thrust')).toBe(s);
    expect(assignShip(s, 'oxygen')).toBe(s);
  });
  it('does not permit reassignment after the voyage ends', () => {
    const s = {...createShip('human'), status: 'arrived' as const};
    expect(assignCrew(s, 'power')).toBe(s); expect(assignShip(s, 'cooling')).toBe(s);
  });
  it('never advances before launch or after an ending', () => {
    const ready = createShip(); expect(stepShip(ready)).toBe(ready);
    const ended = {...ready, status: 'lost' as const}; expect(stepShip(ended)).toBe(ended);
  });
  it('crew covers a different system and prioritizes a critical oxygen reserve', () => {
    const ship = {...createShip(), oxygen: 2};
    expect(crewChoice(ship)).toBe('oxygen');
    expect(assignShip(ship, 'oxygen').secondary).not.toBe('oxygen');
  });
  it('has a reproducible full ninety-second survival policy', () => {
    const run = () => {let s = startShip(createShip());
      while (s.status === 'flying') {
        s = assignShip(s, shipIncident(s.elapsed) ?? (s.heat > 70 ? 'cooling' : s.oxygen < 30 ? 'oxygen' : s.power < 25 ? 'power' : 'thrust'));
        s = stepShip(s);
      } return s;
    };
    expect(run()).toEqual(run()); expect(run().elapsed).toBe(90);
    expect(run().status).toBe('arrived'); expect(run().distance).toBeGreaterThanOrEqual(65);
  });
  it('does not let the computer win without captain intervention', () => {
    let s = startShip(createShip()); while(s.status === 'flying') s = stepShip(s);
    expect(s.status).toBe('lost'); expect(s.elapsed).toBeLessThan(90);
  });
  it('fails immediately when a resource reaches a lethal threshold', () => {
    const ship = {...startShip(createShip()), elapsed: 1, oxygen: .1, secondary: 'power' as const};
    expect(stepShip(ship).status).toBe('lost');
  });
});

// ─── v2 stage game (2026-12-14) ───────────────────────────────────────────────────────────────────────────────────
import { readFileSync } from 'node:fs';
import {
  OLIVE_CABIN, SHIP_RECIPES, SHIP_STAGE_COUNT, advanceShip, applyShipAction, canCrewTake, canTakeStation, crewTakeStation,
  launchShip, replayShip, shipAlarms, shipCrewAsleep, shipCrewChoice, shipDailyStage, shipScore, shipSolve, shipStage,
  shipHiddenSystems, shipStars, startShipRun, stepShipBeat, takeStation, type ShipRun, type ShipStage,
} from './one-room-spaceship';

const flat = (over: Partial<ShipStage> = {}): ShipStage => ({
  key: 't', chapter: 0, beats: 30, target: 999, drain: 1, incidents: [], storms: [], breaks: [], crewEvery: 3, ...over,
});

describe('one-room spaceship stages', () => {
  it("Duo's split view hides the other player's gauges only while it matters, as the prototype's role view did", () => {
    expect(shipHiddenSystems('partner', true, 'captain', 'flying')).toEqual(['cooling', 'power']);
    expect(shipHiddenSystems('partner', true, 'crew', 'flying')).toEqual(['oxygen', 'thrust']);
    expect(shipHiddenSystems('partner', true, 'crew', 'ready')).toEqual(['oxygen', 'thrust']);
    for (const phase of ['won', 'lost'] as const) expect(shipHiddenSystems('partner', true, 'captain', phase)).toEqual([]);
    expect(shipHiddenSystems('partner', false, 'captain', 'flying')).toEqual([]);
    expect(shipHiddenSystems('computer', true, 'captain', 'flying')).toEqual([]);
  });

  it('builds 12 stages in three chapters of four, the same every time', () => {
    expect(SHIP_RECIPES).toHaveLength(SHIP_STAGE_COUNT);
    for (let i = 1; i <= SHIP_STAGE_COUNT; i += 1) {
      const s = shipStage(i);
      expect(s.key).toBe(`s${i}`);
      expect(s.chapter).toBe(Math.floor((i - 1) / 4));
      expect(s.target).toBeGreaterThan(20);
      expect(s.incidents.length).toBeGreaterThan(0);
      for (const inc of s.incidents) expect(inc.due).toBeGreaterThan(inc.warn);
    }
    expect(shipStage(99).key).toBe('s12');
    expect(shipStage(NaN).key).toBe('s1');
    expect(shipStage(3)).toBe(shipStage(3));
  });

  it('gets harder: faster drift, storms in chapter 2, a sleeping crew in chapter 3', () => {
    const drains = SHIP_RECIPES.map((r) => r.drain);
    for (let i = 1; i < drains.length; i += 1) expect(drains[i]!).toBeGreaterThanOrEqual(drains[i - 1]!);
    for (let i = 1; i <= 4; i += 1) expect(shipStage(i).storms).toEqual([]);
    for (let i = 5; i <= 12; i += 1) expect(shipStage(i).storms.length, `s${i}`).toBeGreaterThan(0);
    for (let i = 1; i <= 8; i += 1) expect(shipStage(i).breaks).toEqual([]);
    for (let i = 9; i <= 12; i += 1) expect(shipStage(i).breaks.length, `s${i}`).toBeGreaterThan(0);
    for (let i = 1; i <= 4; i += 1) expect(shipStage(i).incidents.every((x) => x.system !== 'thrust')).toBe(true);
  });

  it('unattended systems drift; a captain at a station does more than the crew', () => {
    const stage = flat();
    let run = launchShip(stage, startShipRun(stage, 'partner'));
    run = { ...run, captain: 'oxygen', crew: 'power' };
    const a = stepShipBeat(stage, run).run;
    expect(a.oxygen).toBeCloseTo(75 + 3.6);
    expect(a.power).toBeCloseTo(75 + 2.3);
    expect(a.heat).toBeCloseTo(25 + 1.6);
    expect(a.distance).toBeCloseTo(0.2);
    const b = stepShipBeat(stage, { ...run, captain: 'thrust', crew: 'oxygen' }).run;
    expect(b.distance).toBeCloseTo(1.6);
    expect(b.heat).toBeCloseTo(25 + 1.6 + 0.9);
    expect(b.power).toBeCloseTo(75 - 1.4 - 0.7);
  });

  it('an alarm is answered only by the captain standing at that station when it comes due', () => {
    const stage = flat({ incidents: [{ system: 'cooling', warn: 1, due: 3 }] });
    let run = launchShip(stage, startShipRun(stage, 'partner'));
    expect(shipAlarms(stage, 1)).toHaveLength(1);
    run = crewTakeStation(stage, run, 'oxygen');
    run = stepShipBeat(stage, run).run;
    run = stepShipBeat(stage, crewTakeStation(stage, run, 'cooling')).run;
    const missed = stepShipBeat(stage, run);
    expect(missed.report.missed).toEqual(['cooling']);
    expect(missed.run.missed).toBe(1);
    expect(missed.run.heat).toBeGreaterThan(70);
    const answered = stepShipBeat(stage, takeStation(stage, crewTakeStation(stage, run, 'oxygen'), 'cooling'));
    expect(answered.report.fixed).toEqual(['cooling']);
    expect(answered.run.fixed).toBe(1);
  });

  it('refuses illegal moves and keeps the computer crew off the captain', () => {
    const stage = flat();
    const ready = startShipRun(stage);
    expect(canTakeStation(ready, 'thrust')).toBe(false);
    expect(takeStation(stage, ready, 'thrust')).toBe(ready);
    expect(takeStation(flat({ key: 'other' }), ready, 'power')).toBe(ready);
    const swapped = takeStation(stage, launchShip(stage, ready), 'oxygen');
    expect(swapped.captain).toBe('oxygen');
    expect(swapped.crew).not.toBe('oxygen');
    expect(crewTakeStation(stage, swapped, 'power')).toBe(swapped);
    const partner = launchShip(stage, startShipRun(stage, 'partner'));
    expect(takeStation(stage, partner, 'cooling')).toBe(partner);
    expect(canCrewTake(stage, partner, 'thrust')).toBe(false);
    expect(shipCrewChoice({ oxygen: 20, heat: 30, power: 80, captain: 'thrust' })).toBe('oxygen');
    expect(shipCrewChoice({ oxygen: 90, heat: 30, power: 90, captain: 'oxygen' })).toBe('thrust');
  });

  it('the crew sleeps through a night shift', () => {
    const stage = flat({ breaks: [[2, 5]] });
    expect(shipCrewAsleep(stage, 2)).toBe(true);
    let run = launchShip(stage, startShipRun(stage));
    for (let i = 0; i < 3; i += 1) run = stepShipBeat(stage, run).run;
    expect(run.crew).toBeNull();
    const partner = launchShip(stage, { ...startShipRun(stage, 'partner'), beat: 3 });
    expect(canCrewTake(stage, partner, 'oxygen')).toBe(false);
  });

  it('ends: home wins, an empty gauge or the clock loses, with the cause', () => {
    const home = stepShipBeat(flat({ target: 1 }), { ...launchShip(flat({ target: 1 }), startShipRun(flat({ target: 1 }))) });
    expect(home.run.phase).toBe('won');
    const stage = flat();
    const dry = stepShipBeat(stage, { ...launchShip(stage, startShipRun(stage, 'partner')), oxygen: 1, captain: 'thrust', crew: 'power' }).run;
    expect(dry.phase).toBe('lost');
    expect(dry.cause).toBe('oxygen');
    const hot = stepShipBeat(stage, { ...launchShip(stage, startShipRun(stage, 'partner')), heat: 99, captain: 'thrust', crew: 'power' }).run;
    expect(hot.cause).toBe('heat');
    const late = stepShipBeat(stage, { ...launchShip(stage, startShipRun(stage)), beat: 29 }).run;
    expect(late.cause).toBe('time');
    expect(stepShipBeat(stage, late).run).toBe(late);
    expect(shipStars(late)).toBe(0);
    expect(shipScore(stage, late)).toBe(0);
  });

  it('gives a star for coming home, one for no missed alarm and one for never hitting the red', () => {
    const won = { phase: 'won', missed: 0, redAlert: false } as ShipRun;
    expect(shipStars(won)).toBe(3);
    expect(shipStars({ ...won, missed: 1 })).toBe(2);
    expect(shipStars({ ...won, missed: 1, redAlert: true })).toBe(1);
  });

  it('replays a saved flight to the same beat and refuses anything that does not fit', () => {
    const stage = shipStage(5);
    const plan = shipSolve(stage)!;
    let run = launchShip(stage, startShipRun(stage));
    for (let b = 0; b < 20; b += 1) run = advanceShip(stage, run, plan.filter((a) => a.b === b)).run;
    const back = replayShip(stage, 'computer', run.actions, run.beat)!;
    expect(back).not.toBeNull();
    expect(back.beat).toBe(run.beat);
    expect(back.distance).toBeCloseTo(run.distance);
    expect(back.oxygen).toBeCloseTo(run.oxygen);
    expect(replayShip(stage, 'computer', [], 0)!.phase).toBe('ready');
    expect(replayShip(stage, 'computer', [{ b: 3, c: 'nope' }], 5)).toBeNull();
    expect(replayShip(stage, 'computer', [{ b: 9, c: 'oxygen' }], 5)).toBeNull();
    expect(replayShip(stage, 'computer', [{ b: 1, c: 'thrust' }], 5)).toBeNull();
    expect(replayShip(stage, 'computer', [], stage.beats + 4)).toBeNull();
    expect(replayShip(stage, 'partner', [{ b: 0, w: 'power' }], 2)!.crew).toBe('power');
    expect(applyShipAction(stage, run, { b: run.beat, c: run.captain })).toBe(run);
  });

  it('builds a daily voyage from a local date only', () => {
    expect(shipDailyStage('2026-13-01')).toBeNull();
    expect(shipDailyStage('20261214')).toBeNull();
    const a = shipDailyStage('2026-12-14')!;
    expect(a.key).toBe('d2026-12-14');
    expect(shipDailyStage('2026-12-14')).toEqual(a);
    expect(shipDailyStage('2026-12-15')!.incidents).not.toEqual(a.incidents);
  });

  it('keeps the art direction and the --color-ship-* tokens equal', () => {
    const css = readFileSync('src/styles/global.css', 'utf8');
    for (const [name, hex] of Object.entries(OLIVE_CABIN)) expect(css, name).toContain(`--color-ship-${name}: ${hex};`);
  });
});
