import {
  Banknote,
  BriefcaseBusiness,
  Building2,
  Check,
  ChevronLeft,
  ChevronRight,
  CirclePause,
  CirclePlay,
  CloudFog,
  CloudRain,
  Compass,
  Ellipsis,
  FastForward,
  Home,
  Landmark,
  Layers,
  Link2,
  Moon,
  Power,
  RotateCcw,
  Route,
  Share2,
  Shuffle,
  Smile,
  Sparkles,
  Sun,
  Trash2,
  Trees,
  Trophy,
  Users,
  Volume2,
  VolumeX,
  X,
  Zap,
} from "lucide-react";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import type { Locale } from "../../lib/i18n";
import { celebrate } from "../../lib/games/celebration";
import { createHaptics, readHapticsEnabled, type HapticKind, type Haptics } from "../../lib/games/haptics";
import {
  GRID_SIZE,
  BUILD_COST,
  citySummary,
  createStarterCity,
  formatClock,
  getCell,
  isBuilding,
  isTerrain,
  jumpToTime,
  placeCell,
  placementReason,
  previewBuild,
  simulateCity,
  upgradeCell,
  upgradeCost,
  type BuildTool,
  type CityState,
  type GridPoint,
  type SimulationSpeed,
} from "../../lib/games/isometric-city";
import { ISOMETRIC_CITY_COPY } from "../../lib/games/isometric-city-copy";
import {
  CITY_GOAL_COUNT,
  CITY_GOAL_SLUG,
  CITY_GOALS,
  cityGoalMet,
  cityGoalText,
  cityGoalValue,
} from "../../lib/games/isometric-city-goals";
import {
  CITY_FUSS_COPY,
  FUSS_FUNDS,
  FUSS_WISH,
  chatterSpot,
  chatterTopic,
  comboTip,
  fussProgress,
  type CityFuss,
} from "../../lib/games/isometric-city-fuss";
import { IsometricCityRenderer, gridToWorld } from "../../lib/games/isometric-city-renderer";
import {
  clearStageRun,
  emptyCampaignSave,
  loadCampaignSave,
  loadStageRun,
  shelvedRunKey,
  dropShelvedRun,
  shelveStageRun,
  recordStageClear,
  storeCampaignSave,
  storeLegacySandboxCity,
  storeStageRun,
  totalCampaignStars,
  unlockedStageNumber,
  type CityCampaignSave,
} from "../../lib/games/isometric-city-save";
import { createIsometricCitySfx, type IsometricCitySfx } from "../../lib/games/isometric-city-sfx";
import {
  CITY_STAGE_COUNT,
  THREE_STAR_THRESHOLDS,
  applyStagePlace,
  applyStageUpgrade,
  buildChallengeQuery,
  findOnboardingParkCell,
  getThreeStarStatus,
  isObjectiveMet,
  normalizeSeed,
  parseChallengeQuery,
  stageDayLimitMinutes,
  stageObjectiveValue,
  startStageRun,
  tickStageRun,
  type CityStageRun,
} from "../../lib/games/isometric-city-stages";
import { usePrefersReducedMotion } from "../../lib/games/reduced-motion";
import { recordAchievementEvent } from "../../lib/games/records";
import {
  copyShareCardToClipboard,
  createShareCardCanvas,
  downloadShareCard,
} from "../../lib/games/share-card";
import { challengeLinkLabel, shareCardLabel } from "../../lib/games/share-labels";
import { loadClearedStages, markStageCleared, nextOpenStage } from "../../lib/games/stage-progress";
import { freshVariant } from "../../lib/games/stage-variety";
import { useClipboardShare } from "../../lib/games/use-clipboard-share";

const SLUG = "isometric-city";
const BUILD_TOOLS: readonly BuildTool[] = [
  "road",
  "residential",
  "commercial",
  "park",
  "civic",
  "power",
  "bulldoze",
];

const TOOL_ICONS = {
  road: Route,
  residential: Home,
  commercial: Building2,
  park: Trees,
  civic: Landmark,
  power: Power,
  bulldoze: Trash2,
} as const;

const ICON_BTN =
  "grid min-h-11 min-w-11 place-items-center rounded-xl text-city-ink transition-transform duration-75 hover:bg-city-panel active:scale-95 disabled:opacity-40";
const MAP_BTN =
  "grid min-h-11 w-11 place-items-center rounded-xl bg-city-paper/90 text-city-ink transition-transform duration-75 active:scale-95";
const MAP_BTN_ACTIVE =
  "grid min-h-11 w-11 place-items-center rounded-xl bg-city-forest text-city-night-ink transition-transform duration-75 active:scale-95";
const MENU_BTN =
  "flex min-h-11 items-center gap-3 rounded-xl px-3 text-left text-sm font-bold text-city-ink hover:bg-city-panel active:bg-city-panel";
const MENU_BTN_WARN =
  "flex min-h-11 items-center gap-3 rounded-xl bg-city-coral px-3 text-left text-sm font-bold text-city-night-ink";

function formatNumber(value: number): string {
  return new Intl.NumberFormat(undefined, { maximumFractionDigits: 0 }).format(Math.round(value));
}

function formatSigned(value: number): string {
  return `${value >= 0 ? "+" : "−"}${formatNumber(Math.abs(value))}`;
}

export interface IsometricCitySceneProps {
  locale: Locale;
}

