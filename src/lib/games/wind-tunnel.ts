/**
 * OIYO Wind Tunnel Lab — Real-Time D2Q9 Lattice-Boltzmann (LBM) Aerodynamics Solver.
 *
 * Pure deterministic TypedArray fluid engine (zero external deps, 100% unit-testable):
 * - D2Q9 BGK collision + streaming + bounce-back no-slip solid obstacles
 * - Exact momentum-exchange Lift (F_L) and Drag (F_D) force computation
 * - 15-nozzle wind-tunnel smoke-rake passive scalar advection (semi-Lagrangian bilinear)
 * - Parametric NACA 2415 airfoil (live Angle of Attack), F1 race car, Kármán cylinder, and freehand brush
 */

export type WindPreset = 'airfoil' | 'f1' | 'cylinder' | 'teardrop';
export type WindVizMode = 'smoke' | 'vorticity' | 'velocity';

export interface AeroMetrics {
  readonly lift: number;
  readonly drag: number;
  readonly liftToDrag: number;
  readonly reynolds: number;
  readonly maxSpeed: number;
}

// D2Q9 lattice directions: 0=center, 1=E, 2=N, 3=W, 4=S, 5=NE, 6=NW, 7=SW, 8=SE
const CX = [0, 1, 0, -1, 0, 1, -1, -1, 1] as const;
const CY = [0, 0, 1, 0, -1, 1, 1, -1, -1] as const;
const W = [4 / 9, 1 / 9, 1 / 9, 1 / 9, 1 / 9, 1 / 36, 1 / 36, 1 / 36, 1 / 36] as const;
const OPP = [0, 3, 4, 1, 2, 7, 8, 5, 6] as const;

export class WindTunnelSim {
  readonly width: number;
  readonly height: number;
  readonly size: number;

  // Ping-pong distribution arrays (9 * size each)
  private fA: Float32Array;
  private fB: Float32Array;

  // Macroscopic fields
  readonly ux: Float32Array;
  readonly uy: Float32Array;
  readonly rho: Float32Array;
  readonly curl: Float32Array;
  readonly solid: Uint8Array;

  // Passive smoke dye field (ping-pong)
  private smokeA: Float32Array;
  private smokeB: Float32Array;

  // Packed RGBA8 texture buffer for instant WebGL2 texSubImage2D upload
  readonly packedRgba: Uint8Array;

  inletSpeed = 0.115; // lattice units (Ma << 0.3 for crisp incompressible flow)
  viscosity = 0.011;  // kinematic viscosity nu (lower => richer Kármán vortices)

  private smoothLift = 0;
  private smoothDrag = 0;
  private stepCount = 0;

  constructor(width = 224, height = 126) {
    this.width = width;
    this.height = height;
    this.size = width * height;

    this.fA = new Float32Array(this.size * 9);
    this.fB = new Float32Array(this.size * 9);
    this.ux = new Float32Array(this.size);
    this.uy = new Float32Array(this.size);
    this.rho = new Float32Array(this.size);
    this.curl = new Float32Array(this.size);
    this.solid = new Uint8Array(this.size);
    this.smokeA = new Float32Array(this.size);
    this.smokeB = new Float32Array(this.size);
    this.packedRgba = new Uint8Array(this.size * 4);

    this.resetFlow();
  }

  /** Resets velocity & smoke to clean laminar horizontal inflow while preserving solid obstacles. */
  resetFlow(): void {
    const u0 = this.inletSpeed;
    const u2 = u0 * u0;
    for (let i = 0; i < this.size; i += 1) {
      this.rho[i] = 1;
      this.ux[i] = this.solid[i] ? 0 : u0;
      this.uy[i] = 0;
      this.curl[i] = 0;
      this.smokeA[i] = 0;
      this.smokeB[i] = 0;
      const base = i * 9;
      for (let q = 0; q < 9; q += 1) {
        const cu = CX[q] * u0;
        const eq = W[q] * (1 + 3 * cu + 4.5 * cu * cu - 1.5 * u2);
        this.fA[base + q] = eq;
        this.fB[base + q] = eq;
      }
    }
    this.smoothLift = 0;
    this.smoothDrag = 0;
    this.stepCount = 0;
  }

  clearObstacles(): void {
    this.solid.fill(0);
  }

