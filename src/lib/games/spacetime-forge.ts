/**
 * OIYO Spacetime Forge — Real-Time Relativistic Gravity Field, Gravitational Wave & Celestial Genesis Engine.
 *
 * Pure deterministic TypeScript physics engine (zero external deps, 100% unit-testable):
 * - Velocity-Verlet N-body orbital mechanics with softening
 * - Astrophysical mass accretion & evolution (Dust -> Rocky -> Habitable Ocean -> Gas Giant -> Star -> Black Hole)
 * - Real Roche Limit tidal shattering into glowing orbiting planetary ring shards
 * - Continuous binary quadrupole gravitational waves + collision merger wave bursts
 * - Live Goldilocks Habitable Zone orbit detection & arcade-physics scoring
 */

export type ForgeStage = 'genesis' | 'waves' | 'roche' | 'sandbox';
export type BodyKind = 'rocky' | 'ocean' | 'gas' | 'star' | 'blue_giant' | 'blackhole';

export interface TrailPoint {
  readonly x: number;
  readonly z: number;
}

export interface CelestialBody {
  id: number;
  x: number;
  z: number;
  vx: number;
  vz: number;
  mass: number;
  radius: number;
  kind: BodyKind;
  color: string;
  orbits: number;
  angleAccum: number;
  lastAngle: number;
  rocheStress: number;
  habitableTicks: number;
  trail: TrailPoint[];
}

export interface DustParticle {
  x: number;
  z: number;
  vx: number;
  vz: number;
  color: string;
  size: number;
  ringOrigin: boolean;
}

export interface GravityWaveBurst {
  x: number;
  z: number;
  radius: number;
  maxRadius: number;
  amplitude: number;
  age: number;
}

export interface LagrangePoint {
  readonly label: 'L4' | 'L5';
  readonly x: number;
  readonly z: number;
  readonly active: boolean;
}

export interface StageMission {
  readonly id: string;
  readonly done: boolean;
  readonly progress: string;
}

export interface ForgeTelemetry {
  readonly score: number;
  readonly bodyCount: number;
  readonly habitableCount: number;
  readonly totalOrbits: number;
  readonly rocheRingsCreated: number;
  readonly waveCount: number;
  readonly strainPeak: number;
  readonly maxStrainSeen: number;
  readonly lagrangeTicks: number;
  readonly lagrangePoints: readonly LagrangePoint[];
  readonly missions: readonly StageMission[];
  readonly goldilocksInner: number;
  readonly goldilocksOuter: number;
  readonly rocheRadius: number;
  readonly rocheCenterX: number;
  readonly rocheCenterZ: number;
}

export const GRAVITY_G = 28.0;
export const WORLD_RADIUS = 22.0;

/** Classifies a celestial body purely by its physical mass (and habitable zone status). */
export function classifyBody(mass: number, inHabitableZone = false): { kind: BodyKind; radius: number; color: string } {
  if (mass >= 340) return { kind: 'blackhole', radius: 1.05, color: '#050508' };
  if (mass >= 180) return { kind: 'blue_giant', radius: 1.25, color: '#7dd3fc' };
  if (mass >= 60) return { kind: 'star', radius: 1.05, color: '#fbbf24' };
  if (mass >= 16) return { kind: 'gas', radius: 0.78, color: '#f59e0b' };
  if (inHabitableZone && mass >= 2.5) return { kind: 'ocean', radius: 0.44, color: '#38bdf8' };
  return { kind: 'rocky', radius: 0.34 + Math.min(0.2, mass * 0.012), color: '#cbd5e1' };
}

/** Computes the Roche Limit radius around a primary massive body (rigid/fluid visual blend). */
export function computeRocheRadius(primaryRadius: number, primaryMass: number): number {
  if (primaryMass < 16) return 0;
  return primaryRadius * 3.15 + Math.pow(primaryMass, 0.22) * 0.65;
}

