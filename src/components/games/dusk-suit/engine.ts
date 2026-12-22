// 노을 슈트 / Dusk Suit: the game loop. Owns the run, the scene, the camera and the controls.
// React (DuskSuit.tsx) draws the panels on top and calls the methods here.
import { Autopilot } from '../../../lib/games/dusk-suit/autopilot';
import { cityFor, type DistrictId, type Vec3 } from '../../../lib/games/dusk-suit/city';
import { BOOST_SPEED, DT, speedOf, type Input } from '../../../lib/games/dusk-suit/physics';
import { HOLD, Run, type RunEvent } from '../../../lib/games/dusk-suit/run';
import type { Stage } from '../../../lib/games/dusk-suit/stages';
import { SuitScene, type Quality } from './scene';

export type Mode = 'title' | 'play' | 'free' | 'ended';

export interface Hud {
  mode: Mode;
  seconds: number;
  hull: number;
  charge: number;
  lockout: boolean;
  boosting: boolean;
  goal: number;
  goals: number;
  hold: number;
  carrying: boolean;
  distance: number;
  speed: number;
  altitude: number;
}

export interface Arrow { visible: boolean; x: number; y: number; angle: number; onScreen: boolean; distance: number }

export interface EngineOptions {
  canvas: HTMLCanvasElement;
  quality: Quality;
  reducedMotion: boolean;
  onHud(hud: Hud): void;
  onEvent(event: RunEvent): void;
  onArrow(arrow: Arrow): void;
  onFlight(thrust: number, speed: number, boosting: boolean): void;
}

type Button = 'up' | 'down' | 'boost';

export class Engine {
  readonly scene: SuitScene;
  private readonly opts: EngineOptions;
  private run: Run | null = null;
  private showRun: Run | null = null;
  private auto: Autopilot | null = null;
  mode: Mode = 'title';
  private raf = 0;
  private last = 0;
  private acc = 0;
  private paused = false;
  private hudAt = 0;
  private slowFrames = 0;
  // Controls.
  private readonly keys = new Set<string>();
  private readonly buttons = new Set<Button>();
  private stick = { id: -1, x0: 0, y0: 0, x: 0, y: 0 };
  private look = { id: -1, x: 0, y: 0 };
  yaw = 0;
  pitch = 0;
  // Camera state.
  private readonly cam = { x: 0, y: 30, z: 60, yaw: 0, pitch: -0.15, dist: 7, shake: 0 };
  private flight = 0; // 0 hover .. 1 flying flat
  private lean = 0;
  private readonly arrow: Arrow = { visible: false, x: 0, y: 0, angle: 0, onScreen: false, distance: 0 };
  private readonly proj = { x: 0, y: 0, behind: false };
  private readonly target: Vec3 = { x: 0, y: 0, z: 0 };
  private disposed = false;

  private constructor(opts: EngineOptions) {
    this.opts = opts;
    this.scene = new SuitScene(opts.canvas, opts.quality);
    this.scene.reducedMotion = opts.reducedMotion;
    this.scene.resize();
    this.bindInput();
  }

  static async create(opts: EngineOptions): Promise<Engine> {
    const e = new Engine(opts);
    e.showcase('river');
    e.loop(performance.now());
    return e;
  }

  async warm() {
    try { await this.scene.precompile(); } catch { /* compile on first draw instead */ }
  }

  // ---- modes ----------------------------------------------------------------------------------------------------

  /** The title screen: Haru hovers over the plaza while the camera turns slowly. */
  showcase(district: DistrictId) {
    const city = cityFor(district);
    this.mode = 'title';
    this.run = null;
    this.showRun = new Run(null, district);
    this.showRun.flyer.p.y = 18;
    this.scene.setCity(city);
    this.scene.setGoals([], city.start);
    this.scene.hero.passenger.visible = false;
  }

  startStage(stage: Stage) {
    const run = new Run(stage);
    this.run = run;
    this.showRun = null;
    this.mode = 'play';
    this.scene.setCity(run.city);
    this.scene.setGoals(stage.goals, run.city.start);
    this.scene.hero.passenger.visible = false;
    this.resetView(run);
  }

  startFree(district: DistrictId) {
    const run = new Run(null, district);
    this.run = run;
    this.showRun = null;
    this.mode = 'free';
    this.scene.setCity(run.city);
    this.scene.setGoals([], run.city.start);
    this.scene.hero.passenger.visible = false;
    this.resetView(run);
  }

