/**
 * Deterministic seismology engine for Quake Wave Simulator (지진파 시뮬레이터).
 *
 * Scientific references (all publicly verifiable):
 * 1. Crustal wave speeds (Korean Peninsula uniform-crust approximation):
 *    - P-wave: v_P = 6.0 km/s (KMA EEW reference ~6–8 km/s)
 *    - S-wave: v_S = 3.5 km/s (KMA EEW reference ~3–4 km/s; v_P / v_S ≈ 1.714)
 *    These are round textbook crustal values, not an official KMA figure.
 *
 * 2. Intensity Prediction Equation (IPE):
 *    - Allen, Wald, and Worden (2012), "Intensity attenuation for active crustal regions",
 *      Journal of Seismology, 16:409–433, hypocentral-distance form
 *      (same coefficients as OpenQuake `AllenEtAl2012Rhypo`):
 *      I(M, R) = c0 + c1 * M + c2 * ln(sqrt(R^2 + (m1 + m2 * exp(M - 5))^2))  [+ c4 * ln(R / 50) when R > 50 km]
 *      where c0 = 2.085, c1 = 1.428, c2 = -1.402, c4 = 0.078, m1 = -0.209, m2 = 2.042,
 *      and R = sqrt(D_epi^2 + h^2) is the 3D hypocentral distance in km.
 *      (The paper's other coefficient set, 3.950 / 0.913 / -1.107 / 0.813, is for rupture distance.)
 *
 * 3. Instrumental Intensity (MMI I–XII) <-> Peak Ground Acceleration (%g):
 *    - Korea Meteorological Administration (KMA) official instrumental intensity scale table:
 *      https://www.weather.go.kr/w/earthquake-volcano/phenomenon.do (no PGA given for XII)
 *
 * Explicit simplifications (disclosed in UI & report):
 * - Uniform isotropic crust (no 3D layered Moho refraction or mantle head waves).
 * - Point-source hypocenter (no finite-fault rupture length or radiation directivity).
 * - No local site amplification (Vs30 soft soil / basin resonance / liquefaction).
 * - Educational visualization only; NOT an official earthquake early warning or forecast.
 */

import type { Locale } from "../i18n";
import type { CityStation, GeoPoint } from "./korea-map-data";

export const EARTH_RADIUS_KM = 6371.0;

/** Uniform Korean crustal P-wave velocity (km/s). */
export const P_WAVE_SPEED_KM_S = 6.0;

/** Uniform Korean crustal S-wave velocity (km/s). */
export const S_WAVE_SPEED_KM_S = 3.5;

/** Allen, Wald & Worden (2012) Active Crustal IPE coefficients, hypocentral-distance form. */
export const AWW12_COEFFS = {
  c0: 2.085,
  c1: 1.428,
  c2: -1.402,
  c4: 0.078,
  m1: -0.209,
  m2: 2.042,
} as const;

export const OFFICIAL_LINKS = {
  kmaSearch: "https://www.weather.go.kr/w/earthquake-volcano/search/korea.do",
  kmaGyeongju:
    "https://www.weather.go.kr/w/earthquake-volcano/search/korea.do?startTm=2016-09-12&endTm=2016-09-12&startSize=5&dpType=m",
  kmaPohang:
    "https://www.weather.go.kr/w/earthquake-volcano/search/korea.do?startTm=2017-11-15&endTm=2017-11-15&startSize=5&dpType=m",
  kmaIntensity: "https://www.weather.go.kr/w/earthquake-volcano/phenomenon.do",
  safeKorea: "https://www.safekorea.go.kr",
} as const;

export type QuakePresetId = "gyeongju-2016" | "pohang-2017" | "custom";

