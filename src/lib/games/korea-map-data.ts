/**
 * Korean Peninsula geographic dataset and map projection helpers for Quake Wave Simulator.
 *
 * Uses a local equirectangular projection centered at 36.2°N (cos(36.2°) ≈ 0.807) so
 * horizontal and vertical km scales match accurately across South Korea, ensuring
 * expanding circular wavefronts look true-to-scale without distortion.
 */

import type { Locale } from "../i18n";

export interface GeoPoint {
  readonly lat: number;
  readonly lon: number;
}

export interface MapBounds {
  readonly minLon: number;
  readonly maxLon: number;
  readonly minLat: number;
  readonly maxLat: number;
  readonly refLatDeg: number;
}

/**
 * Geographic bounds covering the Korean Peninsula, Jeju, Ulleungdo, and Dokdo.
 * Aspect-calibrated in km:
 *   dLon = 6.6° × 111.32 × cos(36.2°) ≈ 593 km
 *   dLat = 6.2° × 110.57 ≈ 686 km
 */
export const KOREA_BOUNDS: MapBounds = {
  minLon: 124.8,
  maxLon: 131.4,
  minLat: 32.8,
  maxLat: 39.0,
  refLatDeg: 36.2,
};

export const KM_PER_DEG_LAT = 110.574;
export const KM_PER_DEG_LON_AT_REF = 111.32 * Math.cos((KOREA_BOUNDS.refLatDeg * Math.PI) / 180);

export interface CityStation {
  readonly id: string;
  readonly lat: number;
  readonly lon: number;
  readonly major: boolean;
  readonly name: Record<Locale, string>;
}

/** 16 selectable South Korean cities & regions with accurate WGS84 coordinates. */
export const KOREA_CITIES: readonly CityStation[] = [
  {
    id: "seoul",
    lat: 37.5665,
    lon: 126.978,
    major: true,
    name: { ko: "서울", en: "Seoul", ja: "ソウル", zh: "首尔", fr: "Séoul", es: "Seúl" },
  },
  {
    id: "incheon",
    lat: 37.4563,
    lon: 126.7052,
    major: false,
    name: { ko: "인천", en: "Incheon", ja: "仁川", zh: "仁川", fr: "Incheon", es: "Incheon" },
  },
  {
    id: "suwon",
    lat: 37.2636,
    lon: 127.0286,
    major: false,
    name: { ko: "수원", en: "Suwon", ja: "水原", zh: "水原", fr: "Suwon", es: "Suwon" },
  },
  {
    id: "chuncheon",
    lat: 37.8813,
    lon: 127.7298,
    major: false,
    name: { ko: "춘천", en: "Chuncheon", ja: "春川", zh: "春川", fr: "Chuncheon", es: "Chuncheon" },
  },
  {
    id: "gangneung",
    lat: 37.7519,
    lon: 128.8761,
    major: true,
    name: { ko: "강릉", en: "Gangneung", ja: "江陵", zh: "江陵", fr: "Gangneung", es: "Gangneung" },
  },
  {
    id: "cheongju",
    lat: 36.6424,
    lon: 127.489,
    major: false,
    name: { ko: "청주", en: "Cheongju", ja: "清州", zh: "清州", fr: "Cheongju", es: "Cheongju" },
  },
  {
    id: "daejeon",
    lat: 36.3504,
    lon: 127.3845,
    major: true,
    name: { ko: "대전", en: "Daejeon", ja: "大田", zh: "大田", fr: "Daejeon", es: "Daejeon" },
  },
  {
    id: "jeonju",
    lat: 35.8242,
    lon: 127.148,
    major: false,
    name: { ko: "전주", en: "Jeonju", ja: "全州", zh: "全州", fr: "Jeonju", es: "Jeonju" },
  },
  {
    id: "gwangju",
    lat: 35.1595,
    lon: 126.8526,
    major: true,
    name: { ko: "광주", en: "Gwangju", ja: "光州", zh: "光州", fr: "Gwangju", es: "Gwangju" },
  },
  {
    id: "daegu",
    lat: 35.8714,
    lon: 128.6014,
    major: true,
    name: { ko: "대구", en: "Daegu", ja: "大邱", zh: "大邱", fr: "Daegu", es: "Daegu" },
  },
  {
    id: "pohang",
    lat: 36.019,
    lon: 129.3435,
    major: true,
    name: { ko: "포항", en: "Pohang", ja: "浦項", zh: "浦项", fr: "Pohang", es: "Pohang" },
  },
  {
    id: "gyeongju",
    lat: 35.8562,
    lon: 129.2247,
    major: true,
    name: { ko: "경주", en: "Gyeongju", ja: "慶州", zh: "庆州", fr: "Gyeongju", es: "Gyeongju" },
  },
  {
    id: "ulsan",
    lat: 35.5384,
    lon: 129.3114,
    major: false,
    name: { ko: "울산", en: "Ulsan", ja: "蔚山", zh: "蔚山", fr: "Ulsan", es: "Ulsan" },
  },
  {
    id: "busan",
    lat: 35.1796,
    lon: 129.0756,
    major: true,
    name: { ko: "부산", en: "Busan", ja: "釜山", zh: "釜山", fr: "Busan", es: "Busan" },
  },
  {
    id: "changwon",
    lat: 35.228,
    lon: 128.6811,
    major: false,
    name: { ko: "창원", en: "Changwon", ja: "昌原", zh: "昌原", fr: "Changwon", es: "Changwon" },
  },
  {
    id: "jeju",
    lat: 33.4996,
    lon: 126.5312,
    major: true,
    name: { ko: "제주", en: "Jeju", ja: "済州", zh: "济州", fr: "Jeju", es: "Jeju" },
  },
];