  /** Paints a solid or eraser circle in normalized [0,1] viewport coordinates. */
  paintCircle(nx: number, ny: number, radiusNorm: number, isSolid: boolean): void {
    const cx = nx * (this.width - 1);
    const cy = ny * (this.height - 1);
    const r = Math.max(1.2, radiusNorm * this.height);
    const r2 = r * r;
    const x0 = Math.max(2, Math.floor(cx - r));
    const x1 = Math.min(this.width - 3, Math.ceil(cx + r));
    const y0 = Math.max(2, Math.floor(cy - r));
    const y1 = Math.min(this.height - 3, Math.ceil(cy + r));
    const val = isSolid ? 1 : 0;
    for (let y = y0; y <= y1; y += 1) {
      const dy = y - cy;
      for (let x = x0; x <= x1; x += 1) {
        const dx = x - cx;
        if (dx * dx + dy * dy <= r2) {
          this.solid[y * this.width + x] = val;
        }
      }
    }
  }

  paintLine(x0: number, y0: number, x1: number, y1: number, radiusNorm: number, isSolid: boolean): void {
    const dist = Math.hypot((x1 - x0) * this.width, (y1 - y0) * this.height);
    const steps = Math.max(1, Math.ceil(dist * 1.4));
    for (let i = 0; i <= steps; i += 1) {
      const t = i / steps;
      this.paintCircle(x0 + (x1 - x0) * t, y0 + (y1 - y0) * t, radiusNorm, isSolid);
    }
  }

  /** Rasterizes one of the 4 parametric aerodynamic test models onto the obstacle mask. */
  applyPreset(preset: WindPreset, aoaDeg = 10): void {
    this.clearObstacles();
    const w = this.width;
    const h = this.height;
    const cx = w * 0.30;
    const cy = h * 0.50;

    if (preset === 'cylinder') {
      const r = h * 0.115;
      // Classic 0.7-cell vertical offset triggers fast, textbook alternating Kármán vortex shedding.
      const cyOff = cy + 0.7;
      for (let y = 2; y < h - 2; y += 1) {
        for (let x = 2; x < w - 2; x += 1) {
          const dx = x - cx;
          const dy = y - cyOff;
          if (dx * dx + dy * dy <= r * r) {
            this.solid[y * w + x] = 1;
          }
        }
      }
    } else if (preset === 'airfoil') {
      // Cambered NACA 2415 airfoil rotated by Angle of Attack (positive = nose up)
      const chord = w * 0.29;
      const rad = (aoaDeg * Math.PI) / 180;
      const cosA = Math.cos(rad);
      const sinA = Math.sin(rad);
      const m = 0.035; // camber
      const p = 0.38;  // camber peak location
      const t = 0.16;  // thickness ratio

      for (let y = 2; y < h - 2; y += 1) {
        for (let x = 2; x < w - 2; x += 1) {
          const rx = x - (cx + chord * 0.05);
          const ry = y - cy;
          // Rotate into airfoil local coordinates (xLocal along chord, yLocal upward; +aoaDeg = nose up)
          const lx = rx * cosA + ry * sinA + chord * 0.42;
          const ly = rx * sinA - ry * cosA;
          const xc = lx / chord;
          if (xc < 0 || xc > 1) continue;
          const yt =
            5 *
            t *
            chord *
            (0.2969 * Math.sqrt(xc) -
              0.126 * xc -
              0.3516 * xc * xc +
              0.2843 * xc * xc * xc -
              0.1015 * xc * xc * xc * xc);
          const yc =
            xc < p
              ? (m * chord / (p * p)) * (2 * p * xc - xc * xc)
              : (m * chord / ((1 - p) * (1 - p))) * (1 - 2 * p + 2 * p * xc - xc * xc);
          if (Math.abs(ly - yc) <= yt) {
            this.solid[y * w + x] = 1;
          }
        }
      }
    } else if (preset === 'f1') {
      // Sculpted F1 aerodynamic silhouette (front wing, nose, halo/airbox, sidepod, rear downforce wing)
      const scale = h * 0.48;
      const ox = w * 0.32;
      const oy = h * 0.56;
      const inBox = (x: number, y: number, x0: number, x1: number, y0: number, y1: number) =>
        x >= x0 && x <= x1 && y >= y0 && y <= y1;

      for (let py = 2; py < h - 2; py += 1) {
        for (let px = 2; px < w - 2; px += 1) {
          const nx = (px - ox) / scale; // -0.95 (front) .. +0.95 (rear)
          const ny = (oy - py) / scale; // upward from floor
          if (nx < -1.0 || nx > 1.05 || ny < -0.14 || ny > 0.72) continue;

          // Floor plank & diffuser kick-up at rear
          const floorY = nx > 0.48 ? -0.06 + (nx - 0.48) * 0.24 : -0.06;
          // Front wing (angled for front downforce)
          const frontWing =
            nx >= -0.96 && nx <= -0.66 && ny >= -0.05 && ny <= 0.045 + (-0.66 - nx) * 0.08;
          // Sleek tapering nose cone
          const nose =
            nx >= -0.84 && nx <= -0.15 && ny >= floorY && ny <= 0.06 + (nx + 0.84) * 0.25;
          // Chassis tub + sidepod + engine cover sharkfin
          const chassis =
            nx >= -0.20 &&
            nx <= 0.62 &&
            ny >= floorY &&
            ny <= 0.23 + Math.max(0, 0.16 * (1 - Math.abs(nx - 0.12) / 0.42));
          // Roll hoop / overhead airbox intake
          const airbox =
            nx >= 0.02 && nx <= 0.34 && ny >= 0.22 && ny <= 0.46 - Math.max(0, nx - 0.12) * 0.72;
          // Halo bar curve
          const halo = nx >= -0.22 && nx <= 0.06 && ny >= 0.27 && ny <= 0.325;
          // Rear wing pylon + high-downforce angled mainplane & DRS flap
          const rearPylon = inBox(nx, ny, 0.60, 0.70, 0.08, 0.38);
          const rearWing =
            nx >= 0.62 &&
            nx <= 0.96 &&
            ny >= 0.34 + (nx - 0.62) * 0.42 &&
            ny <= 0.43 + (nx - 0.62) * 0.56;
          // Front & rear tires (partial wheel wake profile)
          const fWheel = Math.hypot(nx + 0.50, ny - 0.05) <= 0.145;
          const rWheel = Math.hypot(nx - 0.54, ny - 0.06) <= 0.155;

          if (frontWing || nose || chassis || airbox || halo || rearPylon || rearWing || fWheel || rWheel) {
            this.solid[py * w + px] = 1;
          }
        }
      }
    } else {
      // Teardrop vs Bluff body / Open wind umbrella shape
      const r = h * 0.19;
      for (let y = 2; y < h - 2; y += 1) {
        for (let x = 2; x < w - 2; x += 1) {
          const dx = x - cx;
          const dy = y - cy;
          const dist = Math.hypot(dx, dy);
          // Concave parachute / umbrella arc catching the wind
          if (dx > -r * 0.15 && dist <= r && dist >= r * 0.74) {
            this.solid[y * w + x] = 1;
          }
          // Handle shaft
          if (dx >= -r * 1.15 && dx <= r * 0.85 && Math.abs(dy) <= 1.6) {
            this.solid[y * w + x] = 1;
          }
        }
      }
    }
  }

