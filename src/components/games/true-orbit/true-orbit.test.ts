import fs from 'node:fs';
import path from 'node:path';
import { gunzipSync } from 'node:zlib';
import { beforeAll, describe, expect, it } from 'vitest';
import { COPY } from './copy';
import { BODY, BODY_IDS, headlessCore, PATCHES, useDem, usePatch, utc, type Core, type PatchId } from './core';
import { MISSIONS, type FlightMission, type LandingMission } from './missions';
import { parseSave, starsOf, totalStars, withResult } from './save';
import { STORY_SOURCES } from './sources';
import { blankBurns, burnt, cutBurn, cutError, GAUGE_END, openFlight, openLanding, planFlight, scoreFlight, scoreLanding, startTime, tune, type Burn } from './sim';
import solved from './solved.json';

const files = path.resolve(process.cwd(), 'public/games/true-orbit');
const unzip = (name: string) => new Uint8Array(gunzipSync(fs.readFileSync(path.join(files, name))));
const flights = MISSIONS.filter((m): m is FlightMission => m.kind === 'flight');
const landings = MISSIONS.filter((m): m is LandingMission => m.kind === 'landing');
let core: Core;

beforeAll(async () => {
  core = await headlessCore(fs.readFileSync(path.join(files, 'core.wasm')));
  useDem(core, 'moon', unzip('moon_dem.bin'));
  useDem(core, 'mars', unzip('mars_dem.bin'));
  for (const id of Object.keys(PATCHES) as PatchId[]) usePatch(core, id, unzip(`${id}.bin`));
});

describe('true orbit: where things are', () => {
  const away = (a: number, b: number) => Math.hypot(...[0, 1, 2].map((i) => core.world(a, i) - core.world(b, i)));

  it('sends Triton round Neptune backwards on its tilted path', () => {
    core.x.set_time(850_000_000);
    const pole = (b: number) => [9, 10, 11].map((k) => core.world(b, k));
    const [p, q] = [pole(BODY.triton), pole(BODY.neptune)];
    // JPL gives 157 degrees; the pole here is that of the way it turns, so the rest of the half circle.
    const tilt = (Math.acos(p.reduce((s, v, k) => s + v * q[k], 0)) * 180) / Math.PI;
    expect(Math.min(tilt, 180 - tilt)).toBeGreaterThan(21);
    expect(Math.min(tilt, 180 - tilt)).toBeLessThan(25);
  });

  it('puts the Earth nearest the Sun in January and furthest in July', () => {
    core.x.set_time(utc('2026-01-03T17:00:00Z'));
    expect(away(BODY.earth, BODY.sun) / 1e6).toBeCloseTo(147.1, 0);
    core.x.set_time(utc('2026-07-06T17:00:00Z'));
    expect(away(BODY.earth, BODY.sun) / 1e6).toBeCloseTo(152.1, 0);
  });

  it('lines up the Moon with the Sun at the eclipse of 12 August 2026', () => {
    core.x.set_time(utc('2026-08-12T17:46:00Z'));
    const e = [0, 1, 2].map((i) => core.world(BODY.earth, i));
    const m = [0, 1, 2].map((i) => core.world(BODY.moon, i) - e[i]);
    const cos = -(m[0] * e[0] + m[1] * e[1] + m[2] * e[2]) / Math.hypot(...m) / Math.hypot(...e);
    expect((Math.acos(cos) * 180) / Math.PI).toBeLessThan(1.2);
  });

  it('knows the ground the probes measured', () => {
    const lowest = (body: 'moon' | 'mars', lat: number, lon: number) => {
      core.x.clear_craft();
      core.x.start_landing(BODY[body], 0, lat, lon, 0, 0, 0, 0, 0);
      return Math.hypot(core.craft(7), core.craft(8), core.craft(9)) - core.x.body_radius(BODY[body]);
    };
    expect(lowest('mars', 18.65, -133.8)).toBeGreaterThan(17); // Olympus Mons, about 21 km
    expect(lowest('mars', -42.4, 70.5)).toBeLessThan(-5); // Hellas, about -7 km
    expect(lowest('moon', 0.674, 23.473)).toBeLessThan(-1); // Tranquility Base, about -1.9 km
  });
});