export interface HistoricalQuakePreset {
  readonly id: QuakePresetId;
  readonly lat: number;
  readonly lon: number;
  readonly magnitude: number;
  readonly depthKm: number;
  /** Official origin timestamp in KST (empty for custom). */
  readonly originTimeKst: string;
  /** Official observed max MMI at epicenter region (empty for custom). */
  readonly observedMaxMmi: string;
  /** Official KMA source URL (empty for custom). */
  readonly sourceUrl: string;
  readonly defaultCityId: string;
  readonly label: Record<Locale, string>;
  readonly locationNote: Record<Locale, string>;
  readonly depthNote: Record<Locale, string>;
}

/**
 * Values as listed in the KMA domestic earthquake search (기상청 국내지진조회), checked 2026-12-29:
 * - 2016 Gyeongju mainshock: 2016/09/12 20:32:54, magnitude 5.8, depth 15 km, 35.76 N 129.19 E, 경북 경주시 남남서쪽 8.7km.
 * - 2017 Pohang mainshock: 2017/11/15 14:29:31, magnitude 5.4, depth 7 km, 36.11 N 129.37 E, 경북 포항시 북구 북쪽 8km.
 * The table gives no magnitude scale and no maximum intensity for these events, so neither is shown.
 */
export const QUAKE_PRESETS: Record<QuakePresetId, HistoricalQuakePreset> = {
  "gyeongju-2016": {
    id: "gyeongju-2016",
    lat: 35.76,
    lon: 129.19,
    magnitude: 5.8,
    depthKm: 15,
    originTimeKst: "2016-09-12 20:32:54 KST",
    observedMaxMmi: "",
    sourceUrl: OFFICIAL_LINKS.kmaGyeongju,
    defaultCityId: "busan",
    label: {
      ko: "2016 경주 지진 (M 5.8)",
      en: "2016 Gyeongju (M 5.8)",
      ja: "2016年 慶州地震 (M 5.8)",
      zh: "2016年 庆州地震 (M 5.8)",
      fr: "Gyeongju 2016 (M 5.8)",
      es: "Gyeongju 2016 (M 5.8)",
    },
    locationNote: {
      ko: "경북 경주시 남남서쪽 8.7 km (35.76°N, 129.19°E)",
      en: "8.7 km SSW of Gyeongju (35.76°N, 129.19°E)",
      ja: "慶州市の南南西 8.7 km（35.76°N, 129.19°E）",
      zh: "庆州市南南西 8.7 km（35.76°N, 129.19°E）",
      fr: "8,7 km SSO de Gyeongju (35,76°N, 129,19°E)",
      es: "8,7 km al SSO de Gyeongju (35,76°N, 129,19°E)",
    },
    depthNote: {
      ko: "15 km (기상청 국내지진조회 기준, 다른 분석에서는 값이 다를 수 있어요)",
      en: "15 km (KMA domestic earthquake search; other analyses may differ)",
      ja: "15 km（韓国気象庁の国内地震検索による。解析により異なる場合があります）",
      zh: "15 km（依据韩国气象厅国内地震查询，其他分析结果可能不同）",
      fr: "15 km (recherche de séismes de la KMA ; d’autres analyses peuvent différer)",
      es: "15 km (búsqueda de sismos de la KMA; otros análisis pueden variar)",
    },
  },
  "pohang-2017": {
    id: "pohang-2017",
    lat: 36.11,
    lon: 129.37,
    magnitude: 5.4,
    depthKm: 7,
    originTimeKst: "2017-11-15 14:29:31 KST",
    observedMaxMmi: "",
    sourceUrl: OFFICIAL_LINKS.kmaPohang,
    defaultCityId: "pohang",
    label: {
      ko: "2017 포항 지진 (M 5.4)",
      en: "2017 Pohang (M 5.4)",
      ja: "2017年 浦項地震 (M 5.4)",
      zh: "2017年 浦项地震 (M 5.4)",
      fr: "Pohang 2017 (M 5.4)",
      es: "Pohang 2017 (M 5.4)",
    },
    locationNote: {
      ko: "경북 포항시 북구 북쪽 8 km (36.11°N, 129.37°E)",
      en: "8 km N of Buk-gu, Pohang (36.11°N, 129.37°E)",
      ja: "浦項市北区の北 8 km（36.11°N, 129.37°E）",
      zh: "浦项市北区以北 8 km（36.11°N, 129.37°E）",
      fr: "8 km N de Buk-gu, Pohang (36,11°N, 129,37°E)",
      es: "8 km al N de Buk-gu, Pohang (36,11°N, 129,37°E)",
    },
    depthNote: {
      ko: "7 km (기상청 국내지진조회 기준, 다른 분석에서는 값이 다를 수 있어요)",
      en: "7 km (KMA domestic earthquake search; other analyses may differ)",
      ja: "7 km（韓国気象庁の国内地震検索による。解析により異なる場合があります）",
      zh: "7 km（依据韩国气象厅国内地震查询，其他分析结果可能不同）",
      fr: "7 km (recherche de séismes de la KMA ; d’autres analyses peuvent différer)",
      es: "7 km (búsqueda de sismos de la KMA; otros análisis pueden variar)",
    },
  },
  custom: {
    id: "custom",
    lat: 36.45,
    lon: 127.65,
    magnitude: 6.0,
    depthKm: 10,
    originTimeKst: "",
    observedMaxMmi: "",
    sourceUrl: OFFICIAL_LINKS.kmaSearch,
    defaultCityId: "seoul",
    label: {
      ko: "직접 설정",
      en: "Custom Quake",
      ja: "カスタム設定",
      zh: "自定义地震",
      fr: "Personnalisé",
      es: "Personalizado",
    },
    locationNote: {
      ko: "지도를 눌러 진앙을 옮겨 보세요",
      en: "Tap anywhere on the map to place the epicenter",
      ja: "地図をタップして震央を自由に設定できます",
      zh: "点击地图任意位置设置震中",
      fr: "Touchez la carte pour placer l’épicentre",
      es: "Toca el mapa para mover el epicentro",
    },
    depthNote: {
      ko: "깊이 3~30 km 범위에서 직접 조절해요",
      en: "Adjust focal depth freely between 3 and 30 km",
      ja: "震源の深さを3〜30 kmで調整できます",
      zh: "可在 3~30 km 之间自由调节震源深度",
      fr: "Réglez la profondeur entre 3 et 30 km",
      es: "Ajusta la profundidad entre 3 y 30 km",
    },
  },
};

