import { describe, expect, it } from 'vitest';
import sharp from 'sharp';
import { Heightfield, Slope, bakeLightMap, decodeHeights, decodePng, heightsFromPng, distanceToLine, hash2, plantForest, treeIndex } from './terrain';
import { SKI, speedOf, startSkier, stepSkier, type SkiInput } from './physics';
import { COURSES, MAPS, STAGES_PER_COURSE, courseById, finalTime, kickersFor, mapById, medalFor, progressOf, stageCourse, startRun, stepRun, type Course } from './course';

function slope(deg: number, n = 65, size = 4000) {
  const h = new Float32Array(n * n), cell = size / (n - 1), tan = Math.tan((deg * Math.PI) / 180);
  for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) h[r * n + c] = 3000 - r * cell * tan; // falls to the south (+z)
  return new Heightfield(n, size, h);
}
const SOUTH = Math.PI / 2;
const idle: SkiInput = { steer: 0, brake: false, tuck: false };

async function loadMap(id: 'montblanc' | 'balwang') {
  const m = mapById(id);
  const { data } = await sharp(`public/games/peak-ski/${id}.png`).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  return new Heightfield(m.n, m.size, decodeHeights(data, m.n));
}

/** A simple rider that aims at the next gate and brakes when it is going too fast to make the turn. */
function ride(hf: Slope | Heightfield, course: Course, bounds: Heightfield, maxSeconds = 1500) {
  const s = startSkier(hf, course.start[0], course.start[1], course.start[2]);
  const run = startRun();
  const dt = 1 / 60;
  while (!run.finished && s.t < maxSeconds && bounds.inside(s.x, s.z, 60)) {
    const target = run.next < course.gates.length ? course.gates[run.next] : course.finish;
    const ahead = 14;
    const tx = target[0] + Math.cos(target[2]) * ahead, tz = target[1] + Math.sin(target[2]) * ahead;
    let d = Math.atan2(tz - s.z, tx - s.x) - s.heading;
    while (d > Math.PI) d -= 2 * Math.PI;
    while (d < -Math.PI) d += 2 * Math.PI;
    const v = speedOf(s);
    const px = s.x, pz = s.z;
    stepSkier(s, hf, { steer: Math.max(-1, Math.min(1, d * 3)), brake: v > 27 || (Math.abs(d) > 0.9 && v > 12), tuck: false }, dt);
    stepRun(run, course, px, pz, s.x, s.z);
  }
  return { s, run };
}

describe('terrain', () => {
  it('decodes decimetre heights and interpolates smoothly', () => {
    const h = decodeHeights([0x27, 0x10, 0, 255, 0x4e, 0x20, 0, 255], 1);
    expect(h[0]).toBe(1000);
    const hf = slope(20);
    expect(hf.heightAt(0, 0)).toBeCloseTo(3000 - 2000 * Math.tan((20 * Math.PI) / 180), 3);
    const [gx, gz] = hf.gradient(100, -300);
    expect(gx).toBeCloseTo(0, 5);
    expect(gz).toBeCloseTo(-Math.tan((20 * Math.PI) / 180), 4);
    expect(hf.normalAt(0, 0)[1]).toBeCloseTo(Math.cos((20 * Math.PI) / 180), 4);
  });
  it('reads the height PNG without a canvas, byte for byte', async () => {
    const { readFileSync } = await import('node:fs');
    const file = readFileSync('public/games/peak-ski/balwang.png');
    const png = await decodePng(file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength) as ArrayBuffer);
    const { data } = await sharp('public/games/peak-ski/balwang.png').ensureAlpha().raw().toBuffer({ resolveWithObject: true });
    expect(png.width).toBe(384);
    expect(Array.from(heightsFromPng(png).subarray(5000, 5400))).toEqual(Array.from(decodeHeights(data, 384).subarray(5000, 5400)));
    const up = new Heightfield(384, 7000, heightsFromPng(png)).upsample(2);
    expect(up.n).toBe(767);
    expect(up.heightAt(120, -340)).toBeCloseTo(new Heightfield(384, 7000, heightsFromPng(png)).heightAt(120, -340), 0);
  });
  it('bakes shadows behind a ridge and leaves the sunny side lit', () => {
    const n = 64, h = new Float32Array(n * n);
    for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) h[r * n + c] = 1000 + Math.max(0, 300 - Math.abs(c - 32) * 30); // north-south ridge
    const hf = new Heightfield(n, 1890, h);
    const map = bakeLightMap(hf, [0.85, 0.3, 0]); // low sun in the east
    expect(map[(20 * n + 52) * 4 + 2]).toBe(255); // east flat: lit
    expect(map[(20 * n + 20) * 4 + 2]).toBe(0); // just west of the ridge: in shadow
    expect(map[(20 * n + 2) * 4 + 2]).toBeGreaterThan(200); // far west: out of the shadow again
  });
  it('plants a repeatable forest that keeps the ski line clear', () => {
    const hf = slope(10);
    const line: [number, number][] = [];
    for (let z = -1500; z <= 1500; z += 40) line.push([0, z]);
    const rule = { treeline: 5000, density: 0.5, spacing: 12, clear: 30, reach: 200, max: 4000 };
    const a = plantForest(hf, line, rule), b = plantForest(hf, line, rule);
    expect(a.length).toBeGreaterThan(500);
    expect(a).toEqual(b);
    expect(a.every((t) => distanceToLine(line, t.x, t.z) > 20)).toBe(true);
    const at = treeIndex(a);
    expect(at(a[0].x + 0.2, a[0].z)).toBe(a[0]);
    expect(at(0, 0)).toBeNull();
    expect(hash2(3, 4)).toBe(hash2(3, 4));
  });
});

