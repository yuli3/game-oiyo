import { Sparkles } from "@react-three/drei";
import { Canvas, type ThreeEvent, useFrame, useThree } from "@react-three/fiber";
import { usePlayFrameloop } from "../../lib/games/play-frameloop";
import { usePrefersReducedMotion } from "../../lib/games/reduced-motion";
import {
  Armchair,
  ArrowDown,
  ArrowUp,
  Eraser,
  Flower2,
  Footprints,
  Heart,
  RotateCcw,
  Save,
  Share2,
  Sparkle,
  Check,
  TreePine,
  Volume2,
  VolumeX,
  Wind,
} from "lucide-react";
import {
  type CSSProperties,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
  type RefObject,
  type WheelEvent as ReactWheelEvent,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import * as THREE from "three";
import {
  TERRAIN_SIZE,
  applyIsleTool,
  createDefaultMallowSave,
  loadMallowIsle,
  movePlayer,
  steerPlayer,
  sampleTerrainHeight,
  storeMallowIsle,
  terrainWorldPosition,
  type Decoration,
  type IsleActionResult,
  type IsleTool,
  type MallowIsleSave,
  type PlayerPose,
  createIslandTerrain,
} from "../../lib/games/mallow-isle";
import {
  DEFAULT_SPOTS,
  FIND_COUNT,
  ISLANDS,
  LIGHTHOUSE_SPOT,
  MILESTONES,
  QUEST_COUNT,
  SPOT_RADIUS,
  chooseSpots,
  deliverOrder,
  finishQuest,
  growSpot,
  growStore,
  pickSparkle,
  questAt,
  questReady,
  readLetters,
  sellGoods,
  sendBoat,
  shortNumber,
  skipOrder,
  thankCoins,
  totalFinds,
  waterSpot,
  welcomeBoat,
  type FoundThing,
} from "../../lib/games/mallow-isle-idle";
import type { IdleText } from "../../lib/games/mallow-isle-text";
import { isleTheme } from "../../lib/games/mallow-isle-themes";
import MallowIsleIdleHud, { EventCard, PrologueCard, ToastLine, WelcomeCard, type IdleActions, type IsleCard, type IsleToast, type PanelId } from "./MallowIsleIdleHud";
import MallowIsleIdleWorld, { AnimalModel, type IdleWorldHandlers, type Spots } from "./MallowIsleIdleWorld";
import { useMallowIdle } from "./useMallowIdle";
import { freshVariant } from "../../lib/games/stage-variety";
import { MALLOW_ART } from "../../lib/games/mallow-isle-art";
import { ISLE_GRID_START, isleCellWorld, type IsleCell } from "../../lib/games/mallow-isle-grid";
import {
  COTTAGE_SPOT,
  isleWishGranted,
  isleWishText,
  loadWishCount,
  makeIsleWish,
  storeWishCount,
  type IsleWish,
} from "../../lib/games/mallow-isle-wishes";
import MallowIsleGrid from "./MallowIsleGrid";
import { BlobShadow, DecorationShape, IsleScenery, createGroundMaterial, useIsleModels, type IsleModels } from "./MallowIsleNature";
import { ISLE_GOALS, ISLE_GOAL_COUNT, ISLE_GOAL_SLUG, isleGoalText, isleGoalValue, nextIsleGoalToClear } from "../../lib/games/mallow-isle-goals";
import { createMallowIsleSfx, type MallowIsleSfx } from "../../lib/games/mallow-isle-sfx";
import { createHaptics, readHapticsEnabled, type Haptics } from "../../lib/games/haptics";
import { JUICE, createHitstop, type Hitstop } from "../../lib/games/juice";
import { getPrefersReducedMotion } from "../../lib/games/reduced-motion";
import { loadClearedStages, markStageCleared, nextOpenStage } from "../../lib/games/stage-progress";
import { celebrate } from "../../lib/games/celebration";
import {
  createShareCardCanvas,
  copyShareCardToClipboard,
  downloadShareCard,
} from "../../lib/games/share-card";

type ToolId = "roam" | "raise" | "lower" | "tree" | "flowers" | "bench" | "erase";

// Art direction: "Marshmallow Meadow", matte clay under a late-morning sun (see lib/games/mallow-isle-art.ts).
// The island, the HUD panels and the goal-clear card all take their colours from MALLOW_ART.
const C = MALLOW_ART.palette;
const CLAY = MALLOW_ART.clay;
// The HUD reads the palette through CSS variables (--mi-*) set once on the scene root from MALLOW_ART.
/** Cream paper over clay: every HUD panel and button. */
const PAPER = "border border-white/60 bg-(--mi-cream)/90 text-(--mi-ink) shadow-[0_8px_30px_rgba(64,93,78,.12)]";
/** The goal-clear card: the same paper, edged in blush. */
const CARD = "border-(--mi-blush) bg-(--mi-cream)/95 text-(--mi-ink) shadow-[0_18px_48px_rgba(64,93,78,.22)]";

/** A short pop on the cell a press changed (off under reduced motion). */
interface PressPulse {
  x: number;
  z: number;
  kind: "raise" | "lower" | "place" | "erase";
  id: number;
  /** The decoration that was just placed, which pops in. */
  placedId?: string;
}

export interface MallowSceneCopy {
  islandName: string;
  cozy: string;
  day: string;
  breeze: string;
  saved: string;
  soundOn: string;
  soundOff: string;
  reset: string;
  resetConfirm: string;
  walkHint: string;
  sculptHint: string;
  tools: Record<ToolId, string>;
  descriptions: Record<ToolId, string>;
  notices: {
  shaped: string;
  placed: string;
  erased: string;
  crowded: string;
  shoreline: string;
  full: string;
  };
}

interface Props {
  copy: MallowSceneCopy;
  audioEnabled: boolean;
  onToggleAudio: () => void;
  locale?: string;
  /** Every word of the idle game in the reader's language. */
  idleText: IdleText;
}

interface Movement {
  x: number;
  z: number;
}

interface CameraControls {
  yaw: number;
  pitch: number;
  distance: number;
}

const TOOL_ORDER: ToolId[] = ["roam", "raise", "lower", "tree", "flowers", "bench", "erase"];
const TOOL_ICONS = {
  roam: Footprints,
  raise: ArrowUp,
  lower: ArrowDown,
  tree: TreePine,
  flowers: Flower2,
  bench: Armchair,
  erase: Eraser,
} satisfies Record<ToolId, typeof Footprints>;

/** The view from the beach: the house, the beds and the lighthouse at once. */
const OPEN_VIEW: CameraControls = { yaw: 0.06, pitch: 0.4, distance: 9.6 };
const PHONE_VIEW: CameraControls = { yaw: 0, pitch: 0.72, distance: 15.5 };
const LANDING: PlayerPose = { x: 0, z: 6.2, heading: Math.PI };

function useCoarsePointer(): boolean {
  const [coarse, setCoarse] = useState(false);
  useEffect(() => {
    const query = window.matchMedia("(pointer: coarse), (max-width: 640px)");
    const update = () => setCoarse(query.matches);
    update();
    query.addEventListener?.("change", update);
    return () => query.removeEventListener?.("change", update);
  }, []);
  return coarse;
}

/** The camera angle that looks from the rabbit to a spot, a little to the side so the rabbit does not hide it. */
function yawToward(from: { x: number; z: number }, to: { x: number; z: number }, narrow: boolean): number {
  return Math.atan2(from.x - to.x, from.z - to.z) - (narrow ? 0.24 : 0.36);
}

export default function MallowIsleScene({ copy, audioEnabled, onToggleAudio, locale = "en", idleText }: Props) {
  // The island comes back from oiyo:mallow-isle:v1 on mount; goal progress from stage-progress below.
  const [save, setSave] = useState<MallowIsleSave>(() => {
    if (typeof window === "undefined") return createDefaultMallowSave();
    return loadMallowIsle();
  });
  const [tool, setTool] = useState<ToolId>("roam");
  // The islands grow by themselves; decorating Mallow Isle by hand is one of the things to do there.
  const idle = useMallowIdle(save.cozy);
  const [mode, setMode] = useState<"idle" | "decorate">("idle");
  const decorating = mode === "decorate";
  const [island, setIsland] = useState(0);
  const [panel, setPanel] = useState<PanelId | null>(null);
  const [card, setCard] = useState<IsleCard | null>(null);
  const [prologue, setPrologue] = useState(idle.first);
  const [toast, setToast] = useState<IsleToast | null>(null);
  const [sailing, setSailing] = useState(false);
  const toastId = useRef(0);
  const say = useCallback((next: Omit<IsleToast, "id">) => setToast({ ...next, id: (toastId.current += 1) }), []);
  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), 2_900);
    return () => window.clearTimeout(timer);
  }, [toast]);
  const spots: Spots = island === 0 ? idle.save.spots ?? DEFAULT_SPOTS : DEFAULT_SPOTS;
  const homeSpots = idle.save.spots;
  const walkTo = useRef<{ x: number; z: number } | null>(null);
  const [notice, setNotice] = useState<{ text: string; blocked: boolean } | null>(null);
  const [clockMinutes, setClockMinutes] = useState(9 * 60 + 20);
  const [lastSaved, setLastSaved] = useState(false);
  const coarse = useCoarsePointer();
  const movement = useRef<Movement>({ x: 0, z: 0 });
  const cameraControls = useRef<CameraControls>({ ...OPEN_VIEW });
  const dragRef = useRef<{ id: number; x: number; y: number; moved: boolean } | null>(null);
  const pinchRef = useRef(new Map<number, { x: number; y: number }>());
  const idRef = useRef(0);
  const lastShapeRef = useRef(0);
  const containerRef = useRef<HTMLDivElement>(null);
  const saveRef = useRef(save);
  saveRef.current = save;

  // Sound, touch and hit-stop (indie bar 2-3). The scene only mounts after the player pressed
  // start, so the AudioContext opens after a gesture.
  const sfxRef = useRef<MallowIsleSfx | null>(null);
  const hapticsRef = useRef<Haptics | null>(null);
  const hitstop = useMemo<Hitstop>(() => createHitstop({ reducedMotion: getPrefersReducedMotion }), []);
  const lastBlockedRef = useRef(0);
  const lastShapeSoundRef = useRef(0);
  useEffect(() => {
    const sfx = createMallowIsleSfx();
    sfxRef.current = sfx;
    hapticsRef.current = createHaptics({ enabled: readHapticsEnabled() });
    sfx.setAmbience(true);
    return () => {
      sfx.close();
      sfxRef.current = null;
    };
  }, []);
  useEffect(() => {
    sfxRef.current?.setMuted(!audioEnabled);
  }, [audioEnabled]);

  // Neighbour wishes (2026-12-28): one request at a time, on screen from the first second.
  const wishText = isleWishText(locale);
  const pose = useRef<PlayerPose>({ ...LANDING });
  const [wishCount, setWishCount] = useState(loadWishCount);
  const [happy, setHappy] = useState<{ who: string; at: number } | null>(null);
  const wish = useMemo(
    // The mark stays put while other things are placed or tidied; a new one is made only after a thank-you.
    () => makeIsleWish(saveRef.current.decorations, wishCount, homeSpots ?? DEFAULT_SPOTS),
    [wishCount, homeSpots],
  );
  const wishRef = useRef(wish);
  wishRef.current = wish;
  useEffect(() => {
    cameraControls.current = { ...(coarse ? PHONE_VIEW : OPEN_VIEW) };
  }, [coarse]);

  // Island goals (2026-11-22): 20 stages in order on top of the sandbox.
  const goalText = isleGoalText(locale);
  const [clearedGoals, setClearedGoals] = useState<number[]>([]);
  const [goalsLoaded, setGoalsLoaded] = useState(false);
  // The goal-clear card: which goal was reached (indie bar 4). Null while building.
  const [clearCard, setClearCard] = useState<{ index: number; all: boolean; coins: number } | null>(null);
  useEffect(() => {
    setClearedGoals(loadClearedStages(ISLE_GOAL_SLUG, ISLE_GOAL_COUNT));
    setGoalsLoaded(true);
  }, []);
  const allGoalsDone = clearedGoals.length >= ISLE_GOAL_COUNT;
  const goalIndex = nextOpenStage(clearedGoals, ISLE_GOAL_COUNT);
  const goal = ISLE_GOALS[goalIndex];
  const goalValue = isleGoalValue(save, goal.metric);
  useEffect(() => {
    if (!goalsLoaded || !decorating) return;
    const index = nextIsleGoalToClear(clearedGoals, save);
    if (index < 0) return;
    const next = markStageCleared(ISLE_GOAL_SLUG, index, ISLE_GOAL_COUNT);
    setClearedGoals(next);
    const all = next.length >= ISLE_GOAL_COUNT;
    const thanks = idle.act((current, _now, comfort) => thankCoins(current, 4, comfort));
    setClearCard({ index, all, coins: thanks?.coins ?? 0 });
    setNotice(null);
    hitstop.trigger(JUICE.hitstop.boss);
    if (all) sfxRef.current?.allGoals();
    else sfxRef.current?.goal();
    hapticsRef.current?.fire(all ? "win" : "success");
  }, [save, clearedGoals, goalsLoaded, hitstop, decorating, idle.act]);

  useEffect(() => {
    const timer = window.setInterval(() => setClockMinutes((value) => (value + 2) % 1_440), 1_600);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      storeMallowIsle(save);
      setLastSaved(true);
      window.setTimeout(() => setLastSaved(false), 1_200);
    }, 420);
    return () => window.clearTimeout(timer);
  }, [save]);

  // A reload inside the 420 ms save delay would lose the last press: write it on pagehide and unmount too.
  useEffect(() => {
    const flush = () => storeMallowIsle(saveRef.current);
    window.addEventListener("pagehide", flush);
    return () => {
      window.removeEventListener("pagehide", flush);
      flush();
    };
  }, []);

  useEffect(() => {
    if (!notice) return;
    const timer = window.setTimeout(() => setNotice(null), 2_100);
    return () => window.clearTimeout(timer);
  }, [notice]);

  useEffect(() => {
    const update = (event: KeyboardEvent, pressed: boolean) => {
      // Keys inside the island grid move the focused cell, not the rabbit.
      if (pressed && (event.target as HTMLElement | null)?.closest?.("[data-isle-grid]")) return;
      if (event.code === "KeyW" || event.code === "ArrowUp") movement.current.z = pressed ? 1 : 0;
      if (event.code === "KeyS" || event.code === "ArrowDown") movement.current.z = pressed ? -1 : 0;
      if (event.code === "KeyA" || event.code === "ArrowLeft") movement.current.x = pressed ? -1 : 0;
      if (event.code === "KeyD" || event.code === "ArrowRight") movement.current.x = pressed ? 1 : 0;
      if (["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"].includes(event.code)) event.preventDefault();
    };
    const down = (event: KeyboardEvent) => update(event, true);
    const up = (event: KeyboardEvent) => update(event, false);
    window.addEventListener("keydown", down, { passive: false });
    window.addEventListener("keyup", up);
    return () => {
      window.removeEventListener("keydown", down);
      window.removeEventListener("keyup", up);
    };
  }, []);

  const [pulse, setPulse] = useState<PressPulse | null>(null);
  const pulseIdRef = useRef(0);

  // One press of a tool at an island point, from the pointer or the keyboard grid. Played through the same rule
  // the goal bot uses (applyIsleTool), outside the state updater so sound and haptics fire once per press.
  const actAt = useCallback((x: number, z: number, chosen?: IsleTool): { result: IsleActionResult; save: MallowIsleSave } | null => {
    const use: IsleTool | null = chosen ?? (tool === "roam" ? null : tool);
    if (!use) return null;
    const now = performance.now();
    const sculpting = use === "raise" || use === "lower";
    // Dragging a sculpt brush is rate-limited; a key press always counts.
    if (sculpting && !chosen) {
      if (now - lastShapeRef.current < 80) return null;
      lastShapeRef.current = now;
    }
    const placing = use === "tree" || use === "flowers" || use === "bench";
    const taken = placing && ((homeSpots ?? DEFAULT_SPOTS).some(([sx, sz]) => Math.hypot(sx - x, sz - z) < SPOT_RADIUS + (use === "tree" ? 0.25 : 0))
      || Math.hypot(LIGHTHOUSE_SPOT[0] - x, LIGHTHOUSE_SPOT[1] - z) < 1.5);
    const placedId = `mallow-${use}-${Date.now()}-${idRef.current++}`;
    const outcome: { save: MallowIsleSave; result: IsleActionResult } = taken
      ? { save: saveRef.current, result: "crowded" }
      : applyIsleTool(saveRef.current, use, x, z, placedId);
    const { save: next, result } = outcome;
    if (result === "none") return outcome;
    if (result === "shore" || result === "crowded" || result === "full") {
      // Blocked: a short note says why, a muted knock and a light buzz; nothing changes.
      setNotice({ text: result === "full" ? copy.notices.full : result === "shore" ? copy.notices.shoreline : copy.notices.crowded, blocked: true });
      if (now - lastBlockedRef.current > 400) {
        lastBlockedRef.current = now;
        sfxRef.current?.blocked();
        hapticsRef.current?.fire("fail");
      }
      return outcome;
    }
    saveRef.current = next;
    setSave(next);
    setClearCard(null);
    if (result === "shaped") {
      setNotice({ text: copy.notices.shaped, blocked: false });
      if (now - lastShapeSoundRef.current > 150) {
        lastShapeSoundRef.current = now;
        setPulse({ x, z, kind: use === "raise" ? "raise" : "lower", id: pulseIdRef.current++ });
        if (use === "raise") sfxRef.current?.raise();
        else sfxRef.current?.lower();
      }
    } else if (result === "erased") {
      setNotice({ text: copy.notices.erased, blocked: false });
      setPulse({ x, z, kind: "erase", id: pulseIdRef.current++ });
      sfxRef.current?.erase();
      hapticsRef.current?.fire("tap");
    } else {
      const asked = wishRef.current;
      if (asked && isleWishGranted(asked, next)) {
        const thanks = idle.act((current, _now, comfort) => thankCoins(current, 3, comfort));
        setNotice({ text: `${wishText.thanks(wishText.names[asked.who])} ${idleText.ui.decorationReward(shortNumber(thanks?.coins ?? 0, locale))}`, blocked: false });
        setHappy({ who: asked.who, at: now });
        setWishCount(asked.number + 1);
        storeWishCount(asked.number + 1);
        sfxRef.current?.goal();
      } else {
        setNotice({ text: copy.notices.placed, blocked: false });
      }
      setPulse({ x, z, kind: "place", id: pulseIdRef.current++, placedId });
      sfxRef.current?.place(use === "tree" || use === "flowers" || use === "bench" ? use : "tree");
      hapticsRef.current?.fire("place");
    }
    return outcome;
  }, [copy.notices, tool, wishText, homeSpots, idle.act, idleText, locale]);

  // Keyboard grid: the focused cell (null while the grid does not have focus) and its words for each result.
  const [gridCell, setGridCell] = useState<IsleCell>(ISLE_GRID_START);
  const [gridFocused, setGridFocused] = useState(false);
  const focusGridCell = useCallback((cell: IsleCell | null) => {
    setGridFocused(Boolean(cell));
    if (cell) setGridCell(cell);
  }, []);
  const gridAct = useCallback((use: IsleTool, x: number, z: number) => {
    if (use !== tool) setTool(use);
    return actAt(x, z, use);
  }, [actAt, tool]);
  const gridResultText = useCallback((result: IsleActionResult) => {
    if (result === "shaped") return copy.notices.shaped;
    if (result === "placed") return copy.notices.placed;
    if (result === "erased") return copy.notices.erased;
    if (result === "shore") return copy.notices.shoreline;
    if (result === "full") return copy.notices.full;
    return copy.notices.crowded;
  }, [copy.notices]);
  const gridFocusPoint = useMemo<[number, number] | null>(
    () => (gridFocused ? isleCellWorld(gridCell.row, gridCell.col) : null),
    [gridCell, gridFocused],
  );

  const chooseTool = useCallback((id: ToolId) => {
    setTool(id);
    sfxRef.current?.tool();
    hapticsRef.current?.fire("tap");
  }, []);

  // The card turns the camera to the mark and puts the asked-for thing in hand.
  const showWish = useCallback(() => {
    if (!wish) return;
    chooseTool(wish.want);
    cameraControls.current.yaw = yawToward(pose.current, wish, coarse);
  }, [chooseTool, coarse, wish]);

  const reset = useCallback(() => {
    if (!window.confirm(copy.resetConfirm)) return;
    // stage-variety: a new island gets its own hills and a turned starting garden
    const fresh = createDefaultMallowSave(freshVariant());
    setSave(fresh);
    // The beds move to where the new garden leaves room.
    idle.act((current) => ({ save: { ...current, spots: chooseSpots(fresh.decorations) } }));
    setWishCount(0);
    storeWishCount(0);
    setTool("flowers");
  }, [copy.resetConfirm, idle.act]);

  // ─── The idle game ───────────────────────────────────────────────────────────────────────────────────────────────

  const travel = useCallback((to: number) => {
    setPanel(null);
    setCard(null);
    setMode("idle");
    setTool("roam");
    setSailing(true);
    sfxRef.current?.sail();
    window.setTimeout(() => {
      pose.current = { ...LANDING };
      walkTo.current = null;
      cameraControls.current = { ...(coarse ? PHONE_VIEW : OPEN_VIEW) };
      setIsland(to);
      window.setTimeout(() => setSailing(false), 260);
    }, 320);
  }, [coarse]);

  const found = useCallback((thing: FoundThing) => {
    say({ icon: `find:${thing.find}`, title: idleText.finds[Math.floor(thing.find / 7)][thing.find % 7], body: thing.isNew ? idleText.ui.foundNew : idleText.ui.foundAgain, coins: thing.coins });
    sfxRef.current?.find(thing.isNew);
    hapticsRef.current?.fire(thing.isNew ? "success" : "tap");
    if (thing.isNew && containerRef.current) celebrate(containerRef.current, { preset: "leaves" });
  }, [idleText, say]);

  const actions = useMemo<IdleActions>(() => {
    const refuse = () => { sfxRef.current?.blocked(); hapticsRef.current?.fire("fail"); };
    return {
      grow(spot, count) {
        const before = idle.latest.current.levels[spot];
        const done = idle.act((current) => { const next = growSpot(current, spot, count); return next && { save: next }; });
        if (!done) return refuse();
        const after = done.save.levels[spot];
        const doubled = before === 0 || MILESTONES.some((at) => before < at && after >= at);
        sfxRef.current?.grow(doubled);
        hapticsRef.current?.fire(doubled ? "success" : "tap");
        if (doubled) {
          say({ icon: `good:${spot}`, title: `${idleText.goods[spot]} ${idleText.ui.level} ${after}`, body: before === 0 ? undefined : "×2" });
          if (containerRef.current) celebrate(containerRef.current, { preset: "leaves" });
        }
      },
      water(spot) {
        const done = idle.act((current, now) => { const next = waterSpot(current, spot, now); return next && { save: next }; });
        if (!done) return;
        sfxRef.current?.water();
        hapticsRef.current?.fire("tap");
      },
      sell() {
        const done = idle.act((current) => { const sold = sellGoods(current); return sold.coins > 0 ? sold : null; });
        if (!done) return refuse();
        sfxRef.current?.sell();
        hapticsRef.current?.fire("place");
      },
      growStore() {
        const done = idle.act((current) => { const next = growStore(current); return next && { save: next }; });
        if (!done) return refuse();
        sfxRef.current?.grow(true);
      },
      deliver(slot) {
        const done = idle.act((current, now, comfort) => deliverOrder(current, slot, now, comfort));
        if (!done) return refuse();
        setHappy({ who: done.order.who, at: performance.now() });
        if (done.found) found(done.found);
        else {
          sfxRef.current?.goal();
          say({ icon: `who:${done.order.who}`, title: wishText.thanks(idleText.neighbours[done.order.who].name), coins: done.order.coins });
        }
        hapticsRef.current?.fire("success");
      },
      skip(slot) {
        idle.act((current, now) => { const next = skipOrder(current, slot, now); return next && { save: next }; });
        sfxRef.current?.tool();
      },
      finishQuest() {
        const at = idle.latest.current.quest;
        if (at >= QUEST_COUNT) return;
        const quest = questAt(at);
        const done = idle.act((current, _now, comfort) => finishQuest(current, comfort));
        if (!done) return refuse();
        setHappy({ who: quest.who, at: performance.now() });
        if (quest.need.type === "light") {
          setPanel(null);
          sfxRef.current?.light();
          hapticsRef.current?.fire("win");
          if (containerRef.current) celebrate(containerRef.current, { preset: "leaves" });
          // Turn to the lighthouse first, then show the card.
          cameraControls.current.yaw = yawToward(pose.current, { x: LIGHTHOUSE_SPOT[0], z: LIGHTHOUSE_SPOT[1] }, false);
          window.setTimeout(() => setCard({ kind: "light", reward: done.reward, island: quest.island }), 1_500);
        } else {
          sfxRef.current?.goal();
          hapticsRef.current?.fire("success");
          say({ icon: `who:${quest.who}`, title: wishText.thanks(idleText.neighbours[quest.who].name), coins: done.reward.coins });
        }
      },
      sendBoat(to, hours) {
        const done = idle.act((current, now) => { const next = sendBoat(current, to, hours, now); return next && { save: next }; });
        if (!done) return refuse();
        sfxRef.current?.sail();
      },
      welcomeBoat() {
        const to = idle.latest.current.trip?.island ?? 0;
        const done = idle.act((current, now, comfort) => welcomeBoat(current, now, comfort));
        if (!done) return;
        setPanel(null);
        setCard({ kind: "boat", found: done.found, island: to });
        sfxRef.current?.find(done.found.some((thing) => thing.isNew));
      },
      readLetters(who) {
        idle.act((current) => ({ save: readLetters(current, who) }));
        sfxRef.current?.tool();
      },
      travel,
    };
  }, [found, idle, idleText, say, travel, wishText]);

  const worldHandlers = useMemo<IdleWorldHandlers>(() => ({
    onSpot(spot) {
      if (idle.latest.current.levels[spot]) actions.water(spot);
      else actions.grow(spot, 1);
    },
    onSparkle() {
      const done = idle.act((current, _now, comfort) => pickSparkle(current, island, comfort));
      if (done) found(done.found);
    },
    onNeighbour(who) {
      const now = idle.latest.current;
      if (now.quest < QUEST_COUNT && questAt(now.quest).who === who && questReady(now)) actions.finishQuest();
      else setPanel("friends");
    },
    onLighthouse() {
      const now = idle.latest.current;
      if (now.quest < QUEST_COUNT && questAt(now.quest).island === island && questAt(now.quest).need.type === "light" && questReady(now)) actions.finishQuest();
    },
    onBoat() { setPanel("map"); },
  }), [actions, found, idle, island]);

  const quest = idle.save.quest < QUEST_COUNT ? questAt(idle.save.quest) : null;
  const calling = decorating ? wish?.who ?? null
    : quest && quest.island === island && questReady(idle.save) ? (quest.need.type === "light" ? "light" as const : quest.who) : null;

  const startDecorating = useCallback(() => {
    if (island !== 0) travel(0);
    window.setTimeout(() => {
      setPanel(null);
      setMode("decorate");
      setTool(wishRef.current?.want ?? "roam");
      walkTo.current = null;
      if (wishRef.current) cameraControls.current.yaw = yawToward(pose.current, wishRef.current, coarse);
    }, island !== 0 ? 640 : 0);
  }, [coarse, island, travel]);
  const stopDecorating = useCallback(() => {
    setMode("idle");
    setTool("roam");
    setClearCard(null);
    setNotice(null);
  }, []);

  const beginCameraDrag = useCallback((event: ReactPointerEvent<HTMLDivElement>) => {
    if (tool !== "roam" || (event.target as HTMLElement).tagName !== "CANVAS") return;
    pinchRef.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
    dragRef.current = pinchRef.current.size === 1 ? { id: event.pointerId, x: event.clientX, y: event.clientY, moved: false } : null;
  }, [tool]);
  const moveCamera = useCallback((event: ReactPointerEvent<HTMLDivElement>) => {
    const fingers = pinchRef.current;
    if (fingers.size === 2 && fingers.has(event.pointerId)) {
      const spread = () => { const [a, b] = [...fingers.values()]; return Math.hypot(a.x - b.x, a.y - b.y); };
      const before = spread();
      fingers.set(event.pointerId, { x: event.clientX, y: event.clientY });
      cameraControls.current.distance = THREE.MathUtils.clamp((cameraControls.current.distance * before) / Math.max(1, spread()), 5.8, 19);
      return;
    }
    const drag = dragRef.current;
    if (!drag || drag.id !== event.pointerId) return;
    // A press stays a press until the finger has really moved: the pointer is only held after that.
    if (!drag.moved) {
      if (Math.hypot(event.clientX - drag.x, event.clientY - drag.y) < 7) return;
      drag.moved = true;
      event.currentTarget.setPointerCapture(event.pointerId);
    }
    cameraControls.current.yaw -= (event.clientX - drag.x) * 0.006;
    cameraControls.current.pitch = THREE.MathUtils.clamp(
      cameraControls.current.pitch + (event.clientY - drag.y) * 0.003,
      0.08,
      0.9,
    );
    drag.x = event.clientX;
    drag.y = event.clientY;
  }, []);
  const endCameraDrag = useCallback((event: ReactPointerEvent<HTMLDivElement>) => {
    pinchRef.current.delete(event.pointerId);
    dragRef.current = null;
  }, []);
  const zoomCamera = useCallback((event: ReactWheelEvent<HTMLDivElement>) => {
    if ((event.target as HTMLElement).tagName !== "CANVAS") return;
    cameraControls.current.distance = THREE.MathUtils.clamp(
      cameraControls.current.distance + event.deltaY * 0.01,
      5.8,
      19,
    );
  }, []);

  const setMovement = useCallback((axis: "x" | "z", value: number) => {
    movement.current[axis] = value;
  }, []);

  const hour = Math.floor(clockMinutes / 60).toString().padStart(2, "0");
  const minute = (clockMinutes % 60).toString().padStart(2, "0");
  const description = copy.descriptions[tool];
  const WishIcon = WISH_ICON[wish?.want ?? "flowers"];
  const frameloop = usePlayFrameloop(true);
  const [shareCardCopied, setShareCardCopied] = useState(false);

  const handleShareCard = useCallback(async () => {
    if (containerRef.current) {
      celebrate(containerRef.current, { preset: "leaves" });
    }
    const canvas = createShareCardCanvas({
      title: "Mallow Isle 3D",
      subtitle: `${idleText.islands[island].name} · ${copy.cozy} ${save.cozy}%`,
      score: `${idleText.ui.book} ${totalFinds(idle.latest.current)}/${FIND_COUNT}`,
      slug: "mallow-isle",
      customStats: [
        { label: idleText.ui.map, value: `${idle.latest.current.islands}/${ISLANDS.length}` },
        { label: idleText.ui.coins, value: shortNumber(idle.latest.current.earned, locale) },
        { label: copy.cozy, value: `${save.cozy}%` },
      ],
    });
    const ok = await copyShareCardToClipboard(canvas);
    if (ok) {
      setShareCardCopied(true);
      setTimeout(() => setShareCardCopied(false), 2000);
    } else {
      downloadShareCard(canvas, `mallow-isle-cozy${save.cozy}.png`);
    }
  }, [copy.cozy, idle.latest, idleText, island, locale, save.cozy]);

  const lastCozyRef = useRef(save.cozy);
  useEffect(() => {
    if (save.cozy > lastCozyRef.current && containerRef.current) {
      celebrate(containerRef.current, { preset: "leaves" });
    }
    lastCozyRef.current = save.cozy;
  }, [save.cozy]);

  const tools = (
    <>
          <button
            type="button"
            onClick={handleShareCard}
            className={`grid size-11 place-items-center rounded-xl transition hover:brightness-105 ${PAPER}`}
            aria-label={shareCardCopied ? goalText.copied : goalText.share}
            title={shareCardCopied ? goalText.copied : goalText.share}
          >
            {shareCardCopied ? <Check className="size-5 text-(--mi-sage-edge)" /> : <Share2 className="size-5" />}
          </button>
          <button
            type="button"
            onClick={onToggleAudio}
            className={`grid size-11 place-items-center rounded-xl transition hover:brightness-105 ${PAPER}`}
            aria-label={audioEnabled ? copy.soundOff : copy.soundOn}
            title={audioEnabled ? copy.soundOff : copy.soundOn}
          >
            {audioEnabled ? <Volume2 className="size-5" /> : <VolumeX className="size-5" />}
          </button>
    </>
  );
  const openPanel = (next: PanelId | null) => {
    setPanel(next);
    if (next) sfxRef.current?.tool();
  };

  return (
    <div
      ref={containerRef}
      className="relative h-full w-full select-none overflow-hidden bg-(--mi-sky) text-(--mi-ink) [touch-action:none]"
      style={{
        "--mi-sky": C.sky,
        "--mi-cream": C.cream,
        "--mi-ink": C.ink,
        "--mi-moss": C.moss,
        "--mi-sage": C.sage,
        "--mi-sage-edge": C.sageEdge,
        "--mi-track": C.meadowTrack,
        "--mi-blush": C.blush,
        "--mi-rose": C.rose,
        "--mi-rose-ink": C.roseInk,
        "--mi-gold": C.coin,
        "--mi-water": C.water,
      } as CSSProperties}
      onPointerDown={beginCameraDrag}
      onPointerMove={moveCamera}
      onPointerUp={endCameraDrag}
      onPointerCancel={endCameraDrag}
      onWheel={zoomCamera}
    >
      <Canvas
        frameloop={frameloop}
        shadows={coarse ? false : "soft"}
        dpr={coarse ? 1 : [1, 1.5]}
        camera={{ fov: 48, near: 0.2, far: 180, position: [1, 9, 20] }}
        gl={{ antialias: true, alpha: false, powerPreference: coarse ? "default" : "high-performance" }}
        onCreated={({ gl }) => {
          gl.outputColorSpace = THREE.SRGBColorSpace;
          gl.toneMapping = THREE.ACESFilmicToneMapping;
          gl.shadowMap.type = THREE.PCFSoftShadowMap;
        }}
      >
        <MallowWorld
          key={island}
          island={island}
          spots={spots}
          idle={idle}
          calling={calling}
          handlers={decorating ? QUIET_HANDLERS : worldHandlers}
          walkTo={walkTo}
          locale={locale}
          save={save}
          tool={tool}
          movement={movement}
          cameraControls={cameraControls}
          actAt={actAt}
          coarse={coarse}
          hitstop={hitstop}
          focusPoint={gridFocusPoint}
          pulse={pulse}
          pose={pose}
          wish={decorating ? wish : null}
          happy={happy}
        />
      </Canvas>

      {decorating && <MallowIsleGrid
        locale={locale}
        save={save}
        tool={tool === "roam" ? null : tool}
        focus={gridCell}
        onFocusCell={focusGridCell}
        act={gridAct}
        resultText={gridResultText}
      />}

      <div className="pointer-events-none absolute inset-0 border-12 border-(--mi-cream) opacity-10" />

      {!decorating && (
        <MallowIsleIdleHud
          save={idle.save}
          text={idleText}
          locale={locale}
          island={island}
          comfort={save.cozy}
          panel={panel}
          onPanel={openPanel}
          actions={actions}
          onDecorate={startDecorating}
          tools={tools}
        />
      )}
      {!decorating && toast && <ToastLine toast={toast} locale={locale} />}

      {decorating && <>
      <header className="pointer-events-none absolute inset-x-0 top-0 z-20 flex items-start justify-between gap-2 p-3 sm:p-5">
        <div className={`max-w-[58%] px-3 py-2 backdrop-blur-md sm:px-4 ${PAPER}`}>
          <p className="truncate text-xs font-black uppercase tracking-[0.2em] text-(--mi-moss)">
            {copy.islandName}
          </p>
          <div className="mt-1 flex items-center gap-2">
            <Heart className="size-4 fill-(--mi-blush) text-(--mi-rose)" aria-hidden="true" />
            <span className="text-sm font-black">{copy.cozy} {save.cozy}%</span>
          </div>
          <div className="mt-1 h-1.5 w-full max-w-40 overflow-hidden bg-(--mi-track)">
            <div className="h-full bg-(--mi-blush) transition-[width] duration-500" style={{ width: `${save.cozy}%` }} />
          </div>
          <p className="mt-1 text-xs font-bold text-(--mi-moss)" data-isle-goal>
            {allGoalsDone
              ? goalText.allDone
              : `${goalText.goal} ${goalIndex + 1}/${ISLE_GOAL_COUNT} · ${goalText.metric(goal.metric)} ${Math.min(goalValue, goal.target)}/${goal.target}`}
          </p>
          {!allGoalsDone && goal.metric === "cozy" && <p className="text-xs text-(--mi-moss)">{wishText.raise}</p>}
        </div>

        <div className="pointer-events-auto flex items-center gap-1.5">
          <div className={`hidden px-3 py-2 text-right text-xs font-bold backdrop-blur-md sm:block ${PAPER}`}>
            <p>{copy.day} 1 · {hour}:{minute}</p>
            <p className="mt-0.5 flex items-center justify-end gap-1 text-(--mi-moss)">
              <Wind className="size-3" aria-hidden="true" /> {copy.breeze} 2.4 m/s
            </p>
          </div>
          {tools}
          <button
            type="button"
            onClick={reset}
            className={`grid size-11 place-items-center rounded-xl transition hover:brightness-105 ${PAPER}`}
            aria-label={copy.reset}
            title={copy.reset}
          >
            <RotateCcw className="size-5" />
          </button>
        </div>
      </header>

      <div className={`pointer-events-none absolute left-5 top-38 z-20 hidden max-w-56 p-3 text-xs leading-relaxed backdrop-blur-md sm:block ${PAPER}`}>
        <p className="font-bold">{tool === "roam" ? copy.walkHint : copy.sculptHint}</p>
        <p className="mt-1 text-(--mi-moss)">{description}</p>
      </div>

      {wish && !clearCard && (
        <button
          type="button"
          onClick={showWish}
          data-isle-wish={wish.want}
          className={`absolute inset-x-3 top-37 z-20 mx-auto flex min-h-11 max-w-sm items-center gap-2.5 rounded-2xl px-3 py-2 text-left backdrop-blur-md transition hover:brightness-105 active:scale-98 sm:top-5 sm:max-w-88 ${PAPER}`}
        >
          <WishIcon className="size-6 shrink-0 text-(--mi-rose)" strokeWidth={2.4} aria-hidden="true" />
          <span className="min-w-0 flex-1 text-sm font-bold leading-snug">
            <b className="font-black text-(--mi-rose-ink)">{wishText.names[wish.who]}</b> {wishText.ask[wish.want]}
          </span>
          <span className="shrink-0 rounded-lg bg-(--mi-sage) px-2 py-1 text-xs font-black">{wishText.show}</span>
        </button>
      )}

      </>}

      {notice && (
        <div
          role="status"
          data-mallow-notice={notice.blocked ? "blocked" : "ok"}
          className={`pointer-events-none absolute left-1/2 top-54 z-30 max-w-9/10 -translate-x-1/2 border px-4 py-2 text-center text-xs font-black shadow-lg sm:top-28 ${
            notice.blocked ? "domino-reject border-warning bg-card/95 text-warning-foreground" : PAPER
          }`}
        >
          {notice.text}
        </div>
      )}

      {clearCard && (
        <div className="pointer-events-none absolute inset-x-3 top-31 z-40 flex justify-center sm:top-27">
          <div
            role="dialog"
            aria-live="polite"
            aria-label={clearCard.all ? goalText.allDone : goalText.reached(clearCard.index + 1)}
            data-mallow-clear={clearCard.all ? "all" : clearCard.index + 1}
            className={`pointer-events-auto w-full max-w-sm rounded-2xl border-2 p-4 text-center backdrop-blur-md motion-safe:animate-in motion-safe:zoom-in-90 motion-safe:fade-in ${CARD}`}
          >
            <Sparkle className="mx-auto size-6 fill-(--mi-blush) text-(--mi-rose)" aria-hidden="true" />
            <p className="mt-1 text-lg font-black">{clearCard.all ? goalText.allDone : goalText.reached(clearCard.index + 1)}</p>
            <p className="mt-1 text-sm font-bold text-(--mi-moss)">{goalText.done(clearedGoals.length, ISLE_GOAL_COUNT)} · {copy.cozy} {save.cozy}%</p>
            {clearCard.coins > 0 && <p className="mt-1 text-sm font-bold">{idleText.ui.decorationReward(shortNumber(clearCard.coins, locale))}</p>}
            <div className="mx-auto mt-2 grid max-w-60 grid-cols-10 gap-1" aria-hidden="true">
              {ISLE_GOALS.map((_, i) => (
                <span key={i} className={`h-2 rounded-full ${clearedGoals.includes(i) ? "bg-(--mi-blush)" : "bg-(--mi-track)"}`} />
              ))}
            </div>
            {!clearCard.all && !allGoalsDone && (
              <p className="mt-2 text-sm font-bold">
                {goalText.next}: {goalText.metric(goal.metric)} {Math.min(goalValue, goal.target)}/{goal.target}
              </p>
            )}
            <div className="mt-3 flex flex-col gap-2 sm:flex-row sm:justify-center">
              <button
                type="button"
                onClick={() => setClearCard(null)}
                className="min-h-11 rounded-xl border border-(--mi-sage-edge) bg-(--mi-sage) px-4 text-sm font-black text-(--mi-ink) transition hover:opacity-90 active:scale-95"
              >
                {goalText.keepGoing}
              </button>
              <button
                type="button"
                onClick={() => { void handleShareCard(); }}
                className={`inline-flex min-h-11 items-center justify-center gap-1.5 rounded-xl px-4 text-sm font-bold transition hover:brightness-105 active:scale-95 ${PAPER}`}
              >
                <Share2 className="size-4" aria-hidden="true" /> {shareCardCopied ? goalText.copied : goalText.share}
              </button>
            </div>
          </div>
        </div>
      )}

      {decorating && coarse && (
        <div className="pointer-events-auto absolute bottom-29.5 left-3 z-30 grid grid-cols-3 gap-1 sm:bottom-26">
          <span />
          <MoveButton label="↑" onChange={(value) => setMovement("z", value)} />
          <span />
          <MoveButton label="←" onChange={(value) => setMovement("x", -value)} />
          <MoveButton label="↓" onChange={(value) => setMovement("z", -value)} />
          <MoveButton label="→" onChange={(value) => setMovement("x", value)} />
        </div>
      )}

      {decorating && (
        <button type="button" onClick={stopDecorating} data-isle-done className={`absolute right-3 bottom-29.5 z-30 inline-flex min-h-12 items-center gap-1.5 rounded-xl px-4 text-sm font-black transition hover:brightness-105 active:scale-95 sm:right-5 sm:bottom-6 ${PAPER}`}>
          <Check className="size-5" aria-hidden="true" /> {idleText.ui.decorateDone}
        </button>
      )}
      {decorating && <div className="pointer-events-auto absolute inset-x-2 bottom-2 z-30 flex items-end justify-center sm:inset-x-5 sm:bottom-5">
        <div className={`grid w-full grid-cols-4 gap-1 p-1 backdrop-blur-lg ${PAPER} sm:flex sm:w-auto sm:max-w-full sm:items-stretch sm:gap-2 sm:overflow-x-auto sm:p-2`}>
          {TOOL_ORDER.map((id) => {
            const Icon = TOOL_ICONS[id];
            const active = tool === id;
            return (
              <button
                type="button"
                key={id}
                onClick={() => chooseTool(id)}
                className={`flex min-h-11 min-w-0 items-center justify-center gap-1 border px-1 text-xs font-black transition active:scale-95 sm:min-h-14 sm:min-w-17.5 sm:flex-col sm:px-2 sm:uppercase sm:tracking-wide ${
                  active
                    ? "border-(--mi-sage-edge) bg-(--mi-sage) text-(--mi-ink)"
                    : "border-transparent bg-transparent text-(--mi-moss) hover:bg-white/70"
                }`}
                aria-pressed={active}
                title={copy.descriptions[id]}
              >
                <Icon className="size-4 shrink-0 sm:size-5" strokeWidth={2.2} aria-hidden="true" />
                <span className="truncate">{copy.tools[id]}</span>
              </button>
            );
          })}
        </div>
      </div>}

      {decorating && <div className={`pointer-events-none absolute bottom-44 right-3 sm:bottom-23 z-20 flex items-center gap-1 text-xs font-bold text-white transition-opacity ${lastSaved ? "opacity-100" : "opacity-0"}`}>
        <Save className="size-3" aria-hidden="true" /> {copy.saved}
      </div>}

      {prologue ? <PrologueCard text={idleText} onBegin={() => { setPrologue(false); sfxRef.current?.goal(); }} />
        : idle.welcome ? <WelcomeCard welcome={idle.welcome} save={idle.save} text={idleText} locale={locale} onClose={() => { idle.closeWelcome(); sfxRef.current?.sell(); }} />
          : card && <EventCard card={card} text={idleText} locale={locale} onClose={() => setCard(null)} onTravel={travel} />}
      <div aria-hidden="true" className={`pointer-events-none absolute inset-0 z-70 bg-(--mi-cream) transition-opacity duration-300 ${sailing ? "opacity-100" : "opacity-0"}`} />
    </div>
  );
}