/** Computes the equilateral triangular Lagrange Points L4 (+60°) and L5 (-60°) of a two-body pair. */
export function computeLagrangePoints(
  primary: Pick<CelestialBody, 'x' | 'z'>,
  secondary: Pick<CelestialBody, 'x' | 'z'>,
): readonly [Omit<LagrangePoint, 'active'>, Omit<LagrangePoint, 'active'>] {
  const dx = secondary.x - primary.x;
  const dz = secondary.z - primary.z;
  const cos60 = 0.5;
  const sin60 = Math.sqrt(3) * 0.5;
  return [
    { label: 'L4', x: primary.x + dx * cos60 - dz * sin60, z: primary.z + dx * sin60 + dz * cos60 },
    { label: 'L5', x: primary.x + dx * cos60 + dz * sin60, z: primary.z - dx * sin60 + dz * cos60 },
  ] as const;
}

export class SpacetimeForgeSim {
  bodies: CelestialBody[] = [];
  dust: DustParticle[] = [];
  waves: GravityWaveBurst[] = [];

  stage: ForgeStage = 'genesis';
  gravityScale = 1.0;
  waveAmp = 1.0;
  simTime = 0;

  score = 0;
  totalOrbits = 0;
  rocheRingsCreated = 0;
  waveCount = 0;
  maxStrainSeen = 0;
  lagrangeTicks = 0;
  chirpSerial = 0;
  shatterSerial = 0;
  private awardedMissions = new Set<string>();

  // Binary quadrupole emitter info (used by WebGL 2 spacetime grid shader!)
  binaryActive = false;
  binaryCenterX = 0;
  binaryCenterZ = 0;
  binaryPhase = 0;
  binaryStrength = 0;

  private nextId = 1;
  private rngState = 0x9e3779b9;

  constructor(stage: ForgeStage = 'genesis') {
    this.loadStage(stage);
  }

  private rand(): number {
    this.rngState = (Math.imul(this.rngState, 1664525) + 1013904223) >>> 0;
    return this.rngState / 4294967296;
  }

  loadStage(stage: ForgeStage): void {
    this.stage = stage;
    this.bodies = [];
    this.dust = [];
    this.waves = [];
    this.score = 0;
    this.totalOrbits = 0;
    this.rocheRingsCreated = 0;
    this.waveCount = 0;
    this.maxStrainSeen = 0;
    this.lagrangeTicks = 0;
    this.awardedMissions.clear();
    this.simTime = 0;
    this.rngState = 0x51a7c0de ^ stage.charCodeAt(0);
    this.binaryActive = false;
    this.binaryStrength = 0;

    if (stage === 'genesis') {
      // Central yellow star + 3 forming planets + glowing proto-planetary accretion dust disk
      const starM = 125;
      const star = this.spawnBody(0, 0, 0, 0, starM);
      this.spawnCircularPlanet(0, 0, starM, 6.4, 0.35, 4.5);
      this.spawnCircularPlanet(0, 0, starM, 8.6, 2.25, 6.8, true); // Habitable Ocean World!
      this.spawnCircularPlanet(0, 0, starM, 13.0, 4.4, 22.0);     // Outer Gas Giant!
      this.balanceCenterOfMass(star);
      this.spawnProtoDisk(0, 0, starM, 180, 4.4, 14.5, false);
      // Kick off one dramatic gentle ripple wave so spacetime curvature shines immediately
      this.emitWave(0, 0, 0.65);
    } else if (stage === 'waves') {
      // Twin inspiraling black holes continuously pumping spiral quadrupole gravitational waves!
      const bhM = 380;
      const sep = 2.6;
      const vOrb = Math.sqrt((GRAVITY_G * this.gravityScale * bhM) / (4 * sep)) * 0.99;
      this.spawnBody(-sep, 0, 0, vOrb, bhM);
      this.spawnBody(sep, 0, 0, -vOrb, bhM);
      // Circumbinary planets surfing the gravitational waves
      const totalM = bhM * 2;
      this.spawnCircularPlanet(0, 0, totalM, 9.8, 0.9, 8.0, true);
      this.spawnCircularPlanet(0, 0, totalM, 13.8, 3.6, 22.0);
      this.spawnProtoDisk(0, 0, totalM, 150, 7.6, 15.8, false);
      this.emitWave(0, 0, 1.15);
    } else if (stage === 'roche') {
      // Giant ringed gas titan + icy moon plunging inside the Roche Limit to shatter into rings!
      const giantM = 165;
      this.spawnBody(0, 0, 0, 0, giantM);
      // Existing luminous ice ring around the giant
      this.spawnProtoDisk(0, 0, giantM, 190, 2.5, 4.6, true);
      // Outer guardian moons + 1 grazing moon skimming right near the Roche Limit
      this.spawnCircularPlanet(0, 0, giantM, 7.4, 0.5, 6.2, true);
      this.spawnCircularPlanet(0, 0, giantM, 11.4, 3.1, 9.5);
      // Grazing moon on eccentric orbit that will shatter when plunging inward
      const vGraze = Math.sqrt((GRAVITY_G * giantM) / 5.9) * 0.86;
      this.spawnBody(5.9, 0, 0, vGraze, 4.5);
      this.emitWave(0, 0, 0.72);
    } else {
      // Sandbox: Binary star + habitable world + rich nebula dust
      const starM = 110;
      this.spawnBody(0, 0, 0, 0, starM);
      this.spawnCircularPlanet(0, 0, starM, 7.8, 1.1, 7.0, true);
      this.spawnCircularPlanet(0, 0, starM, 12.2, 4.0, 20.0);
      this.spawnProtoDisk(0, 0, starM, 130, 4.5, 14.2, false);
    }
  }