describe('skier', () => {
  it('accelerates downhill and levels off at a terminal speed', () => {
    const hf = slope(30, 65, 60000);
    const s = startSkier(hf, 0, -28000, SOUTH);
    for (let i = 0; i < 60 * 90; i++) stepSkier(s, hf, idle, 1 / 60);
    const upright = speedOf(s) * 3.6;
    expect(upright).toBeGreaterThan(95);
    expect(upright).toBeLessThan(125);
    const t = startSkier(hf, 0, -28000, SOUTH);
    for (let i = 0; i < 60 * 90; i++) stepSkier(t, hf, { ...idle, tuck: true }, 1 / 60);
    expect(speedOf(t)).toBeGreaterThan(speedOf(s) * 1.2);
  });
  it('brakes to a crawl and turns when steered', () => {
    const hf = slope(18);
    const a = startSkier(hf, 0, -1500, SOUTH), b = startSkier(hf, 0, -1500, SOUTH);
    for (let i = 0; i < 300; i++) { stepSkier(a, hf, idle, 1 / 60); stepSkier(b, hf, { steer: 1, brake: true, tuck: false }, 1 / 60); }
    expect(speedOf(b)).toBeLessThan(speedOf(a) * 0.5);
    expect(b.heading).toBeGreaterThan(a.heading + 0.5);
  });
  it('poles along flat ground instead of stalling', () => {
    const hf = new Heightfield(17, 2000, new Float32Array(289).fill(1000));
    const s = startSkier(hf, 0, 0, 0);
    for (let i = 0; i < 600; i++) stepSkier(s, hf, idle, 1 / 60);
    expect(speedOf(s)).toBeGreaterThan(2.5);
    expect(s.x).toBeGreaterThan(20);
  });
  it('launches off a kicker, lands on the slope below, and falls when it lands on the flat', () => {
    const hf = slope(16);
    const k = { x: 0, z: -900, dir: SOUTH, len: 14, width: 12, height: 2 };
    const ground = new Slope(hf, [k]);
    expect(ground.heightAt(0, -900.01) - hf.heightAt(0, -900.01)).toBeCloseTo(2, 1);
    expect(ground.heightAt(0, -899.9)).toBeCloseTo(hf.heightAt(0, -899.9), 6);
    expect(ground.heightAt(7, -905)).toBeCloseTo(hf.heightAt(7, -905), 6);
    const s = startSkier(ground, 0, -1500, SOUTH);
    const seen: string[] = [];
    for (let i = 0; i < 60 * 60 && s.z < -600; i++) seen.push(...stepSkier(s, ground, idle, 1 / 60));
    expect(seen).toContain('takeoff');
    expect(seen.some((e) => e === 'land' || e === 'hardLand')).toBe(true);
    expect(s.airBest).toBeGreaterThan(0.8);
    expect(s.falls).toBe(0);

    // The same jump with a flat run-out: the landing is too hard.
    const n = 129, size = 4000, h = new Float32Array(n * n), cell = size / (n - 1), tan = Math.tan((16 * Math.PI) / 180);
    for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) h[r * n + c] = 3000 - Math.min(r * cell, 1100) * tan;
    const flat = new Slope(new Heightfield(n, size, h), [{ ...k, height: 4, len: 10 }]);
    const f = startSkier(flat, 0, -1700, SOUTH);
    const seen2: string[] = [];
    for (let i = 0; i < 60 * 60 && f.z < -600; i++) seen2.push(...stepSkier(f, flat, { ...idle, tuck: true }, 1 / 60));
    expect(seen2).toContain('crashLand');
    expect(f.falls).toBe(1);
  });
  it('ignores a one-frame skip over a roll', () => {
    const hf = slope(12);
    const s = startSkier(hf, 0, -1500, SOUTH);
    const seen: string[] = [];
    for (let i = 0; i < 600; i++) seen.push(...stepSkier(s, hf, idle, 1 / 60));
    expect(seen).toEqual([]);
  });
  it('falls on hitting a tree', () => {
    const hf = slope(15);
    const s = startSkier(hf, 0, -1500, SOUTH);
    const tree = { x: 0, z: -1400, y: 0, s: 1 };
    let crashed = false;
    for (let i = 0; i < 60 * 20 && !crashed; i++) crashed = stepSkier(s, hf, idle, 1 / 60, (x, z) => (Math.hypot(x - tree.x, z - tree.z) < 0.9 ? tree : null)).includes('crashTree');
    expect(crashed).toBe(true);
    expect(s.tumble).toBeGreaterThan(1);
    expect(SKI.LAND_CRASH).toBeGreaterThan(8);
  });
});

