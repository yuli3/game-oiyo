import { describe, expect, it } from 'vitest';
import {
  MAX_STREAK,
  bestRoute,
  streakBonus,
  CAMERA_MAX_DIST,
  CAMERA_MIN_DIST,
  CLOSE_CALL_SCORE,
  STAR_FLEET_CLUSTER_CAP,
  STAR_FLEET_MAX_SHIPS,
  STAR_FLEET_STAGE_COUNT,
  applyFleetAction,
  buildFleetLodBatch,
  cameraDistanceForZoom,
  computeFleetPositions,
  evaluateDebrisPosition,
  generateDebrisField,
  generateStarFleetStage,
  createSeededRng,
  previewRoute,
  replayFleetActions,
  ringCompletionRatio,
  selectFleetLod,
  solveStarFleetStage,
  startStarFleetRun,
  zoomForCameraDistance,
} from './star-fleet';

describe('star-fleet core rules, camera, and LOD', () => {
  it('generates 12 escalating stages randomized deterministically by seed', () => {
    const s1a = generateStarFleetStage(1, 100101);
    const s1b = generateStarFleetStage(1, 100101);
    const s1c = generateStarFleetStage(1, 909091);
    const s12 = generateStarFleetStage(12, 100101);

    expect(s1a).toEqual(s1b);
    expect({ ...s1a, seed: 0 }).not.toEqual({ ...s1c, seed: 0 });

    expect(s1a.sectorCount).toBeLessThan(s12.sectorCount);
    expect(s1a.targetShips).toBeLessThan(s12.targetShips);
    expect(s12.targetShips).toBe(STAR_FLEET_MAX_SHIPS);
    expect(s1a.storms.length).toBeLessThan(s12.storms.length);
    expect(STAR_FLEET_STAGE_COUNT).toBeGreaterThanOrEqual(10);
  });

  it('completes orbital ring and transitions planet into satellite debris belt', () => {
    const spec = generateStarFleetStage(4, 246810);
    const { run, actions } = solveStarFleetStage(spec);

    expect(run.phase).toBe('belt_formed');
    expect(run.beltFormed).toBe(true);
    expect(ringCompletionRatio(run)).toBe(1);
    expect(run.stars).toBeGreaterThanOrEqual(1);
    expect(['S', 'A', 'B', 'C']).toContain(run.rank);
    expect(run.score).toBeGreaterThan(800);

    // Action replay reproduces identical terminal state.
    const replayed = replayFleetActions(spec, actions);
    expect(replayed).toEqual(run);
  });

  it('미리보기가 실제 결과와 언제나 같다: 턴, 폭풍 피해, 기한을 넘긴 칸', () => {
    for (let k = 0; k < 40; k += 1) {
      const spec = generateStarFleetStage(4 + (k % 9), 5000 + k * 311);
      const rng = createSeededRng(k);
      let run = startStarFleetRun(spec);
      while (run.phase === 'active') {
        const open = spec.sectors.filter((s) => !run.locked[s.index]);
        const sector = open[Math.floor(rng() * open.length)]!.index;
        const dir = rng() < 0.5 ? 1 : -1;
        const route = previewRoute(spec, run, sector, dir)!;
        const next = applyFleetAction(spec, run, { type: 'deploy', sector, dir });
        expect(next.pulse - run.pulse).toBe(route.turns);
        expect(next.damageTaken - run.damageTaken).toBe(route.hits.length + route.bursts.length);
        expect(next.locked[sector]).toBe(true);
        run = next;
      }
    }
  });

  it('대형이 다르면 1턴이 더 들고, 잠근 칸 위에서는 폭풍을 맞지 않는다', () => {
    const spec = generateStarFleetStage(6, 90210);
    const run = startStarFleetRun(spec);
    for (const s of spec.sectors) {
      const r = previewRoute(spec, run, s.index, 1);
      if (!r) continue;
      expect(r.turns).toBe(r.steps + (s.preferredFormation === run.formation ? 0 : 1));
    }
    const sheltered = { ...run, locked: run.locked.map((_, i) => i !== (spec.startSector + spec.sectorCount - 1) % spec.sectorCount) };
    const last = (spec.startSector + spec.sectorCount - 1) % spec.sectorCount;
    expect(previewRoute(spec, sheltered, last, 1)!.hits.every((h) => h === last)).toBe(true);
  });

  it('기다리면 1턴을 쓰고 내구를 1 고치며 최대치를 넘지 않는다', () => {
    const spec = generateStarFleetStage(3, 1234);
    const run = applyFleetAction(spec, { ...startStarFleetRun(spec), hull: 1 }, { type: 'stabilize' });
    expect([run.hull, run.pulse]).toEqual([2, 1]);
    expect(applyFleetAction(spec, startStarFleetRun(spec), { type: 'stabilize' }).hull).toBe(spec.maxHull);
  });

  it('provides a continuous monotonic camera from flagship close-up to full star system', () => {
    let prev = 0;
    for (let i = 0; i <= 40; i += 1) {
      const z = i / 40;
      const dist = cameraDistanceForZoom(z);
      expect(dist).toBeGreaterThan(prev);
      expect(zoomForCameraDistance(dist)).toBeCloseTo(z, 5);
      prev = dist;
    }
    expect(cameraDistanceForZoom(0)).toBeCloseTo(CAMERA_MIN_DIST, 5);
    expect(cameraDistanceForZoom(1)).toBeCloseTo(CAMERA_MAX_DIST, 5);
  });

  it('switches LOD smoothly and clusters 3,200 ships into <= 64 groups at far star-system scale', () => {
    const spec = generateStarFleetStage(12, 777333);
    const { run } = solveStarFleetStage(spec);
    expect(run.ships).toBeGreaterThanOrEqual(2400);

    const shipBuf = new Float32Array(STAR_FLEET_MAX_SHIPS * 6);
    const clusterBuf = new Float32Array(STAR_FLEET_CLUSTER_CAP * 6);
    const count = computeFleetPositions(spec, run, 4.2, shipBuf);

    const closeBatch = buildFleetLodBatch(shipBuf, count, cameraDistanceForZoom(0.05), true, clusterBuf);
    expect(closeBatch.tier).toBe(0);
    expect(closeBatch.detailCount).toBeGreaterThan(0);
    expect(closeBatch.clusterCount).toBe(0);

    const midBatch = buildFleetLodBatch(shipBuf, count, cameraDistanceForZoom(0.45), true, clusterBuf);
    expect(midBatch.tier).toBe(1);
    expect(midBatch.detailCount).toBe(1);
    expect(midBatch.hullCount).toBe(count - 1);
    expect(midBatch.clusterCount).toBe(0);

    const farBatch = buildFleetLodBatch(shipBuf, count, cameraDistanceForZoom(0.95), true, clusterBuf);
    expect(farBatch.tier).toBe(2);
    expect(farBatch.detailCount).toBe(0);
    expect(farBatch.hullCount).toBe(0);
    expect(farBatch.clusterCount).toBeGreaterThan(0);
    expect(farBatch.clusterCount).toBeLessThanOrEqual(STAR_FLEET_CLUSTER_CAP);
    expect(selectFleetLod(30, false).label).toBe('closeup');
    expect(selectFleetLod(220, false).label).toBe('cluster');
  });

  it('reorganizes fractured planetary crust shards into a wider orbital satellite belt', () => {
    const spec = generateStarFleetStage(6, 314159);
    const shards = generateDebrisField(spec, 64);
    let meanStartR = 0;
    let meanBeltR = 0;
    for (const s of shards) {
      const [sx, sy, sz] = evaluateDebrisPosition(spec, s, 0, 0);
      const [bx, by, bz] = evaluateDebrisPosition(spec, s, 1, 5);
      meanStartR += Math.hypot(sx, sy, sz);
      meanBeltR += Math.hypot(bx, by, bz);
    }
    meanStartR /= shards.length;
    meanBeltR /= shards.length;
    expect(meanStartR).toBeCloseTo(spec.planetRadius * 0.96, 1);
    expect(meanBeltR).toBeGreaterThan(spec.planetRadius * 1.45);
  });

  it('scores a close call only when the storm covers the arc right behind an unharmed flight', () => {
    let seen = 0;
    for (let seed = 1; seed <= 60; seed += 1) {
      const spec = generateStarFleetStage(5, seed);
      const run = startStarFleetRun(spec);
      for (const s of spec.sectors) {
        for (const dir of [1, -1] as const) {
          const route = previewRoute(spec, run, s.index, dir);
          if (!route) continue;
          const next = applyFleetAction(spec, run, { type: 'deploy', sector: s.index, dir });
          const harmed = route.hits.length + route.bursts.length > 0;
          expect(next.closeCalls).toBe(harmed ? 0 : route.close);
          if (next.closeCalls > 0) seen += 1;
        }
      }
    }
    expect(seen).toBeGreaterThan(20);
  });

  it('never makes waiting for a close call worth more than the turn it costs', () => {
    expect(CLOSE_CALL_SCORE).toBeLessThan(150);
    expect(streakBonus(MAX_STREAK)).toBeLessThan(150);
    expect([0, 1, 2, 5, 9].map(streakBonus)).toEqual([0, 0, 30, 120, 120]);
  });

  it('grows the streak on unharmed locks and drops it after a hit or a wait', () => {
    let grew = 0;
    let broke = 0;
    for (let seed = 1; seed <= 40; seed += 1) {
      const spec = generateStarFleetStage(5, seed);
      let run = startStarFleetRun(spec);
      for (let k = 0; k < 5 && run.phase === 'active'; k += 1) {
        const route = spec.sectors.map((s) => bestRoute(spec, run, s.index)).find((r) => r !== null);
        if (!route) break;
        const next = applyFleetAction(spec, run, { type: 'deploy', sector: route.to, dir: route.dir });
        const harmed = route.hits.length + route.bursts.length > 0;
        expect(next.streak).toBe(harmed ? 0 : run.streak + 1);
        expect(next.streakScore).toBe(run.streakScore + (harmed ? 0 : streakBonus(run.streak + 1)));
        if (harmed) broke += 1;
        else grew += 1;
        run = next;
      }
      if (run.phase === 'active') expect(applyFleetAction(spec, run, { type: 'stabilize' }).streak).toBe(0);
    }
    expect(grew).toBeGreaterThan(20);
    expect(broke).toBeGreaterThan(0);
  });
});