  /** Zeroes net system momentum on the primary star so the solar system stays centered cleanly. */
  private balanceCenterOfMass(primary: CelestialBody): void {
    let px = 0;
    let pz = 0;
    for (let i = 0; i < this.bodies.length; i += 1) {
      const b = this.bodies[i];
      if (b === primary) continue;
      px += b.vx * b.mass;
      pz += b.vz * b.mass;
    }
    primary.vx = -px / Math.max(1, primary.mass);
    primary.vz = -pz / Math.max(1, primary.mass);
  }

  spawnBody(x: number, z: number, vx: number, vz: number, mass: number, forceHabitable = false): CelestialBody {
    const cls = classifyBody(mass, forceHabitable);
    const body: CelestialBody = {
      id: this.nextId++,
      x,
      z,
      vx,
      vz,
      mass,
      radius: cls.radius,
      kind: cls.kind,
      color: cls.color,
      orbits: 0,
      angleAccum: 0,
      lastAngle: Math.atan2(z, x),
      rocheStress: 0,
      habitableTicks: forceHabitable ? 90 : 0,
      trail: [{ x, z }],
    };
    this.bodies.push(body);
    return body;
  }

  private spawnCircularPlanet(
    cx: number,
    cz: number,
    centralMass: number,
    dist: number,
    angle: number,
    mass: number,
    forceHabitable = false,
  ): CelestialBody {
    const v = Math.sqrt((GRAVITY_G * this.gravityScale * centralMass) / Math.max(0.5, dist));
    const x = cx + Math.cos(angle) * dist;
    const z = cz + Math.sin(angle) * dist;
    const vx = -Math.sin(angle) * v;
    const vz = Math.cos(angle) * v;
    return this.spawnBody(x, z, vx, vz, mass, forceHabitable);
  }

