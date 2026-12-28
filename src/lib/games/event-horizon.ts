/**
 * OIYO Event Horizon Lab — Pure Relativistic Black Hole & Nested Cosmic Motion Physics Engine.
 *
 * Deterministic, side-effect-free astrophysics calculations used by EventHorizonLab:
 * - Schwarzschild black hole radius, gravitational time dilation, relativistic orbital velocity
 * - Real Keplerian elliptical orbits (eccentricity e, inclination i, Kepler equation E - e sin E = M)
 * - 60.2 deg ecliptic-to-galactic plane tilt + Earth's Moon secondary helix
 * - Sun's 220 km/s curved Milky Way orbit with ±200 ly vertical Galactic Plane Bobbing sine wave
 * - Milky Way's 600 km/s Laniakea Supercluster stream toward the Great Attractor
 * - Deterministic 16,000-star Milky Way × Andromeda tidal merger
 */

export type CosmicMode = 'blackhole' | 'helical' | 'galaxy';
export type CosmicScale = 'solar' | 'galactic' | 'supercluster';

/** Schwarzschild radius r_s = 2GM/c^2 in km (~2.95325 km per solar mass). */
export const KM_PER_SOLAR_MASS_RS = 2.95325;

export function schwarzschildRadiusKm(solarMasses: number): number {
  return Math.max(0.1, solarMasses) * KM_PER_SOLAR_MASS_RS;
}

/**
 * Gravitational time dilation factor sqrt(1 - 1 / rOverRs).
 * Returns how many hours pass on Earth for 1 hour at `radiusInRs` Schwarzschild radii.
 */
export function earthHoursPerLocalHour(radiusInRs: number): number {
  const safeR = Math.max(1.0005, radiusInRs);
  const factor = Math.sqrt(1 - 1 / safeR);
  return 1 / Math.max(1e-4, factor);
}

/** Circular orbital speed as a fraction of the speed of light c (valid for r > 1.5 r_s). */
export function orbitalSpeedFractionC(radiusInRs: number): number {
  if (radiusInRs <= 1.5) return 1;
  return Math.min(0.9999, Math.sqrt(1 / (2 * (radiusInRs - 1))));
}

/** Human-friendly time dilation readout for 1 hour near the black hole. */
export function formatEarthTime(earthHours: number, locale: string): string {
  const ko = locale === 'ko';
  if (earthHours >= 24 * 365) {
    const yrs = earthHours / (24 * 365);
    return ko ? `지구 ${yrs.toFixed(1)}년` : `${yrs.toFixed(1)} yrs on Earth`;
  }
  if (earthHours >= 24 * 30) {
    const months = earthHours / (24 * 30);
    return ko ? `지구 ${months.toFixed(1)}개월` : `${months.toFixed(1)} mos on Earth`;
  }
  if (earthHours >= 24) {
    const days = earthHours / 24;
    return ko ? `지구 ${days.toFixed(1)}일` : `${days.toFixed(1)} days on Earth`;
  }
  return ko ? `지구 ${earthHours.toFixed(2)}시간` : `${earthHours.toFixed(2)} hrs on Earth`;
}

export interface HelicalPlanetSpec {
  readonly id: string;
  readonly name: { readonly ko: string; readonly en: string };
  readonly orbitRadius: number;   // semi-major axis a
  readonly eccentricity: number;  // real-inspired elliptical eccentricity e (0..0.7)
  readonly inclination: number;   // orbital tilt rad
  readonly argPeriapsis: number;  // ellipse orientation angle rad
  readonly angularSpeed: number;  // mean motion n (rad/s visual)
  readonly size: number;
  readonly color: string;
  readonly rgb: readonly [number, number, number];
  readonly shaderType: number;    // 1=rocky, 2=venus, 3=earth, 4=mars, 5=jupiter, 6=saturn, 7=comet
  readonly hasRing?: boolean;
}