function MoveButton({ label, onChange }: { label: string; onChange: (value: number) => void }) {
  return (
    <button
      type="button"
      className={`grid size-12 touch-none select-none place-items-center text-lg font-black ${PAPER}`}
      onPointerDown={(event) => {
        event.currentTarget.setPointerCapture(event.pointerId);
        onChange(1);
      }}
      onPointerUp={() => onChange(0)}
      onPointerCancel={() => onChange(0)}
      onPointerLeave={() => onChange(0)}
      aria-label={label}
    >
      {label}
    </button>
  );
}

const QUIET_HANDLERS: IdleWorldHandlers = { onSpot() {}, onSparkle() {}, onNeighbour() {}, onLighthouse() {}, onBoat() {} };

/** The rabbit walks around the cottage, not through it. */
function keepOutOfCottage(pose: PlayerPose): PlayerPose {
  const dx = pose.x - COTTAGE_SPOT.x;
  const dz = pose.z - COTTAGE_SPOT.z;
  const distance = Math.hypot(dx, dz);
  if (distance >= COTTAGE_SPOT.radius || distance < 0.001) return pose;
  const push = COTTAGE_SPOT.radius / distance;
  return { ...pose, x: COTTAGE_SPOT.x + dx * push, z: COTTAGE_SPOT.z + dz * push };
}