  private resetView(run: Run) {
    this.yaw = run.flyer.yaw;
    this.pitch = 0;
    this.flight = 0;
    this.keys.clear();
    this.buttons.clear();
    this.stick.id = -1;
    this.look.id = -1;
    const f = run.flyer;
    this.cam.yaw = this.yaw;
    this.cam.x = f.p.x + Math.sin(this.yaw) * 8;
    this.cam.z = f.p.z + Math.cos(this.yaw) * 8;
    this.cam.y = f.p.y + 3;
  }

  setPaused(p: boolean) {
    this.paused = p;
    this.last = performance.now();
  }

  setButton(b: Button, on: boolean) {
    if (on) this.buttons.add(b); else this.buttons.delete(b);
  }

  // ---- input ----------------------------------------------------------------------------------------------------

  private bindInput() {
    const c = this.opts.canvas;
    const down = (e: KeyboardEvent) => {
      if (this.mode !== 'play' && this.mode !== 'free') return;
      const t = e.target as HTMLElement | null;
      if (t && /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName)) return;
      const k = e.key.toLowerCase();
      if (['w', 'a', 's', 'd', 'z', 'q', ' ', 'c', 'shift', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright', 'e'].includes(k)) {
        this.keys.add(k);
        e.preventDefault();
      }
    };
    const up = (e: KeyboardEvent) => this.keys.delete(e.key.toLowerCase());
    const blur = () => { this.keys.clear(); this.buttons.clear(); this.stick.id = -1; this.look.id = -1; };
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    window.addEventListener('blur', blur);

    const pd = (e: PointerEvent) => {
      if (this.mode !== 'play' && this.mode !== 'free') return;
      const r = c.getBoundingClientRect();
      const x = e.clientX - r.left;
      const y = e.clientY - r.top;
      // Touch: the left 45% is the stick, the rest looks around. Mouse: any drag looks.
      if (e.pointerType === 'touch' && x < r.width * 0.45 && this.stick.id < 0) {
        this.stick = { id: e.pointerId, x0: x, y0: y, x, y };
      } else if (this.look.id < 0) {
        this.look = { id: e.pointerId, x, y };
      } else return;
      c.setPointerCapture?.(e.pointerId);
      e.preventDefault();
    };
    const pm = (e: PointerEvent) => {
      const r = c.getBoundingClientRect();
      const x = e.clientX - r.left;
      const y = e.clientY - r.top;
      if (e.pointerId === this.stick.id) { this.stick.x = x; this.stick.y = y; }
      else if (e.pointerId === this.look.id) {
        const k = e.pointerType === 'touch' ? 0.0075 : 0.005;
        this.yaw -= (x - this.look.x) * k;
        this.pitch = Math.max(-1.2, Math.min(1.2, this.pitch - (y - this.look.y) * k * 0.8));
        this.look.x = x; this.look.y = y;
      }
    };
    const pu = (e: PointerEvent) => {
      if (e.pointerId === this.stick.id) this.stick.id = -1;
      if (e.pointerId === this.look.id) this.look.id = -1;
    };
    c.addEventListener('pointerdown', pd);
    window.addEventListener('pointermove', pm);
    window.addEventListener('pointerup', pu);
    window.addEventListener('pointercancel', pu);
    this.unbind = () => {
      window.removeEventListener('keydown', down);
      window.removeEventListener('keyup', up);
      window.removeEventListener('blur', blur);
      c.removeEventListener('pointerdown', pd);
      window.removeEventListener('pointermove', pm);
      window.removeEventListener('pointerup', pu);
      window.removeEventListener('pointercancel', pu);
    };
  }
  private unbind: () => void = () => {};

  /** The stick's offset as -1..1 (for the on-screen knob). */
  stickState() {
    if (this.stick.id < 0) return null;
    const R = 56;
    let dx = (this.stick.x - this.stick.x0) / R, dy = (this.stick.y - this.stick.y0) / R;
    const m = Math.hypot(dx, dy);
    if (m > 1) { dx /= m; dy /= m; }
    return { x0: this.stick.x0, y0: this.stick.y0, dx, dy };
  }