export interface MmiLevelSpec {
  readonly level: number;
  readonly roman: string;
  /** Lower PGA bound in %g from KMA official table (weather.go.kr/w/eqk-vol/indo/indo-phenom.do). */
  readonly pgaMinPctG: number;
  /** Upper PGA bound in %g from KMA official table (Infinity for XI+). */
  readonly pgaMaxPctG: number;
  /** Representative mid-level PGA (%g) used for log interpolation. */
  readonly pgaMidPctG: number;
  readonly summary: Record<Locale, string>;
}

/**
 * Korea Meteorological Administration (KMA) Modified Mercalli Intensity (MMI) scale I–XII.
 * Thresholds match https://www.weather.go.kr/w/eqk-vol/indo/indo-phenom.do
 */
export const KMA_MMI_TABLE: readonly MmiLevelSpec[] = [
  {
    level: 1,
    roman: "I",
    pgaMinPctG: 0,
    pgaMaxPctG: 0.07,
    pgaMidPctG: 0.03,
    summary: {
      ko: "대부분 느끼지 못하고 지진계에만 기록돼요",
      en: "Not felt by people; recorded only on seismographs",
      ja: "ほとんど感じず地震計のみ記録",
      zh: "人几乎无感，仅地震仪可记录",
      fr: "Non ressenti ; détecté par les sismographes",
      es: "Imperceptible; solo lo registran sismógrafos",
    },
  },
  {
    level: 2,
    roman: "II",
    pgaMinPctG: 0.07,
    pgaMaxPctG: 0.23,
    pgaMidPctG: 0.13,
    summary: {
      ko: "조용한 실내나 고층의 소수만 느껴요",
      en: "Felt only by a few people at rest, especially on upper floors",
      ja: "静かな室内や高層階の一部のみ感知",
      zh: "仅安静室内或高楼少数人察觉",
      fr: "Ressenti par quelques personnes en étage élevé",
      es: "Sentido por pocas personas en pisos altos",
    },
  },
  {
    level: 3,
    roman: "III",
    pgaMinPctG: 0.23,
    pgaMaxPctG: 0.76,
    pgaMidPctG: 0.42,
    summary: {
      ko: "실내·고층에서 뚜렷하게 느끼고 정지한 차가 살짝 흔들려요",
      en: "Noticeably felt indoors; parked cars rock slightly",
      ja: "室内・高層で明瞭に感じ、停車中の車がわずかに揺れる",
      zh: "室内和高层明显有感，停放车辆轻微晃动",
      fr: "Nettement ressenti en intérieur ; voitures à l’arrêt oscillent",
      es: "Notorio en interiores; autos estacionados oscilan",
    },
  },
  {
    level: 4,
    roman: "IV",
    pgaMinPctG: 0.76,
    pgaMaxPctG: 2.56,
    pgaMidPctG: 1.4,
    summary: {
      ko: "실내 많은 사람이 느끼고 그릇·창문이 흔들려요",
      en: "Felt by many indoors; dishes and windows rattle",
      ja: "室内で多くの人が感じ、食器や窓が揺れる",
      zh: "室内多数人有感，碗碟与门窗晃动",
      fr: "Ressenti par beaucoup ; vaisselle et fenêtres vibrent",
      es: "Muchos lo sienten en interiores; vibran ventanas y platos",
    },
  },
  {
    level: 5,
    roman: "V",
    pgaMinPctG: 2.56,
    pgaMaxPctG: 6.86,
    pgaMidPctG: 4.2,
    summary: {
      ko: "거의 모든 사람이 느끼고 불안정한 물건이 넘어져요",
      en: "Felt by nearly everyone; unstable objects topple",
      ja: "ほぼ全員が感じ、不安定な物が倒れる",
      zh: "几乎所有人有感，不稳物品倾倒",
      fr: "Ressenti par presque tous ; objets instables renversés",
      es: "Casi todos lo sienten; caen objetos inestables",
    },
  },
  {
    level: 6,
    roman: "VI",
    pgaMinPctG: 6.86,
    pgaMaxPctG: 14.73,
    pgaMidPctG: 10.0,
    summary: {
      ko: "모든 사람이 느끼고 무거운 가구가 움직이며 벽 석회가 떨어져요",
      en: "Felt by all; heavy furniture moves and wall plaster cracks",
      ja: "全員が感じ、重い家具が動き壁にひび",
      zh: "所有人有感，重家具移动，墙皮脱落",
      fr: "Ressenti par tous ; meubles lourds déplacés",
      es: "Todos lo sienten; se mueven muebles pesados",
    },
  },
  {
    level: 7,
    roman: "VII",
    pgaMinPctG: 14.73,
    pgaMaxPctG: 31.66,
    pgaMidPctG: 21.6,
    summary: {
      ko: "일반 건물에 약간의 피해, 취약 건물에는 상당한 피해가 생겨요",
      en: "Slight damage in ordinary buildings; considerable in weak ones",
      ja: "一般建物に軽微な被害、脆弱建物に大きな被害",
      zh: "普通建筑轻微受损，老旧建筑受损较重",
      fr: "Dégâts légers aux bâtiments ordinaires, sérieux aux fragiles",
      es: "Daño leve en edificios comunes, fuerte en estructuras débiles",
    },
  },
  {
    level: 8,
    roman: "VIII",
    pgaMinPctG: 31.66,
    pgaMaxPctG: 68.01,
    pgaMidPctG: 46.4,
    summary: {
      ko: "일반 건물 부분 붕괴 등 상당한 피해가 발생해요",
      en: "Considerable damage in ordinary buildings with partial collapse",
      ja: "一般建物の部分崩壊など重大な被害",
      zh: "普通建筑部分倒塌，破坏严重",
      fr: "Dégâts importants avec effondrements partiels",
      es: "Daño considerable con colapsos parciales",
    },
  },
  {
    level: 9,
    roman: "IX",
    pgaMinPctG: 68.01,
    pgaMaxPctG: 146.14,
    pgaMidPctG: 99.7,
    summary: {
      ko: "잘 설계된 건물에도 상당한 피해가 생기고 일반 건물 붕괴 위험이 커요",
      en: "Considerable damage even in well-designed structures",
      ja: "耐震建物にも大きな被害、一般建築に崩壊の危険",
      zh: "抗震建筑也严重受损，普通建筑倒塌风险高",
      fr: "Dégâts majeurs même sur structures bien conçues",
      es: "Daño severo incluso en estructuras bien diseñadas",
    },
  },
  {
    level: 10,
    roman: "X",
    pgaMinPctG: 146.14,
    pgaMaxPctG: 314.0,
    pgaMidPctG: 214.0,
    summary: {
      ko: "대부분의 석조·골조 건물이 파괴되고 선로가 휘어져요",
      en: "Most masonry and frame structures destroyed; rails bent",
      ja: "多くの建物が破壊され、線路が曲がる",
      zh: "多数砖石与框架建筑毁坏，铁轨弯曲",
      fr: "Destruction massive des structures ; rails tordus",
      es: "Destrucción masiva de estructuras; rieles doblados",
    },
  },
  {
    level: 11,
    roman: "XI",
    pgaMinPctG: 314.0,
    pgaMaxPctG: Infinity,
    pgaMidPctG: 400.0,
    summary: {
      ko: "남아 있는 구조물이 거의 없고 다리가 무너져요",
      en: "Few structures remain standing; bridges destroyed",
      ja: "ほとんどの構造物が倒壊、橋が崩落",
      zh: "极少建筑幸存，桥梁倒塌",
      fr: "Rares structures debout ; ponts détruits",
      es: "Pocas estructuras en pie; puentes destruidos",
    },
  },
  {
    level: 12,
    roman: "XII",
    // KMA's table gives no acceleration for XII; these only keep the log interpolation monotonic.
    pgaMinPctG: 314.0,
    pgaMaxPctG: Infinity,
    pgaMidPctG: 600.0,
    summary: {
      ko: "지표면이 심하게 뒤틀리고 전면적 피해가 발생해요",
      en: "Total devastation; ground surface severely distorted",
      ja: "地表が大きく歪み全面的な壊滅",
      zh: "地表剧烈扭曲，全面毁灭性破坏",
      fr: "Dévastation totale ; déformation extrême du sol",
      es: "Devastación total; deformación extrema del suelo",
    },
  },
];

