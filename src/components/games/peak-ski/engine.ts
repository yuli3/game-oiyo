// Peak Ski run loop (2026-12-01): input, fixed-step physics, gates, respawns and the phases of a run.
// React (PeakSki.tsx) only draws menus and the HUD from what this reports.
import { finalTime, medalFor, progressOf, startRun, stepRun, type Course, type Run } from '../../../lib/games/peak-ski/course';
import { distanceToLine } from '../../../lib/games/peak-ski/terrain';
import { speedOf, startSkier, stepSkier, type Skier } from '../../../lib/games/peak-ski/physics';
import { createPeakScene, type PeakScene, type Quality } from './scene';

export type Phase = 'loading' | 'countdown' | 'run' | 'finished';
export type Cue = 'count' | 'go' | 'gate' | 'miss' | 'takeoff' | 'land' | 'hardLand' | 'crash' | 'finish' | 'respawn';

export interface Hud {
  gate: number; gates: number; missed: number; streak: number; altitude: number; progress: number;
  /** Bearing of the next gate relative to the skis, radians (negative = to the left). */
  aim: number;
  offCourse: boolean; air: boolean; count: number;
}

export interface Result {
  seconds: number; raw: number; missed: number; passed: number; gates: number;
  topKmh: number; air: number; falls: number; medal: 'gold' | 'silver' | 'bronze' | 'none';
}

export interface EngineOptions {
  canvas: HTMLCanvasElement; course: Course; quality: Quality; reducedMotion: boolean;
  /** Demo rider (?auto=1): skis the gates by itself, for previews and for checking a course end to end. */
  autopilot?: boolean;
  onProgress(share: number): void;
  onPhase(phase: Phase): void;
  onHud(hud: Hud): void;
  /** Every frame, for the two numbers that must not lag: speed and the clock. */
  onFrame(kmh: number, seconds: number): void;
  onCue(cue: Cue, step: number): void;
  onResult(result: Result): void;
  onMotion(speed: number, slip: number, onSnow: boolean, braking: boolean): void;
}

export interface Engine {
  restart(): void;
  setPaused(paused: boolean): void;
  respawn(): void;
  steer(dir: number): void;
  brake(on: boolean): void;
  tuck(on: boolean): void;
  resize(): void;
  dispose(): void;
}

const STEP = 1 / 120, RESPAWN_PENALTY = 5, COUNT = 3.6;

