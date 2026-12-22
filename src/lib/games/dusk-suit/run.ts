// 노을 슈트 / Dusk Suit: one flight through one stage (or a free flight). Pure and deterministic:
// the same inputs give the same flight, which is what the bot test and the par solver rely on.
import { cityFor, type City, type DistrictId, type Vec3 } from './city';
import { damageFor, DT, newFlyer, speedOf, step, type Flyer, type Input } from './physics';
import { dronePos, starsFor, type Goal, type Stage } from './stages';

export type RunStatus = 'flying' | 'cleared' | 'crashed' | 'timeout';

/** Seconds of steady hover on a spot to pick someone up or set them down. */
export const HOLD = 0.9;
/** Hover counts as steady below this speed. */
export const HOLD_SPEED = 6;

export type RunEvent =
  | { type: 'ring'; index: number }
  | { type: 'pickup'; index: number }
  | { type: 'drop'; index: number }
  | { type: 'tag' }
  | { type: 'bump'; impact: number; damage: number; ground: boolean; water: boolean }
  | { type: 'boost' }
  | { type: 'dry' }
  | { type: 'cleared'; seconds: number; stars: 1 | 2 | 3; hull: number }
  | { type: 'crashed' }
  | { type: 'timeout' };

export class Run {
  readonly city: City;
  readonly stage: Stage | null;
  readonly flyer: Flyer;
  status: RunStatus = 'flying';
  goal = 0;
  hold = 0;
  t = 0;
  carrying = false;
  readonly drone: Vec3 = { x: 0, y: 0, z: 0 };
  private wasBoosting = false;
  private wasLocked = false;

  constructor(stage: Stage | null, district?: DistrictId) {
    this.stage = stage;
    this.city = cityFor(stage ? stage.district : district ?? 'river');
    const s = this.city.start;
    this.flyer = newFlyer(s, 0);
    if (stage) {
      // Face the first goal.
      const g = stage.goals[0];
      const to = g.type === 'tag' ? g.path[0] : g.p;
      this.flyer.yaw = Math.atan2(-(to.x - s.x), -(to.z - s.z));
      if (g.type === 'tag') dronePos(g, 0, this.drone);
    }
  }

  get current(): Goal | null {
    return this.stage && this.goal < this.stage.goals.length ? this.stage.goals[this.goal] : null;
  }

  /** Where the current goal is right now (the drone moves). */
  target(out: Vec3 = { x: 0, y: 0, z: 0 }): Vec3 | null {
    const g = this.current;
    if (!g) return null;
    if (g.type === 'tag') { out.x = this.drone.x; out.y = this.drone.y; out.z = this.drone.z; return out; }
    out.x = g.p.x; out.y = g.p.y; out.z = g.p.z;
    return out;
  }

  tick(input: Input): RunEvent[] {
    const events: RunEvent[] = [];
    if (this.status !== 'flying') return events;
    const f = this.flyer;
    const contact = step(f, input, this.city, this.t);
    this.t += DT;
    if (f.boosting && !this.wasBoosting) events.push({ type: 'boost' });
    if (f.lockout && !this.wasLocked) events.push({ type: 'dry' });
    this.wasBoosting = f.boosting;
    this.wasLocked = f.lockout;

    if (contact) {
      const damage = damageFor(contact.impact);
      if (damage > 0) {
        f.hull = Math.max(0, f.hull - damage);
        events.push({ type: 'bump', impact: contact.impact, damage, ground: contact.ground, water: contact.water });
        if (f.hull <= 0) {
          this.status = 'crashed';
          events.push({ type: 'crashed' });
          return events;
        }
      }
    }

    const stage = this.stage;
    if (!stage) return events;
    const g = this.current;
    if (g) {
      if (g.type === 'ring') {
        const d = Math.hypot(f.p.x - g.p.x, f.p.y - g.p.y, f.p.z - g.p.z);
        if (d < g.r) { events.push({ type: 'ring', index: this.goal }); this.goal += 1; }
      } else if (g.type === 'tag') {
        dronePos(g, this.t, this.drone);
        const d = Math.hypot(f.p.x - this.drone.x, f.p.y - this.drone.y, f.p.z - this.drone.z);
        if (d < g.r) { events.push({ type: 'tag' }); this.goal += 1; }
      } else {
        const d = Math.hypot(f.p.x - g.p.x, f.p.y - g.p.y, f.p.z - g.p.z);
        if (d < g.r && speedOf(f) < HOLD_SPEED) this.hold += DT; else this.hold = Math.max(0, this.hold - DT * 2);
        if (this.hold >= HOLD) {
          this.hold = 0;
          if (g.type === 'pickup') { this.carrying = true; events.push({ type: 'pickup', index: this.goal }); }
          else { this.carrying = false; events.push({ type: 'drop', index: this.goal }); }
          this.goal += 1;
        }
      }
    }
    if (this.goal >= stage.goals.length) {
      this.status = 'cleared';
      const seconds = Math.round(this.t * 100) / 100;
      events.push({ type: 'cleared', seconds, stars: starsFor(seconds, stage.par), hull: Math.round(f.hull) });
    } else if (this.t >= stage.limit) {
      this.status = 'timeout';
      events.push({ type: 'timeout' });
    }
    return events;
  }
}