export function haversineDistanceKm(a: GeoPoint, b: GeoPoint): number {
  const toRad = Math.PI / 180;
  const dLat = (b.lat - a.lat) * toRad;
  const dLon = (b.lon - a.lon) * toRad;
  const lat1 = a.lat * toRad;
  const lat2 = b.lat * toRad;

  const sinLat = Math.sin(dLat * 0.5);
  const sinLon = Math.sin(dLon * 0.5);
  const h = sinLat * sinLat + Math.cos(lat1) * Math.cos(lat2) * sinLon * sinLon;
  return 2 * EARTH_RADIUS_KM * Math.asin(Math.min(1, Math.sqrt(Math.max(0, h))));
}

export function hypocentralDistanceKm(epicentralKm: number, depthKm: number): number {
  const d = Math.max(0, epicentralKm);
  const h = Math.max(0.5, depthKm);
  return Math.sqrt(d * d + h * h);
}

/**
 * Surface wavefront radius (km from epicenter) at elapsed time t (seconds)
 * for a spherical body wave expanding at `speedKmS` from focal depth `depthKm`.
 * Returns 0 before the wave breaks the surface directly above the hypocenter (t <= depthKm / speedKmS).
 */
export function surfaceWaveRadiusKm(
  elapsedSec: number,
  depthKm: number,
  speedKmS: number,
): number {
  if (elapsedSec <= 0 || speedKmS <= 0) return 0;
  const travelKm = elapsedSec * speedKmS;
  const h = Math.max(0.5, depthKm);
  if (travelKm <= h) return 0;
  return Math.sqrt(travelKm * travelKm - h * h);
}

