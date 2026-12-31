/**
 * OIYO Three-Body Chaos — Exact 4th-Order Runge-Kutta (RK4) Three-Body & Civilization Survival Engine.
 *
 * Pure deterministic TypeScript physics & survival rules (zero external deps, 100% unit-testable):
 * - High-precision RK4 gravitational integration of 3 stars + playable planet + Butterfly-Effect ghost twin
 * - Famous Chenciner-Montgomery periodic Figure-8 solution + Chaotic Trisolaris + Triple Syzygy presets
 * - Stefan-Boltzmann inverse-square radiative surface temperature from all 3 stars simultaneously
 * - Authentic "Stable Era vs Chaotic Era" survival gameplay: Micro-Thruster impulse + Dehydrate/Rehydrate toggle
 */

export type ThreeBodyPreset = 'trisolaris' | 'figure8' | 'syzygy' | 'butterfly';
export type ThermalEra = 'stable' | 'freeze' | 'scorch' | 'lost';

export interface Vec2 {
  readonly x: number;
  readonly y: number;
}

export interface StarBody {
  readonly id: string;
  x: number;
  y: number;
  vx: number;
  vy: number;
  readonly mass: number;
  readonly luminosity: number;
  readonly radius: number;
  readonly rgb: readonly [number, number, number];
  trail: Vec2[];
}

export interface PlanetBody {
  x: number;
  y: number;
  vx: number;
  vy: number;
  trail: Vec2[];
}

export interface ThreeBodyTelemetry {
  readonly era: ThermalEra;
  readonly tempC: number;
  readonly dehydrated: boolean;
  readonly integrity: number;      // 0..100
  readonly fuel: number;           // 0..100
  readonly yearsSurvived: number;
  readonly civLevel: number;
  readonly score: number;
  readonly butterflyDiv: number;   // distance between real planet & 0.002-offset ghost twin!
  readonly syzygyIndex: number;    // 0..1 alignment of 3 stars
}

const G = 4.6;
const SOFT2 = 0.06;

export class ThreeBodySim {
  stars: StarBody[] = [];
  planet: PlanetBody = { x: 0, y: 0, vx: 0, vy: 0, trail: [] };
  ghost: PlanetBody | null = null;

  preset: ThreeBodyPreset = 'trisolaris';
  showButterfly = true;
  dehydrated = false;
  integrity = 100;
  fuel = 100;
  yearsSurvived = 0;
  stableYears = 0;
  score = 0;
  tempC = 18;
  era: ThermalEra = 'stable';
  simTime = 0;

  constructor(preset: ThreeBodyPreset = 'trisolaris') {
    this.loadPreset(preset);
  }

  loadPreset(preset: ThreeBodyPreset): void {
    this.preset = preset;
    this.dehydrated = false;
    this.integrity = 100;
    this.fuel = 100;
    this.yearsSurvived = 0;
    this.stableYears = 0;
    this.score = 0;
    this.simTime = 0;
    this.era = 'stable';

    if (preset === 'figure8') {
      // Exact Chenciner-Montgomery periodic Figure-8 three-body choreography (scaled cleanly by L=2.8)
      const L = 3.1;
      const V = Math.sqrt(G / L);
      const x1 = -0.97000436 * L;
      const y1 = 0.24308753 * L;
      const vx3 = -0.93240737 * V;
      const vy3 = -0.86473146 * V;
      this.stars = [
        { id: 'blue', x: x1, y: y1, vx: -vx3 * 0.5, vy: -vy3 * 0.5, mass: 1.0, luminosity: 1.15, radius: 0.42, rgb: [0.36, 0.78, 1.0], trail: [] },
        { id: 'gold', x: -x1, y: -y1, vx: -vx3 * 0.5, vy: -vy3 * 0.5, mass: 1.0, luminosity: 1.0, radius: 0.40, rgb: [1.0, 0.78, 0.26], trail: [] },
        { id: 'red', x: 0, y: 0, vx: vx3, vy: vy3, mass: 1.0, luminosity: 0.85, radius: 0.44, rgb: [1.0, 0.36, 0.22], trail: [] },
      ];
      this.planet = { x: 0, y: 4.9, vx: 1.62, vy: 0, trail: [] };
    } else if (preset === 'syzygy') {
      // Dramatic tight triple encounter creating fierce Syzygy gravity waves & era swings
      this.stars = [
        { id: 'blue', x: -3.2, y: 0.5, vx: 0.32, vy: -0.92, mass: 1.35, luminosity: 1.4, radius: 0.46, rgb: [0.36, 0.78, 1.0], trail: [] },
        { id: 'gold', x: 2.9, y: -0.6, vx: -0.25, vy: 1.05, mass: 1.05, luminosity: 1.0, radius: 0.40, rgb: [1.0, 0.78, 0.26], trail: [] },
        { id: 'red', x: 0.2, y: 2.6, vx: -0.07, vy: -0.13, mass: 0.85, luminosity: 0.85, radius: 0.42, rgb: [1.0, 0.36, 0.22], trail: [] },
      ];
      this.planet = { x: 5.2, y: 2.5, vx: -1.12, vy: 1.05, trail: [] };
    } else {
      // Trisolaris / Butterfly Chaos: rich asymmetric 3-sun choreography with zero net momentum
      this.stars = [
        { id: 'blue', x: -2.6, y: -1.1, vx: 0.46, vy: 0.78, mass: 1.25, luminosity: 1.35, radius: 0.45, rgb: [0.36, 0.78, 1.0], trail: [] },
        { id: 'gold', x: 2.7, y: -0.8, vx: -0.24, vy: -0.92, mass: 1.0, luminosity: 1.0, radius: 0.40, rgb: [1.0, 0.78, 0.26], trail: [] },
        { id: 'red', x: 0.1, y: 2.5, vx: -0.43, vy: -0.07, mass: 0.78, luminosity: 0.80, radius: 0.42, rgb: [1.0, 0.36, 0.22], trail: [] },
      ];
      // Balance exact star center-of-mass momentum so the 3 suns stay centered in camera
      let px = 0;
      let py = 0;
      let mSum = 0;
      for (const s of this.stars) {
        px += s.vx * s.mass;
        py += s.vy * s.mass;
        mSum += s.mass;
      }
      for (const s of this.stars) {
        s.vx -= px / mSum;
        s.vy -= py / mSum;
      }
      this.planet = { x: 3.9, y: 2.6, vx: -1.22, vy: 1.15, trail: [] };
    }

    this.showButterfly = preset === 'butterfly' || preset === 'trisolaris';
    this.resetButterflyGhost();
    this.updateThermal(0);
  }

