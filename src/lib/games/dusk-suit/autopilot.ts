// 노을 슈트 / Dusk Suit: the autopilot. It flies the stages with the same inputs a player has, and is used
// to prove every stage can be cleared (tests), to set par times (scripts/dusk-suit/solve.ts), and for the
// title-screen fly-by. It is careful, not clever: when the straight line is blocked it climbs above the roofs,
// crosses, and comes straight down, so a quick player who threads the streets beats it.
import type { Vec3 } from './city';
import { BOOST_SPEED, type Input } from './physics';
import type { Run } from './run';
import type { Goal } from './stages';

interface Waypoint { p: Vec3; corner: number; stop: boolean }

const BRAKE = 13; // m/s² the bot plans its stops with (the suit can do more)
const MARGIN = 14; // metres above the highest roof on a crossing

export class Autopilot {
  private queue: Waypoint[] = [];
  private planned = -1;
  private loopIndex = 0;
  private readonly tmp: Vec3 = { x: 0, y: 0, z: 0 };
  private burning = false;

  private plan(run: Run, goal: Goal) {
    const city = run.city;
    const p = run.flyer.p;
    this.queue = [];
    const to = goal.type === 'tag' ? nearestCorner(goal.path, p) : goal.p;
    if (goal.type === 'tag') this.loopIndex = goal.path.indexOf(to);
    const stop = goal.type === 'pickup' || goal.type === 'drop';
    if (city.segmentClear(p, to, 3.2)) {
      this.queue.push({ p: to, corner: stop ? 0 : 14, stop });
      return;
    }
    const cruise = Math.max(p.y, to.y, city.highestAlong(p, to, 16) + MARGIN);
    this.queue.push({ p: { x: p.x, y: cruise, z: p.z }, corner: 6, stop: false });
    this.queue.push({ p: { x: to.x, y: cruise, z: to.z }, corner: 5, stop: false });
    this.queue.push({ p: to, corner: stop ? 0 : 10, stop });
  }

  input(run: Run): Input {
    const f = run.flyer;
    const goal = run.current;
    if (!goal) return { mx: 0, my: 0, lift: 0, boost: false, yaw: f.yaw, pitch: 0 };
    if (this.planned !== run.goal) { this.planned = run.goal; this.plan(run, goal); }

    // Chasing: once on the loop, go corner to corner the way the drone goes, and lunge when it is close.
    if (goal.type === 'tag') {
      const drone = run.target(this.tmp)!;
      const d = Math.hypot(drone.x - f.p.x, drone.y - f.p.y, drone.z - f.p.z);
      if (d < 45 && run.city.segmentClear(f.p, drone, 2.5)) return this.steer(run, { p: { ...drone }, corner: 40, stop: false }, true);
      if (this.queue.length === 0) {
        this.loopIndex = (this.loopIndex + 1) % goal.path.length;
        this.queue.push({ p: goal.path[this.loopIndex], corner: 9, stop: false });
      }
    }

    let w = this.queue[0];
    while (w) {
      const d = Math.hypot(w.p.x - f.p.x, w.p.y - f.p.y, w.p.z - f.p.z);
      const reach = w.stop ? 1.2 : Math.max(2.5, Math.min(7, 1.5 + w.corner * 0.35));
      if (d > reach || (w.stop && this.queue.length === 1)) break;
      this.queue.shift();
      w = this.queue[0];
    }
    if (!w) return { mx: 0, my: 0, lift: 0, boost: false, yaw: f.yaw, pitch: 0 };
    return this.steer(run, w);
  }

  private steer(run: Run, w: Waypoint, sprint = false): Input {
    const f = run.flyer;
    const dx = w.p.x - f.p.x, dy = w.p.y - f.p.y, dz = w.p.z - f.p.z;
    const dist = Math.hypot(dx, dy, dz);
    const speed = Math.min(BOOST_SPEED, Math.sqrt(w.corner * w.corner + 2 * BRAKE * Math.max(0, dist - 0.6)));
    const k = dist > 1e-6 ? speed / dist : 0;
    const vx = dx * k, vy = dy * k, vz = dz * k;
    const h = Math.hypot(vx, vz);
    const yaw = h > 0.5 ? Math.atan2(-vx, -vz) : f.yaw;
    const pitch = Math.atan2(vy, Math.max(1e-6, h));
    const now = Math.hypot(f.v.x, f.v.y, f.v.z);
    // Boost in long pulses: every tap restarts the refill delay, so short taps would starve the charge.
    const want = speed > 22 && now < speed - 2 && (dist > 30 || sprint) && !f.lockout;
    this.burning = want && (this.burning ? f.charge > 2 : f.charge > (sprint ? 8 : 40));
    const boost = this.burning;
    if (boost) return { mx: 0, my: 1, lift: 0, boost: true, yaw, pitch };
    return { mx: 0, my: Math.min(1, h / 16), lift: Math.max(-1, Math.min(1, vy / 13)), boost: false, yaw, pitch: Math.max(-0.5, Math.min(0.5, pitch)) };
  }
}

function nearestCorner(path: Vec3[], p: Vec3): Vec3 {
  let best = path[0];
  let bd = Infinity;
  for (const c of path) {
    const d = Math.hypot(c.x - p.x, c.z - p.z);
    if (d < bd) { bd = d; best = c; }
  }
  return best;
}

/** Fly a whole stage with the autopilot. Returns the finished run. */
export function autoFly(run: Run, maxSeconds = 600): Run {
  const bot = new Autopilot();
  while (run.status === 'flying' && run.t < maxSeconds) run.tick(bot.input(run));
  return run;
}
