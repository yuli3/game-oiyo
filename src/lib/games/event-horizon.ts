/**
 * OIYO Event Horizon Lab — Pure Relativistic Black Hole & Cosmic Motion Physics Engine.
 *
 * Deterministic, side-effect-free astrophysics calculations used by EventHorizonLab
 * (interactive 3D Black Hole Raymarcher, Helical Solar System, and Milky Way–Andromeda Merger).
 */

export type CosmicMode = 'blackhole' | 'helical' | 'galaxy';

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
  readonly orbitRadius: number;
  readonly angularSpeed: number; // rad/s visual
  readonly size: number;
  readonly color: string;
  readonly hasRing?: boolean;
}

export const HELICAL_PLANETS: readonly HelicalPlanetSpec[] = [
  { id: 'mercury', name: { ko: '수성', en: 'Mercury' }, orbitRadius: 1.55, angularSpeed: 2.8, size: 0.14, color: '#cbd5e1' },
  { id: 'venus', name: { ko: '금성', en: 'Venus' }, orbitRadius: 2.25, angularSpeed: 2.05, size: 0.21, color: '#fbbf24' },
  { id: 'earth', name: { ko: '지구', en: 'Earth' }, orbitRadius: 3.1, angularSpeed: 1.55, size: 0.24, color: '#38bdf8' },
  { id: 'mars', name: { ko: '화성', en: 'Mars' }, orbitRadius: 3.95, angularSpeed: 1.18, size: 0.18, color: '#f97316' },
  { id: 'jupiter', name: { ko: '목성', en: 'Jupiter' }, orbitRadius: 5.3, angularSpeed: 0.72, size: 0.44, color: '#fdba74' },
  { id: 'saturn', name: { ko: '토성', en: 'Saturn' }, orbitRadius: 6.8, angularSpeed: 0.52, size: 0.36, color: '#fde68a', hasRing: true },
];

export interface Vec3 {
  readonly x: number;
  readonly y: number;
  readonly z: number;
}

/**
 * Computes a planet's 3D position in either flat ecliptic mode or helical galactic-motion mode.
 * `solarMassScale` (0.5..2.5) scales orbital speed (Kepler sqrt(M)) and tightens/widens orbit radius.
 */
export function helicalPlanetPosition(
  planet: HelicalPlanetSpec,
  t: number,
  helical: boolean,
  solarMassScale = 1,
): Vec3 {
  const m = Math.max(0.4, Math.min(3, solarMassScale));
  const effRadius = planet.orbitRadius / Math.pow(m, 0.35);
  const effSpeed = planet.angularSpeed * Math.sqrt(m);
  const angle = t * effSpeed + planet.orbitRadius * 1.7;
  // Galactic travel axis is along +Z when helical is enabled (Sun moves forward; trails spiral behind).
  const zOffset = helical ? 0 : 0;
  return {
    x: Math.cos(angle) * effRadius,
    y: Math.sin(angle) * effRadius * (helical ? 1 : 0.12),
    z: helical ? zOffset : Math.sin(angle) * effRadius,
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

/** Deterministic PRNG for reproducible galaxy star fields across reloads and tests. */
export function buildGalaxyStars(countPerGalaxy = 1400): GalaxyStar[] {
  let seed = 0x51a7f00d;
  const rand = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  const stars: GalaxyStar[] = [];
  for (let g = 0; g < 2; g += 1) {
    const arms = g === 0 ? 4 : 2;
    for (let i = 0; i < countPerGalaxy; i += 1) {
      const u = Math.pow(rand(), 1.45);
      const baseR = 0.25 + u * (g === 0 ? 5.2 : 6.0);
      const arm = i % arms;
      const spiral = baseR * 0.85 + (arm / arms) * Math.PI * 2;
      const spread = (rand() - 0.5) * (0.45 + u * 0.85);
      stars.push({
        galaxy: g as 0 | 1,
        baseR,
        baseAngle: spiral + spread,
        armOffset: (rand() - 0.5) * 0.5,
        zJitter: (rand() - 0.5) * (0.28 + (1 - u) * 0.55),
        size: 1.0 + rand() * 1.8,
        temp: Math.min(1, u * 1.15 + rand() * 0.2),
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
  // Distance between galaxy centers shrinks with damped oscillation during flyby & merger.
  const sep = t < 4.0
    ? 9.5 * (1 - t / 4.2) + 1.1
    : Math.max(0, 3.8 * Math.exp(-(t - 4.0) * 0.85) * Math.cos((t - 4.0) * 1.9));
  const dir = star.galaxy === 0 ? -1 : 1;
  const cx = dir * sep * 0.55;
  const cy = dir * sep * 0.18 * Math.sin(t * 0.7);
  const cz = dir * sep * 0.28;

  const spin = star.baseAngle + t * (1.35 / Math.sqrt(star.baseR + 0.4)) * (star.galaxy === 0 ? 1 : -0.9);
  // Tidal stretching peaks after first close encounter (~3.8..5.8 Gyr).
  const tidal = Math.exp(-Math.pow((t - 4.6) / 1.4, 2)) * (star.baseR / 5.5) * 2.6;
  const r = star.baseR * (1 + tidal * 0.22 * Math.abs(Math.sin(spin * 2)));

  let lx = Math.cos(spin) * r;
  let ly = star.zJitter * (1 + Math.max(0, t - 4.2) * 0.55);
  let lz = Math.sin(spin) * r;

  // Tilt Andromeda's disk relative to Milky Way.
  if (star.galaxy === 1) {
    const tilt = 0.62;
    const ny = ly * Math.cos(tilt) - lz * Math.sin(tilt);
    const nz = ly * Math.sin(tilt) + lz * Math.cos(tilt);
    ly = ny;
    lz = nz;
  }

  // Sweeping tidal tail arc along x/z
  const tailShift = tidal * dir * Math.sin(spin) * 0.85;
  return { x: cx + lx + tailShift, y: cy + ly, z: cz + lz + tailShift * 0.5 };
}