/**
 * Allen, Wald, and Worden (2012) continuous Modified Mercalli Intensity (MMI) attenuation equation.
 * Clamped to [1.0, 12.0].
 */
export function predictContinuousMmi(
  magnitude: number,
  epicentralKm: number,
  depthKm: number,
): number {
  const rHyp = hypocentralDistanceKm(epicentralKm, depthKm);
  const rSat = AWW12_COEFFS.m1 + AWW12_COEFFS.m2 * Math.exp(magnitude - 5);
  const rEff = Math.sqrt(rHyp * rHyp + rSat * rSat);
  let raw = AWW12_COEFFS.c0 + AWW12_COEFFS.c1 * magnitude + AWW12_COEFFS.c2 * Math.log(rEff);
  if (rHyp > 50) raw += AWW12_COEFFS.c4 * Math.log(rHyp / 50);
  return Math.max(1.0, Math.min(12.0, raw));
}

export function mmiToSpec(continuousMmi: number): MmiLevelSpec {
  const level = Math.max(1, Math.min(12, Math.round(continuousMmi)));
  return KMA_MMI_TABLE[level - 1] ?? KMA_MMI_TABLE[0];
}

/**
 * Estimates Peak Ground Acceleration (%g) from continuous MMI by log-linearly interpolating
 * across KMA's official instrumental intensity breakpoints.
 */
