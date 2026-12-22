// 노을 슈트 / Dusk Suit: how the suit flies. One fixed step (1/60 s), no randomness, so a run replays exactly.
// Two ways to fly, and the feel of the game is the switch between them:
//   hover  palm jets hold you still in the air; the stick slides you around slowly and precisely.
//   boost  the back jets push you where you look, fast and wide, and burn the charge.
// Gravity is always there; the hover jets cancel it while you hold still, so letting go never drops you.
import { CEILING, type City, type Vec3 } from './city';

export const DT = 1 / 60;
export const RADIUS = 0.9;
export const HOVER_SPEED = 16;
export const STRAFE_SPEED = 12;
export const CLIMB_SPEED = 13;
export const BOOST_SPEED = 64;
export const SAFE_IMPACT = 13; // m/s into a wall that the suit shrugs off
export const CHARGE_DRAIN = 20; // per second of boost, out of 100
export const CHARGE_FILL = 16;

export interface Input {
  /** Stick: x strafes right, y moves forward. -1..1. */
  mx: number;
  my: number;
  /** Up (+) and down (-), -1..1. */
  lift: number;
  boost: boolean;
  /** Where the flyer looks: yaw 0 faces north (-z), positive turns left; pitch up is positive. */
  yaw: number;
  pitch: number;
}

export const IDLE: Input = { mx: 0, my: 0, lift: 0, boost: false, yaw: 0, pitch: 0 };

export interface Flyer {
  p: Vec3;
  v: Vec3;
  yaw: number;
  pitch: number;
  hull: number; // 100 = whole
  charge: number; // 0..100
  boosting: boolean;
  /** After the charge runs dry, boost stays off until it refills this far. */
  lockout: boolean;
  /** Seconds since boost was last held, for the refill delay. */
  rest: number;
}

export type Contact = { impact: number; ground: boolean; water: boolean } | null;

export function newFlyer(at: Vec3, yaw = 0): Flyer {
  return { p: { ...at }, v: { x: 0, y: 0, z: 0 }, yaw, pitch: 0, hull: 100, charge: 100, boosting: false, lockout: false, rest: 1 };
}

const clamp = (v: number, lo: number, hi: number) => (v < lo ? lo : v > hi ? hi : v);

/** Storm gusts: smooth, deterministic in time and place, so a replay meets the same wind. */
export function wind(strength: number, t: number, p: Vec3, out: Vec3): Vec3 {
  if (strength <= 0) { out.x = 0; out.y = 0; out.z = 0; return out; }
  const gust = 0.55 + 0.45 * Math.sin(t * 0.37) * Math.sin(t * 0.11 + 1.3);
  const swirl = Math.sin(p.x * 0.006 + t * 0.21) + Math.cos(p.z * 0.005 - t * 0.17);
  const lift = Math.min(1, p.y / 60); // the wind is stronger above the rooftops
  out.x = strength * gust * (0.8 + 0.35 * swirl) * (0.45 + 0.55 * lift);
  out.z = strength * gust * 0.45 * Math.sin(t * 0.23 + p.x * 0.004) * (0.45 + 0.55 * lift);
  out.y = strength * 0.12 * Math.sin(t * 0.9 + p.z * 0.01);
  return out;
}

const scratch: number[] = [];
const gust: Vec3 = { x: 0, y: 0, z: 0 };

/** Advance the flyer by one step. Returns the hardest contact this step, or null. */
export function step(f: Flyer, input: Input, city: City, t: number): Contact {
  f.yaw = input.yaw;
  f.pitch = clamp(input.pitch, -1.35, 1.35);
  const sy = Math.sin(f.yaw), cy = Math.cos(f.yaw);
  const fx = -sy, fz = -cy; // forward on the ground
  const rx = cy, rz = -sy; // right
  const mx = clamp(input.mx, -1, 1), my = clamp(input.my, -1, 1), lift = clamp(input.lift, -1, 1);

  const wantsBoost = input.boost && !f.lockout && f.charge > 0;
  f.boosting = wantsBoost;
  let tx: number, ty: number, tz: number, gain: number, cap: number;
  if (wantsBoost) {
    const cp = Math.cos(f.pitch), sp = Math.sin(f.pitch);
    const push = BOOST_SPEED * (my < -0.2 ? 0.45 : 1);
    tx = fx * cp * push + rx * mx * 10;
    tz = fz * cp * push + rz * mx * 10;
    ty = sp * push + lift * 10;
    gain = 1.5; cap = 42;
    f.charge = Math.max(0, f.charge - CHARGE_DRAIN * DT);
    f.rest = 0;
    if (f.charge <= 0) f.lockout = true;
  } else {
    tx = fx * my * HOVER_SPEED + rx * mx * STRAFE_SPEED;
    tz = fz * my * HOVER_SPEED + rz * mx * STRAFE_SPEED;
    ty = lift * CLIMB_SPEED;
    gain = 3.2; cap = 30;
    f.rest += DT;
    if (f.rest > 0.45) f.charge = Math.min(100, f.charge + CHARGE_FILL * DT);
    if (f.lockout && f.charge >= 25) f.lockout = false;
  }
  // Steer the velocity toward the wanted one with a capped push: quick, but with weight.
  let ax = (tx - f.v.x) * gain, ay = (ty - f.v.y) * gain, az = (tz - f.v.z) * gain;
  const mag = Math.hypot(ax, ay, az);
  if (mag > cap) { ax *= cap / mag; ay *= cap / mag; az *= cap / mag; }
  wind(city.def.wind, t, f.p, gust);
  f.v.x += (ax + gust.x) * DT;
  f.v.y += (ay + gust.y) * DT;
  f.v.z += (az + gust.z) * DT;
  f.p.x += f.v.x * DT;
  f.p.y += f.v.y * DT;
  f.p.z += f.v.z * DT;

  return collide(f, city);
}