/**
 * Simplified accurate coastline polygons [lon, lat] for rendering South Korea & neighbors.
 * Coordinates trace coastal landmarks clockwise from the northwest coast around the peninsula.
 */
export const SOUTH_KOREA_MAINLAND: readonly (readonly [number, number])[] = [
  [126.68, 37.78], // Gimpo / Han estuary
  [126.58, 37.54], // Incheon
  [126.66, 37.36], // Siheung / Ansan
  [126.62, 37.16], // Hwaseong
  [126.44, 36.96], // Dangjin
  [126.14, 36.82], // Taean peninsula west tip
  [126.32, 36.58], // Anmyeondo coast
  [126.49, 36.32], // Boryeong
  [126.62, 36.02], // Seocheon / Gunsan
  [126.48, 35.82], // Saemangeum / Buan
  [126.42, 35.58], // Gochang
  [126.34, 35.34], // Yeonggwang
  [126.32, 35.06], // Muan / Sinan
  [126.36, 34.78], // Mokpo
  [126.52, 34.48], // Haenam / Jindo strait
  [126.78, 34.40], // Wando
  [127.08, 34.50], // Goheung west
  [127.36, 34.54], // Goheung east
  [127.68, 34.72], // Yeosu
  [127.86, 34.86], // Namhae
  [128.14, 34.94], // Sacheon
  [128.44, 34.84], // Tongyeong
  [128.66, 35.04], // Changwon / Jinhae
  [128.94, 35.08], // Busan Nakdong mouth
  [129.14, 35.16], // Haeundae
  [129.26, 35.34], // Gijang
  [129.36, 35.48], // Ulsan / Ganjeolgot
  [129.44, 35.64], // Ulsan north
  [129.48, 35.86], // Gyeongju Gampo
  [129.58, 36.06], // Homigot cape (Pohang)
  [129.38, 36.04], // Yeongil bay
  [129.41, 36.36], // Yeongdeok
  [129.44, 36.74], // Uljin
  [129.34, 37.04], // Uljin north
  [129.24, 37.36], // Samcheok
  [129.12, 37.54], // Donghae
  [128.94, 37.78], // Gangneung
  [128.72, 38.08], // Yangyang
  [128.60, 38.22], // Sokcho
  [128.44, 38.52], // Goseong (east MDL)
  [128.12, 38.30], // Inje / Yanggu
  [127.64, 38.28], // Hwacheon
  [127.24, 38.26], // Cheorwon
  [126.90, 38.04], // Yeoncheon
  [126.68, 37.78],
];

export const NORTH_KOREA_LOWER: readonly (readonly [number, number])[] = [
  [125.10, 38.00], // Ongjin west
  [125.56, 37.74], // Haeju south
  [126.14, 37.78], // Yeonan
  [126.68, 37.78], // Imjin mouth
  [126.90, 38.04],
  [127.24, 38.26],
  [127.64, 38.28],
  [128.12, 38.30],
  [128.44, 38.52], // East MDL
  [128.14, 38.86], // Tongcheon
  [127.82, 39.20], // Wonsan (extends slightly past top edge)
  [125.00, 39.20],
  [125.10, 38.00],
];