export function mmiToEstimatedPgaPctG(continuousMmi: number): number {
  const clamped = Math.max(1.0, Math.min(12.0, continuousMmi));
  const loIdx = Math.min(KMA_MMI_TABLE.length - 1, Math.floor(clamped) - 1);
  const hiIdx = Math.min(KMA_MMI_TABLE.length - 1, loIdx + 1);
  const frac = clamped - Math.floor(clamped);
  const lo = KMA_MMI_TABLE[loIdx].pgaMidPctG;
  const hi = KMA_MMI_TABLE[hiIdx].pgaMidPctG;
  const logVal = Math.log10(lo) * (1 - frac) + Math.log10(hi) * frac;
  return Math.pow(10, logVal);
}

export type StationWavePhase = "waiting" | "p-arrived" | "s-shaking" | "passed";

export interface StationQuakeReport {
  readonly station: CityStation;
  readonly epicentralKm: number;
  readonly hypocentralKm: number;
  readonly pArrivalSec: number;
  readonly sArrivalSec: number;
  readonly warningGapSec: number;
  readonly continuousMmi: number;
  readonly mmiSpec: MmiLevelSpec;
  readonly estimatedPgaPctG: number;
  readonly phase: StationWavePhase;
  /** Seconds remaining until S-wave arrives (0 once S-wave has reached the city). */
  readonly sCountdownSec: number;
  /** Instantaneous normalized ground shaking amplitude [0..1] at elapsedSec. */
  readonly liveShake: number;
}

/**
 * Computes arrival timings, intensity, and instantaneous wave phase for a given city station.
 */