interface WorldProps {
  save: MallowIsleSave;
  tool: ToolId;
  movement: RefObject<Movement>;
  cameraControls: RefObject<CameraControls>;
  actAt: (x: number, z: number, chosen?: IsleTool) => void;
  coarse: boolean;
  hitstop: Hitstop;
  pose: RefObject<PlayerPose>;
  wish: IsleWish | null;
  happy: { who: string; at: number } | null;
  island: number;
  spots: Spots;
  idle: ReturnType<typeof useMallowIdle>;
  calling: Parameters<typeof MallowIsleIdleWorld>[0]["calling"];
  handlers: IdleWorldHandlers;
  walkTo: RefObject<{ x: number; z: number } | null>;
  locale: string;
  /** The keyboard grid's focused cell on the island, or null when the grid does not have focus. */
  focusPoint: [number, number] | null;
  pulse: PressPulse | null;
}

function MallowWorld({ save, tool, movement, cameraControls, actAt, coarse, hitstop, focusPoint, pulse, pose, wish, happy, island, spots, idle, calling, handlers, walkTo, locale }: WorldProps) {
  const { camera, scene, gl } = useThree();
  const theme = useMemo(() => isleTheme(island), [island]);
  const heights = useMemo(() => (island === 0 ? save.heights : createIslandTerrain(theme.terrain)), [island, save.heights, theme]);
  const player = useRef<THREE.Group>(null);
  const models = useIsleModels(coarse);
  const cursor = useRef<THREE.Mesh>(null);
  const pointerDown = useRef(false);
  const cameraPosition = useMemo(() => new THREE.Vector3(), []);
  const cameraTarget = useMemo(() => new THREE.Vector3(), []);
  // The camera looks at the rabbit, or at the keyboard cell while the grid has focus.
  const look = useRef<{ x: number; z: number }>({ x: 0, z: 5.1 });
  const [hovered, setHovered] = useState<[number, number] | null>(null);
  const reducedMotion = usePrefersReducedMotion();

  useEffect(() => {
    scene.background = new THREE.Color(theme.sky.mid);
    scene.fog = new THREE.Fog(theme.sky.haze, 30, 130);
    gl.toneMappingExposure = theme.light.exposure;
  }, [gl, scene, theme]);

  useEffect(() => {
    if (!cursor.current || !hovered) return;
    cursor.current.position.set(
      hovered[0],
      sampleTerrainHeight(heights, hovered[0], hovered[1]) + 0.035,
      hovered[1],
    );
  }, [hovered, heights]);

  useFrame((state, rawDelta) => {
    // Hit-stop on a goal clear: the rabbit and the camera hold for a beat (off with reduced motion).
    const delta = hitstop.consume(rawDelta * 1000) / 1000;
    if (delta <= 0) return;
    const controls = cameraControls.current;
    const input = movement.current;
    if (!controls || !input) return;
    const steering = Math.hypot(input.x, input.z) > 0.01;
    if (steering) walkTo.current = null;
    let walking = steering;
    if (steering) pose.current = keepOutOfCottage(steerPlayer(pose.current, input.x, input.z, controls.yaw, delta));
    else if (walkTo.current) {
      const [dx, dz] = [walkTo.current.x - pose.current.x, walkTo.current.z - pose.current.z];
      const before = pose.current;
      pose.current = keepOutOfCottage(movePlayer(before, dx, dz, 0, Math.min(delta, Math.hypot(dx, dz) / 4.35)));
      walking = true;
      // Arrived, or the house is in the way.
      if (Math.hypot(dx, dz) < 0.12 || Math.hypot(pose.current.x - before.x, pose.current.z - before.z) < delta * 0.5) walkTo.current = null;
    }
    const height = sampleTerrainHeight(heights, pose.current.x, pose.current.z);
    if (player.current) {
      player.current.position.set(pose.current.x, height + 0.08, pose.current.z);
      player.current.rotation.y = player.current.rotation.y + Math.atan2(Math.sin(pose.current.heading - player.current.rotation.y), Math.cos(pose.current.heading - player.current.rotation.y)) * (1 - Math.exp(-12 * delta));
      // 2026-09-30 G2: 동작 줄이기면 걷기 들썩임을 뺀다.
      player.current.position.y += walking && !reducedMotion ? Math.abs(Math.sin(state.clock.elapsedTime * 10)) * 0.06 : 0;
    }
    const goal = focusPoint ? { x: focusPoint[0], z: focusPoint[1] } : pose.current;
    const follow = reducedMotion ? 1 : 1 - Math.exp(-delta * 6);
    look.current.x += (goal.x - look.current.x) * follow;
    look.current.z += (goal.z - look.current.z) * follow;
    const lookHeight = sampleTerrainHeight(heights, look.current.x, look.current.z);
    cameraPosition.set(
      look.current.x + Math.sin(controls.yaw) * controls.distance,
      lookHeight + 2.8 + controls.pitch * 7,
      look.current.z + Math.cos(controls.yaw) * controls.distance,
    );
    camera.position.lerp(cameraPosition, 1 - Math.exp(-delta * 4.8));
    // On a phone the bottom third is under the panel: aim a little nearer, so the rabbit stands above it.
    const near = coarse ? controls.distance * 0.13 : 0;
    cameraTarget.set(look.current.x + Math.sin(controls.yaw) * near, lookHeight + 1.4 - near * 0.4, look.current.z + Math.cos(controls.yaw) * near);
    camera.lookAt(cameraTarget);
  });

  const updateCursor = (event: ThreeEvent<PointerEvent>) => {
    setHovered([event.point.x, event.point.z]);
    if (pointerDown.current && (tool === "raise" || tool === "lower")) actAt(event.point.x, event.point.z);
  };

  return (
    <>
      <hemisphereLight args={[theme.light.skyLight, theme.light.bounce, theme.light.fill]} />
      <directionalLight
        castShadow={!coarse}
        position={[...theme.light.at]}
        intensity={theme.light.power}
        color={theme.light.sun}
        shadow-mapSize-width={coarse ? 512 : 1536}
        shadow-mapSize-height={coarse ? 512 : 1536}
        shadow-camera-left={-20}
        shadow-camera-right={20}
        shadow-camera-top={20}
        shadow-camera-bottom={-20}
        shadow-bias={-0.0004}
        shadow-radius={5}
      />
      <ambientLight intensity={0.22} color={C.ambient} />

      <IsleScenery heights={heights} spots={spots} models={models} island={island} coarse={coarse} still={reducedMotion} />

      <TerrainMesh
        heights={heights}
        theme={theme}
        active={tool !== "roam"}
        onWalk={tool === "roam" ? (x, z) => { walkTo.current = { x, z }; } : undefined}
        onPointerMove={updateCursor}
        onPointerLeave={() => {
          pointerDown.current = false;
          setHovered(null);
        }}
        onPointerDown={(event) => {
          if (tool === "roam") return;
          event.stopPropagation();
          pointerDown.current = true;
          actAt(event.point.x, event.point.z);
        }}
        onPointerUp={(event) => {
          event.stopPropagation();
          pointerDown.current = false;
        }}
      />

      {hovered && tool !== "roam" && (
        <mesh ref={cursor} rotation-x={-Math.PI / 2}>
          <ringGeometry args={[tool === "raise" || tool === "lower" ? 1.55 : 0.48, tool === "raise" || tool === "lower" ? 1.78 : 0.65, 40]} />
          <meshBasicMaterial color={tool === "erase" ? C.tidy : C.brush} transparent opacity={0.86} depthTest={false} />
        </mesh>
      )}

      {focusPoint && <GridFocusMarker point={focusPoint} heights={heights} reducedMotion={reducedMotion} />}
      {pulse && !reducedMotion && <PressPulseRing key={pulse.id} pulse={pulse} heights={heights} />}

      {island === 0 && save.decorations.map((decoration) => (
        <DecorationModel
          key={decoration.id}
          decoration={decoration}
          heights={heights}
          popIn={!reducedMotion && pulse?.placedId === decoration.id}
          models={models}
          coarse={coarse}
          still={reducedMotion}
        />
      ))}

      <group ref={player}>
        <AnimalModel kind="rabbit" soft={models.soft} scale={0.8} />
        {coarse && <BlobShadow size={1.7} />}
      </group>
      <MallowIsleIdleWorld save={idle.save} latest={idle.latest} island={island} spots={spots} heights={heights} soft={models.soft} comfort={save.cozy} coarse={coarse} still={reducedMotion}
        locale={locale} calling={calling} happy={happy} player={pose} handlers={handlers} />
      {wish && (
        <WishMark
          wish={wish}
          heights={heights}
          still={reducedMotion}
          onPress={tool === "raise" || tool === "lower" || tool === "erase" ? undefined : () => actAt(wish.x, wish.z, wish.want)}
        />
      )}
      <Sparkles count={coarse ? 18 : 42} scale={[24, 8, 24]} position={[0, 5.5, 0]} size={1.6} speed={0.15} color={C.sparkle} opacity={0.38} />
    </>
  );
}