  resetButterflyGhost(): void {
    // Classic Lyapunov chaos: 0.008 world-unit perturbation (~0.1% offset) visibly diverges exponentially!
    this.ghost = {
      x: this.planet.x + 0.008,
      y: this.planet.y - 0.006,
      vx: this.planet.vx,
      vy: this.planet.vy,
      trail: [{ x: this.planet.x + 0.008, y: this.planet.y - 0.006 }],
    };
  }

  /** Injects a tiny 0.01% chaotic nudge into one star (great for breaking Figure-8 perfection!). */
  perturbChaos(): void {
    if (this.stars[0]) {
      this.stars[0].vx += 0.08;
      this.stars[0].vy -= 0.06;
    }
  }

  /** Fires the planet's orbital micro-thruster using regenerating fuel. */
  applyThrust(dvx: number, dvy: number): boolean {
    if (this.era === 'lost' || this.fuel < 8) return false;
    const mag = Math.hypot(dvx, dvy);
    if (mag < 0.02) return false;
    const clamped = Math.min(1.6, mag);
    const scale = clamped / mag;
    this.planet.vx += dvx * scale;
    this.planet.vy += dvy * scale;
    this.fuel = Math.max(0, this.fuel - Math.min(28, 8 + clamped * 12));
    return true;
  }

  private starAccels(pos: readonly Vec2[]): Vec2[] {
    const n = this.stars.length;
    const out: Array<{ x: number; y: number }> = Array.from({ length: n }, () => ({ x: 0, y: 0 }));
    for (let i = 0; i < n; i += 1) {
      for (let j = i + 1; j < n; j += 1) {
        const dx = pos[j].x - pos[i].x;
        const dy = pos[j].y - pos[i].y;
        const d2 = dx * dx + dy * dy + SOFT2;
        const invD3 = 1 / (d2 * Math.sqrt(d2));
        const f = G * invD3;
        out[i].x += dx * f * this.stars[j].mass;
        out[i].y += dy * f * this.stars[j].mass;
        out[j].x -= dx * f * this.stars[i].mass;
        out[j].y -= dy * f * this.stars[i].mass;
      }
    }
    return out;
  }

  private planetAccel(px: number, py: number, starPos: readonly Vec2[]): Vec2 {
    let ax = 0;
    let ay = 0;
    for (let i = 0; i < this.stars.length; i += 1) {
      const dx = starPos[i].x - px;
      const dy = starPos[i].y - py;
      const d2 = dx * dx + dy * dy + SOFT2;
      const f = (G * this.stars[i].mass) / (d2 * Math.sqrt(d2));
      ax += dx * f;
      ay += dy * f;
    }
    return { x: ax, y: ay };
  }