  private readInput(dt: number): Input {
    if (this.auto && this.run) {
      const i = this.auto.input(this.run);
      this.yaw = i.yaw;
      this.pitch = i.pitch;
      return i;
    }
    const k = this.keys;
    let mx = (k.has('d') ? 1 : 0) - (k.has('a') || k.has('q') ? 1 : 0);
    let my = (k.has('w') || k.has('z') ? 1 : 0) - (k.has('s') ? 1 : 0);
    const s = this.stickState();
    if (s) {
      const dead = (v: number) => (Math.abs(v) < 0.12 ? 0 : (v - Math.sign(v) * 0.12) / 0.88);
      mx = dead(s.dx);
      my = -dead(s.dy);
    }
    // Arrow keys turn and tilt the view.
    if (k.has('arrowleft')) this.yaw += 1.9 * dt;
    if (k.has('arrowright')) this.yaw -= 1.9 * dt;
    if (k.has('arrowup')) this.pitch = Math.min(1.2, this.pitch + 1.2 * dt);
    if (k.has('arrowdown')) this.pitch = Math.max(-1.2, this.pitch - 1.2 * dt);
    // On touch, steering with the stick while boosting also turns, so a thumb alone can fly.
    const boost = k.has('shift') || k.has('e') || this.buttons.has('boost');
    if (s && boost) this.yaw -= mx * 1.6 * dt;
    const lift = (k.has(' ') || this.buttons.has('up') ? 1 : 0) - (k.has('c') || this.buttons.has('down') ? 1 : 0);
    return { mx: s && boost ? 0 : mx, my: boost ? Math.max(my, 0.3) : my, lift, boost, yaw: this.yaw, pitch: this.pitch };
  }

  // ---- loop -----------------------------------------------------------------------------------------------------

  private loop = (now: number) => {
    if (this.disposed) return;
    this.raf = requestAnimationFrame(this.loop);
    const frame = Math.min(0.1, Math.max(0, (now - (this.last || now)) / 1000));
    this.last = now;
    if (this.paused) return;
    // Long frames: drop resolution rather than stutter.
    if (frame > 0.05) { if (++this.slowFrames > 20 && this.scene.degrade()) this.slowFrames = 0; } else this.slowFrames = Math.max(0, this.slowFrames - 1);

    const run = this.run ?? this.showRun;
    if (run && (this.mode === 'play' || this.mode === 'free')) {
      this.acc += frame;
      let steps = 0;
      while (this.acc >= DT && steps < 6) {
        const input = this.readInput(DT);
        const events = run.tick(input);
        for (const ev of events) this.react(ev, run);
        this.acc -= DT;
        steps += 1;
        if (run.status !== 'flying') { this.mode = 'ended'; break; }
      }
      if (steps === 6) this.acc = 0;
    } else if (run && this.mode === 'title') {
      // The title: hover in place, palms breathing.
      this.yaw = 0.35;
    }
    this.draw(frame, run);
  };

  private react(ev: RunEvent, run: Run) {
    const f = run.flyer;
    if (ev.type === 'ring') this.scene.burst(f.p, 'ring');
    else if (ev.type === 'tag') this.scene.burst(f.p, 'catch');
    else if (ev.type === 'pickup') { this.scene.hero.passenger.visible = true; this.scene.burst(f.p, 'heal'); }
    else if (ev.type === 'drop') { this.scene.hero.passenger.visible = false; this.scene.burst(f.p, 'heal'); }
    else if (ev.type === 'bump') { this.scene.burst(f.p, 'spark'); if (!this.opts.reducedMotion) this.cam.shake = Math.min(1, ev.damage / 25 + 0.3); }
    else if (ev.type === 'crashed') { this.scene.burst(f.p, 'spark'); this.scene.burst(f.p, 'spark'); }
    this.opts.onEvent(ev);
  }