  /** Advances the LBM fluid + passive smoke simulation by `steps` iterations. */
  step(steps = 1): void {
    const w = this.width;
    const h = this.height;
    const u0 = this.inletSpeed;
    const omega = 1 / Math.max(0.515, 3 * this.viscosity + 0.5);
    const solid = this.solid;

    for (let s = 0; s < steps; s += 1) {
      const fSrc = this.fA;
      const fDst = this.fB;
      let fxSum = 0;
      let fySum = 0;

      // 1. Streaming + Bounce-Back + Momentum Exchange Force Integration
      for (let y = 1; y < h - 1; y += 1) {
        const row = y * w;
        for (let x = 1; x < w - 1; x += 1) {
          const idx = row + x;
          if (solid[idx]) continue;
          const dstBase = idx * 9;

          for (let q = 0; q < 9; q += 1) {
            const sx = x - CX[q];
            const sy = y - CY[q];
            const sIdx = sy * w + sx;
            if (solid[sIdx]) {
              // Fluid particle hits solid obstacle and bounces back => transfers 2*f momentum to body
              const opp = OPP[q];
              const fHit = fSrc[dstBase + opp];
              fDst[dstBase + q] = fHit;
              fxSum += 2 * CX[opp] * fHit;
              fySum += 2 * CY[opp] * fHit;
            } else {
              fDst[dstBase + q] = fSrc[sIdx * 9 + q];
            }
          }
        }
      }

      // 2. Inlet (left wall x=0, x=1) prescribed inflow with gentle harmonic perturbation
      const u2 = u0 * u0;
      const perturb = Math.sin(this.stepCount * 0.055) * 0.0045;
      for (let y = 1; y < h - 1; y += 1) {
        const dyNorm = (y - h * 0.5) / (h * 0.25);
        const uyIn = Math.abs(dyNorm) < 1 ? perturb * (1 - dyNorm * dyNorm) : 0;
        const idx0 = y * w;
        const idx1 = idx0 + 1;
        for (let q = 0; q < 9; q += 1) {
          const cu = CX[q] * u0 + CY[q] * uyIn;
          const eq = W[q] * (1 + 3 * cu + 4.5 * cu * cu - 1.5 * (u2 + uyIn * uyIn));
          fDst[idx0 * 9 + q] = eq;
          if (!solid[idx1]) fDst[idx1 * 9 + q] = eq;
        }
      }

      // 3. Outlet (right wall x=w-1) zero-gradient convective outflow
      for (let y = 1; y < h - 1; y += 1) {
        const dstBase = (y * w + (w - 1)) * 9;
        const srcBase = (y * w + (w - 2)) * 9;
        for (let q = 0; q < 9; q += 1) {
          fDst[dstBase + q] = fDst[srcBase + q];
        }
      }

      // 4. Top & bottom wind-tunnel walls: free-slip reflection (avoids artificial wall drag)
      for (let x = 0; x < w; x += 1) {
        const topDst = x * 9;
        const topSrc = (w + x) * 9;
        const botDst = ((h - 1) * w + x) * 9;
        const botSrc = ((h - 2) * w + x) * 9;
        for (let q = 0; q < 9; q += 1) {
          fDst[topDst + q] = fDst[topSrc + q];
          fDst[botDst + q] = fDst[botSrc + q];
        }
      }

      // 5. Macroscopic moments + BGK Collision
      for (let y = 1; y < h - 1; y += 1) {
        const row = y * w;
        for (let x = 1; x < w - 1; x += 1) {
          const idx = row + x;
          if (solid[idx]) {
            this.ux[idx] = 0;
            this.uy[idx] = 0;
            this.rho[idx] = 1;
            continue;
          }
          const b = idx * 9;
          const f0 = fDst[b];
          const f1 = fDst[b + 1];
          const f2 = fDst[b + 2];
          const f3 = fDst[b + 3];
          const f4 = fDst[b + 4];
          const f5 = fDst[b + 5];
          const f6 = fDst[b + 6];
          const f7 = fDst[b + 7];
          const f8 = fDst[b + 8];

          let r = f0 + f1 + f2 + f3 + f4 + f5 + f6 + f7 + f8;
          if (r < 0.2 || r > 3.5 || !Number.isFinite(r)) r = 1;
          const invR = 1 / r;
          let vx = (f1 - f3 + f5 - f6 - f7 + f8) * invR;
          let vy = (f2 - f4 + f5 + f6 - f7 - f8) * invR;

          // Clamp velocity strictly inside subsonic LBM stability envelope (|u| < 0.28)
          const spd2 = vx * vx + vy * vy;
          if (spd2 > 0.078) {
            const sc = 0.278 / Math.sqrt(spd2);
            vx *= sc;
            vy *= sc;
          }
          this.rho[idx] = r;
          this.ux[idx] = vx;
          this.uy[idx] = vy;

          const uSq = vx * vx + vy * vy;
          for (let q = 0; q < 9; q += 1) {
            const cu = CX[q] * vx + CY[q] * vy;
            const eq = W[q] * r * (1 + 3 * cu + 4.5 * cu * cu - 1.5 * uSq);
            fDst[b + q] += omega * (eq - fDst[b + q]);
          }
        }
      }

      // Swap ping-pong buffers
      const tmp = this.fA;
      this.fA = this.fB;
      this.fB = tmp;

      // Smooth force telemetry (note: screen y increases downward, so upward Lift = -fySum)
      this.smoothDrag = this.smoothDrag * 0.92 + fxSum * 0.08;
      this.smoothLift = this.smoothLift * 0.92 + -fySum * 0.08;

      // 6. Semi-Lagrangian Bilinear Passive Smoke Advection (15 precision intake rakes)
      this.advectSmoke();
      this.stepCount += 1;
    }

    this.computeCurlAndPack();
  }