export const HELICAL_PLANETS: readonly HelicalPlanetSpec[] = [
  {
    id: 'mercury',
    name: { ko: '수성', en: 'Mercury' },
    orbitRadius: 1.65,
    eccentricity: 0.24,
    inclination: 0.12,
    argPeriapsis: 0.4,
    angularSpeed: 2.7,
    size: 0.19,
    color: '#cbd5e1',
    rgb: [0.80, 0.85, 0.92],
    shaderType: 1,
  },
  {
    id: 'venus',
    name: { ko: '금성', en: 'Venus' },
    orbitRadius: 2.35,
    eccentricity: 0.05,
    inclination: 0.06,
    argPeriapsis: 1.4,
    angularSpeed: 1.95,
    size: 0.27,
    color: '#fbbf24',
    rgb: [1.0, 0.78, 0.32],
    shaderType: 2,
  },
  {
    id: 'earth',
    name: { ko: '지구', en: 'Earth' },
    orbitRadius: 3.25,
    eccentricity: 0.08,
    inclination: 0.0,
    argPeriapsis: 2.1,
    angularSpeed: 1.48,
    size: 0.32,
    color: '#38bdf8',
    rgb: [0.22, 0.76, 1.0],
    shaderType: 3,
  },
  {
    id: 'mars',
    name: { ko: '화성', en: 'Mars' },
    orbitRadius: 4.15,
    eccentricity: 0.15,
    inclination: 0.08,
    argPeriapsis: 3.4,
    angularSpeed: 1.12,
    size: 0.24,
    color: '#f97316',
    rgb: [0.98, 0.44, 0.20],
    shaderType: 4,
  },
  {
    id: 'jupiter',
    name: { ko: '목성', en: 'Jupiter' },
    orbitRadius: 5.55,
    eccentricity: 0.10,
    inclination: 0.05,
    argPeriapsis: 4.5,
    angularSpeed: 0.68,
    size: 0.56,
    color: '#fdba74',
    rgb: [0.98, 0.72, 0.46],
    shaderType: 5,
  },
  {
    id: 'saturn',
    name: { ko: '토성', en: 'Saturn' },
    orbitRadius: 7.15,
    eccentricity: 0.12,
    inclination: 0.10,
    argPeriapsis: 0.9,
    angularSpeed: 0.48,
    size: 0.46,
    color: '#fde68a',
    rgb: [0.99, 0.88, 0.56],
    shaderType: 6,
    hasRing: true,
  },
  {
    id: 'comet',
    name: { ko: '핼리 혜성', en: 'Halley Comet' },
    orbitRadius: 5.8,
    eccentricity: 0.66,
    inclination: 0.42,
    argPeriapsis: 2.8,
    angularSpeed: 0.85,
    size: 0.20,
    color: '#67e8f9',
    rgb: [0.42, 0.96, 1.0],
    shaderType: 7,
  },
];

export interface Vec3 {
  readonly x: number;
  readonly y: number;
  readonly z: number;
}

/** Solves Kepler's equation M = E - e*sin(E) via 4 Newton-Raphson iterations for exact elliptical speed! */
export function solveKeplerAnomaly(meanAnomaly: number, eccentricity: number): number {
  const e = Math.max(0, Math.min(0.88, eccentricity));
  let E = meanAnomaly + e * Math.sin(meanAnomaly);
  for (let i = 0; i < 4; i += 1) {
    const f = E - e * Math.sin(E) - meanAnomaly;
    const fp = 1 - e * Math.cos(E);
    E -= f / Math.max(1e-5, fp);
  }
  return E;
}

/**
 * Evaluates the Sun's own 3D position along its curved Milky Way galactic orbit + vertical Galactic Plane Bobbing.
 * In reality, the Sun orbits Sagittarius A* at 220 km/s while bobbing ±200 ly up & down every ~64 Myr!
 */
export function sunGalacticPosition(
  t: number,
  helical: boolean,
  bobbing: boolean,
  flightSpeed = 1.0,
): Vec3 {
  if (!helical) return { x: 0, y: 0, z: 0 };
  const s = t * 2.35 * flightSpeed;
  // Gentle curved galactic arc (curving around Milky Way center) + vertical sinusoidal bobbing wave!
  const curveAngle = s * 0.032;
  const arcR = 31.0;
  const x = (Math.cos(curveAngle) - 1) * arcR;
  const z = Math.sin(curveAngle) * arcR;
  const y = bobbing ? Math.sin(s * 0.42) * 1.85 : 0;
  return { x, y, z };
}

/**
 * Computes a planet's true 3D Keplerian elliptical position around the Sun, tilted ~60.2 deg
 * relative to the Sun's galactic travel vector when `helical` is enabled!
 */
export function helicalPlanetPosition(
  planet: HelicalPlanetSpec,
  t: number,
  helical: boolean,
  solarMassScale = 1,
): Vec3 {
  const m = Math.max(0.4, Math.min(3, solarMassScale));
  const a = planet.orbitRadius / Math.pow(m, 0.35);
  const n = planet.angularSpeed * Math.sqrt(m);
  const M = t * n + planet.orbitRadius * 1.7;
  const e = planet.eccentricity;
  const E = solveKeplerAnomaly(M, e);

  // Local elliptical coordinates with Sun at one focus!
  const b = a * Math.sqrt(1 - e * e);
  const lx0 = a * (Math.cos(E) - e);
  const lz0 = b * Math.sin(E);

  // Rotate ellipse by argument of periapsis + orbital inclination
  const cp = Math.cos(planet.argPeriapsis);
  const sp = Math.sin(planet.argPeriapsis);
  const ex = lx0 * cp - lz0 * sp;
  const ez = lx0 * sp + lz0 * cp;
  const ey = Math.sin(E) * a * Math.sin(planet.inclination);

  if (!helical) {
    return { x: ex, y: ey, z: ez };
  }

  // Real Solar System ecliptic plane is tilted ~60.2 deg (~1.05 rad) relative to the Sun's galactic travel axis (+Z).
  const tilt = 1.05;
  const ct = Math.cos(tilt);
  const st = Math.sin(tilt);
  return {
    x: ex,
    y: ey * ct + ez * st,
    z: -ey * st + ez * ct,
  };
}