  private draw(dt: number, run: Run | null) {
    const sc = this.scene;
    if (!run) { sc.render(dt); return; }
    const f = run.flyer;
    const sp = speedOf(f);
    // Pose: the faster and the more boost, the flatter the body.
    const flatGoal = f.boosting ? 1 : Math.min(0.55, Math.max(0, (Math.hypot(f.v.x, f.v.z) - 6) / 20));
    this.flight += (flatGoal - this.flight) * (1 - Math.exp(-dt * 4));
    const lateral = (f.v.x * Math.cos(f.yaw) - f.v.z * Math.sin(f.yaw)) / 16;
    this.lean += (Math.max(-1, Math.min(1, lateral)) - this.lean) * (1 - Math.exp(-dt * 5));
    const thrust = this.mode === 'title' ? 0.35 : Math.min(1, 0.3 + sp / 30);
    const hero = sc.hero.root;
    hero.position.set(f.p.x, f.p.y, f.p.z);
    hero.rotation.set(0, f.yaw, 0);
    if (f.boosting) {
      // In full flight the body follows the velocity, not just the view.
      const h = Math.hypot(f.v.x, f.v.z);
      if (h > 4) hero.rotation.y = Math.atan2(-f.v.x, -f.v.z);
    }
    sc.hero.pose(this.flight, this.lean, thrust, f.boosting, sc.time.value);
    if (this.mode !== 'title') sc.exhaust(thrust, f.boosting, f.v);
    this.opts.onFlight(thrust, Math.min(1, sp / BOOST_SPEED), f.boosting);

    // Goals.
    if (run.stage) sc.updateGoals({ goals: run.stage.goals, index: run.goal, drone: run.stage.goals.some((g) => g.type === 'tag') ? run.drone : null, roofTarget: [] }, dt);

    // Camera: behind and a little above, pulled back with speed, never inside a wall.
    const c = this.cam;
    if (this.mode === 'title') {
      c.yaw += dt * (this.opts.reducedMotion ? 0.02 : 0.08);
      const d = 9;
      c.x = f.p.x + Math.sin(c.yaw) * d;
      c.z = f.p.z + Math.cos(c.yaw) * d;
      c.y = f.p.y + 1.2;
      sc.camera.position.set(c.x, c.y, c.z);
      sc.camera.lookAt(f.p.x, f.p.y + 2.2, f.p.z);
      sc.setFov(sc.width < sc.height ? 70 : 55);
    } else {
      const ease = 1 - Math.exp(-dt * 8);
      let dy = this.yaw - c.yaw;
      dy = Math.atan2(Math.sin(dy), Math.cos(dy));
      c.yaw += dy * ease;
      c.pitch += (this.pitch - c.pitch) * ease;
      const want = 6.5 + Math.min(6, sp / 10) + (f.boosting ? 2 : 0);
      c.dist += (want - c.dist) * (1 - Math.exp(-dt * 3));
      const cp = Math.cos(c.pitch * 0.85), spch = Math.sin(c.pitch * 0.85);
      const back = { x: Math.sin(c.yaw) * cp, y: -spch + 0.28, z: Math.cos(c.yaw) * cp };
      let dist = c.dist;
      // Pull in when a wall is between the hero and the camera.
      for (let s = 1; s <= 8; s += 1) {
        const t = (dist * s) / 8;
        const p = { x: f.p.x + back.x * t, y: f.p.y + 0.8 + back.y * t, z: f.p.z + back.z * t };
        if (run.city.clearance(p, 1.2) < 0.6) { dist = Math.max(2, t - 0.8); break; }
      }
      const shake = c.shake * (Math.random() - 0.5) * 0.6;
      c.shake = Math.max(0, c.shake - dt * 2.5);
      sc.camera.position.set(f.p.x + back.x * dist + shake, Math.max(0.6, f.p.y + 0.8 + back.y * dist + shake), f.p.z + back.z * dist);
      const ahead = 6;
      sc.camera.lookAt(f.p.x - Math.sin(c.yaw) * ahead * cp, f.p.y + 0.6 + spch * ahead, f.p.z - Math.cos(c.yaw) * ahead * cp);
      const base = sc.width < sc.height ? 72 : 62;
      sc.setFov(base + (this.opts.reducedMotion ? 0 : Math.min(14, sp / 4.5)));
    }
    sc.render(dt);

    // The arrow toward the current goal.
    const a = this.arrow;
    const tgt = this.mode === 'play' ? run.target(this.target) : null;
    if (tgt) {
      sc.project(tgt, this.proj);
      const m = 34;
      const inside = !this.proj.behind && this.proj.x > m && this.proj.x < sc.width - m && this.proj.y > m && this.proj.y < sc.height - m;
      const cx = sc.width / 2, cy = sc.height / 2;
      let x = this.proj.x, y = this.proj.y;
      if (!inside) {
        const dx = x - cx, dy2 = y - cy;
        const k = Math.min((cx - m) / Math.max(1e-3, Math.abs(dx)), (cy - m) / Math.max(1e-3, Math.abs(dy2)));
        x = cx + dx * k; y = cy + dy2 * k;
      }
      a.visible = true;
      a.onScreen = inside;
      a.x = x; a.y = y;
      a.angle = Math.atan2(y - cy, x - cx);
      a.distance = Math.hypot(tgt.x - f.p.x, tgt.y - f.p.y, tgt.z - f.p.z);
    } else a.visible = false;
    this.opts.onArrow(a);

    const now = performance.now();
    if (now - this.hudAt > 90) {
      this.hudAt = now;
      this.opts.onHud({
        mode: this.mode, seconds: run.t, hull: f.hull, charge: f.charge, lockout: f.lockout, boosting: f.boosting,
        goal: run.goal, goals: run.stage?.goals.length ?? 0, hold: run.hold / HOLD, carrying: run.carrying,
        distance: a.distance, speed: sp, altitude: f.p.y,
      });
    }
  }

  /** For tests and the key art: let the autopilot fly the current stage. */
  autopilot(on: boolean) {
    this.auto = on ? new Autopilot() : null;
  }

  dispose() {
    this.disposed = true;
    cancelAnimationFrame(this.raf);
    this.unbind();
    this.scene.dispose();
  }
}