describe('true orbit: missions', () => {
  it.each(flights.map((m) => [m.id, m] as const))('%s: the kept answer works within the star, doing nothing does not', (id, m) => {
    openFlight(core, m);
    expect(planFlight(core, m, blankBurns(m)).met).toBe(false);
    const burns = (solved as unknown as Record<string, Burn[]>)[id];
    const r = planFlight(core, m, burns);
    expect(scoreFlight(m, r, false).stars).toEqual([true, true, true]);
    burns.forEach((b, i) => {
      expect(b[0]).toBeGreaterThanOrEqual(m.burns[i].t[0]);
      expect(b[0]).toBeLessThanOrEqual(m.burns[i].t[1]);
    });
  });

  it('a cut on time flies the plan, an early or a late one does not', () => {
    for (const helped of [false, true]) expect(cutError(1, helped)).toBe(0);
    expect(cutError(0.93, false)).toBe(0);
    expect(cutError(0.88, false)).toBeCloseTo(-0.03);
    expect(cutError(0.88, true)).toBe(0);
    expect(cutError(9, false)).toBeCloseTo(burnt(GAUGE_END) - 1);
    const at = (id: string, x: number) => {
      const m = flights.find((q) => q.id === id)!;
      openFlight(core, m);
      const kept = (solved as unknown as Record<string, Burn[]>)[id];
      return planFlight(core, m, kept.map((b) => cutBurn(b, cutError(x, false)))).met;
    };
    for (const m of flights) {
      expect(at(m.id, 1), m.id).toBe(true);
      expect(at(m.id, 0.4), m.id).toBe(false);
    }
    const lucky = flights.find((q) => q.id === 'pluto')!;
    expect(scoreFlight(lucky, { met: true, cost: 0, hit: -1, end: 0, goals: [], dv: 1, dry: false }, false, false).stars).toEqual([true, false, true]);
    // Leaving the engine to stop by itself ruins the flights that have no room for it.
    for (const id of ['round', 'home', 'meet', 'still', 'tli', 'apollo13', 'loi', 'mars', 'raise', 'voyager']) expect(at(id, GAUGE_END), id).toBe(false);
  });

  it.each(['raise', 'round', 'home', 'meet', 'tli', 'loi', 'pluto'])('%s: the helper finds a plan from untouched sliders', (id) => {
    const m = flights.find((q) => q.id === id)!;
    openFlight(core, m);
    let last = blankBurns(m);
    for (const step of tune(core, m, last)) last = step.burns;
    expect(planFlight(core, m, last).met).toBe(true);
  });

  it('cassini: the helper does not teach a wasteful burn', () => {
    const m = flights.find((q) => q.id === 'cassini')!;
    openFlight(core, m);
    let last = blankBurns(m);
    for (const step of tune(core, m, last)) last = step.burns;
    const r = planFlight(core, m, last);
    expect(r.met).toBe(true);
    expect(r.dv).toBeLessThanOrEqual(m.par);
  });

  /** Fly a landing. `hand` is asked ten times a second for the lean (east, north, degrees) and the sink rate (m/s). */
  const descend = (m: LandingMission, auto: number, hand: () => [number, number, number]) => {
    openLanding(core, m);
    const t = startTime(m);
    for (let i = 0; i < 4000 && core.craft(22) === 0; i++) core.x.land_step(t, 12, ...hand(), auto);
    return core.craft(22);
  };
  /** What a careful player does: look at the drift and the target, lean against it, come down slower near the ground. */
  const player = (m: LandingMission) => () => {
    const most = m.body === 'mars' ? 24 : 30;
    const c = (i: number) => core.craft(i);
    const up = [7, 8, 9].map(c).map((v, _, a) => v / Math.hypot(...a));
    const pole = [9, 10, 11].map((i) => core.world(BODY[m.body], i));
    const d = pole.reduce((s, v, i) => s + v * up[i], 0);
    const north = pole.map((v, i) => v - up[i] * d).map((v, _, a) => v / Math.hypot(...a));
    const east = [north[1] * up[2] - north[2] * up[1], north[2] * up[0] - north[0] * up[2], north[0] * up[1] - north[1] * up[0]];
    const site = [31, 32, 33].map(c);
    const to = [east, north].map((ax) => ax.reduce((s, v, i) => s + v * site[i], 0));
    const room = Math.hypot(...to);
    const want = Math.min(24, Math.sqrt(room) * 0.75, room * 0.2);
    const lean = [0, 1].map((k) => {
      const v = ((to[k] / (room || 1)) * want - c(38 + k)) * 6;
      return Math.max(-most, Math.min(most, Math.round(v / 3) * 3));
    });
    const alt = c(18);
    const sink = room > 70 && alt < 90 ? 0.3 : alt > 25 ? Math.min(m.sink, 1.4 + alt * 0.055) : 1.1;
    return [lean[0], lean[1], sink] as [number, number, number];
  };

  it.each(landings.map((m) => [m.id, m] as const))('%s: a careful hand and the autopilot land, no hand crashes', (_, m) => {
    expect(descend(m, 2, player(m))).toBe(1);
    expect(scoreLanding(m, core, false).stars).toEqual([true, true, true]);
    expect(core.craft(17)).toBeGreaterThan(0.03);
    expect(descend(m, 1, () => [0, 0, 0])).toBe(1);
    expect(scoreLanding(m, core, true).stars).toEqual([true, true, false]);
    expect(descend(m, 2, () => [0, 0, m.sink])).toBe(2);
    let seed = 7;
    const chance = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    for (let k = 0; k < 4; k++) expect(descend(m, 2, () => [chance() * 60 - 30, chance() * 60 - 30, chance() * m.sink])).toBe(2);
  });
});

