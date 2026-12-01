// Peak Ski skier physics (2026-12-01). A game model, not a ski simulator: slope gravity, carving grip,
// snow friction, air drag, take-off over rolls, landings, and falls. Constants were tuned by hand so a
// 30 degree face tops out near 110 km/h upright and near 140 km/h in a tuck.
import type { Ground, Tree } from './terrain';

export interface SkiInput { steer: number; brake: boolean; tuck: boolean }

export interface Skier {
  x: number; z: number; y: number;
  vx: number; vz: number; vy: number;
  heading: number;
  air: boolean; airTime: number;
  /** Seconds left in a fall; steering is off while it runs. */
  tumble: number;
  /** Sideways speed scrubbed off this step (m/s per second): drives spray and the carving sound. */
  slip: number;
  /** -1..1, body lean into the turn, for the model and the camera. */
  lean: number;
  onRock: boolean;
  t: number; dist: number; top: number; airBest: number; falls: number;
  startY: number;
}

export type SkiEvent = 'takeoff' | 'land' | 'hardLand' | 'crashTree' | 'crashLand' | 'rock';

export const SKI = {
  G: 9.81, MU: 0.025, MU_BRAKE: 0.5, MU_ROCK: 0.42, MU_FALL: 0.55,
  DRAG: 0.0042, DRAG_TUCK: 0.0022, DRAG_BRAKE: 0.009,
  GRIP: 6, GRIP_BRAKE: 2.4, TURN: 1.9, PUSH: 2.6, PUSH_BELOW: 7,
  LAND_CRASH: 12.5, AIR_MIN: 0.22, ROCK_NY: 0.6,
} as const;

export function startSkier(hf: Ground, x: number, z: number, heading: number): Skier {
  const y = hf.heightAt(x, z);
  return { x, z, y, vx: Math.cos(heading) * 2, vz: Math.sin(heading) * 2, vy: 0, heading, air: false, airTime: 0, tumble: 0, slip: 0, lean: 0, onRock: false, t: 0, dist: 0, top: 0, airBest: 0, falls: 0, startY: y };
}

export const speedOf = (s: Skier) => Math.hypot(s.vx, s.vz);