  private spawnProtoDisk(
    cx: number,
    cz: number,
    centralMass: number,
    count: number,
    rMin: number,
    rMax: number,
    isRing: boolean,
  ): void {
    const palette = isRing
      ? ['#e0f2fe', '#bae6fd', '#fde68a', '#f8fafc']
      : ['#93c5fd', '#fcd34d', '#c4b5fd', '#67e8f9'];
    for (let i = 0; i < count; i += 1) {
      const r = rMin + this.rand() * (rMax - rMin);
      const ang = this.rand() * Math.PI * 2;
      const v = Math.sqrt((GRAVITY_G * this.gravityScale * centralMass) / Math.max(0.5, r)) * (0.96 + this.rand() * 0.08);
      this.dust.push({
        x: cx + Math.cos(ang) * r,
        z: cz + Math.sin(ang) * r,
        vx: -Math.sin(ang) * v,
        vz: Math.cos(ang) * v,
        color: palette[i % palette.length],
        size: isRing ? 1.4 + this.rand() * 1.4 : 1.0 + this.rand() * 1.6,
        ringOrigin: isRing,
      });
    }
  }

  emitWave(x: number, z: number, amplitude = 0.85): void {
    this.waves.push({
      x,
      z,
      radius: 0.6,
      maxRadius: WORLD_RADIUS * 1.75,
      amplitude: Math.min(2.2, amplitude) * this.waveAmp,
      age: 0,
    });
    if (this.waves.length > 6) this.waves.shift();
    this.waveCount += 1;
    this.chirpSerial += 1;
  }

  /** Computes a curved geodesic preview path for drag-to-slingshot launches. */
  predictTrajectory(x: number, z: number, vx: number, vz: number, steps = 46, dt = 0.045): TrailPoint[] {
    const pts: TrailPoint[] = [{ x, z }];
    let px = x;
    let pz = z;
    let pvx = vx;
    let pvz = vz;
    const G = GRAVITY_G * this.gravityScale;
    for (let s = 0; s < steps; s += 1) {
      let ax = 0;
      let az = 0;
      for (let i = 0; i < this.bodies.length; i += 1) {
        const b = this.bodies[i];
        const dx = b.x - px;
        const dz = b.z - pz;
        const d2 = dx * dx + dz * dz + 0.55;
        const invD = 1 / Math.sqrt(d2);
        const f = (G * b.mass) / (d2 * Math.sqrt(d2));
        ax += dx * f;
        az += dz * f;
        if (1 / invD < b.radius * 0.9) return pts;
      }
      pvx += ax * dt;
      pvz += az * dt;
      px += pvx * dt;
      pz += pvz * dt;
      pts.push({ x: px, z: pz });
    }
    return pts;
  }

