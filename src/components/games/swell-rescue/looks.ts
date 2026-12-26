// Swell Rescue: light and water colour for each sea, and the looks the sea lab blends to by hour and weather.
import type { SeaId, Sky, Stage } from '../../../lib/games/swell-rescue/stages';
import type { Vec3 } from './gl';

export interface Look {
  /** Sun (or moon) height and bearing in degrees; bearing 0 is dead ahead at the start, growing to port. */
  sunUp: number;
  sunAt: number;
  power: number;
  turbid: number;
  cover: number;
  dark: number;
  cirrus: number;
  seed: number;
  /** Light the night sky has of its own. */
  base: Vec3;
  deep: Vec3;
  shallow: Vec3;
  haze: number;
  exposure: number;
  tint: Vec3;
  saturation: number;
  rain: number;
  snow: number;
  lamps: number;
  lightning: boolean;
}

export const LOOKS: Record<SeaId, Look> = {
  bay: { sunUp: 9, sunAt: 32, power: 22, turbid: 0.8, cover: 0.34, dark: 0, cirrus: 0.75, seed: 1.3, base: [0.01, 0.014, 0.03], deep: [0.006, 0.036, 0.05], shallow: [0.05, 0.3, 0.28], haze: 0.00011, exposure: 1.3, tint: [1.02, 1, 1], saturation: 1.2, rain: 0, snow: 0, lamps: 2.5, lightning: false },
  swell: { sunUp: 34, sunAt: 58, power: 22, turbid: 0.8, cover: 0.5, dark: 0, cirrus: 0.35, seed: 4.1, base: [0, 0, 0], deep: [0.003, 0.028, 0.062], shallow: [0.03, 0.24, 0.28], haze: 0.00006, exposure: 1.0, tint: [1, 1, 1], saturation: 1.18, rain: 0, snow: 0, lamps: 1, lightning: false },
  winter: { sunUp: 15, sunAt: -40, power: 22, turbid: 1.6, cover: 0.86, dark: 0.62, cirrus: 0, seed: 7.7, base: [0.02, 0.026, 0.036], deep: [0.008, 0.032, 0.042], shallow: [0.05, 0.22, 0.23], haze: 0.00042, exposure: 2.1, tint: [0.97, 1, 1.03], saturation: 1.0, rain: 0, snow: 1, lamps: 5, lightning: false },
  typhoon: { sunUp: 24, sunAt: 30, power: 8, turbid: 1.6, cover: 0.95, dark: 0.93, cirrus: 0, seed: 12.4, base: [0.016, 0.027, 0.042], deep: [0.004, 0.024, 0.032], shallow: [0.035, 0.19, 0.2], haze: 0.0009, exposure: 3.2, tint: [0.93, 1, 1.05], saturation: 1.05, rain: 1, snow: 0, lamps: 9, lightning: true },
};

const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const mix3 = (a: Vec3, b: Vec3, t: number): Vec3 => [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)];

/** Calls that have a light of their own: fog, night, a white-out. */
const OWN_SKY: Record<string, Sky> = { 'morning-fog': 'fog', 'night-whistle': 'night', 'snow-blind': 'whiteout', 'dark-water': 'dark' };
export function stageLook(stage: Pick<Stage, 'id' | 'sea' | 'sky'>): Look {
  const sky = stage.sky ?? OWN_SKY[stage.id] ?? stage.sea;
  if (typeof sky === 'object') return labLook(sky.hour, sky.storm);
  if (sky === 'fog') return { ...LOOKS.bay, sunUp: 13, power: 15, cover: 0.9, dark: 0.5, cirrus: 0, turbid: 2, exposure: 1.55, haze: 0.0095, saturation: 0.95, lamps: 5, base: [0.02, 0.026, 0.036] };
  if (sky === 'night') return { ...labLook(22.4, 0.12), haze: 0.0011, lamps: 9 };
  if (sky === 'whiteout') return { ...LOOKS.winter, cover: 0.97, dark: 0.7, haze: 0.0075, exposure: 2.3 };
  if (sky === 'dark') return { ...LOOKS.typhoon, power: 3, exposure: 4.6, haze: 0.0022, lamps: 11 };
  return LOOKS[sky];
}

/** The sea lab: hour 0..24 and how stormy it is, 0..1. */
export function labLook(hour: number, storm: number): Look {
  const up = Math.sin(((hour - 6) / 12) * Math.PI) * 62;
  const day = Math.max(0, Math.min(1, (up + 4) / 22));
  const night = 1 - Math.max(0, Math.min(1, (up + 9) / 8));
  const fair = LOOKS.swell, foul = LOOKS.typhoon;
  // After dark a moon stands in for the sun.
  const moon = up < -6;
  return {
    ...fair,
    sunUp: moon ? 32 : Math.max(up, -3),
    sunAt: moon ? 30 : mix(75, -75, Math.max(0, Math.min(1, (hour - 6) / 12))),
    power: moon ? 0.35 : 22,
    turbid: mix(1.3, 2, storm),
    cover: mix(0.42, 0.93, storm),
    dark: Math.pow(storm, 1.4) * 0.82,
    cirrus: 0.6 * (1 - storm),
    seed: 3 + Math.floor(hour) * 0.37,
    base: mix3([0, 0, 0], [0.006, 0.01, 0.022], night),
    deep: mix3(fair.deep, foul.deep, storm),
    shallow: mix3(fair.shallow, foul.shallow, storm),
    haze: mix(0.00007, 0.0006, storm),
    exposure: mix(mix(1.7, 1, day), 2.1, storm) * mix(1, 3.8, night),
    rain: storm > 0.62 ? (storm - 0.62) / 0.38 : 0,
    snow: 0,
    lamps: mix(mix(8, 1, day), 7, storm),
    lightning: storm > 0.85,
  };
}
