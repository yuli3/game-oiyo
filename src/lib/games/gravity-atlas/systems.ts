// Gravity Atlas: the four star systems. Units are the simulation's own (G = 1): a low orbit takes a few seconds,
// a transfer to a moon takes about twenty.
import type { BodyInit } from './sim';

export type BodyKind = 'terra' | 'moon' | 'gas' | 'ice' | 'lava' | 'desert' | 'star' | 'blackhole';

export interface BodyDef {
  id: string;
  kind: BodyKind;
  mass: number;
  radius: number;
  /** Index of the body it orbits, or -1 for the centre. `pair` bodies orbit their common centre with the previous body. */
  parent: number;
  distance: number;
  /** Starting angle in turns (0..1). */
  phase: number;
  /** Seed for the procedural surface, and a hue shift for stars and giants. */
  seed: number;
  rings?: { inner: number; outer: number };
  /** Dust disc simulated as particles. */
  disc?: { inner: number; outer: number; share: number };
}

export interface SystemDef {
  id: 'cradle' | 'twins' | 'giant' | 'maw';
  bodies: BodyDef[];
  /** The ship starts on a circular orbit around this body. */
  home: number;
  parkRadius: number;
  /** How far the camera may pull back, and where "lost in deep space" begins. */
  extent: number;
  /** Nebula tint seed for the sky. */
  sky: number;
}

export const SYSTEMS: Record<SystemDef['id'], SystemDef> = {
  cradle: {
    id: 'cradle',
    home: 0,
    parkRadius: 6.5,
    extent: 130,
    sky: 1,
    bodies: [
      { id: 'aria', kind: 'terra', mass: 1000, radius: 4, parent: -1, distance: 0, phase: 0, seed: 11 },
      { id: 'pip', kind: 'ice', mass: 4, radius: 0.9, parent: 0, distance: 28, phase: 0.62, seed: 5 },
      { id: 'lune', kind: 'moon', mass: 12, radius: 1.3, parent: 0, distance: 60, phase: 0.18, seed: 23 },
    ],
  },
  twins: {
    id: 'twins',
    home: 2,
    parkRadius: 3.4,
    extent: 420,
    sky: 2,
    bodies: [
      { id: 'amber', kind: 'star', mass: 900, radius: 6, parent: -1, distance: 0, phase: 0, seed: 0.08 },
      { id: 'azure', kind: 'star', mass: 500, radius: 4.6, parent: 0, distance: 46, phase: 0.5, seed: 0.6 },
      { id: 'haven', kind: 'desert', mass: 30, radius: 2, parent: -1, distance: 150, phase: 0.75, seed: 41 },
      { id: 'vesper', kind: 'gas', mass: 60, radius: 2.6, parent: -1, distance: 250, phase: 0.02, seed: 0.72 },
    ],
  },
  giant: {
    id: 'giant',
    home: 3,
    parkRadius: 3,
    extent: 220,
    sky: 3,
    bodies: [
      { id: 'halcyon', kind: 'gas', mass: 3000, radius: 10, parent: -1, distance: 0, phase: 0, seed: 0.1, rings: { inner: 14, outer: 25 }, disc: { inner: 14.5, outer: 24.5, share: 1 } },
      { id: 'ember', kind: 'lava', mass: 4, radius: 1.1, parent: 0, distance: 36, phase: 0.4, seed: 7 },
      { id: 'glass', kind: 'ice', mass: 8, radius: 1.4, parent: 0, distance: 56, phase: 0.9, seed: 19 },
      { id: 'tide', kind: 'terra', mass: 14, radius: 1.8, parent: 0, distance: 86, phase: 0.25, seed: 63 },
      { id: 'far', kind: 'moon', mass: 5, radius: 1.2, parent: 0, distance: 130, phase: 0.55, seed: 77 },
    ],
  },
  maw: {
    id: 'maw',
    home: 2,
    parkRadius: 3.4,
    extent: 460,
    sky: 4,
    bodies: [
      { id: 'maw', kind: 'blackhole', mass: 6000, radius: 5, parent: -1, distance: 0, phase: 0, seed: 0, disc: { inner: 10, outer: 30, share: 1 } },
      { id: 'lantern', kind: 'star', mass: 240, radius: 4.5, parent: 0, distance: 120, phase: 0.35, seed: 0.55 },
      { id: 'vigil', kind: 'terra', mass: 30, radius: 2, parent: 0, distance: 200, phase: 0.8, seed: 91 },
    ],
  },
};

/** Circular starting orbits, then shifted so the system's centre of mass sits still at the origin. */
export function buildBodies(system: SystemDef): BodyInit[] {
  const out: BodyInit[] = [];
  system.bodies.forEach((def, i) => {
    const angle = def.phase * Math.PI * 2;
    if (def.parent < 0 && def.distance === 0) {
      out.push({ x: 0, y: 0, vx: 0, vy: 0, mass: def.mass, radius: def.radius });
      return;
    }
    // Bodies with no parent circle everything listed before them (a planet around both suns).
    const inner = def.parent < 0 ? out.slice(0, i) : [out[def.parent]];
    const mass = inner.reduce((sum, b) => sum + b.mass, 0);
    const cx = inner.reduce((sum, b) => sum + b.x * b.mass, 0) / mass;
    const cy = inner.reduce((sum, b) => sum + b.y * b.mass, 0) / mass;
    const cvx = inner.reduce((sum, b) => sum + b.vx * b.mass, 0) / mass;
    const cvy = inner.reduce((sum, b) => sum + b.vy * b.mass, 0) / mass;
    // Two-body circular speed of the separation vector; the parent's own share is taken out by the recentring below.
    const v = Math.sqrt((mass + def.mass) / def.distance);
    out.push({
      x: cx + Math.cos(angle) * def.distance,
      y: cy + Math.sin(angle) * def.distance,
      vx: cvx - Math.sin(angle) * v,
      vy: cvy + Math.cos(angle) * v,
      mass: def.mass,
      radius: def.radius,
    });
  });
  const total = out.reduce((sum, b) => sum + b.mass, 0);
  const cx = out.reduce((sum, b) => sum + b.x * b.mass, 0) / total;
  const cy = out.reduce((sum, b) => sum + b.y * b.mass, 0) / total;
  const cvx = out.reduce((sum, b) => sum + b.vx * b.mass, 0) / total;
  const cvy = out.reduce((sum, b) => sum + b.vy * b.mass, 0) / total;
  return out.map((b) => ({ ...b, x: b.x - cx, y: b.y - cy, vx: b.vx - cvx, vy: b.vy - cvy }));
}

/** The ship's parking orbit: counter-clockwise around the home body, starting on its sunward... well, +x side. */
export function shipStart(system: SystemDef, bodies: readonly BodyInit[]): { x: number; y: number; vx: number; vy: number } {
  const home = bodies[system.home];
  const v = Math.sqrt(home.mass / system.parkRadius);
  return { x: home.x + system.parkRadius, y: home.y, vx: home.vx, vy: home.vy + v };
}