/** Push the flyer out of anything it went into and bounce. Returns the hardest contact. */
export function collide(f: Flyer, city: City): Contact {
  let worst: Contact = null;
  const hit = (nx: number, ny: number, nz: number, ground: boolean, water: boolean) => {
    const vn = f.v.x * nx + f.v.y * ny + f.v.z * nz;
    if (vn >= 0) return;
    const impact = -vn;
    // Lose the speed into the wall, keep most of the speed along it, and spring back a little.
    const bounce = impact > SAFE_IMPACT ? 0.35 : 0.05;
    f.v.x -= (1 + bounce) * vn * nx;
    f.v.y -= (1 + bounce) * vn * ny;
    f.v.z -= (1 + bounce) * vn * nz;
    const keep = impact > SAFE_IMPACT ? 0.6 : 0.92;
    f.v.x *= keep; f.v.y *= ny > 0.5 ? 1 : keep; f.v.z *= keep;
    if (!worst || impact > worst.impact) worst = { impact, ground, water };
  };

  for (const k of city.near(f.p.x, f.p.z, RADIUS + 1, scratch)) {
    const b = city.boxes[k];
    const cx = clamp(f.p.x, b.x - b.hx, b.x + b.hx);
    const cyy = clamp(f.p.y, b.y0, b.y1);
    const cz = clamp(f.p.z, b.z - b.hz, b.z + b.hz);
    let dx = f.p.x - cx, dy = f.p.y - cyy, dz = f.p.z - cz;
    const d2 = dx * dx + dy * dy + dz * dz;
    if (d2 >= RADIUS * RADIUS) continue;
    let d = Math.sqrt(d2);
    if (d < 1e-6) {
      // Centre inside the box: leave by the nearest face.
      const faces = [
        [b.x + b.hx - f.p.x, 1, 0, 0], [f.p.x - (b.x - b.hx), -1, 0, 0],
        [b.y1 - f.p.y, 0, 1, 0], [f.p.y - b.y0, 0, -1, 0],
        [b.z + b.hz - f.p.z, 0, 0, 1], [f.p.z - (b.z - b.hz), 0, 0, -1],
      ];
      faces.sort((p, q) => p[0] - q[0]);
      const [depth, nx, ny, nz] = faces[0];
      dx = nx; dy = ny; dz = nz; d = -depth;
    } else { dx /= d; dy /= d; dz /= d; }
    const push = RADIUS - d;
    f.p.x += dx * push; f.p.y += dy * push; f.p.z += dz * push;
    hit(dx, dy, dz, false, false);
  }

  if (f.p.y < RADIUS) {
    f.p.y = RADIUS;
    hit(0, 1, 0, true, city.isWater(f.p.x, f.p.z));
  }
  if (f.p.y > CEILING) { f.p.y = CEILING; if (f.v.y > 0) f.v.y = 0; }
  // The city's edge: a soft wall of air that turns you back.
  const edge = city.half + 120;
  for (const axis of ['x', 'z'] as const) {
    if (f.p[axis] > edge) { f.p[axis] = edge; if (f.v[axis] > 0) f.v[axis] *= -0.3; }
    if (f.p[axis] < -edge) { f.p[axis] = -edge; if (f.v[axis] < 0) f.v[axis] *= -0.3; }
  }
  return worst;
}

/** Hull lost for a contact of this speed. */
export function damageFor(impact: number): number {
  return impact <= SAFE_IMPACT ? 0 : (impact - SAFE_IMPACT) * 2.1;
}

export const speedOf = (f: Flyer) => Math.hypot(f.v.x, f.v.y, f.v.z);