/** Computes the Moon's secondary sub-helix position orbiting around Earth! */
export function moonOffsetPosition(t: number, helical: boolean): Vec3 {
  const ang = t * 9.5;
  const r = 0.68;
  const mx = Math.cos(ang) * r;
  const mz = Math.sin(ang) * r;
  if (!helical) return { x: mx, y: Math.sin(ang * 0.5) * 0.08, z: mz };
  const tilt = 1.05;
  return {
    x: mx,
    y: mz * Math.sin(tilt),
    z: mz * Math.cos(tilt),
  };
}

export interface GalaxyStar {
  readonly galaxy: 0 | 1; // 0 = Milky Way, 1 = Andromeda
  readonly baseR: number;
  readonly baseAngle: number;
  readonly armOffset: number;
  readonly zJitter: number;
  readonly size: number;
  readonly temp: number; // 0=warm core, 1=hot blue spiral arm
}

/** Deterministic PRNG for reproducible high-density galaxy star fields across reloads and tests. */
export function buildGalaxyStars(countPerGalaxy = 6000): GalaxyStar[] {
  let seed = 0x51a7f00d;
  const rand = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  const stars: GalaxyStar[] = [];
  for (let g = 0; g < 2; g += 1) {
    const arms = g === 0 ? 4 : 2;
    for (let i = 0; i < countPerGalaxy; i += 1) {
      const u = Math.pow(rand(), 1.55);
      const baseR = 0.18 + u * (g === 0 ? 5.6 : 6.4);
      const arm = i % arms;
      const spiral = baseR * 0.92 + (arm / arms) * Math.PI * 2;
      const spread = (rand() - 0.5) * (0.38 + u * 0.92);
      stars.push({
        galaxy: g as 0 | 1,
        baseR,
        baseAngle: spiral + spread,
        armOffset: (rand() - 0.5) * 0.5,
        zJitter: (rand() - 0.5) * (0.24 + (1 - u) * 0.62),
        size: 0.9 + rand() * 2.1,
        temp: Math.min(1, u * 1.15 + rand() * 0.22),
      });
    }
  }
  return stars;
}

/**
 * Evaluates a star's 3D position during the Milky Way–Andromeda merger (`gyr` in [0, 7.0]).
 * Smoothly models first close pass (~3.8 Gyr), tidal tail stretching (~4.6 Gyr), and Milkomeda coalescence (~6.5 Gyr).
 */
export function galaxyMergerStarPos(star: GalaxyStar, gyr: number): Vec3 {
  const t = Math.max(0, Math.min(7.5, gyr));
  const sep =
    t < 4.0
      ? 9.5 * (1 - t / 4.2) + 1.1
      : Math.max(0, 3.8 * Math.exp(-(t - 4.0) * 0.85) * Math.cos((t - 4.0) * 1.9));
  const dir = star.galaxy === 0 ? -1 : 1;
  const cx = dir * sep * 0.55;
  const cy = dir * sep * 0.18 * Math.sin(t * 0.7);
  const cz = dir * sep * 0.28;

  const spin = star.baseAngle + t * (1.35 / Math.sqrt(star.baseR + 0.4)) * (star.galaxy === 0 ? 1 : -0.9);
  const tidal = Math.exp(-Math.pow((t - 4.6) / 1.4, 2)) * (star.baseR / 5.5) * 2.8;
  const r = star.baseR * (1 + tidal * 0.24 * Math.abs(Math.sin(spin * 2)));

  let lx = Math.cos(spin) * r;
  let ly = star.zJitter * (1 + Math.max(0, t - 4.2) * 0.55);
  let lz = Math.sin(spin) * r;

  if (star.galaxy === 1) {
    const tilt = 0.62;
    const ny = ly * Math.cos(tilt) - lz * Math.sin(tilt);
    const nz = ly * Math.sin(tilt) + lz * Math.cos(tilt);
    ly = ny;
    lz = nz;
  }

  const tailShift = tidal * dir * Math.sin(spin) * 0.92;
  return { x: cx + lx + tailShift, y: cy + ly, z: cz + lz + tailShift * 0.5 };
}
