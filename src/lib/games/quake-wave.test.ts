import { describe, expect, it } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { locales } from "../i18n";
import QuakeWaveSim from "../../components/games/QuakeWaveSim";
import {
  KOREA_BOUNDS,
  KOREA_CITIES,
  canvasToGeo,
  computeViewportTransform,
  geoToCanvas,
} from "./korea-map-data";
import {
  KMA_MMI_TABLE,
  OFFICIAL_LINKS,
  P_WAVE_SPEED_KM_S,
  QUAKE_PRESETS,
  S_WAVE_SPEED_KM_S,
  clampDepthKm,
  clampMagnitude,
  evaluateStationReport,
  haversineDistanceKm,
  hypocentralDistanceKm,
  mmiToEstimatedPgaPctG,
  mmiToSpec,
  predictContinuousMmi,
  sampleSeismogram,
  surfaceWaveRadiusKm,
} from "./quake-wave";

describe("quake-wave seismology engine", () => {
  it("computes accurate great-circle distances between Korean cities", () => {
    const seoul = KOREA_CITIES.find((c) => c.id === "seoul")!;
    const busan = KOREA_CITIES.find((c) => c.id === "busan")!;
    const gyeongju = KOREA_CITIES.find((c) => c.id === "gyeongju")!;
    const pohang = KOREA_CITIES.find((c) => c.id === "pohang")!;

    const seoulBusan = haversineDistanceKm(seoul, busan);
    expect(seoulBusan).toBeGreaterThan(315);
    expect(seoulBusan).toBeLessThan(335);

    const gyeongjuPohang = haversineDistanceKm(gyeongju, pohang);
    expect(gyeongjuPohang).toBeGreaterThan(18);
    expect(gyeongjuPohang).toBeLessThan(26);

    expect(haversineDistanceKm(seoul, seoul)).toBe(0);
  });

  it("computes 3D hypocentral distance and spherical surface wavefront breakout accurately", () => {
    expect(hypocentralDistanceKm(0, 15)).toBeCloseTo(15, 6);
    expect(hypocentralDistanceKm(20, 15)).toBeCloseTo(25, 6);

    // At 15 km depth with vP = 6 km/s, P-wave breaks surface at t = 2.5 s
    expect(surfaceWaveRadiusKm(0, 15, P_WAVE_SPEED_KM_S)).toBe(0);
    expect(surfaceWaveRadiusKm(2.5, 15, P_WAVE_SPEED_KM_S)).toBe(0);
    // At t = 5.0 s, travel distance = 30 km, surface radius = sqrt(30^2 - 15^2) = sqrt(675) ≈ 25.98 km
    expect(surfaceWaveRadiusKm(5.0, 15, P_WAVE_SPEED_KM_S)).toBeCloseTo(Math.sqrt(675), 5);
  });

  it("reproduces realistic P-wave, S-wave, and S-P warning times for 2016 Gyeongju", () => {
    const gj = QUAKE_PRESETS["gyeongju-2016"];
    expect(gj.magnitude).toBe(5.8);
    expect(gj.depthKm).toBe(15);
    expect(gj.originTimeKst).toBe("2016-09-12 20:32:54 KST");
    expect(gj.sourceUrl).toBe(OFFICIAL_LINKS.kmaGyeongju);

    const gyeongjuCity = KOREA_CITIES.find((c) => c.id === "gyeongju")!;
    const busan = KOREA_CITIES.find((c) => c.id === "busan")!;
    const seoul = KOREA_CITIES.find((c) => c.id === "seoul")!;

    const rGj = evaluateStationReport(gj, gj.magnitude, gj.depthKm, gyeongjuCity, 0);
    const rBusan = evaluateStationReport(gj, gj.magnitude, gj.depthKm, busan, 0);
    const rSeoul = evaluateStationReport(gj, gj.magnitude, gj.depthKm, seoul, 0);

    // P-wave arrives strictly before S-wave everywhere
    expect(rGj.pArrivalSec).toBeLessThan(rGj.sArrivalSec);
    expect(rBusan.pArrivalSec).toBeLessThan(rBusan.sArrivalSec);
    expect(rSeoul.pArrivalSec).toBeLessThan(rSeoul.sArrivalSec);

    // Closer city receives waves earlier and has shorter S-P warning gap
    expect(rGj.pArrivalSec).toBeLessThan(rBusan.pArrivalSec);
    expect(rBusan.pArrivalSec).toBeLessThan(rSeoul.pArrivalSec);
    expect(rGj.warningGapSec).toBeLessThan(rBusan.warningGapSec);
    expect(rBusan.warningGapSec).toBeLessThan(rSeoul.warningGapSec);

    // Expected timing ranges from vP = 6.0 km/s, vS = 3.5 km/s
    expect(rBusan.pArrivalSec).toBeGreaterThan(9);
    expect(rBusan.pArrivalSec).toBeLessThan(14);
    expect(rSeoul.pArrivalSec).toBeGreaterThan(42);
    expect(rSeoul.pArrivalSec).toBeLessThan(50);
    expect(rSeoul.sArrivalSec).toBeGreaterThan(72);
    expect(rSeoul.sArrivalSec).toBeLessThan(85);
    expect(rSeoul.warningGapSec).toBeCloseTo(
      rSeoul.hypocentralKm * (1 / S_WAVE_SPEED_KM_S - 1 / P_WAVE_SPEED_KM_S),
      6,
    );

    // Predicted MMI at Gyeongju matches observed VI, decaying toward Seoul (III)
    expect(rGj.mmiSpec.roman).toBe("VI");
    expect(rSeoul.mmiSpec.level).toBeLessThan(rBusan.mmiSpec.level);
    expect(rBusan.mmiSpec.level).toBeLessThan(rGj.mmiSpec.level);
  });

  it("reproduces stronger near-epicenter shaking for shallow 2017 Pohang despite lower magnitude", () => {
    const gj = QUAKE_PRESETS["gyeongju-2016"];
    const ph = QUAKE_PRESETS["pohang-2017"];
    expect(ph.magnitude).toBe(5.4);
    expect(ph.depthKm).toBe(7);
    expect(ph.originTimeKst).toBe("2017-11-15 14:29:31 KST");
    expect(ph.sourceUrl).toBe(OFFICIAL_LINKS.kmaPohang);

    const gjEpicenterMmi = predictContinuousMmi(gj.magnitude, 5, gj.depthKm);
    const phEpicenterMmi = predictContinuousMmi(ph.magnitude, 5, ph.depthKm);

    // Shallower depth (7 km vs 15 km) produces higher near-field shaking intensity
    expect(phEpicenterMmi).toBeGreaterThan(gjEpicenterMmi);
    // AWW12 hypocentral form, hand-computed: R = sqrt(5^2 + 7^2), I = 2.085 + 1.428*5.4 - 1.402*ln(sqrt(R^2 + (-0.209 + 2.042*e^0.4)^2)) ≈ 6.71
    expect(phEpicenterMmi).toBeCloseTo(6.71, 1);
    expect(mmiToSpec(phEpicenterMmi).roman).toBe("VII");

    // At far distance (250 km), higher magnitude (Gyeongju 5.8) dominates over shallow depth
    const gjFarMmi = predictContinuousMmi(gj.magnitude, 250, gj.depthKm);
    const phFarMmi = predictContinuousMmi(ph.magnitude, 250, ph.depthKm);
    expect(gjFarMmi).toBeGreaterThan(phFarMmi);
  });

  it("adds the AWW12 anelastic term only beyond 50 km hypocentral distance", () => {
    // M 6.0, depth 10 km, epicentral 100 km → R = sqrt(100^2 + 10^2)
    const r = Math.sqrt(100 * 100 + 10 * 10);
    const rSat = -0.209 + 2.042 * Math.exp(1);
    const expected = 2.085 + 1.428 * 6 - 1.402 * Math.log(Math.sqrt(r * r + rSat * rSat)) + 0.078 * Math.log(r / 50);
    expect(predictContinuousMmi(6, 100, 10)).toBeCloseTo(expected, 6);
  });

  it("satisfies Allen-Wald-Worden (2012) monotonicity across magnitude, distance, and depth", () => {
    // Higher magnitude -> higher intensity at same distance/depth
    expect(predictContinuousMmi(6.5, 40, 10)).toBeGreaterThan(predictContinuousMmi(5.0, 40, 10));
    // Larger distance -> lower intensity
    expect(predictContinuousMmi(5.8, 20, 10)).toBeGreaterThan(predictContinuousMmi(5.8, 120, 10));
    // Deeper hypocenter -> lower epicentral intensity
    expect(predictContinuousMmi(5.8, 0, 5)).toBeGreaterThan(predictContinuousMmi(5.8, 0, 25));
    // Always clamped to [1, 12]
    expect(predictContinuousMmi(2.0, 600, 30)).toBeGreaterThanOrEqual(1);
    expect(predictContinuousMmi(9.5, 0, 3)).toBeLessThanOrEqual(12);
  });

  it("maps MMI levels monotonically to KMA official PGA (%g) breakpoints", () => {
    expect(KMA_MMI_TABLE).toHaveLength(12);
    let prev = 0;
    for (let mmi = 1; mmi <= 12; mmi += 1) {
      const pga = mmiToEstimatedPgaPctG(mmi);
      expect(pga).toBeGreaterThan(prev);
      prev = pga;
    }
    // MMI IV mid-range should fall within KMA IV bounds [0.76, 2.56] %g
    const pga4 = mmiToEstimatedPgaPctG(4);
    expect(pga4).toBeGreaterThanOrEqual(0.76);
    expect(pga4).toBeLessThan(2.56);
    // MMI VI mid-range should fall within KMA VI bounds [6.86, 14.73] %g
    const pga6 = mmiToEstimatedPgaPctG(6);
    expect(pga6).toBeGreaterThanOrEqual(6.86);
    expect(pga6).toBeLessThan(14.73);
  });

  it("transitions station phases cleanly from waiting -> p-arrived -> s-shaking -> passed", () => {
    const gj = QUAKE_PRESETS["gyeongju-2016"];
    const busan = KOREA_CITIES.find((c) => c.id === "busan")!;
    const base = evaluateStationReport(gj, gj.magnitude, gj.depthKm, busan, 0);

    expect(base.phase).toBe("waiting");
    expect(base.liveShake).toBe(0);

    const atP = evaluateStationReport(gj, gj.magnitude, gj.depthKm, busan, base.pArrivalSec + 1);
    expect(atP.phase).toBe("p-arrived");
    expect(atP.liveShake).toBeGreaterThan(0);

    const atS = evaluateStationReport(gj, gj.magnitude, gj.depthKm, busan, base.sArrivalSec + 0.5);
    expect(atS.phase).toBe("s-shaking");
    expect(atS.liveShake).toBeGreaterThan(atP.liveShake);
    expect(atS.sCountdownSec).toBe(0);

    const after = evaluateStationReport(gj, gj.magnitude, gj.depthKm, busan, base.sArrivalSec + 60);
    expect(after.phase).toBe("passed");
  });

  it("generates bounded 3-phase synthetic seismogram waveforms", () => {
    const pArr = 10;
    const sArr = 18;
    const mmi = 5.5;

    let maxAmbient = 0;
    for (let t = 0; t < 9; t += 0.1) {
      maxAmbient = Math.max(maxAmbient, Math.abs(sampleSeismogram(t, pArr, sArr, mmi)));
    }
    let maxP = 0;
    for (let t = 10; t < 17.5; t += 0.05) {
      maxP = Math.max(maxP, Math.abs(sampleSeismogram(t, pArr, sArr, mmi)));
    }
    let maxS = 0;
    for (let t = 18; t < 24; t += 0.05) {
      maxS = Math.max(maxS, Math.abs(sampleSeismogram(t, pArr, sArr, mmi)));
    }

    expect(maxAmbient).toBeLessThan(0.05);
    expect(maxP).toBeGreaterThan(maxAmbient * 3);
    expect(maxS).toBeGreaterThan(maxP * 2);
    expect(maxS).toBeLessThanOrEqual(1);
  });

  it("round-trips geo <-> canvas coordinates cleanly in both 16:9 and 9:16 viewports", () => {
    for (const [w, h] of [
      [1280, 720],
      [720, 1280],
      [375, 520],
    ]) {
      const vp = computeViewportTransform(w, h, KOREA_BOUNDS);
      const target = { lat: 35.761, lon: 129.1878 };
      const px = geoToCanvas(target, vp);
      const back = canvasToGeo(px.x, px.y, vp);
      expect(back.lat).toBeCloseTo(target.lat, 4);
      expect(back.lon).toBeCloseTo(target.lon, 4);
    }
  });

  it("clamps magnitude and focal depth to safe physical slider limits", () => {
    expect(clampMagnitude(1.2)).toBe(3.0);
    expect(clampMagnitude(9.4)).toBe(7.5);
    expect(clampMagnitude(5.84)).toBe(5.8);
    expect(clampDepthKm(1)).toBe(3);
    expect(clampDepthKm(80)).toBe(30);
    expect(clampDepthKm(14.6)).toBe(15);
  });

  it("maintains full 6-locale parity and official KMA/SafeKorea source links", () => {
    for (const city of KOREA_CITIES) {
      for (const loc of locales) {
        expect(city.name[loc].trim().length, `${city.id}.${loc}`).toBeGreaterThan(0);
      }
    }
    for (const spec of KMA_MMI_TABLE) {
      for (const loc of locales) {
        expect(spec.summary[loc].trim().length, `MMI-${spec.level}.${loc}`).toBeGreaterThan(0);
      }
    }
    for (const preset of Object.values(QUAKE_PRESETS)) {
      expect(preset.sourceUrl.startsWith("https://www.weather.go.kr/")).toBe(true);
      for (const loc of locales) {
        expect(preset.label[loc].trim().length).toBeGreaterThan(0);
        expect(preset.locationNote[loc].trim().length).toBeGreaterThan(0);
        expect(preset.depthNote[loc].trim().length).toBeGreaterThan(0);
      }
    }
    expect(OFFICIAL_LINKS.safeKorea).toBe("https://www.safekorea.go.kr");
  });

  it("SSR-renders QuakeWaveSim cleanly across all 6 locales with disclaimer and official links", () => {
    for (const loc of locales) {
      const html = renderToStaticMarkup(createElement(QuakeWaveSim, { locale: loc }));
      expect(html).toContain("https://www.safekorea.go.kr");
      expect(html).toContain("https://www.weather.go.kr/");
      expect(html).toContain("<canvas");
    }
  });
});
