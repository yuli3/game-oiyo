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
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { Locale } from "../../lib/i18n";
import { celebrate } from "../../lib/games/celebration";
import { createHaptics, readHapticsEnabled, type HapticKind, type Haptics } from "../../lib/games/haptics";
import {
  BUILD_COST,
  citySummary,
  createStarterCity,
  formatClock,
  getCell,
  isBuilding,
  jumpToTime,
  placeCell,
  placementReason,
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
import { IsometricCityRenderer } from "../../lib/games/isometric-city-renderer";
import {
  emptyCampaignSave,
  loadCampaignSave,
  recordStageClear,
  storeCampaignSave,
  storeLegacySandboxCity,
  totalCampaignStars,
  unlockedStageNumber,
  type CityCampaignSave,
} from "../../lib/games/isometric-city-save";
import { createIsometricCitySfx, type IsometricCitySfx } from "../../lib/games/isometric-city-sfx";
import {
  CITY_STAGE_COUNT,
  applyStagePlace,
  applyStageUpgrade,
  buildChallengeQuery,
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
const ICON_BTN_ACTIVE =
  "grid min-h-11 min-w-11 place-items-center rounded-xl bg-city-forest text-city-night-ink transition-transform duration-75 active:scale-95 disabled:opacity-40";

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
  const [notice, setNotice] = useState<string | null>(null);
  const [coarse, setCoarse] = useState(false);
  const [webglFailed, setWebglFailed] = useState(false);
  const [guideHidden, setGuideHidden] = useState(false);
  const [showEndModal, setShowEndModal] = useState(false);
  const [newBestRun, setNewBestRun] = useState(false);
  const [cardState, setCardState] = useState<null | "copied" | "downloaded">(null);

  const { copied: linkCopied, shareText: copyChallengeText } = useClipboardShare(2200);

  const containerRef = useRef<HTMLElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const rendererRef = useRef<IsometricCityRenderer | null>(null);
  const sfxRef = useRef<IsometricCitySfx | null>(null);
  const hapticsRef = useRef<Haptics | null>(null);
  const playedRef = useRef(false);
  const completedObjectivesRef = useRef(0);
  const prevPhaseRef = useRef<CityStageRun["phase"]>("playing");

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

  // Hydrate saves (both v2 campaign and legacy v1 sandbox) and optional ?stage=N&seed=S challenge URL.
  useEffect(() => {
    const { campaign, legacy } = loadCampaignSave();
    setSave(campaign);
    setGuideHidden(campaign.onboardingDone);
    if (legacy.sandboxCity) {
      setSandboxCity({ ...legacy.sandboxCity, speed: 1 });
      setHasLegacyCity(true);
    } else {
      setSandboxCity(createStarterCity(freshVariant()));
    }
    setClearedLegacyGoals(loadClearedStages(CITY_GOAL_SLUG, CITY_GOAL_COUNT));

    const link = parseChallengeQuery(window.location.search);
    if (link.stage !== null) {
      const seed = link.seed ?? normalizeSeed();
      setMode("campaign");
      setStageRun(startStageRun(link.stage, seed));
    } else {
      const targetStage = unlockedStageNumber(campaign);
      const seed = normalizeSeed();
      setMode(campaign.mode === "sandbox" && legacy.sandboxCity ? "sandbox" : "campaign");
      setStageRun(startStageRun(targetStage, seed));
    }

    const sfx = getSfx();
    sfx.setMuted(campaign.muted);
    setHydrated(true);
    return () => {
      sfxRef.current?.close();
      sfxRef.current = null;
    };
  }, [getSfx]);

  // Persist campaign progress whenever save changes.
  useEffect(() => {
    if (!hydrated) return;
    storeCampaignSave(save);
  }, [save, hydrated]);

  // Persist legacy sandbox city under the exact v1 key (`oiyo:isometric-city:v1`).
  useEffect(() => {
    if (!hydrated || mode !== "sandbox") return;
    const id = window.setTimeout(() => {
      storeLegacySandboxCity(sandboxCity);
    }, 450);
    return () => window.clearTimeout(id);
  }, [sandboxCity, hydrated, mode]);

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
      if (stageRun.phase === "cleared") {
        getSfx().stageClear();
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
    if (mode !== "campaign" || guideHidden || stageRun.phase !== "playing") return 0;
    if (stageRun.builtCount === 0) return 1;
    if (stageRun.upgradedCount === 0 && stageRun.builtCount < 2) return 2;
    return 3;
  }, [mode, guideHidden, stageRun.phase, stageRun.builtCount, stageRun.upgradedCount]);

  // Active render ref so the WebGL2 requestAnimationFrame loop reads latest state cleanly without re-creating context.
  const renderInputRef = useRef({
    city: activeCity,
    tool,
    hovered,
    selected,
    hintCell: onboardingStep === 1 ? stageRun.spec.hintCell : null,
    coarse,
    reducedMotion,
  });
  renderInputRef.current = {
    city: activeCity,
    tool,
    hovered,
    selected,
    hintCell: onboardingStep === 1 ? stageRun.spec.hintCell : null,
    coarse,
    reducedMotion,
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
    const loop = (now: number) => {
      renderer.render(renderInputRef.current, now);
      rafId = window.requestAnimationFrame(loop);
    };
    rafId = window.requestAnimationFrame(loop);
    return () => {
      window.cancelAnimationFrame(rafId);
      renderer.dispose();
      rendererRef.current = null;
    };
  }, [coarse]);

  const reasonToText = useCallback(
    (reason: ReturnType<typeof placementReason>): string => {
      if (reason === "needs-road") return t.needsRoad;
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
    (x: number, z: number) => {
      markPlayed();
      const sfx = getSfx();
      const currentCell = getCell(activeCity, x, z);

      // Tapping an existing building with a build tool selects it (second tap upgrades on mobile!).
      if (tool !== "bulldoze" && currentCell && isBuilding(currentCell.kind)) {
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

      setSelected({ x, z });
      if (mode === "campaign") {
        const { run: nextRun, result } = applyStagePlace(stageRun, tool, x, z);
        if (!result.ok) {
          sfx.deny();
          buzz("fail");
          setNotice(reasonToText(result.reason));
          return;
        }
        setStageRun(nextRun);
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
    [activeCity, buzz, getSfx, markPlayed, mode, reasonToText, sandboxCity, selected, stageRun, t, tool],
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
  }>({ active: new Map(), downX: 0, downY: 0, moved: false, pinchDist: 0 });

  const onCanvasPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    markPlayed();
    e.currentTarget.setPointerCapture(e.pointerId);
    const ps = pointerStateRef.current;
    ps.active.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (ps.active.size === 1) {
      ps.downX = e.clientX;
      ps.downY = e.clientY;
      ps.moved = false;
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
        return;
      }

      if (Math.hypot(e.clientX - ps.downX, e.clientY - ps.downY) > 7) {
        ps.moved = true;
      }
      if (ps.moved) {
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
    const wasSingleTap = ps.active.size === 1 && !ps.moved;
    ps.active.delete(e.pointerId);
    if (wasSingleTap && rendererRef.current) {
      const cell = rendererRef.current.pickCell(e.clientX, e.clientY);
      if (cell) handleCellAction(cell.x, cell.z);
      else setSelected(null);
    }
  };

  const onCanvasWheel = (e: React.WheelEvent<HTMLCanvasElement>) => {
    const renderer = rendererRef.current;
    if (!renderer) return;
    e.preventDefault();
    const factor = e.deltaY > 0 ? 1.08 : 0.92;
    renderer.camera.zoom = Math.max(9, Math.min(27, renderer.camera.zoom * factor));
  };

  // Stage & mode transitions.
  const launchStage = useCallback(
    (stageNum: number, seed?: number) => {
      markPlayed();
      const nextSeed = normalizeSeed(seed);
      const fresh = startStageRun(stageNum, nextSeed);
      completedObjectivesRef.current = 0;
      prevPhaseRef.current = "playing";
      setMode("campaign");
      setStageRun(fresh);
      setSelected(null);
      setHovered(null);
      setShowEndModal(false);
      setNewBestRun(false);
      setSave((cur) => ({ ...cur, mode: "campaign", lastStage: fresh.spec.stage, lastSeed: fresh.spec.seed }));
      getSfx().select();
    },
    [getSfx, markPlayed],
  );

  const switchToSandbox = useCallback(() => {
    markPlayed();
    setMode("sandbox");
    setShowEndModal(false);
    setSelected(null);
    setSave((cur) => ({ ...cur, mode: "sandbox" }));
    getSfx().select();
    if (hasLegacyCity) setNotice(t.legacyLoaded);
  }, [getSfx, hasLegacyCity, markPlayed, t.legacyLoaded]);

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
    setNotice(t.built);
  };

  const handleCopyChallenge = () => {
    const query = buildChallengeQuery(stageRun.spec.stage, stageRun.spec.seed);
    const url = `${window.location.origin}${window.location.pathname}${query}`;
    const line =
      stageRun.phase === "cleared"
        ? t.shareLine(stageRun.spec.stage, stageRun.rank, stageRun.stars, stageRun.score)
        : `${t.title} · ${t.stageLabel(stageRun.spec.stage, CITY_STAGE_COUNT)} (${t.seedTag(stageRun.spec.seed)})`;
    void copyChallengeText(`${line}\n${url}`);
    setNotice(t.challengeCopiedMsg);
  };

  const handleShareCard = async () => {
    if (containerRef.current) celebrate(containerRef.current, { preset: "coins" });
    const isCampaign = mode === "campaign";
    const query = buildChallengeQuery(stageRun.spec.stage, stageRun.spec.seed);
    const shareUrl = `${window.location.origin}${window.location.pathname}${query}`;
    const canvas = createShareCardCanvas({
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

  return (
    <section
      ref={containerRef}
      className="flex flex-col overflow-hidden rounded-3xl border border-city-line bg-city-paper text-city-ink"
      onPointerDownCapture={markPlayed}
    >
      {/* Top Bar: flat hairline-divided strip (zero nested cards). Keep right corner tidy for fullscreen toggle. */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-city-line bg-city-paper px-3 py-2 pr-14 sm:px-4">
        <div className="flex flex-wrap items-center gap-1.5">
          <div className="inline-flex rounded-xl bg-city-panel p-0.5">
            <button
              type="button"
              onClick={() => launchStage(stageRun.spec.stage, stageRun.spec.seed)}
              className={
                mode === "campaign"
                  ? "min-h-11 rounded-lg bg-city-forest px-3 text-xs font-black text-city-night-ink transition-transform duration-75 active:scale-95"
                  : "min-h-11 rounded-lg px-3 text-xs font-bold text-city-muted transition-transform duration-75 active:scale-95"
              }
            >
              {t.modeCampaign}
            </button>
            <button
              type="button"
              onClick={switchToSandbox}
              className={
                mode === "sandbox"
                  ? "min-h-11 rounded-lg bg-city-forest px-3 text-xs font-black text-city-night-ink transition-transform duration-75 active:scale-95"
                  : "min-h-11 rounded-lg px-3 text-xs font-bold text-city-muted transition-transform duration-75 active:scale-95"
              }
            >
              {t.modeSandbox}
            </button>
          </div>

          {mode === "campaign" && (
            <div className="flex items-center gap-0.5">
              <button
                type="button"
                aria-label={t.prevStage}
                disabled={stageRun.spec.stage <= 1}
                onClick={() => launchStage(stageRun.spec.stage - 1)}
                className={ICON_BTN}
              >
                <ChevronLeft className="size-4" aria-hidden="true" />
              </button>
              <div className="px-1 text-left">
                <p className="text-xs font-black leading-tight text-city-ink">
                  {t.stageLabel(stageRun.spec.stage, CITY_STAGE_COUNT)} · {t.chapters[stageRun.spec.chapter]}
                </p>
                <p className="text-xs font-semibold leading-tight text-city-muted tabular-nums">
                  {t.seedTag(stageRun.spec.seed)} · ★ {totalStars}/{CITY_STAGE_COUNT * 3}
                </p>
              </div>
              <button
                type="button"
                aria-label={t.nextStage}
                disabled={stageRun.spec.stage >= Math.min(CITY_STAGE_COUNT, Math.max(unlocked, stageRun.spec.stage))}
                onClick={() => launchStage(stageRun.spec.stage + 1)}
                className={ICON_BTN}
              >
                <ChevronRight className="size-4" aria-hidden="true" />
              </button>
            </div>
          )}
        </div>

        {/* Simulation controls: weather, speed, day/night, rotate, sound, result card */}
        <div className="flex flex-wrap items-center gap-1">
          <span className="hidden items-center gap-1 px-2 text-xs font-bold text-city-muted sm:inline-flex">
            <WeatherIcon className="size-4" aria-hidden="true" />
            {weatherLabel} · {t.dayClock(clock.day, clock.text)}
          </span>
          <button
            type="button"
            aria-label={t.pause}
            title={t.pause}
            onClick={() => changeSpeed(0)}
            className={activeCity.speed === 0 ? ICON_BTN_ACTIVE : ICON_BTN}
          >
            <CirclePause className="size-4" aria-hidden="true" />
          </button>
          <button
            type="button"
            aria-label={t.play}
            title={t.play}
            onClick={() => changeSpeed(1)}
            className={activeCity.speed === 1 || activeCity.speed === 2 ? ICON_BTN_ACTIVE : ICON_BTN}
          >
            <CirclePlay className="size-4" aria-hidden="true" />
          </button>
          <button
            type="button"
            aria-label={t.fast}
            title={t.fast}
            onClick={() => changeSpeed(4)}
            className={activeCity.speed === 4 ? ICON_BTN_ACTIVE : ICON_BTN}
          >
            <FastForward className="size-4" aria-hidden="true" />
          </button>
          <button
            type="button"
            aria-label={isNight ? t.toDay : t.toNight}
            title={isNight ? t.toDay : t.toNight}
            onClick={toggleDayNight}
            className={ICON_BTN}
          >
            {isNight ? <Sun className="size-4" aria-hidden="true" /> : <Moon className="size-4" aria-hidden="true" />}
          </button>
          <button
            type="button"
            aria-label={t.rotateCam}
            title={t.rotateCam}
            onClick={rotateCameraQuarter}
            className={ICON_BTN}
          >
            <Compass className="size-4" aria-hidden="true" />
          </button>
          <button
            type="button"
            aria-label={save.muted ? t.unmute : t.mute}
            aria-pressed={save.muted}
            title={save.muted ? t.unmute : t.mute}
            onClick={toggleMute}
            className={save.muted ? ICON_BTN : ICON_BTN_ACTIVE}
          >
            {save.muted ? <VolumeX className="size-4" aria-hidden="true" /> : <Volume2 className="size-4" aria-hidden="true" />}
          </button>
          <button
            type="button"
            aria-label={t.viewSummary}
            title={t.viewSummary}
            onClick={() => void handleShareCard()}
            className={ICON_BTN}
          >
            {cardState ? <Check className="size-4 text-city-forest" aria-hidden="true" /> : <Share2 className="size-4" aria-hidden="true" />}
          </button>
        </div>
      </div>

      {/* Key Urban Metrics + Live Mission Bar (flat divided row, zero nested cards). */}
      <div className="grid grid-cols-5 divide-x divide-city-line border-b border-city-line bg-city-panel text-center tabular-nums">
        <MetricCell icon={Banknote} label={t.funds} value={`$${formatNumber(activeCity.funds)}`} />
        <MetricCell icon={Users} label={t.population} value={formatNumber(summary.population)} />
        <MetricCell icon={BriefcaseBusiness} label={t.jobs} value={`${formatNumber(summary.filledJobs)}/${formatNumber(summary.jobs)}`} />
        <MetricCell
          icon={Zap}
          label={t.power}
          value={`${Math.round(summary.powerRatio * 100)}%`}
          warn={summary.powerRatio < 0.99}
        />
        <MetricCell icon={Smile} label={t.happiness} value={`${summary.happiness}%`} warn={summary.happiness < 60} />
      </div>

      {/* Stage Objective Strip (or Legacy Sandbox Goal Strip) */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-city-line bg-city-paper px-3 py-2 text-xs sm:px-4">
        {mode === "campaign" ? (
          <>
            <div className="flex flex-wrap items-center gap-2">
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
            </div>
            <div className="flex items-center gap-2 tabular-nums">
              <span className={daysLeft < 1 ? "font-black text-city-coral" : "font-black text-city-forest"}>
                {t.daysLeft(daysLeft)}
              </span>
              <button
                type="button"
                onClick={() => launchStage(stageRun.spec.stage)}
                aria-label={t.newRandomMap}
                title={t.newRandomMap}
                className="inline-flex min-h-11 min-w-11 items-center justify-center gap-1 rounded-xl bg-city-panel px-2.5 font-bold text-city-ink transition-transform duration-75 active:scale-95"
              >
                <Shuffle className="size-3.5" aria-hidden="true" />
                <span className="hidden sm:inline">{t.newRandomMap}</span>
              </button>
            </div>
          </>
        ) : (
          <>
            <p className="font-bold text-city-ink" data-city-goal>
              {allLegacyGoalsDone
                ? legacyGoalText.allDone
                : `${legacyGoalText.goal} ${legacyGoalIndex + 1}/${CITY_GOAL_COUNT} · ${legacyGoalText.metric(legacyGoal.metric)} ${formatNumber(Math.min(legacyGoalVal, legacyGoal.target))}/${formatNumber(legacyGoal.target)}`}
            </p>
            <button
              type="button"
              onClick={resetSandbox}
              className="inline-flex min-h-11 items-center gap-1 rounded-xl bg-city-panel px-3 font-bold text-city-ink transition-transform duration-75 active:scale-95"
            >
              <RotateCcw className="size-3.5" aria-hidden="true" />
              {t.resetSandbox}
            </button>
          </>
        )}
      </div>

      {/* Main 3D WebGL2 Viewport + Desktop Side Inspector */}
      <div className="grid lg:grid-cols-4">
        <div className="relative h-96 sm:h-128 lg:col-span-3 lg:h-144">
          {webglFailed ? (
            <div className="flex h-full items-center justify-center bg-city-night p-6 text-center text-sm font-bold text-city-night-ink">
              {t.unavailable}
            </div>
          ) : (
            <canvas
              ref={canvasRef}
              aria-label={t.title}
              className="block h-full w-full touch-none bg-city-night"
              onPointerDown={onCanvasPointerDown}
              onPointerMove={onCanvasPointerMove}
              onPointerUp={onCanvasPointerUp}
              onPointerCancel={onCanvasPointerUp}
              onPointerLeave={() => setHovered(null)}
              onWheel={onCanvasWheel}
            />
          )}

          {/* First-1-Minute Mobile Guide Strip (auto-advances 1 -> 2 -> 3) */}
          {onboardingStep > 0 && (
            <div className="absolute inset-x-3 top-3 z-20 flex items-center justify-between gap-2 rounded-2xl bg-city-night px-3.5 py-2.5 text-xs font-bold text-city-night-ink shadow-md">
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

          {/* Live Status Toast */}
          {notice && (
            <div
              role="status"
              aria-live="polite"
              className="pointer-events-none absolute inset-x-0 bottom-3 z-20 mx-auto w-fit max-w-xs rounded-full bg-city-night px-4 py-2 text-center text-xs font-bold text-city-night-ink"
            >
              {notice}
            </div>
          )}

          {/* End Screen Modal (Score, Rank Grade, Stars, Same-Board Challenge Link, Result Card) */}
          {mode === "campaign" && showEndModal && stageRun.phase !== "playing" && (
            <div
              role="dialog"
              aria-modal="true"
              aria-label={stageRun.phase === "cleared" ? t.clearTitle(stageRun.spec.stage) : t.failTitle}
              className="absolute inset-0 z-30 flex items-center justify-center bg-city-night/80 p-3"
            >
              <div className="w-full max-w-md rounded-2xl border border-city-line bg-city-paper p-5 text-city-ink">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="text-xs font-bold text-city-muted">
                      {t.stageLabel(stageRun.spec.stage, CITY_STAGE_COUNT)} · {t.seedTag(stageRun.spec.seed)}
                    </p>
                    <h3 className="mt-1 text-xl font-black text-city-ink">
                      {stageRun.phase === "cleared" ? t.clearTitle(stageRun.spec.stage) : t.failTitle}
                    </h3>
                  </div>
                  <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-city-forest text-xl font-black text-city-night-ink">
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
                  </p>
                )}

                <div className="mt-3 grid grid-cols-3 gap-2 text-center text-xs tabular-nums">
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
                  {stageRun.phase === "cleared" ? (
                    <button
                      type="button"
                      onClick={() =>
                        launchStage(stageRun.spec.stage >= CITY_STAGE_COUNT ? 1 : stageRun.spec.stage + 1)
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
          )}
        </div>

        {/* Desktop Side Inspector (flat panel separated by border, no card-in-card) */}
        <aside className="hidden flex-col justify-between border-l border-city-line bg-city-paper p-4 lg:flex">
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

      {/* Mobile Contextual Building Upgrade Bar */}
      {selectedCell && isBuilding(selectedCell.kind) && (
        <div className="flex items-center justify-between gap-2 border-t border-city-line bg-city-panel px-3 py-2 lg:hidden">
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

      {/* Bottom 7-Tool Build Dock (44px+ touch targets, flat bar) */}
      <div className="border-t border-city-line bg-city-paper p-2 sm:px-4">
        <div className="grid grid-cols-7 gap-1">
          {BUILD_TOOLS.map((item) => {
            const Icon = TOOL_ICONS[item];
            const active = tool === item;
            const cost = item === "bulldoze" ? null : BUILD_COST[item];
            return (
              <button
                key={item}
                type="button"
                aria-pressed={active}
                title={t.toolTips[item]}
                onClick={() => {
                  markPlayed();
                  getSfx().select();
                  setTool(item);
                }}
                className={
                  active
                    ? "flex min-h-14 min-w-11 flex-col items-center justify-center rounded-xl bg-city-forest px-1 py-1.5 text-city-night-ink transition-transform duration-75 active:scale-95"
                    : "flex min-h-14 min-w-11 flex-col items-center justify-center rounded-xl bg-city-panel px-1 py-1.5 text-city-ink transition-transform duration-75 active:scale-95"
                }
              >
                <Icon className="size-4" aria-hidden="true" />
                <span className="mt-1 truncate text-xs font-black leading-none">{t.tools[item]}</span>
                {cost !== null && (
                  <span className={active ? "mt-0.5 text-xs opacity-80 tabular-nums" : "mt-0.5 text-xs text-city-muted tabular-nums"}>
                    ${cost}
                  </span>
                )}
              </button>
            );
          })}
        </div>
        <div className="mt-1.5 flex items-center justify-between px-1 text-xs text-city-muted">
          <span className="truncate">{t.toolTips[tool]}</span>
          <span className="hidden shrink-0 items-center gap-1 sm:inline-flex">
            <Layers className="size-3.5" aria-hidden="true" />
            {t.localNote}
          </span>
        </div>
      </div>
    </section>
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
    <div className="min-w-0 px-1 py-2">
      <div className="flex items-center justify-center gap-1 text-city-muted">
        <Icon className="size-3.5 shrink-0" aria-hidden="true" />
        <span className="truncate text-xs font-bold">{label}</span>
      </div>
      <p className={warn ? "truncate text-xs font-black text-city-coral sm:text-sm" : "truncate text-xs font-black text-city-ink sm:text-sm"}>
        {value}
      </p>
    </div>
  );
}