export async function createEngine(o: EngineOptions): Promise<Engine> {
  const { course } = o;
  const scene: PeakScene = await createPeakScene(o.canvas, course, o.quality, o.onProgress);
  let skier: Skier = startSkier(scene.ground, course.start[0], course.start[1], course.start[2]);
  let run: Run = startRun();
  let phase: Phase = 'loading', paused = false, disposed = false, raf = 0, last = 0, acc = 0, clock = 0, phaseAt = 0, hudAt = 0, counted = 4;
  let steerWant = 0, steer = 0, brakeWant = false, tuckWant = false, idle = 0, shake = 0, lost = 0, rockAt = 0;
  const input = { steer: 0, brake: false, tuck: false };

  function setPhase(next: Phase) { phase = next; phaseAt = clock; o.onPhase(next); }

  function place(x: number, z: number, heading: number, keep?: Skier) {
    skier = startSkier(scene.ground, x, z, heading);
    if (keep) { skier.t = keep.t + RESPAWN_PENALTY; skier.dist = keep.dist; skier.top = keep.top; skier.airBest = keep.airBest; skier.falls = keep.falls; skier.vx = Math.cos(heading) * 6; skier.vz = Math.sin(heading) * 6; }
    else { skier.vx = 0; skier.vz = 0; }
    lost = 0;
  }

  function restart() {
    run = startRun(); steer = 0; idle = 0; shake = 0; counted = 4; acc = 0;
    place(course.start[0], course.start[1], course.start[2]);
    scene.resetTrail();
    setPhase('countdown');
  }

  function respawn() {
    if (phase !== 'run') return;
    const g = run.next > 0 ? course.gates[run.next - 1] : course.start;
    place(g[0], g[1], g[2], skier);
    o.onCue('respawn', 1);
  }

  function hud(count = 0): Hud {
    const target = run.next < course.gates.length ? course.gates[run.next] : course.finish;
    let aim = Math.atan2(target[1] - skier.z, target[0] - skier.x) - skier.heading;
    while (aim > Math.PI) aim -= Math.PI * 2; while (aim < -Math.PI) aim += Math.PI * 2;
    return { gate: run.next, gates: course.gates.length, missed: run.missed, streak: run.streak, altitude: skier.y, progress: progressOf(course, skier.x, skier.z), aim, offCourse: lost > 1.2, air: skier.air && skier.airTime > 0.25, count };
  }

  function simulate(dt: number) {
    if (o.autopilot && phase === 'run') {
      const target = run.next < course.gates.length ? course.gates[run.next] : course.finish;
      let d = Math.atan2(target[1] + Math.sin(target[2]) * 14 - skier.z, target[0] + Math.cos(target[2]) * 14 - skier.x) - skier.heading;
      while (d > Math.PI) d -= Math.PI * 2; while (d < -Math.PI) d += Math.PI * 2;
      const v = speedOf(skier);
      steerWant = Math.max(-1, Math.min(1, d * 3)); brakeWant = v > 31 || (Math.abs(d) > 0.9 && v > 12); tuckWant = Math.abs(d) < 0.15;
    }
    steer += (steerWant - steer) * Math.min(1, dt * 10);
    idle = steerWant === 0 && !brakeWant ? idle + dt : 0;
    input.steer = steer; input.brake = brakeWant || phase === 'finished';
    input.tuck = !input.brake && (tuckWant || idle > 0.55);
    const px = skier.x, pz = skier.z;
    for (const e of stepSkier(skier, scene.ground, input, dt, scene.treeAt)) {
      if (e === 'rock') { if (clock - rockAt > 0.4) { rockAt = clock; shake = Math.max(shake, 0.06); } continue; }
      if (e === 'crashTree' || e === 'crashLand') { shake = 0.5; scene.burst('crash'); o.onCue('crash', 1); }
      else if (e === 'hardLand') { shake = Math.max(shake, 0.28); scene.burst('land'); o.onCue('hardLand', 1); }
      else if (e === 'land') { shake = Math.max(shake, 0.12); scene.burst('land'); o.onCue('land', 1); }
      else if (e === 'takeoff') o.onCue('takeoff', 1);
    }
    if (phase !== 'run') return;
    for (const e of stepRun(run, course, px, pz, skier.x, skier.z)) {
      if (e.kind === 'pass') o.onCue('gate', run.streak);
      else if (e.kind === 'miss') { o.onCue('miss', 1); shake = Math.max(shake, 0.08); }
      else {
        const seconds = finalTime(skier.t, run);
        o.onResult({ seconds, raw: skier.t, missed: run.missed, passed: run.passed, gates: course.gates.length, topKmh: skier.top * 3.6, air: skier.airBest, falls: skier.falls, medal: medalFor(course, seconds) });
        o.onCue('finish', 1);
        setPhase('finished');
        return;
      }
    }
    // Lost: off the map, far from the course, or stuck. Offer a respawn, and force it when hopeless.
    const away = distanceToLine(course.line, skier.x, skier.z);
    const stuck = speedOf(skier) < 1.2 && skier.tumble <= 0;
    lost = away > 170 || stuck ? lost + dt : 0;
    if (!scene.hf.inside(skier.x, skier.z, 90) || away > 520 || (stuck && lost > 7)) respawn();
  }

  function frame(now: number) {
    if (disposed) return;
    raf = requestAnimationFrame(frame);
    const dt = Math.min(0.05, (now - last) / 1000 || 0);
    last = now;
    if (paused) return;
    clock += dt;
    let mode: 'orbit' | 'chase' | 'finish' = 'chase', blend = 1, count = 0;
    if (phase === 'countdown') {
      const t = clock - phaseAt;
      blend = Math.max(0, Math.min(1, (t - 0.9) / 2.1));
      count = Math.max(0, Math.ceil(COUNT - 0.6 - t));
      if (count < counted && count > 0) { counted = count; o.onCue('count', 1); o.onHud(hud(count)); }
      if (t >= COUNT - 0.6) { counted = 0; o.onCue('go', 1); skier.vx = Math.cos(skier.heading) * 3; skier.vz = Math.sin(skier.heading) * 3; setPhase('run'); o.onHud(hud(0)); }
    } else if (phase === 'run' || phase === 'finished') {
      acc += dt;
      while (acc >= STEP) { simulate(STEP); acc -= STEP; }
      if (phase === 'finished' && clock - phaseAt > 1.2) mode = 'finish';
    }
    shake *= Math.exp(-dt * 6);
    scene.render({ mode, blend, time: clock, dt, skier, input, nextGate: run.next, shake: o.reducedMotion ? 0 : shake, live: phase === 'run' || phase === 'finished' });
    o.onFrame(speedOf(skier) * 3.6, phase === 'countdown' ? 0 : skier.t);
    o.onMotion(phase === 'countdown' ? 0 : speedOf(skier), skier.slip, !skier.air, input.brake);
    if (clock - hudAt > 0.1 && phase !== 'countdown') { hudAt = clock; o.onHud(hud(0)); }
  }

  function resize() {
    const box = o.canvas.getBoundingClientRect();
    if (box.width > 0 && box.height > 0) scene.resize(Math.round(box.width), Math.round(box.height), window.devicePixelRatio || 1);
  }
  resize();
  restart();
  last = performance.now();
  raf = requestAnimationFrame(frame);

  return {
    restart,
    setPaused(next) { paused = next; last = performance.now(); },
    respawn,
    steer(dir) { steerWant = Math.max(-1, Math.min(1, dir)); },
    brake(on) { brakeWant = on; },
    tuck(on) { tuckWant = on; },
    resize,
    dispose() { disposed = true; cancelAnimationFrame(raf); scene.dispose(); },
  };
}