interface TerrainProps {
  heights: number[];
  theme: ReturnType<typeof isleTheme>;
  /** A press on the ground while looking around: the rabbit walks there. */
  onWalk?: (x: number, z: number) => void;
  active: boolean;
  onPointerMove: (event: ThreeEvent<PointerEvent>) => void;
  onPointerLeave: () => void;
  onPointerDown: (event: ThreeEvent<PointerEvent>) => void;
  onPointerUp: (event: ThreeEvent<PointerEvent>) => void;
}

function TerrainMesh({
  heights,
  theme,
  onWalk,
  active,
  onPointerMove,
  onPointerLeave,
  onPointerDown,
  onPointerUp,
}: TerrainProps) {
  const geometry = useMemo(() => {
    const positions = new Float32Array(TERRAIN_SIZE * TERRAIN_SIZE * 3);
    const indices: number[] = [];
    for (let z = 0; z < TERRAIN_SIZE; z += 1) {
      for (let x = 0; x < TERRAIN_SIZE; x += 1) {
        const index = z * TERRAIN_SIZE + x;
        const [worldX, worldZ] = terrainWorldPosition(x, z);
        const height = heights[index] ?? 0;
        positions[index * 3] = worldX;
        positions[index * 3 + 1] = height;
        positions[index * 3 + 2] = worldZ;
      }
    }
    for (let z = 0; z < TERRAIN_SIZE - 1; z += 1) {
      for (let x = 0; x < TERRAIN_SIZE - 1; x += 1) {
        const a = z * TERRAIN_SIZE + x;
        const b = a + 1;
        const c = a + TERRAIN_SIZE;
        const d = c + 1;
        indices.push(a, c, b, b, c, d);
      }
    }
    const next = new THREE.BufferGeometry();
    next.setAttribute("position", new THREE.BufferAttribute(positions, 3));
    next.setIndex(indices);
    next.computeVertexNormals();
    next.computeBoundingSphere();
    return next;
  }, [heights]);

  useEffect(() => () => geometry.dispose(), [geometry]);
  const material = useMemo(() => createGroundMaterial(theme), [theme]);
  useEffect(() => () => material.dispose(), [material]);

  return (
    <mesh
      geometry={geometry}
      material={material}
      castShadow
      receiveShadow
      onPointerMove={active ? onPointerMove : undefined}
      onPointerLeave={active ? onPointerLeave : undefined}
      onPointerDown={active ? onPointerDown : undefined}
      onPointerUp={active ? onPointerUp : undefined}
      onClick={onWalk && ((event) => { if (event.delta <= 8) onWalk(event.point.x, event.point.z); })}
    />
  );
}