  /** Predicts future planet path for drag-to-thrust guidance. */
  predictPlanetPath(dvx: number, dvy: number, steps = 42, h = 0.04): Vec2[] {
    const pts: Vec2[] = [{ x: this.planet.x, y: this.planet.y }];
    let px = this.planet.x;
    let py = this.planet.y;
    let pvx = this.planet.vx + dvx;
    let pvy = this.planet.vy + dvy;
    const sPos = this.stars.map((s) => ({ x: s.x, y: s.y }));
    const sVel = this.stars.map((s) => ({ x: s.vx, y: s.vy }));
    for (let k = 0; k < steps; k += 1) {
      const pa = this.planetAccel(px, py, sPos);
      pvx += pa.x * h;
      pvy += pa.y * h;
      px += pvx * h;
      py += pvy * h;
      const sa = this.starAccels(sPos);
      for (let i = 0; i < sPos.length; i += 1) {
        sVel[i].x += sa[i].x * h;
        sVel[i].y += sa[i].y * h;
        sPos[i].x += sVel[i].x * h;
        sPos[i].y += sVel[i].y * h;
      }
      pts.push({ x: px, y: py });
    }
    return pts;
  }

  /** Computes Stefan-Boltzmann radiative equilibrium temperature from all 3 suns. */
  computeTemperatureC(px: number, py: number): number {
    let flux = 0;
    for (let i = 0; i < this.stars.length; i += 1) {
      const s = this.stars[i];
      const d2 = (s.x - px) * (s.x - px) + (s.y - py) * (s.y - py) + 0.45;
      flux += (s.luminosity * 11.2) / d2;
    }
    const kelvin = 262 * Math.pow(Math.max(0.015, flux), 0.25);
    return Math.max(-240, Math.min(980, kelvin - 273));
  }

  private updateThermal(dt: number): void {
    // Check star collision or deep-space ejection
    let minStarD = 999;
    let cx = 0;
    let cy = 0;
    for (const s of this.stars) {
      minStarD = Math.min(minStarD, Math.hypot(s.x - this.planet.x, s.y - this.planet.y));
      cx += s.x;
      cy += s.y;
    }
    cx /= Math.max(1, this.stars.length);
    cy /= Math.max(1, this.stars.length);
    const distCenter = Math.hypot(this.planet.x - cx, this.planet.y - cy);

    if (minStarD < 0.46 || distCenter > 24) {
      this.era = 'lost';
      this.integrity = 0;
      return;
    }

    this.tempC = this.computeTemperatureC(this.planet.x, this.planet.y);
    if (this.tempC < -20) this.era = 'freeze';
    else if (this.tempC > 62) this.era = 'scorch';
    else this.era = 'stable';

    if (dt <= 0) return;
    this.yearsSurvived += dt * 4.5;
    this.fuel = Math.min(100, this.fuel + dt * 9.5);

    if (this.era === 'stable') {
      if (!this.dehydrated) {
        this.stableYears += dt * 4.5;
        this.score += Math.round(dt * 120);
        this.integrity = Math.min(100, this.integrity + dt * 4.5);
      } else {
        this.score += Math.round(dt * 15);
      }
    } else {
      // Chaotic Era! Dehydrating protects civilization from thermal extinction
      const severity = this.era === 'scorch' ? Math.min(2.5, (this.tempC - 62) / 90 + 0.6) : Math.min(2.0, (-20 - this.tempC) / 100 + 0.5);
      const dmg = this.dehydrated ? severity * 1.1 : severity * 11.5;
      this.integrity = Math.max(0, this.integrity - dmg * dt);
      if (this.dehydrated) this.score += Math.round(dt * 35);
      if (this.integrity <= 0) this.era = 'lost';
    }
  }

