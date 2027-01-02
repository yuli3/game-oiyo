import { describe, expect, it } from 'vitest';
import {
  launchShip, replayShip, shipChaosEvents, shipMods, shipScore, shipSearch, shipStage, shipStars,
  startShipRun, stepShipBeat, takeStation, type ShipRun, type ShipStage,
} from './one-room-spaceship';
import { SHIP_AUGMENTS, SHIP_CHAOS_DEFS, SHIP_PACKS, type ShipLoadout } from './one-room-spaceship-config';
import { emptyShipSave, parseShipSave, type ShipSave } from './one-room-spaceship-save';

const flat = (over: Partial<ShipStage> = {}): ShipStage => ({
  key: 't', chapter: 0, beats: 30, target: 999, drain: 1, incidents: [], storms: [], breaks: [], crewEvery: 3, ...over,
});

function playTo(stage: ShipStage, run: ShipRun, beat: number, captain?: ShipRun['captain']): ShipRun {
  let r = run;
  while (r.beat < beat && r.phase === 'flying') {
    if (captain && r.beat === beat - 1) r = takeStation(stage, r, captain);
    r = stepShipBeat(stage, r).run;
  }
  return r;
}

function firstChaos(packId: ShipLoadout['packId']) {
  for (let i = 1; i <= 12; i += 1) {
    const stage = shipStage(i);
    const events = shipChaosEvents(stage, { packId }, false).filter((e) => e.type !== 'distressBeacon');
    if (events.length > 0) return { stage, event: events[0]! };
  }
  throw new Error('no chaos event found');
}