/**
 * The keyboard grid's focused cell: a sun-yellow ring with a short post, so a sighted keyboard player sees where
 * Enter will land. It breathes gently unless reduced motion is on.
 */
function GridFocusMarker({ point, heights, reducedMotion }: { point: [number, number]; heights: number[]; reducedMotion: boolean }) {
  const group = useRef<THREE.Group>(null);
  const y = sampleTerrainHeight(heights, point[0], point[1]);
  useFrame((state) => {
    if (!group.current || reducedMotion) return;
    const s = 1 + Math.sin(state.clock.elapsedTime * 4) * 0.06;
    group.current.scale.set(s, 1, s);
  });
  return (
    <group ref={group} position={[point[0], Math.max(0.1, y) + 0.05, point[1]]}>
      <mesh rotation-x={-Math.PI / 2}>
        <ringGeometry args={[0.78, 1, 40]} />
        <meshBasicMaterial color={C.focus} transparent opacity={0.95} depthTest={false} />
      </mesh>
      <mesh position-y={0.55}>
        <cylinderGeometry args={[0.05, 0.05, 1.1, 8]} />
        <meshBasicMaterial color={C.focus} depthTest={false} transparent opacity={0.9} />
      </mesh>
    </group>
  );
}

const PULSE_SECONDS = 0.42;
const PULSE_COLOR = { raise: C.brush, lower: C.sageEdge, place: C.blush, erase: C.tidy } as const;