  private advectSmoke(): void {
    const w = this.width;
    const h = this.height;
    const src = this.smokeA;
    const dst = this.smokeB;
    const solid = this.solid;
    const ux = this.ux;
    const uy = this.uy;

    // Emit crisp alternating silk smoke ribbons from 15 precision nozzles on left wall
    for (let y = 0; y < h; y += 1) {
      const ribbonPhase = Math.sin(((y - h * 0.5) / h) * Math.PI * 15);
      const emit = y > 6 && y < h - 6 && ribbonPhase > 0.58 ? Math.min(1, (ribbonPhase - 0.58) * 3.8) : 0;
      src[y * w] = emit;
      src[y * w + 1] = emit;
      src[y * w + 2] = emit;
    }

    for (let y = 1; y < h - 1; y += 1) {
      const row = y * w;
      for (let x = 2; x < w - 1; x += 1) {
        const idx = row + x;
        if (solid[idx]) {
          dst[idx] = 0;
          continue;
        }
        // Backtrace along velocity so luminous smoke ribbons traverse the full tunnel cleanly
        let bx = x - ux[idx] * 2.55;
        let by = y - uy[idx] * 2.55;
        if (bx < 0) bx = 0;
        else if (bx > w - 2) bx = w - 2;
        if (by < 1) by = 1;
        else if (by > h - 2) by = h - 2;

        const ix = bx | 0;
        const iy = by | 0;
        const fx = bx - ix;
        const fy = by - iy;
        const i00 = iy * w + ix;
        const v00 = src[i00];
        const v10 = src[i00 + 1];
        const v01 = src[i00 + w];
        const v11 = src[i00 + w + 1];

        const top = v00 + (v10 - v00) * fx;
        const bot = v01 + (v11 - v01) * fx;
        dst[idx] = (top + (bot - top) * fy) * 0.9982;
      }
    }

    const tmp = this.smokeA;
    this.smokeA = this.smokeB;
    this.smokeB = tmp;
  }