export default function IsometricCityScene({ locale }: IsometricCitySceneProps) {
  const t = ISOMETRIC_CITY_COPY[locale] ?? ISOMETRIC_CITY_COPY.en;
  const fussCopy = CITY_FUSS_COPY[locale] ?? CITY_FUSS_COPY.en;
  const reducedMotion = usePrefersReducedMotion();

  // Deterministic initial SSR state (Stage 1, seed 101) — replaced on hydration with saved progress or ?stage&seed.
  const [hydrated, setHydrated] = useState(false);
  const [mode, setMode] = useState<"campaign" | "sandbox">("campaign");
  const [save, setSave] = useState<CityCampaignSave>(() => emptyCampaignSave());
  const [stageRun, setStageRun] = useState<CityStageRun>(() => startStageRun(1, 101));
  const [sandboxCity, setSandboxCity] = useState<CityState>(() => createStarterCity(0));
  const [hasLegacyCity, setHasLegacyCity] = useState(false);
  const [clearedLegacyGoals, setClearedLegacyGoals] = useState<number[]>([]);

  const [tool, setTool] = useState<BuildTool>("residential");
  const [hovered, setHovered] = useState<GridPoint | null>(null);
  const [selected, setSelected] = useState<GridPoint | null>(null);
  const [lastBuiltHome, setLastBuiltHome] = useState<GridPoint | null>(null);
  // 손가락으로는 한 번 눌러 미리 보고, 「짓기」나 한 번 더 눌러 짓는다.
  const [pending, setPending] = useState<GridPoint | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [coarse, setCoarse] = useState(false);
  const [glEpoch, setGlEpoch] = useState(0);
  const [webglFailed, setWebglFailed] = useState(false);
  const [guideHidden, setGuideHidden] = useState(false);
  const [showEndModal, setShowEndModal] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [askNewMap, setAskNewMap] = useState(false);
  const [newBestRun, setNewBestRun] = useState(false);
  // 찾아온 손님 알림, 시민 말풍선, 좋은 이웃 표시, 밤 도시 사진.
  const [visitorNote, setVisitorNote] = useState<string | null>(null);
  const [chatter, setChatter] = useState<{ key: number; text: string; x: number; z: number; h: number } | null>(null);
  const [comboPop, setComboPop] = useState<{ key: number; text: string; x: number; z: number } | null>(null);
  const [postcard, setPostcard] = useState<string | null>(null);
  const [cardState, setCardState] = useState<null | "copied" | "downloaded">(null);

  const { copied: linkCopied, shareText: copyChallengeText } = useClipboardShare(2200);

  const containerRef = useRef<HTMLElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const rendererRef = useRef<IsometricCityRenderer | null>(null);
  const sfxRef = useRef<IsometricCitySfx | null>(null);
  const hapticsRef = useRef<Haptics | null>(null);
  const playedRef = useRef(false);
  const completedObjectivesRef = useRef(0);
  const chatterRef = useRef<HTMLParagraphElement>(null);
  const comboRef = useRef<HTMLParagraphElement>(null);
  const fussShownRef = useRef(0);
  /** 손님이 오면 지도가 그쪽으로 스르륵 옮겨 간다. 손을 대면 바로 멈춘다. */
  const glideRef = useRef<{ x: number; z: number } | null>(null);
  const postcardCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const prevPhaseRef = useRef<CityStageRun["phase"]>("playing");
  const prevOnboardingStepRef = useRef<number>(0);

  const getSfx = useCallback((): IsometricCitySfx => {
    if (!sfxRef.current) sfxRef.current = createIsometricCitySfx();
    return sfxRef.current;
  }, []);

  const buzz = useCallback((kind: HapticKind) => {
    if (!readHapticsEnabled()) return;
    if (!hapticsRef.current) hapticsRef.current = createHaptics();
    hapticsRef.current.fire(kind);
  }, []);

  const markPlayed = useCallback(() => {
    if (playedRef.current) return;
    playedRef.current = true;
    recordAchievementEvent(SLUG, "played");
  }, []);

  // 게임 위 제목 높이를 재서 첫 화면 안에 지도와 건설 단추가 함께 들어오게 한다.
  useLayoutEffect(() => {
    const root = containerRef.current;
    if (!root) return;
    const fit = () => {
      if (root.closest(".arcade-shell")) return;
      const top = root.getBoundingClientRect().top + window.scrollY;
      root.style.setProperty("--city-top", `${Math.round(Math.min(top, 220))}px`);
    };
    fit();
    void document.fonts?.ready.then(fit);
    window.addEventListener("resize", fit);
    return () => window.removeEventListener("resize", fit);
  }, []);

  // Hydrate saves (both v2 campaign and legacy v1 sandbox) and optional ?stage=N&seed=S challenge URL.
  useEffect(() => {
    const { campaign, legacy } = loadCampaignSave();
    setSave(campaign);
    setGuideHidden(campaign.onboardingDone);
    if (legacy.sandboxCity) {
      setSandboxCity(legacy.sandboxCity);
      setHasLegacyCity(true);
    } else {
      setSandboxCity(createStarterCity(freshVariant()));
    }
    setClearedLegacyGoals(loadClearedStages(CITY_GOAL_SLUG, CITY_GOAL_COUNT));

    const link = parseChallengeQuery(window.location.search);
    if (link.stage !== null) {
      const seed = link.seed ?? normalizeSeed();
      setMode("campaign");
      const resumed = loadStageRun();
      const same = resumed !== null && resumed.spec.stage === link.stage && resumed.spec.seed === normalizeSeed(seed);
      // 링크로 들어와도 하던 판은 그 단계 자리에 맡겨 둔다.
      if (resumed && !same && resumed.actions > 0) {
        shelveStageRun(resumed);
      }
      setStageRun(same ? resumed : startStageRun(link.stage, seed));
      if (same) setNotice(t.resumedRun);
    } else {
      const targetStage = unlockedStageNumber(campaign);
      const resumed = loadStageRun() ?? loadStageRun(undefined, shelvedRunKey(targetStage));
      const seed = normalizeSeed();
      setMode(campaign.mode === "sandbox" && legacy.sandboxCity ? "sandbox" : "campaign");
      setStageRun(resumed ?? startStageRun(targetStage, seed));
      if (resumed && resumed.actions > 0 && campaign.mode === "campaign") setNotice(t.resumedRun);
    }

    const sfx = getSfx();
    sfx.setMuted(campaign.muted);
    setHydrated(true);
    return () => {
      sfxRef.current?.close();
      sfxRef.current = null;
    };
  }, [getSfx, t.resumedRun]);

  // Persist campaign progress whenever save changes.
  useEffect(() => {
    if (!hydrated) return;
    storeCampaignSave(save);
  }, [save, hydrated]);

  // 하던 판을 2초마다, 그리고 화면을 떠날 때 저장한다. 끝난 판은 지운다.
  const runRef = useRef(stageRun);
  runRef.current = stageRun;
  useEffect(() => {
    if (!hydrated) return;
    const keep = () => {
      const run = runRef.current;
      if (run.phase === "playing") {
        if (run.actions > 0) storeStageRun(run);
      } else clearStageRun();
    };
    const id = window.setInterval(keep, 2000);
    window.addEventListener("pagehide", keep);
    return () => {
      window.clearInterval(id);
      window.removeEventListener("pagehide", keep);
      keep();
    };
  }, [hydrated]);

  // 자유 도시도 같은 방식으로 저장한다(옛 판과 같은 열쇠와 모양).
  const sandboxRef = useRef(sandboxCity);
  sandboxRef.current = sandboxCity;
  useEffect(() => {
    if (!hydrated || mode !== "sandbox") return;
    const keep = () => storeLegacySandboxCity(sandboxRef.current);
    const id = window.setInterval(keep, 2000);
    window.addEventListener("pagehide", keep);
    return () => {
      window.clearInterval(id);
      window.removeEventListener("pagehide", keep);
      keep();
    };
  }, [hydrated, mode]);

  // Detect touch/mobile viewport.
  useEffect(() => {
    const query = window.matchMedia("(pointer: coarse), (max-width: 640px)");
    const update = () => setCoarse(query.matches);
    update();
    query.addEventListener?.("change", update);
    return () => query.removeEventListener?.("change", update);
  }, []);

  // Clear toast notice automatically.
  useEffect(() => {
    if (!notice) return;
    const id = window.setTimeout(() => setNotice(null), 2600);
    return () => window.clearTimeout(id);
  }, [notice]);

  // Active city snapshot for rendering & HUD.
  const activeCity = mode === "campaign" ? stageRun.city : sandboxCity;
  const summary = useMemo(() => citySummary(activeCity), [activeCity]);
  const previewCell = pending ?? hovered;
  const preview = useMemo(
    () => (previewCell ? previewBuild(activeCity, tool, previewCell.x, previewCell.z) : null),
    [activeCity, previewCell, tool],
  );
  const [spokenCell, setSpokenCell] = useState("");
  const clock = formatClock(activeCity);
  const isNight = clock.hour < 6 || clock.hour >= 19;

  // Ambient soundscape sync (starts only after user interacts, respects mute & weather).
  useEffect(() => {
    if (!hydrated || !playedRef.current) return;
    const playing = mode === "sandbox" ? sandboxCity.speed > 0 : stageRun.phase === "playing" && stageRun.city.speed > 0;
    getSfx().setAmbience(playing && !save.muted, activeCity.weather);
  }, [hydrated, mode, sandboxCity.speed, stageRun.phase, stageRun.city.speed, save.muted, activeCity.weather, getSfx]);

  // Simulation heartbeat (250ms ticks).
  useEffect(() => {
    if (!hydrated) return;
    const id = window.setInterval(() => {
      if (mode === "campaign") {
        setStageRun((cur) => tickStageRun(cur, 0.25));
      } else {
        setSandboxCity((cur) => simulateCity(cur, 0.25));
      }
    }, 250);
    return () => window.clearInterval(id);
  }, [hydrated, mode]);

  // Legacy sandbox goal tracking (keeps legacy `oiyo:stages:isometric-city` working seamlessly).
  const legacyGoalText = cityGoalText(locale);
  const allLegacyGoalsDone = clearedLegacyGoals.length >= CITY_GOAL_COUNT;
  const legacyGoalIndex = nextOpenStage(clearedLegacyGoals, CITY_GOAL_COUNT);
  const legacyGoal = CITY_GOALS[legacyGoalIndex];
  const legacyGoalVal = cityGoalValue(sandboxCity, legacyGoal.metric);

  useEffect(() => {
    if (!hydrated || mode !== "sandbox" || allLegacyGoalsDone) return;
    if (!cityGoalMet(sandboxCity, legacyGoalIndex)) return;
    const next = markStageCleared(CITY_GOAL_SLUG, legacyGoalIndex, CITY_GOAL_COUNT);
    setClearedLegacyGoals(next);
    getSfx().milestone();
    buzz("win");
    if (containerRef.current) celebrate(containerRef.current, { preset: "coins" });
    setNotice(next.length >= CITY_GOAL_COUNT ? legacyGoalText.allDone : legacyGoalText.reached(legacyGoalIndex + 1));
  }, [sandboxCity, hydrated, mode, allLegacyGoalsDone, legacyGoalIndex, legacyGoalText, getSfx, buzz]);

  // Detect objective milestone ticks and stage clear / fail transitions!
  useEffect(() => {
    if (!hydrated || mode !== "campaign") return;
    const metCount = stageRun.spec.objectives.filter((o) => isObjectiveMet(stageRun.city, o)).length;
    if (metCount > completedObjectivesRef.current && stageRun.phase === "playing") {
      getSfx().milestone();
      buzz("tap");
    }
    completedObjectivesRef.current = metCount;

    if (prevPhaseRef.current === "playing" && stageRun.phase !== "playing") {
      setShowEndModal(true);
      dropShelvedRun(stageRun);
      if (stageRun.phase === "cleared") {
        getSfx().stageClear();
        const night = { ...jumpToTime(stageRun.city, 21 * 60), weather: "clear" as const };
        const shot = rendererRef.current?.snapshot({ ...renderInputRef.current, city: night }, 1200, 675) ?? null;
        postcardCanvasRef.current = shot;
        setPostcard(shot ? shot.toDataURL("image/jpeg", 0.86) : null);
        buzz("win");
        recordAchievementEvent(SLUG, "cleared");
        if (containerRef.current) celebrate(containerRef.current, { preset: "coins" });
        const stageIdx = stageRun.spec.stage - 1;
        const prevBest = save.bestScore[stageIdx] ?? 0;
        const beat = stageRun.score > prevBest;
        setNewBestRun(beat);
        if (beat) recordAchievementEvent(SLUG, "personal-best");
        if (stageRun.stars >= 1 && stageRun.rank !== "F") {
          setSave((cur) =>
            recordStageClear(
              cur,
              stageRun.spec.stage,
              stageRun.stars as 1 | 2 | 3,
              stageRun.score,
              stageRun.rank as "S" | "A" | "B" | "C",
            ),
          );
        }
      } else {
        getSfx().stageFail();
        buzz("fail");
        setNewBestRun(false);
      }
    }
    prevPhaseRef.current = stageRun.phase;
  }, [hydrated, mode, stageRun, save.bestScore, getSfx, buzz]);

  // First-1-minute onboarding step calculation (Stage 1 campaign).
  const onboardingStep = useMemo(() => {
    if (mode !== "campaign" || guideHidden || stageRun.spec.stage > 1 || stageRun.phase !== "playing") return 0;
    if (stageRun.builtCount === 0) return 1;
    if (stageRun.upgradedCount === 0 && stageRun.builtCount < 2) return 2;
    return 3;
  }, [mode, guideHidden, stageRun.phase, stageRun.spec.stage, stageRun.builtCount, stageRun.upgradedCount]);

  // 안내 2/3(공원 짓기)로 넘어가면 도구를 자동으로 공원으로 바꿔 준다.
  useEffect(() => {
    const prev = prevOnboardingStepRef.current;
    prevOnboardingStepRef.current = onboardingStep;
    if (onboardingStep === 2 && prev !== 2) {
      setTool("park");
    }
  }, [onboardingStep]);

  const onboardingHintCell = useMemo(() => {
    if (onboardingStep === 1) return stageRun.spec.hintCell;
    if (onboardingStep === 2) return findOnboardingParkCell(stageRun.city, lastBuiltHome);
    return null;
  }, [onboardingStep, stageRun.spec.hintCell, stageRun.city, lastBuiltHome]);

  const threeStar = useMemo(() => getThreeStarStatus(stageRun), [stageRun]);
  const threeStarHeadline = useMemo(() => {
    if (threeStar.allMet) return t.threeStarMet;
    const parts: string[] = [];
    if (!threeStar.happinessMet) parts.push(`${t.happiness} +${threeStar.happinessGap}`);
    if (!threeStar.timeLeftMet) parts.push(`${t.timeLeftLabel} +${threeStar.timeLeftGap}%`);
    if (!threeStar.powerMet) parts.push(`${t.power} +${threeStar.powerGap}%`);
    return t.threeStarNeed(parts.join(" · "));
  }, [threeStar, t]);

  // Active render ref so the WebGL2 requestAnimationFrame loop reads latest state cleanly without re-creating context.
  const renderInputRef = useRef({
    city: activeCity,
    tool,
    hovered: pending ?? hovered,
    selected,
    hintCell: onboardingHintCell,
    coarse,
    reducedMotion,
    fuss: null as { kind: CityFuss["kind"]; at: GridPoint; shown: number } | null,
  });
  const fuss = mode === "campaign" ? stageRun.fuss : null;
  const fussRef = useRef(fuss);
  fussRef.current = fuss;
  renderInputRef.current = {
    city: activeCity,
    tool,
    hovered: pending ?? hovered,
    selected,
    hintCell: onboardingHintCell,
    coarse,
    reducedMotion,
    fuss: null,
  };

  // Mount & drive custom WebGL2 PBR 3D renderer.
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    let renderer: IsometricCityRenderer;
    try {
      renderer = new IsometricCityRenderer(canvas, coarse);
    } catch {
      setWebglFailed(true);
      return;
    }
    rendererRef.current = renderer;
    let rafId = 0;
    let last = 0;
    const pin = (el: HTMLElement | null, h: number) => {
      if (!el) return;
      const p = renderer.projectCell(Number(el.dataset.x), Number(el.dataset.z), h);
      if (!p) return;
      // 말풍선이 지도 밖으로 잘리지 않게 안쪽으로 당긴다.
      const half = el.offsetWidth / 2 + 6;
      const x = Math.max(half, Math.min(canvas.clientWidth - half - 52, p.x));
      const y = Math.max(el.offsetHeight + 54, Math.min(canvas.clientHeight - 8, p.y));
      el.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) translate(-50%, -100%)`;
      el.style.visibility = "visible";
    };
    const loop = (now: number) => {
      const visitor = fussRef.current;
      const goal = visitor?.state === "active" ? 1 : 0;
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      fussShownRef.current += (goal - fussShownRef.current) * Math.min(1, dt * 7);
      const shown = fussShownRef.current;
      const glide = glideRef.current;
      if (glide) {
        const k = renderInputRef.current.reducedMotion ? 1 : Math.min(1, dt * 3.2);
        renderer.camera.panX += (glide.x - renderer.camera.panX) * k;
        renderer.camera.panZ += (glide.z - renderer.camera.panZ) * k;
        if (Math.hypot(glide.x - renderer.camera.panX, glide.z - renderer.camera.panZ) < 0.05) glideRef.current = null;
      }
      renderer.render(
        { ...renderInputRef.current, fuss: visitor && shown > 0.02 ? { kind: visitor.kind, at: visitor.at, shown } : null },
        now,
      );
      pin(chatterRef.current, Number(chatterRef.current?.dataset.h ?? 2));
      pin(comboRef.current, 2.4);
      rafId = window.requestAnimationFrame(loop);
    };
    rafId = window.requestAnimationFrame(loop);
    // 폰에서 앱을 오래 내려 두면 그래픽 연결이 끊긴다. 돌아오면 화면을 다시 만든다.
    const onLost = (e: Event) => {
      e.preventDefault();
      window.cancelAnimationFrame(rafId);
    };
    const onRestored = () => setGlEpoch((n) => n + 1);
    canvas.addEventListener("webglcontextlost", onLost);
    canvas.addEventListener("webglcontextrestored", onRestored);
    return () => {
      canvas.removeEventListener("webglcontextlost", onLost);
      canvas.removeEventListener("webglcontextrestored", onRestored);
      window.cancelAnimationFrame(rafId);
      renderer.dispose();
      rendererRef.current = null;
    };
  }, [coarse, glEpoch]);

  // 손님이 오고 가는 순간.
  const prevFussRef = useRef<CityFuss["state"]>("waiting");
  useEffect(() => {
    if (!hydrated || !fuss) return;
    const before = prevFussRef.current;
    prevFussRef.current = fuss.state;
    if (before === fuss.state) return;
    if (before === "waiting" && fuss.state === "active") {
      if (playedRef.current) getSfx().visitor();
      setVisitorNote(fussCopy.arrive[fuss.kind]);
      const spot = gridToWorld(fuss.at.x, fuss.at.z);
      glideRef.current = { x: spot.x * 0.85, z: spot.z * 0.85 };
    } else if (before === "active" && fuss.state === "done") {
      getSfx().visitorGone();
      buzz("win");
      setVisitorNote(`${fussCopy.done[fuss.kind]} +$${formatNumber(FUSS_FUNDS)}`);
      if (containerRef.current) celebrate(containerRef.current, { preset: "sparks" });
    }
  }, [hydrated, fuss, fussCopy, getSfx, buzz]);
  useEffect(() => {
    if (!visitorNote) return;
    const id = window.setTimeout(() => setVisitorNote(null), 6500);
    return () => window.clearTimeout(id);
  }, [visitorNote]);
  useEffect(() => {
    if (!comboPop) return;
    const id = window.setTimeout(() => setComboPop(null), 1500);
    return () => window.clearTimeout(id);
  }, [comboPop]);

  // 시민들이 5초마다 한마디씩 한다. 멈춰 두거나, 결과를 보거나, 첫 안내를 읽는 동안은 조용하다(말풍선이 안내 글을 가렸다).
  const cityRef = useRef(activeCity);
  cityRef.current = activeCity;
  const visiting = fuss?.state === "active";
  const chatting = hydrated && onboardingStep === 0 && activeCity.speed > 0 && !showEndModal && (mode === "sandbox" || stageRun.phase === "playing");
  useEffect(() => {
    if (!chatting) {
      setChatter(null);
      return;
    }
    // 손님이 막 왔으면 손님이 먼저 말한다. 아니면 아무 말에서나 시작한다.
    let turn = visiting ? 0 : 1 + Math.floor(Math.random() * 12) * 2;
    let hide = 0;
    const speak = () => {
      const city = cityRef.current;
      const visitor = fussRef.current ?? undefined;
      const topic = chatterTopic(city, citySummary(city), visitor, turn);
      const spot = chatterSpot(city, visitor, topic, turn);
      const lines = fussCopy.chatter[topic];
      if (spot) setChatter({ key: turn, text: lines[Math.floor(turn / 2) % lines.length]!, ...spot });
      turn += 1;
      hide = window.setTimeout(() => setChatter(null), 3600);
    };
    const first = window.setTimeout(speak, visiting ? 1600 : 2500);
    const id = window.setInterval(speak, 5200);
    return () => {
      window.clearTimeout(first);
      window.clearTimeout(hide);
      window.clearInterval(id);
    };
  }, [chatting, visiting, fussCopy]);

  const reasonToText = useCallback(
    (reason: ReturnType<typeof placementReason>): string => {
      if (reason === "needs-road") return t.needsRoad;
      if (reason === "terrain") return t.terrainBlocked;
      if (reason === "occupied") return t.occupied;
      if (reason === "empty") return t.empty;
      if (reason === "funds") return t.insufficient;
      if (reason === "max-level") return t.maxLevel;
      return t.empty;
    },
    [t],
  );

  // Tile tap/click handler: selects cell; if occupied building tapped with non-bulldoze tool, focuses it for easy upgrade!
  const handleCellAction = useCallback(
    (x: number, z: number, touch = false) => {
      markPlayed();
      const sfx = getSfx();
      const currentCell = getCell(activeCity, x, z);

      // Tapping an existing building with a build tool selects it (second tap upgrades on mobile!).
      if (tool !== "bulldoze" && currentCell && isBuilding(currentCell.kind)) {
        setPending(null);
        const alreadySelected = selected && selected.x === x && selected.z === z;
        setSelected({ x, z });
        if (alreadySelected) {
          if (mode === "campaign") {
            const { run: nextRun, result } = applyStageUpgrade(stageRun, x, z);
            if (!result.ok) {
              sfx.deny();
              buzz("fail");
              setNotice(reasonToText(result.reason));
              return;
            }
            setStageRun(nextRun);
          } else {
            const result = upgradeCell(sandboxCity, x, z);
            if (!result.ok) {
              sfx.deny();
              buzz("fail");
              setNotice(reasonToText(result.reason));
              return;
            }
            setSandboxCity(result.state);
          }
          rendererRef.current?.triggerPunch(0.24);
          sfx.upgrade();
          buzz("win");
          setNotice(t.upgraded);
        } else {
          sfx.select();
          buzz("tap");
        }
        return;
      }

      if (touch && !(pending && pending.x === x && pending.z === z)) {
        const reason = placementReason(activeCity, tool, x, z);
        if (reason !== "ok" && reason !== "funds") {
          setPending(null);
          sfx.deny();
          setNotice(reasonToText(reason));
          return;
        }
        setSelected(null);
        setPending({ x, z });
        setNotice(null);
        sfx.select();
        buzz("tap");
        return;
      }

      if (mode === "campaign") {
        const { run: nextRun, result } = applyStagePlace(stageRun, tool, x, z);
        if (!result.ok) {
          sfx.deny();
          buzz("fail");
          setNotice(reasonToText(result.reason));
          return;
        }
        setStageRun(nextRun);
        if (nextRun.combo > stageRun.combo && nextRun.combo >= 2) {
          sfx.combo(nextRun.combo);
          setComboPop({ key: nextRun.actions, text: `${fussCopy.combo(nextRun.combo)} +$${comboTip(nextRun.combo)}`, x, z });
        }
      } else {
        const result = placeCell(sandboxCity, tool, x, z);
        if (!result.ok) {
          sfx.deny();
          buzz("fail");
          setNotice(reasonToText(result.reason));
          return;
        }
        setSandboxCity(result.state);
      }

      setPending(null);
      if (tool === "residential") setLastBuiltHome({ x, z });
      setSelected(tool === "bulldoze" || tool === "road" ? null : { x, z });
      rendererRef.current?.triggerPunch(tool === "bulldoze" ? 0.35 : 0.18);
      if (tool === "bulldoze") {
        sfx.bulldoze();
        buzz("place");
        setNotice(t.demolished);
      } else if (tool === "road") {
        sfx.placeRoad();
        buzz("place");
        setNotice(t.built);
      } else if (tool === "park") {
        sfx.placePark();
        buzz("place");
        setNotice(t.built);
      } else {
        sfx.placeBuilding();
        buzz("place");
        setNotice(t.built);
      }
    },
    [activeCity, buzz, getSfx, markPlayed, mode, pending, reasonToText, sandboxCity, selected, stageRun, t, tool, fussCopy],
  );

  const handleUpgradeSelected = useCallback(() => {
    if (!selected) return;
    markPlayed();
    const sfx = getSfx();
    if (mode === "campaign") {
      const { run: nextRun, result } = applyStageUpgrade(stageRun, selected.x, selected.z);
      if (!result.ok) {
        sfx.deny();
        buzz("fail");
        setNotice(reasonToText(result.reason));
        return;
      }
      setStageRun(nextRun);
    } else {
      const result = upgradeCell(sandboxCity, selected.x, selected.z);
      if (!result.ok) {
        sfx.deny();
        buzz("fail");
        setNotice(reasonToText(result.reason));
        return;
      }
      setSandboxCity(result.state);
    }
    rendererRef.current?.triggerPunch(0.24);
    sfx.upgrade();
    buzz("win");
    if (containerRef.current) celebrate(containerRef.current, { preset: "sparks" });
    setNotice(t.upgraded);
  }, [buzz, getSfx, markPlayed, mode, reasonToText, sandboxCity, selected, stageRun, t.upgraded]);

  // Pointer orbit/pan/tap + wheel zoom + 2-finger touch pinch zoom on the WebGL2 canvas.
  const pointerStateRef = useRef<{
    active: Map<number, { x: number; y: number }>;
    downX: number;
    downY: number;
    moved: boolean;
    pinchDist: number;
    turning: boolean;
  }>({ active: new Map(), downX: 0, downY: 0, moved: false, pinchDist: 0, turning: false });

  // 지도를 화면에서 dx·dy만큼 끈다.
  const panBy = (dx: number, dy: number, height: number) => {
    const cam = rendererRef.current?.camera;
    if (!cam) return;
    const perPx = (cam.zoom * 2) / Math.max(1, height);
    const across = -dx * perPx;
    const along = (-dy * perPx) / Math.sin(cam.pitch);
    const limit = (v: number) => Math.max(-14, Math.min(14, v));
    cam.panX = limit(cam.panX + across * Math.cos(cam.yaw) + along * Math.sin(cam.yaw));
    cam.panZ = limit(cam.panZ - across * Math.sin(cam.yaw) + along * Math.cos(cam.yaw));
  };

  const onCanvasPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    markPlayed();
    glideRef.current = null;
    e.currentTarget.setPointerCapture(e.pointerId);
    const ps = pointerStateRef.current;
    ps.active.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (ps.active.size === 1) {
      ps.downX = e.clientX;
      ps.downY = e.clientY;
      ps.moved = false;
      ps.turning = e.button === 2 || e.shiftKey;
    } else if (ps.active.size === 2) {
      const pts = [...ps.active.values()];
      ps.pinchDist = Math.hypot(pts[1]!.x - pts[0]!.x, pts[1]!.y - pts[0]!.y);
      ps.moved = true;
    }
  };

  const onCanvasPointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const renderer = rendererRef.current;
    if (!renderer) return;
    const ps = pointerStateRef.current;
    if (ps.active.has(e.pointerId)) {
      const prev = ps.active.get(e.pointerId)!;
      const dx = e.clientX - prev.x;
      const dy = e.clientY - prev.y;
      ps.active.set(e.pointerId, { x: e.clientX, y: e.clientY });

      if (ps.active.size === 2) {
        const pts = [...ps.active.values()];
        const dist = Math.hypot(pts[1]!.x - pts[0]!.x, pts[1]!.y - pts[0]!.y);
        if (ps.pinchDist > 10 && dist > 10) {
          renderer.camera.zoom = Math.max(9, Math.min(27, renderer.camera.zoom * (ps.pinchDist / dist)));
        }
        ps.pinchDist = dist;
        // 두 손가락을 함께 밀면 지도가 따라온다. 확대한 채 가장자리까지 볼 수 있게.
        panBy(dx / 2, dy / 2, e.currentTarget.clientHeight);
        return;
      }

      if (Math.hypot(e.clientX - ps.downX, e.clientY - ps.downY) > 7) {
        ps.moved = true;
      }
      if (ps.moved && !ps.turning) panBy(dx, dy, e.currentTarget.clientHeight);
      else if (ps.moved) {
        renderer.camera.yaw -= dx * 0.007;
        renderer.camera.pitch = Math.max(0.42, Math.min(0.95, renderer.camera.pitch + dy * 0.004));
      }
      return;
    }
    const cell = renderer.pickCell(e.clientX, e.clientY);
    setHovered((cur) => {
      if (!cell && !cur) return cur;
      if (cell && cur && cell.x === cur.x && cell.z === cur.z) return cur;
      return cell;
    });
  };

  const onCanvasPointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const ps = pointerStateRef.current;
    const wasSingleTap = ps.active.size === 1 && !ps.moved && !ps.turning && e.type !== "pointercancel";
    ps.active.delete(e.pointerId);
    if (wasSingleTap && rendererRef.current) {
      const cell = rendererRef.current.pickCell(e.clientX, e.clientY);
      if (cell) handleCellAction(cell.x, cell.z, e.pointerType !== "mouse");
      else {
        setSelected(null);
        setPending(null);
      }
    }
  };

  // 지도 위에서 굴린 휠은 지도만 키우고 줄인다. React의 onWheel은 페이지 스크롤을 막지 못해 직접 단다.
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const cam = rendererRef.current?.camera;
      if (cam) cam.zoom = Math.max(9, Math.min(27, cam.zoom * (e.deltaY > 0 ? 1.08 : 0.92)));
    };
    canvas.addEventListener("wheel", onWheel, { passive: false });
    return () => canvas.removeEventListener("wheel", onWheel);
  }, [webglFailed]);

  // 자판: 화살표는 화면에 보이는 방향대로 칸을 옮기고, Enter로 짓고, Esc로 거둔다. 1~7은 건물 고르기.
  const onCanvasKeyDown = (e: React.KeyboardEvent<HTMLCanvasElement>) => {
    if (e.altKey || e.ctrlKey || e.metaKey) return;
    const at = pending ?? hovered ?? selected;
    const arrow = { ArrowRight: [1, 0], ArrowLeft: [-1, 0], ArrowDown: [0, 1], ArrowUp: [0, -1] }[e.key];
    if (arrow) {
      e.preventDefault();
      markPlayed();
      const quarter = Math.round(((rendererRef.current?.camera.yaw ?? 0) - 0.01) / (Math.PI / 2)) * (Math.PI / 2);
      const [right, down] = arrow as [number, number];
      const dx = Math.round(right * Math.cos(quarter) + down * Math.sin(quarter));
      const dz = Math.round(-right * Math.sin(quarter) + down * Math.cos(quarter));
      const hint = stageRun.spec.hintCell;
      const start = at ?? (mode === "campaign" && hint ? { x: hint.x - dx, z: hint.z - dz } : { x: GRID_SIZE >> 1, z: GRID_SIZE >> 1 });
      const keep = (v: number) => Math.max(0, Math.min(GRID_SIZE - 1, v));
      const next = { x: keep(start.x + dx), z: keep(start.z + dz) };
      setPending(null);
      setSelected(null);
      setHovered(next);
      const cell = getCell(activeCity, next.x, next.z);
      const effect = previewBuild(activeCity, tool, next.x, next.z);
      const deltas: [string, number][] = effect
        ? [[t.capacity, effect.homes], [t.jobs, effect.jobs], [t.happiness, effect.happiness], [t.power, effect.power]]
        : [];
      setSpokenCell(
        [
          `${next.x + 1}, ${next.z + 1}`,
          !cell || cell.kind === "grass"
            ? t.emptyLot
            : isTerrain(cell.kind)
              ? t.terrainCells[cell.kind]
              : `${t.tools[cell.kind]}${cell.kind === "road" ? "" : ` ${t.level(cell.level)}`}`,
          ...deltas.filter(([, v]) => v !== 0).map(([label, v]) => `${label} ${v > 0 ? "+" : ""}${v}`),
        ].join(". "),
      );
      const spot = gridToWorld(next.x, next.z);
      glideRef.current = { x: spot.x * 0.6, z: spot.z * 0.6 };
    } else if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      if (at && !e.repeat) handleCellAction(at.x, at.z);
    } else if (e.key === "Escape") {
      setPending(null);
      setHovered(null);
      setSelected(null);
    } else if (/^[1-7]$/.test(e.key)) {
      markPlayed();
      getSfx().select();
      setTool(BUILD_TOOLS[Number(e.key) - 1]!);
    }
  };

  // Stage & mode transitions.
  const launchStage = useCallback(
    (stageNum: number, seed?: number, resume = false) => {
      markPlayed();
      // 짓던 도시는 버리지 않고 그 단계 자리에 맡겨 두었다가, 돌아오면 이어 한다.
      const leaving = runRef.current;
      if (leaving.phase === "playing" && leaving.actions > 0 && leaving.spec.stage !== stageNum) {
        shelveStageRun(leaving);
      }
      const shelved = resume ? loadStageRun(undefined, shelvedRunKey(stageNum)) : null;
      if (shelved) clearStageRun(undefined, shelvedRunKey(stageNum));
      else if (leaving.spec.stage === stageNum) dropShelvedRun(leaving);
      const fresh = shelved ?? startStageRun(stageNum, normalizeSeed(seed));
      completedObjectivesRef.current = fresh.spec.objectives.filter((o) => isObjectiveMet(fresh.city, o)).length;
      prevPhaseRef.current = "playing";
      prevFussRef.current = fresh.fuss.state;
      fussShownRef.current = 0;
      glideRef.current = null;
      postcardCanvasRef.current = null;
      setPostcard(null);
      setVisitorNote(null);
      setComboPop(null);
      setMode("campaign");
      setStageRun(fresh);
      setLastBuiltHome(null);
      setSelected(null);
      setPending(null);
      setHovered(null);
      if (shelved) {
        storeStageRun(shelved);
        setNotice(t.resumedRun);
      } else {
        clearStageRun();
        setNotice(null);
      }
      // 링크로 들어온 뒤 다른 판을 열면 주소의 옛 단계 번호를 지운다.
      if (window.location.search) window.history.replaceState(null, "", window.location.pathname);
      setShowEndModal(false);
      setNewBestRun(false);
      setSave((cur) => ({ ...cur, mode: "campaign", lastStage: fresh.spec.stage, lastSeed: fresh.spec.seed }));
      getSfx().select();
    },
    [getSfx, markPlayed, t.resumedRun],
  );

  const switchToSandbox = useCallback(() => {
    markPlayed();
    setMode("sandbox");
    setShowEndModal(false);
    setSelected(null);
    setPending(null);
    setSave((cur) => ({ ...cur, mode: "sandbox" }));
    getSfx().select();
    if (hasLegacyCity) setNotice(t.legacyLoaded);
  }, [getSfx, hasLegacyCity, markPlayed, t.legacyLoaded]);

  // 자유 도시에서 돌아올 때는 하던 단계 그대로 이어 한다.
  const backToStages = () => {
    markPlayed();
    setMode("campaign");
    setSelected(null);
    setPending(null);
    setSave((cur) => ({ ...cur, mode: "campaign" }));
    getSfx().select();
  };

  const changeSpeed = (speed: SimulationSpeed) => {
    markPlayed();
    getSfx().select();
    if (mode === "campaign") {
      setStageRun((cur) => ({ ...cur, city: { ...cur.city, speed } }));
    } else {
      setSandboxCity((cur) => ({ ...cur, speed }));
    }
  };

  const toggleDayNight = () => {
    markPlayed();
    getSfx().select();
    const targetMinute = isNight ? 9 * 60 + 30 : 21 * 60;
    if (mode === "campaign") {
      setStageRun((cur) => ({ ...cur, city: jumpToTime(cur.city, targetMinute) }));
    } else {
      setSandboxCity((cur) => jumpToTime(cur, targetMinute));
    }
  };

  const rotateCameraQuarter = () => {
    markPlayed();
    getSfx().select();
    if (rendererRef.current) {
      rendererRef.current.camera.yaw += Math.PI * 0.5;
    }
  };

  const toggleMute = () => {
    markPlayed();
    const nextMuted = !save.muted;
    setSave((cur) => ({ ...cur, muted: nextMuted }));
    getSfx().setMuted(nextMuted);
    if (!nextMuted) getSfx().select();
  };

  const resetSandbox = () => {
    if (!window.confirm(t.resetSandboxConfirm)) return;
    const fresh = createStarterCity(freshVariant());
    setSandboxCity(fresh);
    setSelected(null);
    setNotice(t.resetSandbox);
  };

  const handleCopyChallenge = () => {
    const query = buildChallengeQuery(stageRun.spec.stage, stageRun.spec.seed);
    const url = `${window.location.origin}${window.location.pathname}${query}`;
    const line =
      stageRun.phase === "cleared"
        ? t.shareLine(stageRun.spec.stage, stageRun.rank, stageRun.stars, stageRun.score)
        : `${t.title} · ${t.stageLabel(stageRun.spec.stage, CITY_STAGE_COUNT)} (${t.seedTag(stageRun.spec.seed)})`;
    // 복사가 막힌 브라우저에서는 주소를 그대로 보여 준다.
    void copyChallengeText(`${line}\n${url}`).then((ok) => {
      if (ok) setNotice(t.challengeCopiedMsg);
      else window.prompt(t.copyByHand, url);
    });
  };

  const handleShareCard = async () => {
    if (containerRef.current) celebrate(containerRef.current, { preset: "coins" });
    const isCampaign = mode === "campaign";
    const query = buildChallengeQuery(stageRun.spec.stage, stageRun.spec.seed);
    const shareUrl = `${window.location.origin}${window.location.pathname}${query}`;
    const card = createShareCardCanvas({
      title: t.title,
      subtitle: isCampaign
        ? `${t.stageLabel(stageRun.spec.stage, CITY_STAGE_COUNT)} · ${t.chapters[stageRun.spec.chapter]}`
        : `${t.modeSandbox} · ${t.dayClock(clock.day, clock.text)}`,
      score: isCampaign && stageRun.phase === "cleared" ? stageRun.score : summary.population,
      bestScore: isCampaign ? save.bestScore[stageRun.spec.stage - 1] ?? undefined : undefined,
      slug: SLUG,
      seedCode: isCampaign ? `S${stageRun.spec.stage}-${stageRun.spec.seed}` : undefined,
      locale,
      qrUrl: isCampaign ? shareUrl : undefined,
      customStats: [
        { label: t.rankLabel, value: isCampaign ? stageRun.rank : "FREE" },
        { label: t.population, value: formatNumber(summary.population) },
        { label: t.happiness, value: `${summary.happiness}%` },
        { label: t.funds, value: `$${formatNumber(activeCity.funds)}` },
      ],
    });
    // 단계를 깼으면 밤이 된 내 도시 사진을 카드 위에 붙인다.
    const photo = isCampaign && stageRun.phase === "cleared" ? postcardCanvasRef.current : null;
    let canvas = card;
    const joined = photo ? document.createElement("canvas") : null;
    const ctx = joined?.getContext("2d");
    if (photo && joined && ctx) {
      const photoHeight = Math.round((card.width * photo.height) / photo.width);
      joined.width = card.width;
      joined.height = photoHeight + card.height;
      ctx.drawImage(photo, 0, 0, card.width, photoHeight);
      ctx.drawImage(card, 0, photoHeight);
      canvas = joined;
    }
    const ok = await copyShareCardToClipboard(canvas);
    if (ok) {
      setCardState("copied");
      window.setTimeout(() => setCardState(null), 2200);
    } else {
      downloadShareCard(canvas, `isometric-city-s${stageRun.spec.stage}-${stageRun.spec.seed}.png`);
      setCardState("downloaded");
      window.setTimeout(() => setCardState(null), 2200);
    }
  };

  const unlocked = unlockedStageNumber(save);
  const totalStars = totalCampaignStars(save);
  const selectedCell = selected ? getCell(activeCity, selected.x, selected.z) : undefined;
  const WeatherIcon = activeCity.weather === "rain" ? CloudRain : activeCity.weather === "fog" ? CloudFog : Sun;
  const weatherLabel =
    activeCity.weather === "rain" ? t.rainWeather : activeCity.weather === "fog" ? t.fogWeather : t.clearWeather;
  const daysLeft = Math.max(
    0,
    (stageDayLimitMinutes(stageRun.spec) - stageRun.elapsedMinutes) / 1_440,
  );

  const paused = activeCity.speed === 0;
  const normalSpeed: SimulationSpeed = mode === "campaign" ? 2 : 1;
  const fromMenu = (run: () => void) => () => {
    setMenuOpen(false);
    run();
  };
  // 메뉴는 Esc로 닫히고, 짓던 도시가 있으면 새 지도는 한 번 더 눌러야 열린다.
  useEffect(() => {
    if (!menuOpen) {
      setAskNewMap(false);
      return;
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setMenuOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [menuOpen]);

  // 결과 창이 뜨면 자판도 그 안에 머물고, Esc로 닫으면 지도로 돌아간다.
  const endRef = useRef<HTMLDivElement>(null);
  const endOpen = mode === "campaign" && showEndModal && stageRun.phase !== "playing";
  useEffect(() => {
    if (!endOpen) return;
    const canvas = canvasRef.current;
    endRef.current?.focus({ preventScroll: true });
    return () => canvas?.focus({ preventScroll: true });
  }, [endOpen]);
  const onEndKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.key === "Escape") {
      e.stopPropagation();
      setShowEndModal(false);
    } else if (e.key === "Tab") {
      const buttons = [...e.currentTarget.querySelectorAll<HTMLButtonElement>("button:not(:disabled)")];
      const edge = e.shiftKey ? buttons[0] : buttons[buttons.length - 1];
      if (buttons.length > 0 && (document.activeElement === edge || (e.shiftKey && document.activeElement === e.currentTarget))) {
        e.preventDefault();
        (e.shiftKey ? buttons[buttons.length - 1] : buttons[0])?.focus();
      }
    }
  };

  return (
    <section
      ref={containerRef}
      data-result={mode === "campaign" && stageRun.phase !== "playing" ? stageRun.phase : undefined}
      className="isocity-root flex flex-col overflow-hidden border-y border-city-line bg-city-paper text-city-ink sm:rounded-3xl sm:border-x"
      onPointerDownCapture={markPlayed}
    >
      {/* 단계·남은 날 한 줄. 오른쪽 끝은 전체 화면 버튼 자리. */}
      <div className="isocity-top flex items-center gap-1 border-b border-city-line py-1 pl-1 pr-16 sm:pl-3">
        {mode === "campaign" ? (
          <>
            <button
              type="button"
              aria-label={t.prevStage}
              disabled={stageRun.spec.stage <= 1}
              onClick={() => launchStage(stageRun.spec.stage - 1, undefined, true)}
              className={ICON_BTN}
            >
              <ChevronLeft className="size-4" aria-hidden="true" />
            </button>
            <div className="min-w-0">
              <p className="text-balance break-keep text-sm font-black leading-tight text-city-ink">
                {t.stageLabel(stageRun.spec.stage, CITY_STAGE_COUNT)}
                <span className="isocity-extra hidden sm:inline"> · {t.chapters[stageRun.spec.chapter]}</span>
              </p>
              <p className="text-balance break-keep text-xs font-semibold leading-tight text-city-muted tabular-nums">
                ★ {totalStars}/{CITY_STAGE_COUNT * 3}
                {stageRun.spec.terrain !== "open" && (
                  <span data-city-terrain={stageRun.spec.terrain}> · {t.terrainTags[stageRun.spec.terrain]}</span>
                )}
                <span className="isocity-extra hidden sm:inline"> · {t.seedTag(stageRun.spec.seed)}</span>
              </p>
            </div>
            <button
              type="button"
              aria-label={t.nextStage}
              disabled={stageRun.spec.stage >= Math.min(CITY_STAGE_COUNT, Math.max(unlocked, stageRun.spec.stage))}
              onClick={() => launchStage(stageRun.spec.stage + 1, undefined, true)}
              className={ICON_BTN}
            >
              <ChevronRight className="size-4" aria-hidden="true" />
            </button>
            <span
              className={
                daysLeft < 1
                  ? "ml-auto whitespace-nowrap text-sm font-black tabular-nums text-city-coral"
                  : "ml-auto whitespace-nowrap text-sm font-black tabular-nums text-city-forest"
              }
            >
              {t.daysLeft(daysLeft)}
            </span>
          </>
        ) : (
          <>
            <p className="min-h-11 min-w-0 flex-1 content-center truncate pl-2 text-sm font-black text-city-ink">{t.modeSandbox}</p>
            <button
              type="button"
              onClick={backToStages}
              className="flex min-h-11 shrink-0 items-center gap-1.5 rounded-xl bg-city-forest px-3 text-xs font-black text-city-night-ink transition-transform duration-75 active:scale-95"
            >
              <Trophy className="size-4" aria-hidden="true" />
              {t.modeCampaign}
            </button>
          </>
        )}
      </div>

      {/* 목표: 무엇을 얼마나 더 지어야 하는지. */}
      <div className="isocity-goals flex flex-wrap items-center gap-1.5 border-b border-city-line px-2 py-1.5 text-xs sm:px-4">
        {mode === "campaign" ? (
          <>
          {stageRun.spec.objectives.map((obj) => {
            const val = stageObjectiveValue(stageRun.city, obj.metric);
            const met = val >= obj.target;
            return (
              <span
                key={obj.metric}
                className={
                  met
                    ? "inline-flex items-center gap-1 rounded-full bg-city-forest px-2.5 py-1 font-bold text-city-night-ink tabular-nums"
                    : "inline-flex items-center gap-1 rounded-full bg-city-panel px-2.5 py-1 font-bold text-city-ink tabular-nums"
                }
              >
                {met && <Check className="size-3.5" aria-hidden="true" />}
                {t.metrics[obj.metric]} {formatNumber(Math.min(val, obj.target))}/{formatNumber(obj.target)}
              </span>
            );
          })}
          {fuss && fuss.state !== "waiting" && (
            <span
              data-city-wish={fuss.state}
              className="inline-flex items-center gap-1 rounded-full bg-city-amber px-2.5 py-1 font-bold text-city-night tabular-nums"
            >
              {fuss.state === "done" ? <Check className="size-3.5" aria-hidden="true" /> : <Sparkles className="size-3.5" aria-hidden="true" />}
              {fussCopy.wish[fuss.kind]}{" "}
              {fuss.state === "done" ? `+$${formatNumber(FUSS_FUNDS)}` : `${fussProgress(fuss, stageRun.city)}/${FUSS_WISH[fuss.kind].count}`}
            </span>
          )}
          <span
            data-three-star-hud
            className={
              threeStar.allMet
                ? "inline-flex flex-wrap items-center gap-1 rounded-full bg-city-amber/25 px-2.5 py-1 font-bold text-city-ink tabular-nums"
                : "inline-flex flex-wrap items-center gap-1 rounded-full bg-city-panel px-2.5 py-1 font-bold text-city-muted tabular-nums"
            }
          >
            <span aria-hidden="true" className="text-city-amber">★</span>
            <span className="text-city-ink">{threeStarHeadline}</span>
            {/* 화면에는 모자란 것만, 화면 읽기 프로그램에는 세 조건의 숫자를 모두 알린다. */}
            <span className="sr-only">
              {`(${t.happiness} ${threeStar.happiness}/${THREE_STAR_THRESHOLDS.happiness} · ${t.timeLeftLabel} ${threeStar.timeLeftPercent}%/${THREE_STAR_THRESHOLDS.timeLeftPercent}% · ${t.power} ${threeStar.powerPercent}%/${THREE_STAR_THRESHOLDS.powerPercent}%)`}
            </span>
          </span>
          </>
        ) : (
          <p className="py-1 font-bold text-city-ink" data-city-goal>
            {allLegacyGoalsDone
              ? legacyGoalText.allDone
              : `${legacyGoalText.goal} ${legacyGoalIndex + 1}/${CITY_GOAL_COUNT} · ${legacyGoalText.metric(legacyGoal.metric)} ${formatNumber(Math.min(legacyGoalVal, legacyGoal.target))}/${formatNumber(legacyGoal.target)}`}
          </p>
        )}
      </div>

      {/* Main 3D WebGL2 Viewport + Desktop Side Inspector */}
      <div className="isocity-map grid min-h-0 flex-1 lg:grid-cols-4">
        <div className="relative min-h-0 lg:col-span-3">
          {webglFailed ? (
            <div className="flex h-full items-center justify-center bg-city-night p-6 text-center text-sm font-bold text-city-night-ink">
              {t.unavailable}
            </div>
          ) : (
            <canvas
              ref={canvasRef}
              tabIndex={0}
              role="application"
              aria-label={`${t.title}. ${fussCopy.keyHint}`}
              className="absolute inset-0 block h-full w-full touch-none bg-city-night outline-none focus-visible:outline-solid focus-visible:outline-4 focus-visible:-outline-offset-4 focus-visible:outline-city-amber"
              onFocus={(e) => {
                if (e.currentTarget.matches(":focus-visible")) setNotice(fussCopy.keyHint);
              }}
              onKeyDown={onCanvasKeyDown}
              onPointerDown={onCanvasPointerDown}
              onPointerMove={onCanvasPointerMove}
              onPointerUp={onCanvasPointerUp}
              onPointerCancel={onCanvasPointerUp}
              onPointerLeave={() => setHovered(null)}
              onContextMenu={(e) => e.preventDefault()}
            />
          )}

          {/* 자판으로 옮긴 칸에 무엇이 있고 지으면 무엇이 바뀌는지 소리 내어 읽어 준다. */}
          <p className="sr-only" aria-live="polite">
            {spokenCell}
          </p>

          {/* 시민 말풍선과 좋은 이웃 표시. 자리는 그림을 그릴 때마다 다시 잡는다. */}
          {chatter && !pending && (
            <p
              key={`say-${chatter.key}`}
              ref={chatterRef}
              data-x={chatter.x}
              data-z={chatter.z}
              data-h={chatter.h}
              className="isocity-say pointer-events-none invisible absolute left-0 top-0 z-10 w-max break-keep rounded-2xl bg-city-paper px-3 py-1.5 text-xs font-bold leading-snug text-city-ink"
            >
              {chatter.text}
            </p>
          )}
          {comboPop && (
            <p
              key={`combo-${comboPop.key}`}
              ref={comboRef}
              data-x={comboPop.x}
              data-z={comboPop.z}
              className="isocity-combo pointer-events-none invisible absolute left-0 top-0 z-20 w-max rounded-full bg-city-amber px-3 py-1 text-sm font-black text-city-night tabular-nums"
            >
              {comboPop.text}
            </p>
          )}

          {visitorNote && !showEndModal && (
            <div
              role="status"
              data-city-visitor
              className="absolute left-2 right-16 top-2 z-20 flex min-h-11 items-center gap-2 break-keep rounded-2xl bg-city-amber px-3 py-2 text-sm font-black leading-snug text-city-night"
            >
              <Sparkles className="size-4 shrink-0" aria-hidden="true" />
              <span>{visitorNote}</span>
            </div>
          )}

          {/* First-1-Minute Mobile Guide Strip (auto-advances 1 -> 2 -> 3) */}
          {onboardingStep > 0 && !visitorNote && (
            <div className="absolute left-2 right-16 top-2 z-20 flex items-center justify-between gap-2 rounded-2xl bg-city-night/90 py-1 pl-3 text-xs font-bold text-city-night-ink">
              <div className="flex items-center gap-2">
                <Sparkles className="size-4 shrink-0 text-city-amber" aria-hidden="true" />
                <span>
                  {onboardingStep === 1
                    ? t.guideStep1
                    : onboardingStep === 2
                      ? t.guideStep2
                      : t.guideStep3}
                </span>
              </div>
              <button
                type="button"
                aria-label={t.guideDismiss}
                onClick={() => {
                  setGuideHidden(true);
                  setSave((cur) => ({ ...cur, onboardingDone: true }));
                }}
                className="grid min-h-11 min-w-11 shrink-0 place-items-center rounded-xl text-city-night-ink transition-transform duration-75 active:scale-95"
              >
                <X className="size-4" aria-hidden="true" />
              </button>
            </div>
          )}

          {/* 자주 쓰는 조작은 지도 위에, 나머지는 「더 보기」 안에. */}
          <div className="absolute right-2 top-2 z-20 flex flex-col gap-1.5">
            <button
              type="button"
              aria-label={paused ? t.play : t.pause}
              title={paused ? t.play : t.pause}
              onClick={() => changeSpeed(paused ? normalSpeed : 0)}
              className={paused ? MAP_BTN_ACTIVE : MAP_BTN}
            >
              {paused ? <CirclePlay className="size-5" aria-hidden="true" /> : <CirclePause className="size-5" aria-hidden="true" />}
            </button>
            <button
              type="button"
              aria-label={t.fast}
              aria-pressed={activeCity.speed === 4}
              title={t.fast}
              onClick={() => changeSpeed(activeCity.speed === 4 ? normalSpeed : 4)}
              className={activeCity.speed === 4 ? MAP_BTN_ACTIVE : MAP_BTN}
            >
              <FastForward className="size-5" aria-hidden="true" />
            </button>
            <button type="button" aria-label={t.rotateCam} title={t.rotateCam} onClick={rotateCameraQuarter} className={MAP_BTN}>
              <Compass className="size-5" aria-hidden="true" />
            </button>
            <button
              type="button"
              aria-label={t.more}
              aria-expanded={menuOpen}
              title={t.more}
              onClick={() => setMenuOpen((v) => !v)}
              className={menuOpen ? MAP_BTN_ACTIVE : MAP_BTN}
            >
              <Ellipsis className="size-5" aria-hidden="true" />
            </button>
          </div>

          {menuOpen && (
            <div className="absolute right-16 top-2 z-30 flex max-h-full w-56 flex-col overflow-y-auto rounded-2xl border border-city-line bg-city-paper p-1">
              <p className="flex items-center gap-2 px-3 py-2 text-xs font-bold text-city-muted">
                <WeatherIcon className="size-4" aria-hidden="true" />
                {weatherLabel} · {t.dayClock(clock.day, clock.text)}
              </p>
              {mode === "campaign" ? (
                <>
                  <button
                    type="button"
                    className={askNewMap ? MENU_BTN_WARN : MENU_BTN}
                    onClick={
                      askNewMap || stageRun.actions === 0 || stageRun.phase !== "playing"
                        ? fromMenu(() => launchStage(stageRun.spec.stage))
                        : () => setAskNewMap(true)
                    }
                  >
                    <Shuffle className="size-4" aria-hidden="true" />
                    <span aria-live="polite">{askNewMap ? t.newRandomMapSure : t.newRandomMap}</span>
                  </button>
                  <button type="button" className={MENU_BTN} onClick={fromMenu(switchToSandbox)}>
                    <Trees className="size-4" aria-hidden="true" />
                    {t.modeSandbox}
                  </button>
                </>
              ) : (
                <>
                  <button
                    type="button"
                    className={MENU_BTN}
                    onClick={fromMenu(backToStages)}
                  >
                    <Trophy className="size-4" aria-hidden="true" />
                    {t.modeCampaign}
                  </button>
                  <button type="button" className={MENU_BTN} onClick={fromMenu(resetSandbox)}>
                    <RotateCcw className="size-4" aria-hidden="true" />
                    {t.resetSandbox}
                  </button>
                </>
              )}
              <button type="button" className={MENU_BTN} aria-pressed={save.muted} onClick={fromMenu(toggleMute)}>
                {save.muted ? <Volume2 className="size-4" aria-hidden="true" /> : <VolumeX className="size-4" aria-hidden="true" />}
                {save.muted ? t.unmute : t.mute}
              </button>
              <button type="button" className={MENU_BTN} onClick={fromMenu(toggleDayNight)}>
                {isNight ? <Sun className="size-4" aria-hidden="true" /> : <Moon className="size-4" aria-hidden="true" />}
                {isNight ? t.toDay : t.toNight}
              </button>
              <button type="button" className={MENU_BTN} onClick={fromMenu(() => void handleShareCard())}>
                <Share2 className="size-4" aria-hidden="true" />
                {t.viewSummary}
              </button>
            </div>
          )}

          {/* Live Status Toast */}
          {notice && (
            <div
              role="status"
              aria-live="polite"
              className="isocity-toast pointer-events-none absolute inset-x-0 bottom-16 z-20 mx-auto w-fit max-w-xs rounded-full bg-city-night px-4 py-2 text-center text-xs font-bold text-city-night-ink"
            >
              {notice}
            </div>
          )}

      {/* 결과 창을 닫고 둘러볼 때도 다음 단계로 갈 길을 남긴다. */}
      {mode === "campaign" && stageRun.phase !== "playing" && !showEndModal && !pending && (
        <div className="isocity-bar absolute inset-x-2 bottom-2 z-20 flex justify-center">
          <button
            type="button"
            onClick={() => setShowEndModal(true)}
            className="flex min-h-11 items-center gap-2 rounded-xl bg-city-forest px-5 text-sm font-black text-city-night-ink transition-transform duration-75 active:scale-95"
          >
            <Trophy className="size-4" aria-hidden="true" />
            {stageRun.phase === "cleared" ? t.nextStageBtn : t.retrySameMap}
          </button>
        </div>
      )}

      {/* 지을 자리 미리 보기: 이 칸에 지으면 사람·일자리·행복도·전기가 얼마나 바뀌는지. */}
      {preview && previewCell && (
        <div
          data-city-preview
          className={
            pending
              ? "isocity-bar absolute inset-x-2 bottom-2 z-20 mx-auto flex max-w-md items-center justify-between gap-2 rounded-2xl bg-city-paper py-1 pl-3 pr-1"
              : "isocity-bar pointer-events-none absolute bottom-2 left-2 z-20 flex min-h-11 items-center gap-2 rounded-2xl bg-city-paper px-3"
          }
        >
          <div className="flex min-w-0 flex-wrap items-center gap-x-2.5 gap-y-0.5 text-xs font-black tabular-nums">
            <span className="text-city-ink">{t.tools[tool]}</span>
            <PreviewDelta icon={Users} label={t.capacity} value={preview.homes} />
            <PreviewDelta icon={BriefcaseBusiness} label={t.jobs} value={preview.jobs} />
            <PreviewDelta icon={Smile} label={t.happiness} value={preview.happiness} />
            <PreviewDelta icon={Zap} label={t.power} value={preview.power} />
          </div>
          {pending && (
            <button
              type="button"
              disabled={tool !== "bulldoze" && activeCity.funds < BUILD_COST[tool]}
              onClick={() => handleCellAction(pending.x, pending.z)}
              className="flex min-h-11 shrink-0 items-center gap-2 rounded-xl bg-city-forest px-4 text-xs font-black text-city-night-ink transition-transform duration-75 active:scale-95 disabled:opacity-45"
            >
              <span>{tool === "bulldoze" ? t.tools.bulldoze : t.buildHere}</span>
              {tool !== "bulldoze" && <span>${formatNumber(BUILD_COST[tool])}</span>}
            </button>
          )}
        </div>
      )}

      {/* Mobile Contextual Building Upgrade Bar */}
      {!pending && (mode === "sandbox" || stageRun.phase === "playing") && selectedCell && isBuilding(selectedCell.kind) && (
        <div className="isocity-bar absolute inset-x-2 bottom-2 z-20 flex items-center justify-between gap-2 rounded-2xl bg-city-paper py-1 pl-3 pr-1 lg:hidden">
          <p className="min-w-0 truncate text-xs font-black text-city-ink">
            {t.tools[selectedCell.kind]} · {t.level(selectedCell.level)}
          </p>
          <button
            type="button"
            disabled={selectedCell.level >= 3 || activeCity.funds < upgradeCost(selectedCell)}
            onClick={handleUpgradeSelected}
            className="flex min-h-11 shrink-0 items-center gap-2 rounded-xl bg-city-forest px-4 text-xs font-black text-city-night-ink transition-transform duration-75 active:scale-95 disabled:opacity-45"
          >
            <span>{selectedCell.level >= 3 ? t.maxLevel : t.upgrade}</span>
            {selectedCell.level < 3 && <span>${formatNumber(upgradeCost(selectedCell))}</span>}
          </button>
        </div>
      )}

          {/* End Screen Modal (Score, Rank Grade, Stars, Same-Board Challenge Link, Result Card) */}
          {endOpen && (
            <div
              role="dialog"
              aria-modal="true"
              aria-label={stageRun.phase === "cleared" ? t.clearTitle(stageRun.spec.stage) : t.failTitle}
              ref={endRef}
              tabIndex={-1}
              data-hold-result-tool
              onKeyDown={onEndKeyDown}
              className="isocity-end outline-none absolute inset-0 z-40 flex items-center justify-center bg-city-night/80 p-2"
            >
              <div
                className={
                  stageRun.phase === "cleared" && postcard
                    ? "isocity-end-card max-h-full w-full max-w-md overflow-y-auto rounded-2xl border border-city-line bg-city-paper p-3 text-city-ink md:grid md:max-w-3xl md:grid-cols-2 md:items-center md:gap-4 md:p-4"
                    : "max-h-full w-full max-w-md overflow-y-auto rounded-2xl border border-city-line bg-city-paper p-3 text-city-ink sm:p-5"
                }
              >
                {stageRun.phase === "cleared" && postcard && (
                  <img src={postcard} alt={fussCopy.postcard} className="isocity-postcard mb-3 w-full rounded-xl object-cover md:mb-0 md:h-full" />
                )}
                <div>
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="isocity-end-kicker text-xs font-bold text-city-muted">
                      {t.stageLabel(stageRun.spec.stage, CITY_STAGE_COUNT)} · {t.seedTag(stageRun.spec.seed)}
                    </p>
                    <h3 className="mt-1 text-xl font-black text-city-ink">
                      {stageRun.phase === "cleared" ? t.clearTitle(stageRun.spec.stage) : t.failTitle}
                    </h3>
                  </div>
                  <div
                    className={`isocity-end-rank flex h-12 w-12 shrink-0 items-center justify-center rounded-xl text-xl font-black text-city-night-ink ${stageRun.phase === "cleared" ? "bg-city-forest" : "bg-city-coral"}`}
                  >
                    {stageRun.rank}
                  </div>
                </div>

                {stageRun.phase === "cleared" ? (
                  <div className="mt-3 flex items-center justify-between border-y border-city-line py-3">
                    <div>
                      <p className="text-lg tracking-widest text-city-amber" aria-label={t.starsLabel(stageRun.stars)}>
                        {"★".repeat(stageRun.stars)}
                        {"☆".repeat(3 - stageRun.stars)}
                      </p>
                      {newBestRun && <p className="text-xs font-black text-city-forest">{t.newBest}</p>}
                    </div>
                    <div className="text-right tabular-nums">
                      <p className="text-xs font-bold text-city-muted">{t.scoreLabel}</p>
                      <p className="text-2xl font-black text-city-ink">{formatNumber(stageRun.score)}</p>
                    </div>
                  </div>
                ) : (
                  <p className="mt-3 border-y border-city-line py-3 text-xs leading-5 text-city-muted">
                    {t.failReasonTime}
                    <span className="mt-1 block font-black text-city-coral tabular-nums">
                      {fussCopy.missing}:{" "}
                      {stageRun.spec.objectives
                        .filter((o) => !isObjectiveMet(stageRun.city, o))
                        .map((o) => `${t.metrics[o.metric]} ${formatNumber(stageObjectiveValue(stageRun.city, o.metric))}/${formatNumber(o.target)}`)
                        .join(" · ")}
                    </span>
                  </p>
                )}

                <div data-three-star-result className="border-b border-city-line py-2.5 text-xs tabular-nums">
                  <p className={threeStar.allMet && stageRun.phase === "cleared" ? "font-black text-city-forest" : "font-black text-city-ink"}>
                    ★3 · {threeStarHeadline}
                  </p>
                  <p className="mt-1 flex flex-wrap gap-x-3 gap-y-0.5 font-bold">
                    <span className={threeStar.happinessMet ? "text-city-forest" : "text-city-coral"}>
                      {t.happiness} {threeStar.happiness}/{THREE_STAR_THRESHOLDS.happiness}
                    </span>
                    <span className={threeStar.timeLeftMet ? "text-city-forest" : "text-city-coral"}>
                      {t.timeLeftLabel} {threeStar.timeLeftPercent}%/{THREE_STAR_THRESHOLDS.timeLeftPercent}%
                    </span>
                    <span className={threeStar.powerMet ? "text-city-forest" : "text-city-coral"}>
                      {t.power} {threeStar.powerPercent}%/{THREE_STAR_THRESHOLDS.powerPercent}%
                    </span>
                  </p>
                </div>

                <div className="isocity-end-go mt-3 bg-city-paper">
                  {stageRun.phase === "cleared" ? (
                    <button
                      type="button"
                      onClick={() =>
                        launchStage(stageRun.spec.stage >= CITY_STAGE_COUNT ? 1 : stageRun.spec.stage + 1, undefined, true)
                      }
                      className="flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-city-forest px-4 text-sm font-black text-city-night-ink transition-transform duration-75 active:scale-95"
                    >
                      <Trophy className="size-4" aria-hidden="true" />
                      {stageRun.spec.stage >= CITY_STAGE_COUNT ? t.allClearBtn : t.nextStageBtn}
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => launchStage(stageRun.spec.stage, stageRun.spec.seed)}
                      className="flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-city-coral px-4 text-sm font-black text-city-night-ink transition-transform duration-75 active:scale-95"
                    >
                      <RotateCcw className="size-4" aria-hidden="true" />
                      {t.retrySameMap}
                    </button>
                  )}
                </div>

                <div className="isocity-end-stats mt-3 grid grid-cols-3 gap-2 text-center text-xs tabular-nums">
                  <div className="rounded-xl bg-city-panel p-2">
                    <p className="text-city-muted">{t.population}</p>
                    <p className="font-black text-city-ink">{formatNumber(summary.population)}</p>
                  </div>
                  <div className="rounded-xl bg-city-panel p-2">
                    <p className="text-city-muted">{t.happiness}</p>
                    <p className="font-black text-city-ink">{summary.happiness}%</p>
                  </div>
                  <div className="rounded-xl bg-city-panel p-2">
                    <p className="text-city-muted">{t.funds}</p>
                    <p className="font-black text-city-ink">${formatNumber(activeCity.funds)}</p>
                  </div>
                </div>

                <div className="mt-4 flex flex-col gap-2">
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={handleCopyChallenge}
                      className="flex min-h-11 items-center justify-center gap-1.5 rounded-xl bg-city-sky px-3 text-xs font-black text-city-night-ink transition-transform duration-75 active:scale-95"
                    >
                      <Link2 className="size-4" aria-hidden="true" />
                      {challengeLinkLabel(locale, linkCopied)}
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleShareCard()}
                      className="flex min-h-11 items-center justify-center gap-1.5 rounded-xl bg-city-panel px-3 text-xs font-black text-city-ink transition-transform duration-75 active:scale-95"
                    >
                      <Share2 className="size-4" aria-hidden="true" />
                      {shareCardLabel(locale, cardState)}
                    </button>
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => launchStage(stageRun.spec.stage)}
                      className="flex min-h-11 items-center justify-center gap-1.5 rounded-xl border border-city-line bg-city-paper px-3 text-xs font-bold text-city-ink transition-transform duration-75 active:scale-95"
                    >
                      <Shuffle className="size-3.5" aria-hidden="true" />
                      {t.newRandomMap}
                    </button>
                    <button
                      type="button"
                      onClick={() => setShowEndModal(false)}
                      className="flex min-h-11 items-center justify-center gap-1.5 rounded-xl border border-city-line bg-city-paper px-3 text-xs font-bold text-city-muted transition-transform duration-75 active:scale-95"
                    >
                      {t.closeResult}
                    </button>
                  </div>
                </div>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Desktop Side Inspector (flat panel separated by border, no card-in-card) */}
        <aside className="hidden min-h-0 flex-col justify-between overflow-y-auto border-l border-city-line bg-city-paper p-4 lg:flex">
          <div>
            <p className="text-xs font-black uppercase tracking-wider text-city-muted">{t.selected}</p>
            {selectedCell && isBuilding(selectedCell.kind) ? (
              <div className="mt-3">
                <div className="flex items-center gap-3">
                  <span className="grid h-10 w-10 place-items-center rounded-xl bg-city-panel text-city-forest">
                    {(() => {
                      const Icon = TOOL_ICONS[selectedCell.kind];
                      return <Icon className="size-5" aria-hidden="true" />;
                    })()}
                  </span>
                  <div>
                    <p className="text-sm font-black text-city-ink">{t.tools[selectedCell.kind]}</p>
                    <p className="text-xs font-bold text-city-muted">{t.level(selectedCell.level)}</p>
                  </div>
                </div>
                <p className="mt-2 text-xs leading-5 text-city-muted">{t.toolTips[selectedCell.kind]}</p>
                <button
                  type="button"
                  disabled={selectedCell.level >= 3 || activeCity.funds < upgradeCost(selectedCell)}
                  onClick={handleUpgradeSelected}
                  className="mt-3 flex min-h-11 w-full items-center justify-between rounded-xl bg-city-forest px-3 text-xs font-black text-city-night-ink transition-transform duration-75 active:scale-95 disabled:opacity-45"
                >
                  <span>{selectedCell.level >= 3 ? t.maxLevel : t.upgrade}</span>
                  {selectedCell.level < 3 && <span>${formatNumber(upgradeCost(selectedCell))}</span>}
                </button>
              </div>
            ) : (
              <p className="mt-3 text-xs leading-5 text-city-muted">{t.noSelection}</p>
            )}

            <dl className="mt-5 space-y-2 border-t border-city-line pt-4 text-xs tabular-nums">
              <div className="flex items-center justify-between">
                <dt className="font-semibold text-city-muted">{t.connected}</dt>
                <dd className="font-black text-city-ink">{summary.connectedRoadCells}/{summary.roadCells}</dd>
              </div>
              <div className="flex items-center justify-between">
                <dt className="font-semibold text-city-muted">{t.congestion}</dt>
                <dd className="font-black text-city-ink">{Math.round(summary.congestion * 100)}%</dd>
              </div>
              <div className="flex items-center justify-between">
                <dt className="font-semibold text-city-muted">{t.balance}</dt>
                <dd className={summary.hourlyBalance < 0 ? "font-black text-city-coral" : "font-black text-city-forest"}>
                  ${formatSigned(summary.hourlyBalance)}/h
                </dd>
              </div>
              <div className="flex items-center justify-between">
                <dt className="font-semibold text-city-muted">{t.capacity}</dt>
                <dd className="font-black text-city-ink">
                  {formatNumber(summary.population)}/{formatNumber(summary.populationCapacity)}
                </dd>
              </div>
            </dl>

            {mode === "campaign" && (
              <div className="mt-4 border-t border-city-line pt-3 text-xs tabular-nums">
                <p className="font-black text-city-ink">★3 · {t.threeStarTitle}</p>
                <p className={threeStar.allMet ? "mt-1 font-bold text-city-forest" : "mt-1 font-bold text-city-muted"}>
                  {threeStarHeadline}
                </p>
                <dl className="mt-2 space-y-1">
                  <div className="flex items-center justify-between">
                    <dt className="font-semibold text-city-muted">{t.happiness}</dt>
                    <dd className={threeStar.happinessMet ? "font-black text-city-forest" : "font-black text-city-coral"}>
                      {threeStar.happiness}/{THREE_STAR_THRESHOLDS.happiness}
                    </dd>
                  </div>
                  <div className="flex items-center justify-between">
                    <dt className="font-semibold text-city-muted">{t.timeLeftLabel}</dt>
                    <dd className={threeStar.timeLeftMet ? "font-black text-city-forest" : "font-black text-city-coral"}>
                      {threeStar.timeLeftPercent}%/{THREE_STAR_THRESHOLDS.timeLeftPercent}%
                    </dd>
                  </div>
                  <div className="flex items-center justify-between">
                    <dt className="font-semibold text-city-muted">{t.power}</dt>
                    <dd className={threeStar.powerMet ? "font-black text-city-forest" : "font-black text-city-coral"}>
                      {threeStar.powerPercent}%/{THREE_STAR_THRESHOLDS.powerPercent}%
                    </dd>
                  </div>
                </dl>
              </div>
            )}
          </div>

          <div className="mt-4 space-y-2 border-t border-city-line pt-4">
            <button
              type="button"
              onClick={handleCopyChallenge}
              className="flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-city-sky px-3 text-xs font-black text-city-night-ink transition-transform duration-75 active:scale-95"
            >
              <Link2 className="size-4" aria-hidden="true" />
              {challengeLinkLabel(locale, linkCopied)}
            </button>
            <p className="text-center text-xs text-city-muted">{t.cameraHint}</p>
          </div>
        </aside>
      </div>

      {/* 도시 상태 한 줄. */}
      <div className="isocity-metrics grid grid-cols-5 border-t border-city-line text-center tabular-nums">
        <MetricCell icon={Banknote} label={t.funds} value={`$${formatNumber(activeCity.funds)}`} />
        <MetricCell icon={Users} label={t.population} value={formatNumber(summary.population)} />
        <MetricCell icon={BriefcaseBusiness} label={t.jobs} value={`${formatNumber(summary.filledJobs)}/${formatNumber(summary.jobs)}`} />
        <MetricCell icon={Zap} label={t.power} value={`${Math.round(summary.powerRatio * 100)}%`} warn={summary.powerRatio < 0.99} />
        <MetricCell icon={Smile} label={t.happiness} value={`${summary.happiness}%`} warn={summary.happiness < 60} />
      </div>

      {/* Bottom 7-Tool Build Dock (44px+ touch targets, flat bar). Tool tip sits above the buttons so site bottom floating bars never cover it. */}
      <div className="isocity-dock border-t border-city-line px-1.5 pb-2 pt-1.5 sm:px-4">
        <div className="isocity-tip mb-1.5 flex items-center justify-between gap-2 px-1 text-xs text-city-muted sm:pr-14">
          <span className="truncate font-medium text-city-ink">{t.toolTips[tool]}</span>
          <span className="hidden shrink-0 items-center gap-1 sm:inline-flex">
            <Layers className="size-3.5" aria-hidden="true" />
            {t.localNote}
          </span>
        </div>
        <div className="isocity-tools grid grid-cols-7 gap-1">
          {BUILD_TOOLS.map((item) => {
            const Icon = TOOL_ICONS[item];
            const active = tool === item;
            const highlightPark = onboardingStep === 2 && item === "park";
            const cost = item === "bulldoze" ? null : BUILD_COST[item];
            return (
              <button
                key={item}
                type="button"
                aria-pressed={active}
                data-guide-highlight={highlightPark ? "park" : undefined}
                title={t.toolTips[item]}
                onClick={() => {
                  markPlayed();
                  getSfx().select();
                  setTool(item);
                }}
                className={
                  highlightPark
                    ? active
                      ? "isocity-park-glow flex min-h-14 min-w-11 flex-col items-center justify-center rounded-xl bg-city-forest px-1 py-1.5 text-city-night-ink ring-2 ring-city-amber transition-transform duration-75 active:scale-95"
                      : "isocity-park-glow flex min-h-14 min-w-11 flex-col items-center justify-center rounded-xl bg-city-panel px-1 py-1.5 text-city-ink ring-2 ring-city-amber transition-transform duration-75 active:scale-95"
                    : active
                      ? "flex min-h-14 min-w-11 flex-col items-center justify-center rounded-xl bg-city-forest px-1 py-1.5 text-city-night-ink transition-transform duration-75 active:scale-95"
                      : "flex min-h-14 min-w-11 flex-col items-center justify-center rounded-xl bg-city-panel px-1 py-1.5 text-city-ink transition-transform duration-75 active:scale-95"
                }
              >
                <Icon className="size-4" aria-hidden="true" />
                <span className="isocity-tool-name mt-1 font-black leading-none">{t.tools[item]}</span>
                {cost !== null && (
                  <span className={active ? "mt-0.5 text-xs opacity-80 tabular-nums" : "mt-0.5 text-xs text-city-muted tabular-nums"}>
                    ${cost}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>
    </section>
  );
}

function PreviewDelta({ icon: Icon, label, value }: { icon: typeof Banknote; label: string; value: number }) {
  if (Math.round(value) === 0) return null;
  return (
    <span className={value < 0 ? "inline-flex items-center gap-0.5 text-city-coral" : "inline-flex items-center gap-0.5 text-city-forest"} title={label}>
      <Icon className="size-3.5" aria-hidden="true" />
      <span className="sr-only">{label}</span>
      {formatSigned(value)}
    </span>
  );
}

function MetricCell({
  icon: Icon,
  label,
  value,
  warn = false,
}: {
  icon: typeof Banknote;
  label: string;
  value: string;
  warn?: boolean;
}) {
  return (
    <div className="flex min-w-0 items-center justify-center gap-1 px-0.5 py-1.5 text-xs sm:text-sm" title={label}>
      <Icon className={warn ? "size-3.5 shrink-0 text-city-coral" : "size-3.5 shrink-0 text-city-muted"} aria-hidden="true" />
      <span className="isocity-metric-name sr-only sm:not-sr-only sm:text-city-muted">{label}</span>
      <span className={warn ? "truncate font-black text-city-coral" : "truncate font-black text-city-ink"}>{value}</span>
    </div>
  );
}
