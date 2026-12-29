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

/** 처음 화면에 꼭 들어와야 하는 범위: 남한 전체와 백령도, 제주도, 울릉도, 독도. */
export const KOREA_BOUNDS: MapBounds = {
  minLon: 124.5,
  maxLon: 132.1,
  minLat: 33.0,
  maxLat: 38.7,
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

/** 도시가 아닌 섬 표시. 작은 섬은 해안선만으로는 보이지 않아 점과 이름을 함께 그린다. */
export const ISLAND_MARKS: readonly { id: string; lat: number; lon: number; name: Record<Locale, string> }[] = [
  {
    id: "ulleungdo",
    lat: 37.5,
    lon: 130.87,
    name: { ko: "울릉도", en: "Ulleungdo", ja: "鬱陵島", zh: "郁陵岛", fr: "Ulleungdo", es: "Ulleungdo" },
  },
  {
    id: "dokdo",
    lat: 37.241,
    lon: 131.867,
    name: { ko: "독도", en: "Dokdo", ja: "独島", zh: "独岛", fr: "Dokdo", es: "Dokdo" },
  },
];

export interface ViewportInsets {
  readonly top: number;
  readonly bottom: number;
}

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
  insets: ViewportInsets = { top: 0, bottom: 0 },
): ViewportTransform {
  const safeW = Math.max(1, width);
  const safeH = Math.max(1, height);
  const spanKmX = (bounds.maxLon - bounds.minLon) * KM_PER_DEG_LON_AT_REF;
  const spanKmY = (bounds.maxLat - bounds.minLat) * KM_PER_DEG_LAT;

  // Choose scale so the entire Korea bounding box fits comfortably with breathing margin
  const freeH = Math.max(safeH * 0.3, safeH - insets.top - insets.bottom);
  const pxPerKm = Math.min((safeW * 0.94) / spanKmX, (freeH * 0.94) / spanKmY);
  const mapW = spanKmX * pxPerKm;
  const mapH = spanKmY * pxPerKm;
  const mapX = (safeW - mapW) * 0.5;
  const mapY = insets.top + (freeH - mapH) * 0.5;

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