/** Press feedback: a ring that pops out from the changed spot and a clay dab that squashes (raise rises, lower sinks). */
function PressPulseRing({ pulse, heights }: { pulse: PressPulse; heights: number[] }) {
  const ring = useRef<THREE.Mesh>(null);
  const dab = useRef<THREE.Mesh>(null);
  const ringMat = useRef<THREE.MeshBasicMaterial>(null);
  const dabMat = useRef<THREE.MeshStandardMaterial>(null);
  const start = useRef<number | null>(null);
  const y = sampleTerrainHeight(heights, pulse.x, pulse.z);
  useFrame((state) => {
    if (start.current === null) start.current = state.clock.elapsedTime;
    const t = Math.min(1, (state.clock.elapsedTime - start.current) / PULSE_SECONDS);
    const ease = 1 - (1 - t) ** 3;
    if (ring.current) ring.current.scale.setScalar(0.5 + ease * (pulse.kind === "erase" ? 0.7 : 1.3));
    if (ringMat.current) ringMat.current.opacity = 0.85 * (1 - t);
    if (dab.current) {
      // Squash and stretch: wide and flat at the press, then springs back as it fades.
      const squash = Math.sin(t * Math.PI);
      const lift = pulse.kind === "raise" ? squash * 0.35 : pulse.kind === "lower" ? -squash * 0.2 : squash * 0.15;
      dab.current.scale.set(0.55 + squash * 0.35, 0.18 + (1 - squash) * 0.22, 0.55 + squash * 0.35);
      dab.current.position.y = 0.06 + lift;
    }
    if (dabMat.current) dabMat.current.opacity = 0.7 * (1 - t);
  });
  return (
    <group position={[pulse.x, Math.max(0.1, y) + 0.04, pulse.z]}>
      <mesh ref={ring} rotation-x={-Math.PI / 2}>
        <ringGeometry args={[0.7, 0.9, 36]} />
        <meshBasicMaterial ref={ringMat} color={PULSE_COLOR[pulse.kind]} transparent opacity={0.85} depthWrite={false} />
      </mesh>
      <mesh ref={dab}>
        <sphereGeometry args={[0.6, 16, 10]} />
        <meshStandardMaterial ref={dabMat} color={PULSE_COLOR[pulse.kind]} transparent opacity={0.7} depthWrite={false} {...CLAY} />
      </mesh>
    </group>
  );
}