export const KOREA_ISLANDS: readonly (readonly (readonly [number, number])[])[] = [
  // Jeju Island
  [
    [126.16, 33.32],
    [126.32, 33.22],
    [126.58, 33.24],
    [126.86, 33.34],
    [126.96, 33.48],
    [126.78, 33.56],
    [126.50, 33.54],
    [126.26, 33.44],
    [126.16, 33.32],
  ],
  // Geoje Island
  [
    [128.54, 34.86],
    [128.66, 34.78],
    [128.74, 34.88],
    [128.68, 35.00],
    [128.56, 34.96],
    [128.54, 34.86],
  ],
  // Ganghwa Island
  [
    [126.34, 37.66],
    [126.48, 37.60],
    [126.54, 37.74],
    [126.40, 37.79],
    [126.34, 37.66],
  ],
  // Jindo Island
  [
    [126.12, 34.42],
    [126.26, 34.36],
    [126.36, 34.48],
    [126.22, 34.54],
    [126.12, 34.42],
  ],
  // Ulleungdo
  [
    [130.80, 37.48],
    [130.90, 37.46],
    [130.93, 37.53],
    [130.84, 37.55],
    [130.80, 37.48],
  ],
  // Dokdo (slightly accentuated for visual visibility)
  [
    [131.83, 37.22],
    [131.90, 37.22],
    [131.90, 37.27],
    [131.83, 37.27],
    [131.83, 37.22],
  ],
];

/** Subtle Tsushima Island silhouette for geographic context in the Korea Strait. */
export const TSUSHIMA_CONTEXT: readonly (readonly [number, number])[] = [
  [129.22, 34.16],
  [129.36, 34.22],
  [129.48, 34.68],
  [129.34, 34.70],
  [129.22, 34.40],
  [129.22, 34.16],
];

export interface ViewportTransform {
  /** Pixel offset and scale of the projected km-true map inside the canvas. */
  readonly width: number;
  readonly height: number;
  readonly mapX: number;
  readonly mapY: number;
  readonly mapW: number;
  readonly mapH: number;
  readonly kmPerPx: number;
  readonly bounds: MapBounds;
}

/**
 * Computes a letterbox-free, km-isotropic map transform for any canvas aspect ratio
 * (both 16:9 desktop landscape and 9:16 vertical Shorts mode).
 * The Korean Peninsula always stays centered and undistorted (1 px horizontally == 1 px vertically in km).
 */
export function computeViewportTransform(
  width: number,
  height: number,
  bounds: MapBounds = KOREA_BOUNDS,
): ViewportTransform {
  const safeW = Math.max(1, width);
  const safeH = Math.max(1, height);
  const spanKmX = (bounds.maxLon - bounds.minLon) * KM_PER_DEG_LON_AT_REF;
  const spanKmY = (bounds.maxLat - bounds.minLat) * KM_PER_DEG_LAT;

  // Choose scale so the entire Korea bounding box fits comfortably with breathing margin
  const pxPerKm = Math.min((safeW * 0.92) / spanKmX, (safeH * 0.88) / spanKmY);
  const mapW = spanKmX * pxPerKm;
  const mapH = spanKmY * pxPerKm;
  const mapX = (safeW - mapW) * 0.5;
  const mapY = (safeH - mapH) * 0.5;

  return {
    width: safeW,
    height: safeH,
    mapX,
    mapY,
    mapW,
    mapH,
    kmPerPx: 1 / Math.max(1e-6, pxPerKm),
    bounds,
  };
}

export function geoToCanvas(
  point: GeoPoint,
  vp: ViewportTransform,
): { x: number; y: number } {
  const nx = (point.lon - vp.bounds.minLon) / (vp.bounds.maxLon - vp.bounds.minLon);
  const ny = (vp.bounds.maxLat - point.lat) / (vp.bounds.maxLat - vp.bounds.minLat);
  return {
    x: vp.mapX + nx * vp.mapW,
    y: vp.mapY + ny * vp.mapH,
  };
}

export function canvasToGeo(
  x: number,
  y: number,
  vp: ViewportTransform,
): GeoPoint {
  const nx = (x - vp.mapX) / Math.max(1, vp.mapW);
  const ny = (y - vp.mapY) / Math.max(1, vp.mapH);
  const lon = vp.bounds.minLon + nx * (vp.bounds.maxLon - vp.bounds.minLon);
  const lat = vp.bounds.maxLat - ny * (vp.bounds.maxLat - vp.bounds.minLat);
  return {
    lat: Math.max(32.0, Math.min(39.6, lat)),
    lon: Math.max(124.0, Math.min(132.2, lon)),
  };
}