  /** Advances stars, planet, and Butterfly-Effect ghost via 4th-order Runge-Kutta (RK4). */
  step(dt: number, substeps = 4, warmup = false): void {
    const h = Math.min(0.036, Math.max(0.002, dt)) / substeps;

    for (let step = 0; step < substeps; step += 1) {
      this.simTime += h;
      const n = this.stars.length;

      // Star RK4 integration
      const p1 = this.stars.map((s) => ({ x: s.x, y: s.y }));
      const v1 = this.stars.map((s) => ({ x: s.vx, y: s.vy }));
      const a1 = this.starAccels(p1);

      const p2 = p1.map((p, i) => ({ x: p.x + v1[i].x * h * 0.5, y: p.y + v1[i].y * h * 0.5 }));
      const v2 = v1.map((v, i) => ({ x: v.x + a1[i].x * h * 0.5, y: v.y + a1[i].y * h * 0.5 }));
      const a2 = this.starAccels(p2);

      const p3 = p1.map((p, i) => ({ x: p.x + v2[i].x * h * 0.5, y: p.y + v2[i].y * h * 0.5 }));
      const v3 = v1.map((v, i) => ({ x: v.x + a2[i].x * h * 0.5, y: v.y + a2[i].y * h * 0.5 }));
      const a3 = this.starAccels(p3);

      const p4 = p1.map((p, i) => ({ x: p.x + v3[i].x * h, y: p.y + v3[i].y * h }));
      const v4 = v1.map((v, i) => ({ x: v.x + a3[i].x * h, y: v.y + a3[i].y * h }));
      const a4 = this.starAccels(p4);

      for (let i = 0; i < n; i += 1) {
        const s = this.stars[i];
        s.x += (h / 6) * (v1[i].x + 2 * v2[i].x + 2 * v3[i].x + v4[i].x);
        s.y += (h / 6) * (v1[i].y + 2 * v2[i].y + 2 * v3[i].y + v4[i].y);
        s.vx += (h / 6) * (a1[i].x + 2 * a2[i].x + 2 * a3[i].x + a4[i].x);
        s.vy += (h / 6) * (a1[i].y + 2 * a2[i].y + 2 * a3[i].y + a4[i].y);
      }

      // Planet & Butterfly Ghost RK4 integration in the live time-varying 3-star field
      const advancePassive = (body: PlanetBody) => {
        const k1v = this.planetAccel(body.x, body.y, p1);
        const k1x = { x: body.vx, y: body.vy };

        const k2x = { x: body.vx + k1v.x * h * 0.5, y: body.vy + k1v.y * h * 0.5 };
        const k2v = this.planetAccel(body.x + k1x.x * h * 0.5, body.y + k1x.y * h * 0.5, p2);

        const k3x = { x: body.vx + k2v.x * h * 0.5, y: body.vy + k2v.y * h * 0.5 };
        const k3v = this.planetAccel(body.x + k2x.x * h * 0.5, body.y + k2x.y * h * 0.5, p3);

        const k4x = { x: body.vx + k3v.x * h, y: body.vy + k3v.y * h };
        const k4v = this.planetAccel(body.x + k3x.x * h, body.y + k3x.y * h, p4);

        body.x += (h / 6) * (k1x.x + 2 * k2x.x + 2 * k3x.x + k4x.x);
        body.y += (h / 6) * (k1x.y + 2 * k2x.y + 2 * k3x.y + k4x.y);
        body.vx += (h / 6) * (k1v.x + 2 * k2v.x + 2 * k3v.x + k4v.x);
        body.vy += (h / 6) * (k1v.y + 2 * k2v.y + 2 * k3v.y + k4v.y);
      };

      if (this.era !== 'lost') {
        advancePassive(this.planet);
        this.updateThermal(warmup ? 0 : h);
      }
      if (this.ghost && this.showButterfly) {
        advancePassive(this.ghost);
      }
    }

    // Record smooth trails once per frame
    const pushTrail = (trail: Vec2[], x: number, y: number, maxLen: number) => {
      const last = trail[trail.length - 1];
      if (!last || Math.hypot(x - last.x, y - last.y) > 0.08) {
        trail.push({ x, y });
        if (trail.length > maxLen) trail.shift();
      }
    };
    for (const s of this.stars) pushTrail(s.trail, s.x, s.y, 130);
    pushTrail(this.planet.trail, this.planet.x, this.planet.y, 150);
    if (this.ghost && this.showButterfly) {
      pushTrail(this.ghost.trail, this.ghost.x, this.ghost.y, 150);
    }
  }

  telemetry(): ThreeBodyTelemetry {
    // Syzygy collinearity metric (1.0 = all 3 stars perfectly lined up!)
    let syzygy = 0;
    if (this.stars.length === 3) {
      const [a, b, c] = this.stars;
      const area2 = Math.abs((b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x));
      const perim = Math.hypot(b.x - a.x, b.y - a.y) + Math.hypot(c.x - b.x, c.y - b.y) + Math.hypot(a.x - c.x, a.y - c.y);
      syzygy = Math.max(0, Math.min(1, 1 - area2 / Math.max(1, perim * 0.55)));
    }
    const butterflyDiv = this.ghost
      ? Number(Math.hypot(this.ghost.x - this.planet.x, this.ghost.y - this.planet.y).toFixed(2))
      : 0;
    return {
      era: this.era,
      tempC: Math.round(this.tempC),
      dehydrated: this.dehydrated,
      integrity: Math.round(this.integrity),
      fuel: Math.round(this.fuel),
      yearsSurvived: Number(this.yearsSurvived.toFixed(1)),
      civLevel: 1 + Math.floor(this.stableYears / 14),
      score: this.score,
      butterflyDiv,
      syzygyIndex: Number(syzygy.toFixed(2)),
    };
  }
}