/** Advances one step in place and returns what happened, for sound, haptics and effects. */
export function stepSkier(s: Skier, hf: Ground, input: SkiInput, dt: number, treeAt?: (x: number, z: number) => Tree | null): SkiEvent[] {
  const ev: SkiEvent[] = [];
  const { G } = SKI;
  const steer = s.tumble > 0 ? 0 : Math.max(-1, Math.min(1, input.steer));
  const brake = input.brake && s.tumble <= 0;
  const v0 = Math.hypot(s.vx, s.vz);
  s.lean += ((s.air ? 0 : steer * Math.min(1, v0 / 9)) - s.lean) * Math.min(1, dt * 7);
  s.slip = 0;

  if (!s.air) {
    const [gx, gz] = hf.gradient(s.x, s.z);
    const ny = 1 / Math.hypot(gx, 1, gz);
    s.onRock = ny < SKI.ROCK_NY;
    if (s.tumble > 0) s.heading = v0 > 0.5 ? Math.atan2(s.vz, s.vx) : s.heading;
    else s.heading += (steer * SKI.TURN * dt) / (1 + v0 / 24);
    const k = G / (1 + gx * gx + gz * gz);
    let vx = s.vx - gx * k * dt, vz = s.vz - gz * k * dt;
    const dx = Math.cos(s.heading), dz = Math.sin(s.heading);
    const par = vx * dx + vz * dz;
    let px = vx - par * dx, pz = vz - par * dz;
    const side0 = Math.hypot(px, pz);
    const keep = Math.exp(-(s.tumble > 0 ? 0.6 : brake ? SKI.GRIP_BRAKE : SKI.GRIP) * dt);
    px *= keep; pz *= keep;
    s.slip = (side0 * (1 - keep)) / dt;
    let along = par;
    // Poling / skating on the flats so a run never dies on a glacier bench.
    if (!brake && s.tumble <= 0 && along < SKI.PUSH_BELOW) along += SKI.PUSH * dt;
    if (along < -0.5 && s.tumble <= 0) s.heading = Math.atan2(vz, vx); // sliding backwards: swing the skis round
    vx = along * dx + px; vz = along * dz + pz;
    let v = Math.hypot(vx, vz);
    const mu = s.tumble > 0 ? SKI.MU_FALL : brake ? SKI.MU_BRAKE : s.onRock ? SKI.MU_ROCK : SKI.MU;
    const drag = brake ? SKI.DRAG_BRAKE : input.tuck ? SKI.DRAG_TUCK : SKI.DRAG;
    const nv = Math.max(0, v - (mu * G * ny + drag * v * v) * dt);
    if (v > 0) { vx *= nv / v; vz *= nv / v; }
    if (brake) s.slip += (v - nv) / dt;
    v = nv;
    if (s.onRock && v > 6 && s.tumble <= 0) ev.push('rock');

    const nx = s.x + vx * dt, nz = s.z + vz * dt;
    const h1 = hf.heightAt(nx, nz);
    const vg = (h1 - s.y) / dt; // vertical speed needed to stay on the snow
    // Take off when the ground drops away faster than a free fall would follow it.
    if (v > 9 && s.tumble <= 0 && vg < s.vy - G * dt - 0.12) {
      s.air = true; s.airTime = 0;
      s.vy -= G * dt;
      s.y += s.vy * dt;
    } else {
      s.y = h1; s.vy = vg;
    }
    s.x = nx; s.z = nz; s.vx = vx; s.vz = vz;
    s.dist += v * dt;

    if (treeAt && s.tumble <= 0 && v > 3 && treeAt(s.x, s.z)) {
      s.tumble = 1.5; s.falls++;
      s.vx *= -0.15; s.vz *= -0.15;
      ev.push('crashTree');
    }
  } else {
    const v = Math.hypot(s.vx, s.vz);
    const nv = Math.max(0, v - SKI.DRAG * 0.7 * v * v * dt);
    if (v > 0) { s.vx *= nv / v; s.vz *= nv / v; }
    s.heading += steer * 0.5 * dt; // a little air steer so you can set up the landing
    s.vy -= G * dt;
    s.x += s.vx * dt; s.z += s.vz * dt; s.y += s.vy * dt;
    // Hops shorter than AIR_MIN are just the skis skipping over a roll: no events, no penalty.
    if (s.airTime < SKI.AIR_MIN && s.airTime + dt >= SKI.AIR_MIN) ev.push('takeoff');
    s.airTime += dt;
    s.dist += nv * dt;
    const h = hf.heightAt(s.x, s.z);
    if (s.y <= h) {
      const [gx, gz] = hf.gradient(s.x, s.z);
      const vg = gx * s.vx + gz * s.vz; // vertical speed of the slope under this heading
      const impact = vg - s.vy;
      s.y = h; s.vy = vg; s.air = false;
      if (s.airTime < SKI.AIR_MIN) { /* a skip, not a jump */ }
      else if (s.airTime > s.airBest) s.airBest = s.airTime;
      if (s.airTime < SKI.AIR_MIN) { /* keep speed */ }
      else if (impact > SKI.LAND_CRASH) {
        s.tumble = 1.7; s.falls++;
        s.vx *= 0.45; s.vz *= 0.45;
        ev.push('crashLand');
      } else {
        const lose = Math.min(0.22, Math.max(0, impact) * 0.012);
        s.vx *= 1 - lose; s.vz *= 1 - lose;
        ev.push(impact > 6 ? 'hardLand' : 'land');
      }
    }
  }

  if (s.tumble > 0) s.tumble = Math.max(0, s.tumble - dt);
  const v = Math.hypot(s.vx, s.vz);
  if (v > s.top) s.top = v;
  s.t += dt;
  return ev;
}
