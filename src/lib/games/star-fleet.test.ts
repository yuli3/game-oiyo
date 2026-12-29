import { describe, expect, it } from 'vitest';
import {
  CAMERA_MAX_DIST,
  CAMERA_MIN_DIST,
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
  hazardsAtPulse,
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
    expect(s1a.sectors.map((s) => s.preferredFormation)).not.toEqual(s1c.sectors.map((s) => s.preferredFormation));

    expect(s1a.sectorCount).toBeLessThan(s12.sectorCount);
    expect(s1a.targetShips).toBeLessThan(s12.targetShips);
    expect(s12.targetShips).toBe(STAR_FLEET_MAX_SHIPS);
    expect(s1a.hazardCount).toBeLessThan(s12.hazardCount);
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

  it('penalizes deploying directly into a telegraphed hazard arc', () => {
    const spec = generateStarFleetStage(3, 555111);
    const run0 = startStarFleetRun(spec);
    const hazardSector = hazardsAtPulse(spec, 0)[0]!;
    const after = applyFleetAction(spec, run0, { type: 'deploy', sector: hazardSector });

    expect(after.hull).toBeLessThan(run0.hull);
    expect(after.locked[hazardSector]).toBe(false);
    expect(after.lastEvent).toBe('hazard_hit');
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
    expect(midBatch.hullCount).toBe(count);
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
});