  /** Advances N-body orbital dynamics, Roche limit shattering, accretion merges, and gravitational waves. */
  step(dt: number, substeps = 2): void {
    const h = Math.min(0.032, Math.max(0.002, dt)) / substeps;
    const G = GRAVITY_G * this.gravityScale;

    for (let sub = 0; sub < substeps; sub += 1) {
      this.simTime += h;
      const n = this.bodies.length;

      // 1. Pairwise N-body accelerations
      const ax = new Float64Array(n);
      const az = new Float64Array(n);
      for (let i = 0; i < n; i += 1) {
        const bi = this.bodies[i];
        for (let j = i + 1; j < n; j += 1) {
          const bj = this.bodies[j];
          const dx = bj.x - bi.x;
          const dz = bj.z - bi.z;
          const d2 = dx * dx + dz * dz + 0.42;
          const invD = 1 / Math.sqrt(d2);
          const f = (G * invD) / d2;
          ax[i] += dx * f * bj.mass;
          az[i] += dz * f * bj.mass;
          ax[j] -= dx * f * bi.mass;
          az[j] -= dz * f * bi.mass;
        }
      }

      // 2. Integrate positions + gentle gravitational-wave radiation nudge
      for (let i = 0; i < n; i += 1) {
        const b = this.bodies[i];
        b.vx += ax[i] * h;
        b.vz += az[i] * h;

        // Expanding merger gravitational waves gently push/resonate lighter orbiting worlds
        for (let wIdx = 0; wIdx < this.waves.length; wIdx += 1) {
          const wv = this.waves[wIdx];
          const dx = b.x - wv.x;
          const dz = b.z - wv.z;
          const dist = Math.hypot(dx, dz) || 1;
          const delta = Math.abs(dist - wv.radius);
          if (delta < 1.3 && b.mass < 40) {
            const kick = wv.amplitude * (1 - delta / 1.3) * 0.45 * h;
            b.vx += (dx / dist) * kick;
            b.vz += (dz / dist) * kick;
          }
        }

        b.x += b.vx * h;
        b.z += b.vz * h;
      }

      // 3. Detect Binary Pair for continuous spiral Quadrupole Gravitational Waves
      let heaviestA: CelestialBody | null = null;
      let heaviestB: CelestialBody | null = null;
      for (let i = 0; i < this.bodies.length; i += 1) {
        const b = this.bodies[i];
        if (!heaviestA || b.mass > heaviestA.mass) {
          heaviestB = heaviestA;
          heaviestA = b;
        } else if (!heaviestB || b.mass > heaviestB.mass) {
          heaviestB = b;
        }
      }

      if (heaviestA && heaviestB && heaviestB.mass >= 80) {
        const sep = Math.hypot(heaviestB.x - heaviestA.x, heaviestB.z - heaviestA.z);
        this.binaryActive = sep < 11;
        this.binaryCenterX = (heaviestA.x * heaviestA.mass + heaviestB.x * heaviestB.mass) / (heaviestA.mass + heaviestB.mass);
        this.binaryCenterZ = (heaviestA.z * heaviestA.mass + heaviestB.z * heaviestB.mass) / (heaviestA.mass + heaviestB.mass);
        this.binaryPhase = Math.atan2(heaviestB.z - heaviestA.z, heaviestB.x - heaviestA.x);
        this.binaryStrength = Math.min(1.8, (Math.sqrt(heaviestA.mass * heaviestB.mass) / 280) * (5.2 / Math.max(2.0, sep))) * this.waveAmp;
      } else {
        this.binaryActive = false;
        this.binaryStrength = 0;
      }

      // 4. Accretion Collisions & Roche Limit Tidal Shattering
      const removed = new Set<number>();
      for (let i = 0; i < this.bodies.length; i += 1) {
        if (removed.has(i)) continue;
        const bi = this.bodies[i];
        for (let j = i + 1; j < this.bodies.length; j += 1) {
          if (removed.has(j)) continue;
          const bj = this.bodies[j];
          const dx = bj.x - bi.x;
          const dz = bj.z - bi.z;
          const dist = Math.hypot(dx, dz);

          // Direct accretion merger!
          if (dist < (bi.radius + bj.radius) * 0.85) {
            const major = bi.mass >= bj.mass ? bi : bj;
            const minor = bi.mass >= bj.mass ? bj : bi;
            const minorIdx = bi.mass >= bj.mass ? j : i;
            const totalMass = major.mass + minor.mass;
            major.vx = (major.vx * major.mass + minor.vx * minor.mass) / totalMass;
            major.vz = (major.vz * major.mass + minor.vz * minor.mass) / totalMass;
            major.x = (major.x * major.mass + minor.x * minor.mass) / totalMass;
            major.z = (major.z * major.mass + minor.z * minor.mass) / totalMass;
            major.mass = totalMass;
            const nextCls = classifyBody(major.mass, major.kind === 'ocean');
            major.kind = nextCls.kind;
            major.radius = nextCls.radius;
            major.color = nextCls.color;

            // Emit merger gravitational wave & eject hot glowing accretion sparks
            const waveStrength = Math.min(1.9, 0.35 + Math.sqrt(minor.mass) * 0.16);
            this.emitWave(major.x, major.z, waveStrength);
            this.score += Math.round(120 + minor.mass * 18);
            this.spawnCollisionSparks(major.x, major.z, major.vx, major.vz, 16);
            removed.add(minorIdx);
            continue;
          }

          // Roche Limit Tidal Disruption: small moon shredded into sparkling Saturn ring!
          const major = bi.mass >= bj.mass ? bi : bj;
          const minor = bi.mass >= bj.mass ? bj : bi;
          const minorIdx = bi.mass >= bj.mass ? j : i;
          if (major.mass >= 55 && minor.mass <= 12 && major.mass / minor.mass >= 10) {
            const rocheR = computeRocheRadius(major.radius, major.mass);
            if (dist < rocheR) {
              minor.rocheStress += h * (2.6 + (rocheR - dist) * 1.4);
              if (minor.rocheStress >= 0.78) {
                this.shatterIntoRing(minor, major);
                this.rocheRingsCreated += 1;
                this.shatterSerial += 1;
                this.score += 500;
                this.emitWave(minor.x, minor.z, 0.65);
                removed.add(minorIdx);
              }
            } else {
              minor.rocheStress = Math.max(0, minor.rocheStress - h * 0.6);
            }
          }
        }
      }
      if (removed.size > 0) {
        this.bodies = this.bodies.filter((_, idx) => !removed.has(idx));
      }

      // 5. Habitable Zone Evolution & Orbit Counting
      const primary = heaviestA;
      if (primary) {
        const gInner = 6.2;
        const gOuter = 10.6;
        for (let i = 0; i < this.bodies.length; i += 1) {
          const b = this.bodies[i];
          if (b === primary || b.mass >= 45) continue;
          const dx = b.x - primary.x;
          const dz = b.z - primary.z;
          const dist = Math.hypot(dx, dz);
          const ang = Math.atan2(dz, dx);
          let dAng = ang - b.lastAngle;
          if (dAng > Math.PI) dAng -= Math.PI * 2;
          if (dAng < -Math.PI) dAng += Math.PI * 2;
          b.lastAngle = ang;
          b.angleAccum += Math.abs(dAng);

          if (b.angleAccum >= Math.PI * 2) {
            b.angleAccum -= Math.PI * 2;
            b.orbits += 1;
            this.totalOrbits += 1;
            const inGold = dist >= gInner && dist <= gOuter;
            this.score += inGold ? 250 : 90;
          }

          if (b.mass < 16 && dist >= gInner && dist <= gOuter) {
            b.habitableTicks += 1;
            if (b.habitableTicks > 45 && b.kind === 'rocky') {
              b.kind = 'ocean';
              b.color = '#38bdf8';
              this.score += 300;
            }
          }
        }
      }

      // 5b. Lagrange Point (L4 / L5) Trojan Resonance 2x Bonus Scoring
      if (heaviestA && heaviestB && heaviestA.mass >= 60 && heaviestB.mass >= 14 && heaviestB.mass < heaviestA.mass * 0.6) {
        const lPts = computeLagrangePoints(heaviestA, heaviestB);
        for (let i = 0; i < this.bodies.length; i += 1) {
          const b = this.bodies[i];
          if (b === heaviestA || b === heaviestB || b.mass >= 16) continue;
          const d4 = Math.hypot(b.x - lPts[0].x, b.z - lPts[0].z);
          const d5 = Math.hypot(b.x - lPts[1].x, b.z - lPts[1].z);
          if (d4 < 2.2 || d5 < 2.2) {
            this.lagrangeTicks += 1;
            if (this.lagrangeTicks % 18 === 0) {
              this.score += 60;
            }
          }
        }
      }

      // 6. Advect Dust & Roche Ring Shards under primary massive gravity
      for (let d = 0; d < this.dust.length; d += 1) {
        const pt = this.dust[d];
        let dax = 0;
        let daz = 0;
        for (let i = 0; i < this.bodies.length; i += 1) {
          const b = this.bodies[i];
          if (b.mass < 14) continue;
          const dx = b.x - pt.x;
          const dz = b.z - pt.z;
          const d2 = dx * dx + dz * dz + 0.55;
          const f = (G * b.mass) / (d2 * Math.sqrt(d2));
          dax += dx * f;
          daz += dz * f;
        }
        pt.vx += dax * h;
        pt.vz += daz * h;
        pt.x += pt.vx * h;
        pt.z += pt.vz * h;
      }

      // 7. Expand Gravitational Wave Bursts
      for (let i = this.waves.length - 1; i >= 0; i -= 1) {
        const wv = this.waves[i];
        wv.radius += 11.5 * h;
        wv.age += h;
        wv.amplitude *= Math.pow(0.84, h);
        if (wv.radius > wv.maxRadius || wv.amplitude < 0.04) {
          this.waves.splice(i, 1);
        }
      }
    }

    // Record crisp trails once per frame (avoid huge memory growth)
    for (let i = 0; i < this.bodies.length; i += 1) {
      const b = this.bodies[i];
      const last = b.trail[b.trail.length - 1];
      if (!last || Math.hypot(b.x - last.x, b.z - last.z) > 0.22) {
        b.trail.push({ x: b.x, z: b.z });
        if (b.trail.length > 52) b.trail.shift();
      }
    }
  }