describe('true orbit: save and words', () => {
  it('keeps the best of each star', () => {
    let s = parseSave(null);
    s = withResult(s, 'raise', [true, false, true], 240);
    s = withResult(s, 'raise', [true, true, false], 200);
    expect(starsOf(s, 'raise')).toEqual([true, true, true]);
    expect(totalStars(s)).toBe(3);
    expect(s.best.raise).toBe(200);
    expect(parseSave(JSON.stringify(s))).toEqual(s);
  });
  it('survives a broken save', () => {
    for (const raw of ['', '{', 'null', '[]', '{"stars":{"raise":99},"best":{"raise":"x"},"draft":{"mission":"raise","burns":[[1]]}}'])
      expect(parseSave(raw)).toEqual({ stars: {}, best: {} });
  });
  it('has every word in six languages', () => {
    const keys = (o: object, at = ''): string[] => Object.entries(o).flatMap(([k, v]) => (v && typeof v === 'object' ? keys(v, `${at}${k}.`) : [`${at}${k}`]));
    const holes = (o: object): string[] => Object.values(o).flatMap((v) => (typeof v === 'string' ? [(v.match(/\{\w+\}/g) ?? []).sort().join()] : v ? holes(v) : []));
    const want = keys(COPY.ko).sort();
    expect(Object.keys(COPY).sort()).toEqual(['en', 'es', 'fr', 'ja', 'ko', 'zh']);
    for (const c of Object.values(COPY)) {
      expect(keys(c).sort()).toEqual(want);
      expect(holes(c).sort()).toEqual(holes(COPY.ko).sort());
      for (const m of MISSIONS) expect(c.mission[m.id].name).toBeTruthy();
      for (const b of BODY_IDS) expect(c.facts[b]).toBeTruthy();
    }
    for (const m of MISSIONS) if (m.id !== 'raise') expect(STORY_SOURCES[m.id]?.length, m.id).toBeGreaterThan(0);
  });
});