describe('courses', () => {
  const course: Course = { id: 'rainbow', map: 'balwang', start: [0, 0, SOUTH], finish: [0, 300, SOUTH], gates: [[0, 100, SOUTH], [10, 200, SOUTH]], line: [[0, 0], [0, 100], [0, 200], [0, 300]], gateWidth: 20, lengthM: 300, dropM: 50, topM: 1000, par: 20 };
  it('scores gates on the crossing point and finishes after the last gate', () => {
    const run = startRun();
    expect(stepRun(run, course, 0, 90, 4, 110)).toEqual([{ kind: 'pass', index: 0 }]);
    expect(stepRun(run, course, 40, 190, 40, 210)).toEqual([{ kind: 'miss', index: 1 }]);
    expect(run.streak).toBe(0);
    expect(stepRun(run, course, 0, 290, 0, 310)).toEqual([{ kind: 'finish' }]);
    expect(finalTime(30, run)).toBe(33);
    expect(medalFor(course, 20)).toBe('gold');
    expect(medalFor(course, 23)).toBe('silver');
    expect(medalFor(course, 40)).toBe('none');
    expect(progressOf(course, 2, 195)).toBeCloseTo(2 / 3);
  });
  it('does not finish before the gates are done', () => {
    const run = startRun();
    expect(stepRun(run, course, 300, 90, 300, 310)).toHaveLength(2); // both gates missed far to the side
    expect(run.finished).toBe(false);
  });
  it('ships three courses on two real maps', () => {
    expect(MAPS.map((m) => m.id)).toEqual(['montblanc', 'balwang']);
    expect(COURSES.map((c) => c.id)).toEqual(['vallee-blanche', 'north-face', 'rainbow']);
    expect(courseById('vallee-blanche').lengthM).toBeGreaterThan(4000);
  });
  it('every course can be skied to the finish on the real terrain', async () => {
    const report: string[] = [];
    for (const c of COURSES) {
      const hf = await loadMap(c.map);
      expect(hf.max).toBeGreaterThan(c.topM - 5);
      const jumps = kickersFor(c, hf);
      expect(jumps.length, c.id).toBeGreaterThan(1);
      const { s, run } = ride(new Slope(hf, jumps), c, hf);
      report.push(`${c.id} jumps ${jumps.length} air ${s.airBest.toFixed(1)} ${s.t.toFixed(0)}s passed ${run.passed}/${c.gates.length} top ${(s.top * 3.6).toFixed(0)} falls ${s.falls}`);
      expect(run.finished, report.join(' | ')).toBe(true);
      expect(run.passed, report.join(' | ')).toBeGreaterThan(c.gates.length * 0.7);
      expect(s.t).toBeLessThan(c.par * 2.2);
    }
    console.info(report.join('\n'));
    (globalThis as { __peakSkiReport?: string[] }).__peakSkiReport = report;
  }, 60000);

  it('rolls ten stages per course that get busier, narrower and tighter, and stay skiable', async () => {
    for (const c of COURSES) {
      const hf = await loadMap(c.map);
      const slope = new Slope(hf, kickersFor(c, hf));
      let prevGates = 0, prevWidth = Infinity;
      for (let lv = 0; lv < STAGES_PER_COURSE; lv++) {
        const a = stageCourse(c, lv, 101), b = stageCourse(c, lv, 202);
        expect(a.gates, `${c.id} ${lv + 1}`).not.toEqual(b.gates); // every run is a new layout
        expect(a.gateWidth).toBeLessThanOrEqual(prevWidth);
        prevWidth = a.gateWidth;
        if (lv % 3 === 0) { expect(a.gates.length).toBeGreaterThanOrEqual(prevGates); prevGates = a.gates.length; }
        for (const g of a.gates) expect(distanceToLine(c.line, g[0], g[1]) + a.gateWidth / 2).toBeLessThan((c.gateWidth / 2 + 27) * 0.75);
        for (const k of [a, b]) {
          const { run } = ride(slope, k, hf);
          expect(run.finished, `${c.id} stage ${lv + 1}`).toBe(true);
          expect(run.passed, `${c.id} stage ${lv + 1}`).toBeGreaterThan(k.gates.length * 0.85);
        }
      }
      expect(stageCourse(c, 9, 1).par).toBeLessThan(stageCourse(c, 0, 1).par + 1);
      expect(stageCourse(c, 9, 1).gates.length).toBeGreaterThan(stageCourse(c, 0, 1).gates.length * 1.6);
    }
  }, 120000);
});
