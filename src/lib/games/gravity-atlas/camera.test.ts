import { describe, expect, it } from 'vitest';
import { OrbitalCameraRig, type OrbitalCameraState } from './camera';

const baseState = (overrides: Partial<OrbitalCameraState> = {}): OrbitalCameraState => ({
  focus: { x: 0, y: 0 },
  distance: 60,
  azimuth: 0.6,
  polar: 0.95,
  lift: 0,
  drift: 0,
  ...overrides,
});

const advance = (rig: OrbitalCameraRig, seconds: number, dt = 1 / 60): void => {
  const steps = Math.round(seconds / dt);
  for (let i = 0; i < steps; i += 1) rig.update(dt);
};

describe('OrbitalCameraRig', () => {
  it('starts at the requested pose and uses the orbital plane', () => {
    const rig = new OrbitalCameraRig(
      baseState({ focus: { x: 10, y: 20 }, distance: 30, azimuth: 0.5, polar: 1, lift: 0.2 }),
    );
    expect(rig.pose).toMatchObject({
      focus: { x: 10, y: 20 },
      distance: 30,
      azimuth: 0.5,
      polar: 1,
      lift: 0.2,
      drift: 0,
    });
    const pose = rig.cameraPose();
    const sinPolar = Math.sin(1);
    expect(pose.position.x).toBeCloseTo(10 + 30 * sinPolar * Math.sin(0.5), 10);
    expect(pose.position.y).toBeCloseTo(30 * Math.cos(1), 10);
    expect(pose.position.z).toBeCloseTo(-20 + 30 * sinPolar * Math.cos(0.5), 10);
    expect(pose.lookAt).toMatchObject({ x: 10, y: 6, z: -20 });
  });

  it('clamps the initial distance and polar', () => {
    const rig = new OrbitalCameraRig(baseState({ distance: 1, polar: 5 }));
    expect(rig.pose.distance).toBe(4);
    expect(rig.pose.polar).toBe(1.45);
  });

  it('moves toward a framed goal without overshooting', () => {
    const rig = new OrbitalCameraRig(baseState());
    rig.frame(100, 0, 120);
    const start = rig.pose;
    advance(rig, 0.5);
    const mid = rig.pose;
    expect(mid.focus.x).toBeGreaterThan(start.focus.x);
    expect(mid.focus.x).toBeLessThanOrEqual(100);
    expect(mid.distance).toBeGreaterThan(start.distance);
    expect(mid.distance).toBeLessThanOrEqual(120);
    advance(rig, 5);
    expect(rig.pose.focus.x).toBeCloseTo(100, 6);
    expect(rig.pose.distance).toBeCloseTo(120, 6);
  });

  it('follows a moving target with interpolation', () => {
    const rig = new OrbitalCameraRig(baseState());
    rig.follow(40, -12);
    advance(rig, 8);
    expect(rig.pose.focus.x).toBeCloseTo(40, 6);
    expect(rig.pose.focus.y).toBeCloseTo(-12, 6);
  });

  it('snaps views when asked and clamps polar', () => {
    const rig = new OrbitalCameraRig(baseState());
    rig.view(1.2, 0.05, true);
    expect(rig.pose.azimuth).toBe(1.2);
    expect(rig.pose.polar).toBe(0.12);

    const other = new OrbitalCameraRig(baseState());
    other.view(2.0, 2.0);
    advance(other, 0.1);
    expect(other.pose.azimuth).toBeGreaterThan(0.6);
    expect(other.pose.azimuth).toBeLessThan(2.0);
    expect(other.pose.polar).toBeGreaterThan(0.95);
    expect(other.pose.polar).toBeLessThanOrEqual(1.45);
  });

  it('zooms the goal and clamps to the distance limits', () => {
    const rig = new OrbitalCameraRig(baseState());
    rig.zoom(2);
    advance(rig, 8);
    expect(rig.pose.distance).toBeCloseTo(120, 6);

    rig.zoom(0.001);
    advance(rig, 8);
    expect(rig.pose.distance).toBeCloseTo(4, 6);
  });

  it('adds orbit input to the goal and leaves the current pose until it updates', () => {
    const rig = new OrbitalCameraRig(baseState());
    rig.orbit(0.4, 0.2);
    expect(rig.pose.azimuth).toBe(0.6);
    expect(rig.pose.polar).toBe(0.95);
    advance(rig, 8);
    expect(rig.pose.azimuth).toBeCloseTo(1.0, 6);
    expect(rig.pose.polar).toBeCloseTo(1.15, 6);
  });

  it('drifts the goal but not the pose under reduced motion', () => {
    const rig = new OrbitalCameraRig(baseState());
    rig.setDrift(0.5);
    advance(rig, 1);
    expect(rig.pose.azimuth).toBeGreaterThan(0.6);

    const still = new OrbitalCameraRig(baseState());
    still.setReducedMotion(true);
    still.setDrift(0.5);
    advance(still, 1);
    expect(still.pose.azimuth).toBe(0.6);
  });

  it('ignores non-finite or non-positive time steps', () => {
    const rig = new OrbitalCameraRig(baseState());
    rig.frame(100, 0, 120);
    const before = rig.pose;
    rig.update(Number.NaN);
    rig.update(-1);
    rig.update(Infinity);
    expect(rig.pose).toEqual(before);
  });

  it('survives a large frame without non-finite values', () => {
    const rig = new OrbitalCameraRig(baseState());
    rig.frame(1000, -500, 2000);
    rig.update(10);
    expect(Number.isFinite(rig.pose.focus.x)).toBe(true);
    expect(Number.isFinite(rig.pose.distance)).toBe(true);
    expect(rig.pose.distance).toBeCloseTo(2000, 6);
  });
});