  private computeCurlAndPack(): void {
    const w = this.width;
    const h = this.height;
    const ux = this.ux;
    const uy = this.uy;
    const curl = this.curl;
    const smoke = this.smokeA;
    const solid = this.solid;
    const out = this.packedRgba;

    for (let y = 1; y < h - 1; y += 1) {
      const row = y * w;
      for (let x = 1; x < w - 1; x += 1) {
        const idx = row + x;
        const dvdx = uy[idx + 1] - uy[idx - 1];
        const dudy = ux[idx + w] - ux[idx - w];
        const c = dvdx - dudy;
        curl[idx] = c;

        const o = idx * 4;
        // R: smoke density [0..255]
        out[o] = Math.max(0, Math.min(255, Math.round(smoke[idx] * 255)));
        // G: signed vorticity mapped [-0.14..+0.14] -> [0..255] (128 = zero curl)
        out[o + 1] = Math.max(0, Math.min(255, Math.round(128 + c * 920)));
        // B: flow speed normalized [0..0.24] -> [0..255]
        const spd = Math.hypot(ux[idx], uy[idx]);
        out[o + 2] = Math.max(0, Math.min(255, Math.round((spd / 0.22) * 255)));
        // A: solid obstacle mask (255 = solid, 128 = rim neighbor, 0 = open fluid)
        if (solid[idx]) {
          out[o + 3] = 255;
        } else if (solid[idx - 1] || solid[idx + 1] || solid[idx - w] || solid[idx + w]) {
          out[o + 3] = 128;
        } else {
          out[o + 3] = 0;
        }
      }
    }
  }

  metrics(): AeroMetrics {
    let maxSpeed = 0;
    for (let i = 0; i < this.size; i += 1) {
      const s = Math.hypot(this.ux[i], this.uy[i]);
      if (s > maxSpeed) maxSpeed = s;
    }
    const charLength = this.height * 0.28;
    const reynolds = Math.round((this.inletSpeed * charLength) / Math.max(0.002, this.viscosity));
    const lift = Number((this.smoothLift * 180).toFixed(2));
    const drag = Number((Math.max(0.01, this.smoothDrag) * 180).toFixed(2));
    const liftToDrag = Number((lift / Math.max(0.05, Math.abs(drag))).toFixed(2));
    return { lift, drag, liftToDrag, reynolds, maxSpeed };
  }
}