  private spawnCollisionSparks(x: number, z: number, vx: number, vz: number, count: number): void {
    const cols = ['#fef08a', '#fb923c', '#38bdf8', '#f472b6'];
    for (let i = 0; i < count; i += 1) {
      const a = this.rand() * Math.PI * 2;
      const spd = 1.6 + this.rand() * 3.8;
      this.dust.push({
        x: x + Math.cos(a) * 0.4,
        z: z + Math.sin(a) * 0.4,
        vx: vx * 0.6 + Math.cos(a) * spd,
        vz: vz * 0.6 + Math.sin(a) * spd,
        color: cols[i % cols.length],
        size: 1.8 + this.rand() * 1.4,
        ringOrigin: false,
      });
    }
    if (this.dust.length > 340) this.dust.splice(0, this.dust.length - 340);
  }

  private shatterIntoRing(moon: CelestialBody, primary: CelestialBody): void {
    const dist = Math.hypot(moon.x - primary.x, moon.z - primary.z);
    const baseAng = Math.atan2(moon.z - primary.z, moon.x - primary.x);
    const vBase = Math.sqrt((GRAVITY_G * this.gravityScale * primary.mass) / Math.max(1.2, dist));
    const cols = ['#e0f2fe', '#7dd3fc', '#fde68a', '#ffffff'];
    for (let i = 0; i < 64; i += 1) {
      const spreadAng = baseAng + (this.rand() - 0.5) * 1.8;
      const r = Math.max(primary.radius + 0.6, dist + (this.rand() - 0.5) * 1.15);
      const v = vBase * (0.92 + this.rand() * 0.16);
      this.dust.push({
        x: primary.x + Math.cos(spreadAng) * r,
        z: primary.z + Math.sin(spreadAng) * r,
        vx: primary.vx - Math.sin(spreadAng) * v,
        vz: primary.vz + Math.cos(spreadAng) * v,
        color: cols[i % cols.length],
        size: 1.5 + this.rand() * 1.5,
        ringOrigin: true,
      });
    }
    if (this.dust.length > 380) this.dust.splice(0, this.dust.length - 380);
  }