describe('one-room-spaceship loadouts', () => {
  it('has three packs of eight augments with 4 silver, 3 gold and 1 prism each', () => {
    expect(Object.keys(SHIP_PACKS)).toEqual(['galaxy', 'abyss', 'prism']);
    for (const pack of Object.values(SHIP_PACKS)) {
      expect(pack.augments, pack.id).toHaveLength(8);
      const tiers = pack.augments.map((id) => SHIP_AUGMENTS[id]!.tier);
      expect(tiers.filter((t) => t === 'silver')).toHaveLength(4);
      expect(tiers.filter((t) => t === 'gold')).toHaveLength(3);
      expect(tiers.filter((t) => t === 'prismatic')).toHaveLength(1);
    }
  });

  it('applies each pack numbers and leaves the base ship alone', () => {
    const base = shipMods(null);
    expect(base).toMatchObject({
      oxygen: 1, heat: 1, power: 1, drain: 1, captain: 1, crew: 1, storm: 1, thrust: 1,
      warn: 0, autoFix: 0, autoFixChaos: 0, recover: 0, chaosSeverity: 1, crewThink: null,
    });
    expect(shipMods({ packId: 'galaxy' }).oxygen).toBeCloseTo(1.12);
    expect(shipMods({ packId: 'galaxy' }).heat).toBeCloseTo(0.92);
    expect(shipMods({ packId: 'galaxy' }).autoFix).toBe(1);
    expect(shipMods({ packId: 'galaxy' }).autoFixChaos).toBe(1);
    expect(shipMods({ packId: 'abyss' }).heat).toBeCloseTo(0.85);
    expect(shipMods({ packId: 'abyss' }).power).toBeCloseTo(1.25);
    expect(shipMods({ packId: 'abyss' }).storm).toBeCloseTo(0.6);
    expect(shipMods({ packId: 'abyss' }).recover).toBe(20);
    expect(shipMods({ packId: 'prism' }).thrust).toBeCloseTo(1.2);
    expect(shipMods({ packId: 'prism' }).warn).toBe(1);
    expect(shipMods({ packId: 'prism' }).storm).toBeCloseTo(0.8);
    expect(shipMods({ packId: 'prism' }).autoFixChaos).toBe(1);
    expect(shipMods({ packId: 'prism' }).recover).toBe(10);
  });

  it('schedules deterministic chaos for pack runs and none for the daily', () => {
    let withChaos = 0;
    for (let i = 1; i <= 12; i += 1) {
      for (const packId of ['galaxy', 'abyss', 'prism'] as const) {
        const stage = shipStage(i);
        const loadout: ShipLoadout = { packId };
        const events = shipChaosEvents(stage, loadout, false);
        expect(events).toEqual(shipChaosEvents(stage, loadout, false));
        expect(shipChaosEvents(stage, loadout, true)).toEqual([]);
        expect(shipChaosEvents(stage, null, false)).toEqual([]);
        if (events.length > 0) {
          withChaos += 1;
          expect(events.length).toBeLessThanOrEqual(2);
          for (const event of events) {
            expect(event.due).toBe(event.at + 2);
            expect(event.at).toBeGreaterThanOrEqual(12);
            expect(event.due).toBeLessThan(stage.beats - 2);
          }
        }
      }
    }
    expect(withChaos).toBeGreaterThan(0);
  });

  it('resolves chaos from the captain console and misses it when nobody holds it', () => {
    const found = firstChaos('abyss');
    const chaosDef = SHIP_CHAOS_DEFS.find((d) => d.id === found.event.type)!;
    expect(['cooling', 'power']).toContain(chaosDef.system);
    const loadout: ShipLoadout = { packId: 'abyss' };

    let held = launchShip(found.stage, startShipRun(found.stage, 'computer', loadout));
    held = playTo(found.stage, held, found.event.due - 1, chaosDef.system ?? undefined);
    const fixed = stepShipBeat(found.stage, held);
    expect(fixed.report.chaosFixed).toContain(found.event.type);
    expect(fixed.run.chaosCleared).toContain(found.event.type);

    let missed = launchShip(found.stage, startShipRun(found.stage, 'computer', loadout));
    missed = playTo(found.stage, missed, found.event.due - 1, 'thrust');
    const missedStep = stepShipBeat(found.stage, missed);
    expect(missedStep.report.chaosMissed).toContain(found.event.type);
    expect(missedStep.run.chaosMissed).toContain(found.event.type);
  });

  it('lets a prism chaos augment auto-fix one missed chaos and spends it', () => {
    const found = firstChaos('prism');
    const chaosDef = SHIP_CHAOS_DEFS.find((d) => d.id === found.event.type)!;
    expect(['cooling', 'power']).toContain(chaosDef.system);
    let run = launchShip(found.stage, startShipRun(found.stage, 'partner', { packId: 'prism' }));
    run = playTo(found.stage, run, found.event.due - 1, 'thrust');
    const resolved = stepShipBeat(found.stage, run);
    expect(resolved.report.chaosFixed).toContain(found.event.type);
    expect(resolved.run.chaosAutoFixRemaining).toBe(0);
  });

  it('lets a galaxy repair augment auto-fix one missed incident and spends it', () => {
    const stage = flat({ incidents: [{ system: 'cooling', warn: 1, due: 3 }] });
    let run = launchShip(stage, startShipRun(stage, 'partner', { packId: 'galaxy' }));
    run = stepShipBeat(stage, run).run;
    run = stepShipBeat(stage, run).run;
    const resolved = stepShipBeat(stage, run);
    expect(resolved.report.fixed).toContain('cooling');
    expect(resolved.run.missed).toBe(0);
    expect(resolved.run.autoFixRemaining).toBe(0);
  });

  it('solves every stage with every pack without missing a chaos event', () => {
    for (let i = 1; i <= 12; i += 1) {
      for (const packId of ['galaxy', 'abyss', 'prism'] as const) {
        const stage = shipStage(i);
        const solved = shipSearch(stage, {
          careful: true,
          width: 80,
          from: launchShip(stage, startShipRun(stage, 'computer', { packId })),
        });
        expect(solved, `${packId} s${i}`).not.toBeNull();
        expect(solved!.run.phase).toBe('won');
        expect(solved!.run.missed).toBe(0);
        expect(solved!.run.chaosMissed, `${packId} s${i}`).toEqual([]);
      }
    }
  });

  it('caps a win with a missed chaos at two stars and lowers the score', () => {
    const stage = flat({ target: 1 });
    const solved = shipSearch(stage, { careful: true });
    expect(solved?.run.phase).toBe('won');
    const won = solved!.run;
    expect(shipStars(won)).toBe(3);
    const missed: ShipRun = { ...won, chaosMissed: ['powerSurge'] };
    expect(shipStars(missed)).toBe(2);
    expect(shipScore(stage, missed)).toBeLessThan(shipScore(stage, won));
  });

  it('keeps the pack in a saved flight and replays it with the same numbers', () => {
    const stage = shipStage(5);
    const loadout: ShipLoadout = { packId: 'abyss' };
    let run = launchShip(stage, startShipRun(stage, 'computer', loadout));
    for (let b = 0; b < 12; b += 1) run = stepShipBeat(stage, run).run;
    const save: ShipSave = {
      ...emptyShipSave(),
      run: { mode: 'stage', stage: 5, crewMode: 'computer', beat: run.beat, actions: [...run.actions], loadout },
    };
    const back = parseShipSave(save);
    expect(back.run?.loadout).toEqual(loadout);
    const replayed = replayShip(stage, 'computer', back.run!.actions, back.run!.beat, back.run!.loadout);
    expect(replayed).not.toBeNull();
    expect(replayed!.oxygen).toBeCloseTo(run.oxygen);
    expect(replayed!.heat).toBeCloseTo(run.heat);
    expect(replayed!.power).toBeCloseTo(run.power);
  });

  it('still reads an old save without a pack as the base ship', () => {
    const parsed = parseShipSave({
      v: 1, stars: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0], best: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
      muted: false, crewMode: 'computer',
      run: { mode: 'stage', stage: 3, crewMode: 'computer', beat: 4, actions: [] },
      daily: {},
    });
    expect(parsed.run?.loadout).toBeUndefined();
  });
});