/** A freshly placed decoration pops in with a small overshoot (0.6 -> 1.12 -> 1). */
function PopIn({ children, position }: { children: ReactNode; position: [number, number, number] }) {
  const group = useRef<THREE.Group>(null);
  const start = useRef<number | null>(null);
  useFrame((state) => {
    if (!group.current) return;
    if (start.current === null) start.current = state.clock.elapsedTime;
    const t = Math.min(1, (state.clock.elapsedTime - start.current) / 0.32);
    const s = t < 0.6 ? 0.6 + (t / 0.6) * 0.52 : 1.12 - ((t - 0.6) / 0.4) * 0.12;
    // Squashed a little while it grows, upright once it settles.
    group.current.scale.set(s, t < 0.6 ? s * 0.85 : s, s);
  });
  return (
    <group ref={group} position={position} scale={0.6}>
      {children}
    </group>
  );
}

function DecorationModel({ decoration, heights, popIn, models, coarse, still }: { decoration: Decoration; heights: number[]; popIn: boolean; models: IsleModels; coarse: boolean; still: boolean }) {
  const y = sampleTerrainHeight(heights, decoration.x, decoration.z);
  const position: [number, number, number] = [decoration.x, y, decoration.z];
  const shape = <DecorationShape decoration={decoration} models={models} coarse={coarse} still={still} />;
  return popIn ? <PopIn position={position}>{shape}</PopIn> : <group position={position}>{shape}</group>;
}