export function evaluateStationReport(
  epicenter: GeoPoint,
  magnitude: number,
  depthKm: number,
  station: CityStation,
  elapsedSec: number,
): StationQuakeReport {
  const epicentralKm = haversineDistanceKm(epicenter, station);
  const hypocentralKm = hypocentralDistanceKm(epicentralKm, depthKm);
  const pArrivalSec = hypocentralKm / P_WAVE_SPEED_KM_S;
  const sArrivalSec = hypocentralKm / S_WAVE_SPEED_KM_S;
  const warningGapSec = Math.max(0, sArrivalSec - pArrivalSec);

  const continuousMmi = predictContinuousMmi(magnitude, epicentralKm, depthKm);
  const mmiSpec = mmiToSpec(continuousMmi);
  const estimatedPgaPctG = mmiToEstimatedPgaPctG(continuousMmi);

  // Shaking duration scales gently with magnitude (~6s at M3.5, ~16s at M6.0, ~24s at M7.5)
  const strongDurationSec = Math.max(5, 3 + (magnitude - 3) * 4.5);

  let phase: StationWavePhase = "waiting";
  if (elapsedSec >= sArrivalSec + strongDurationSec) {
    phase = "passed";
  } else if (elapsedSec >= sArrivalSec) {
    phase = "s-shaking";
  } else if (elapsedSec >= pArrivalSec) {
    phase = "p-arrived";
  }

  let liveShake = 0;
  const intensityScale = Math.max(0.08, Math.min(1, (continuousMmi - 1) / 7));
  if (elapsedSec >= pArrivalSec && elapsedSec < sArrivalSec) {
    const dt = elapsedSec - pArrivalSec;
    liveShake = intensityScale * 0.24 * Math.exp(-dt * 0.16);
  } else if (elapsedSec >= sArrivalSec) {
    const dt = elapsedSec - sArrivalSec;
    const envelope = Math.exp(-dt / Math.max(2.5, strongDurationSec * 0.42));
    liveShake = intensityScale * envelope;
  }

  return {
    station,
    epicentralKm,
    hypocentralKm,
    pArrivalSec,
    sArrivalSec,
    warningGapSec,
    continuousMmi,
    mmiSpec,
    estimatedPgaPctG,
    phase,
    sCountdownSec: Math.max(0, sArrivalSec - elapsedSec),
    liveShake,
  };
}

/**
 * Generates a deterministic synthetic seismogram sample in [-1, 1] at time `tSec`
 * for a station with known P/S arrival times and continuous MMI.
 * Shows realistic ambient microseism, sharp high-frequency P onset, and larger lower-frequency S/coda wave.
 */
export function sampleSeismogram(
  tSec: number,
  pArrivalSec: number,
  sArrivalSec: number,
  continuousMmi: number,
): number {
  const ambient = Math.sin(tSec * 23.0) * 0.014 + Math.cos(tSec * 37.0) * 0.01;
  const amp = Math.max(0.12, Math.min(1.0, (continuousMmi - 1.2) / 6.2));

  let signal = ambient;

  if (tSec >= pArrivalSec) {
    const dtP = tSec - pArrivalSec;
    const pEnv = Math.min(1, dtP * 5.0) * Math.exp(-dtP * 0.28);
    const pOsc = Math.sin(dtP * 34.0) * 0.65 + Math.sin(dtP * 53.0) * 0.35;
    signal += pOsc * pEnv * amp * 0.32;
  }

  if (tSec >= sArrivalSec) {
    const dtS = tSec - sArrivalSec;
    const sEnv = Math.min(1, dtS * 3.5) * Math.exp(-dtS * 0.14);
    const sOsc =
      Math.sin(dtS * 14.5) * 0.58 +
      Math.sin(dtS * 21.8 + 0.9) * 0.28 +
      Math.cos(dtS * 9.2) * 0.14;
    signal += sOsc * sEnv * amp * 0.95;
  }

  return Math.max(-1, Math.min(1, signal));
}

export function clampMagnitude(mag: number): number {
  return Math.max(3.0, Math.min(7.5, Math.round(mag * 10) / 10));
}

export function clampDepthKm(depthKm: number): number {
  return Math.max(3, Math.min(30, Math.round(depthKm)));
}