  telemetry(): ForgeTelemetry {
    let habitableCount = 0;
    let primary: CelestialBody | null = null;
    let secondary: CelestialBody | null = null;
    for (let i = 0; i < this.bodies.length; i += 1) {
      const b = this.bodies[i];
      if (b.kind === 'ocean') habitableCount += 1;
      if (!primary || b.mass > primary.mass) {
        secondary = primary;
        primary = b;
      } else if (!secondary || b.mass > secondary.mass) {
        secondary = b;
      }
    }
    let burstAmp = 0;
    for (let i = 0; i < this.waves.length; i += 1) {
      burstAmp = Math.max(burstAmp, this.waves[i].amplitude);
    }
    const strainPeak = Number(((this.binaryStrength * 0.85 + burstAmp) * 1.4).toFixed(2));
    if (strainPeak > this.maxStrainSeen) this.maxStrainSeen = strainPeak;

    const lagrangePoints: LagrangePoint[] = [];
    if (primary && secondary && primary.mass >= 60 && secondary.mass >= 14 && secondary.mass < primary.mass * 0.6) {
      const raw = computeLagrangePoints(primary, secondary);
      for (let li = 0; li < raw.length; li += 1) {
        const lp = raw[li];
        const active = this.bodies.some(
          (b) => b !== primary && b !== secondary && b.mass < 16 && Math.hypot(b.x - lp.x, b.z - lp.z) < 2.2,
        );
        lagrangePoints.push({ ...lp, active });
      }
    }

    let missions: StageMission[];
    if (this.stage === 'genesis') {
      missions = [
        { id: 'habitable', done: habitableCount >= 1, progress: `${habitableCount}/1` },
        { id: 'orbits', done: this.totalOrbits >= 3, progress: `${Math.min(3, this.totalOrbits)}/3` },
        {
          id: 'lagrange_or_ring',
          done: this.lagrangeTicks >= 12 || this.rocheRingsCreated >= 1,
          progress: this.lagrangeTicks >= 12 || this.rocheRingsCreated >= 1 ? 'OK' : '0/1',
        },
      ];
    } else if (this.stage === 'waves') {
      missions = [
        { id: 'strain', done: this.maxStrainSeen >= 2.0, progress: `${this.maxStrainSeen.toFixed(1)}/2.0` },
        { id: 'orbits', done: this.totalOrbits >= 2, progress: `${Math.min(2, this.totalOrbits)}/2` },
        { id: 'waves', done: this.waveCount >= 3, progress: `${Math.min(3, this.waveCount)}/3` },
      ];
    } else if (this.stage === 'roche') {
      missions = [
        { id: 'ring1', done: this.rocheRingsCreated >= 1, progress: `${Math.min(1, this.rocheRingsCreated)}/1` },
        { id: 'ring2', done: this.rocheRingsCreated >= 2, progress: `${Math.min(2, this.rocheRingsCreated)}/2` },
        { id: 'score1500', done: this.score >= 1500, progress: `${Math.min(1500, this.score)}/1500` },
      ];
    } else {
      missions = [
        { id: 'bodies5', done: this.bodies.length >= 5, progress: `${Math.min(5, this.bodies.length)}/5` },
        { id: 'waves2', done: this.waveCount >= 2, progress: `${Math.min(2, this.waveCount)}/2` },
        { id: 'score1000', done: this.score >= 1000, progress: `${Math.min(1000, this.score)}/1000` },
      ];
    }

    for (let i = 0; i < missions.length; i += 1) {
      const ms = missions[i];
      const key = `${this.stage}:${ms.id}`;
      if (ms.done && !this.awardedMissions.has(key)) {
        this.awardedMissions.add(key);
        this.score += 400;
      }
    }

    return {
      score: this.score,
      bodyCount: this.bodies.length,
      habitableCount,
      totalOrbits: this.totalOrbits,
      rocheRingsCreated: this.rocheRingsCreated,
      waveCount: this.waveCount,
      strainPeak,
      maxStrainSeen: this.maxStrainSeen,
      lagrangeTicks: this.lagrangeTicks,
      lagrangePoints,
      missions,
      goldilocksInner: 6.2,
      goldilocksOuter: 10.6,
      rocheRadius: primary ? computeRocheRadius(primary.radius, primary.mass) : 0,
      rocheCenterX: primary ? primary.x : 0,
      rocheCenterZ: primary ? primary.z : 0,
    };
  }
}