const WISH_ICON = { tree: TreePine, flowers: Flower2, bench: Armchair } as const;

/** The glowing spot a neighbour asked for: a ring on the ground and a soft column of light. Pressing any part of it grants the wish. */
function WishMark({ wish, heights, still, onPress }: { wish: IsleWish; heights: number[]; still: boolean; onPress?: () => void }) {
  const ring = useRef<THREE.Group>(null);
  const y = sampleTerrainHeight(heights, wish.x, wish.z);
  useFrame((state) => {
    if (!ring.current || still) return;
    ring.current.scale.setScalar(1 + Math.sin(state.clock.elapsedTime * 3.2) * 0.09);
  });
  return (
    <group position={[wish.x, Math.max(0.15, y) + 0.07, wish.z]}>
      <group ref={ring}>
        <mesh rotation-x={-Math.PI / 2} renderOrder={3}>
          <ringGeometry args={[0.6, 0.78, 44]} />
          <meshBasicMaterial color={C.focus} transparent opacity={0.95} depthTest={false} toneMapped={false} />
        </mesh>
        <mesh rotation-x={-Math.PI / 2} renderOrder={2}>
          <circleGeometry args={[0.6, 36]} />
          <meshBasicMaterial color={C.sparkle} transparent opacity={0.42} depthTest={false} toneMapped={false} />
        </mesh>
      </group>
      <mesh
        position-y={1}
        onPointerDown={onPress && ((event) => {
          event.stopPropagation();
          onPress();
        })}
      >
        <cylinderGeometry args={[0.95, 0.95, 2.2, 12]} />
        <meshBasicMaterial transparent opacity={0} depthWrite={false} />
      </mesh>
      <mesh position-y={1.1}>
        <cylinderGeometry args={[0.62, 0.5, 2.2, 28, 1, true]} />
        <meshBasicMaterial color={C.sparkle} transparent opacity={0.2} depthWrite={false} side={THREE.DoubleSide} toneMapped={false} />
      </mesh>
    </group>
  );
}
