import { Html, Sparkles } from "@react-three/drei";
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
  sampleTerrainHeight,
  storeMallowIsle,
  terrainWorldPosition,
  type Decoration,
  type IsleActionResult,
  type IsleTool,
  type MallowIsleSave,
  type PlayerPose,
} from "../../lib/games/mallow-isle";
import { freshVariant } from "../../lib/games/stage-variety";
import { MALLOW_ART } from "../../lib/games/mallow-isle-art";
import { ISLE_GRID_START, isleCellWorld, type IsleCell } from "../../lib/games/mallow-isle-grid";
import {
  COTTAGE_SPOT,
  NEIGHBOUR_HOME,
  isleWishGranted,
  isleWishText,
  loadWishCount,
  makeIsleWish,
  storeWishCount,
  type IsleWish,
  type Neighbour,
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

export default function MallowIsleScene({ copy, audioEnabled, onToggleAudio, locale = "en" }: Props) {
  // The island comes back from oiyo:mallow-isle:v1 on mount; goal progress from stage-progress below.
  const [save, setSave] = useState<MallowIsleSave>(() => {
    if (typeof window === "undefined") return createDefaultMallowSave();
    return loadMallowIsle();
  });
  // A first-time player starts with the thing the fox asks for in hand: one press on the mark and it blooms.
  const [tool, setTool] = useState<ToolId>(() => (typeof window !== "undefined" && loadWishCount() === 0 ? "flowers" : "roam"));
  const [notice, setNotice] = useState<{ text: string; blocked: boolean } | null>(null);
  const [clockMinutes, setClockMinutes] = useState(9 * 60 + 20);
  const [lastSaved, setLastSaved] = useState(false);
  const coarse = useCoarsePointer();
  const movement = useRef<Movement>({ x: 0, z: 0 });
  const cameraControls = useRef<CameraControls>({ yaw: -0.62, pitch: 0.12, distance: 8.6 });
  const dragRef = useRef<{ id: number; x: number; y: number } | null>(null);
  const idRef = useRef(0);
  const lastShapeRef = useRef(0);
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
  const pose = useRef<PlayerPose>({ x: 0, z: 5.1, heading: Math.PI });
  const [wishCount, setWishCount] = useState(loadWishCount);
  const [happy, setHappy] = useState<{ who: Neighbour; at: number } | null>(null);
  const wish = useMemo(
    // The mark stays put while other things are placed or tidied; a new one is made only after a thank-you.
    () => makeIsleWish(saveRef.current.decorations, wishCount),
    [wishCount],
  );
  const wishRef = useRef(wish);
  wishRef.current = wish;
  // On a narrow phone screen the first mark would sit off to the side: open facing it.
  useEffect(() => {
    if (!coarse || !wishRef.current || wishRef.current.number > 0) return;
    cameraControls.current.yaw = yawToward(pose.current, wishRef.current, true);
    cameraControls.current.distance = 9.6;
  }, [coarse]);

  // Island goals (2026-11-22): 20 stages in order on top of the sandbox.
  const goalText = isleGoalText(locale);
  const [clearedGoals, setClearedGoals] = useState<number[]>([]);
  const [goalsLoaded, setGoalsLoaded] = useState(false);
  // The goal-clear card: which goal was reached (indie bar 4). Null while building.
  const [clearCard, setClearCard] = useState<{ index: number; all: boolean } | null>(null);
  useEffect(() => {
    setClearedGoals(loadClearedStages(ISLE_GOAL_SLUG, ISLE_GOAL_COUNT));
    setGoalsLoaded(true);
  }, []);
  const allGoalsDone = clearedGoals.length >= ISLE_GOAL_COUNT;
  const goalIndex = nextOpenStage(clearedGoals, ISLE_GOAL_COUNT);
  const goal = ISLE_GOALS[goalIndex];
  const goalValue = isleGoalValue(save, goal.metric);
  useEffect(() => {
    if (!goalsLoaded) return;
    const index = nextIsleGoalToClear(clearedGoals, save);
    if (index < 0) return;
    const next = markStageCleared(ISLE_GOAL_SLUG, index, ISLE_GOAL_COUNT);
    setClearedGoals(next);
    const all = next.length >= ISLE_GOAL_COUNT;
    setClearCard({ index, all });
    setNotice(null);
    hitstop.trigger(JUICE.hitstop.boss);
    if (all) sfxRef.current?.allGoals();
    else sfxRef.current?.goal();
    hapticsRef.current?.fire(all ? "win" : "success");
  }, [save, clearedGoals, goalsLoaded, hitstop]);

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
    const placedId = `mallow-${use}-${Date.now()}-${idRef.current++}`;
    const outcome = applyIsleTool(saveRef.current, use, x, z, placedId);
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
        setNotice({ text: wishText.thanks(wishText.names[asked.who]), blocked: false });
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
  }, [copy.notices, tool, wishText]);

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
    setSave(createDefaultMallowSave(freshVariant()));
    setWishCount(0);
    storeWishCount(0);
    setTool("flowers");
  }, [copy.resetConfirm]);

  const beginCameraDrag = useCallback((event: ReactPointerEvent<HTMLDivElement>) => {
    if (tool !== "roam" || (event.target as HTMLElement).tagName !== "CANVAS") return;
    event.currentTarget.setPointerCapture(event.pointerId);
    dragRef.current = { id: event.pointerId, x: event.clientX, y: event.clientY };
  }, [tool]);
  const moveCamera = useCallback((event: ReactPointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current;
    if (!drag || drag.id !== event.pointerId) return;
    cameraControls.current.yaw -= (event.clientX - drag.x) * 0.006;
    cameraControls.current.pitch = THREE.MathUtils.clamp(
      cameraControls.current.pitch + (event.clientY - drag.y) * 0.003,
      0.08,
      0.42,
    );
    drag.x = event.clientX;
    drag.y = event.clientY;
  }, []);
  const endCameraDrag = useCallback(() => {
    dragRef.current = null;
  }, []);
  const zoomCamera = useCallback((event: ReactWheelEvent<HTMLDivElement>) => {
    cameraControls.current.distance = THREE.MathUtils.clamp(
      cameraControls.current.distance + event.deltaY * 0.01,
      5.8,
      12.5,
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
  const containerRef = useRef<HTMLDivElement>(null);
  const [shareCardCopied, setShareCardCopied] = useState(false);

  const handleShareCard = useCallback(async () => {
    if (containerRef.current) {
      celebrate(containerRef.current, { preset: "leaves" });
    }
    const canvas = createShareCardCanvas({
      title: "Mallow Isle 3D",
      subtitle: `${copy.islandName} · ${copy.cozy} ${save.cozy}%`,
      score: `${copy.cozy} ${save.cozy}%`,
      slug: "mallow-isle",
      customStats: [
        { label: "DECORATIONS", value: goalText.decorations(save.decorations.length) },
        { label: "GOALS", value: `${clearedGoals.length}/${ISLE_GOAL_COUNT}` },
        { label: "TIME", value: `${hour}:${minute}` },
      ],
    });
    const ok = await copyShareCardToClipboard(canvas);
    if (ok) {
      setShareCardCopied(true);
      setTimeout(() => setShareCardCopied(false), 2000);
    } else {
      downloadShareCard(canvas, `mallow-isle-cozy${save.cozy}.png`);
    }
  }, [copy.cozy, copy.islandName, goalText, clearedGoals.length, hour, minute, save.cozy, save.decorations.length]);

  const lastCozyRef = useRef(save.cozy);
  useEffect(() => {
    if (save.cozy > lastCozyRef.current && containerRef.current) {
      celebrate(containerRef.current, { preset: "leaves" });
    }
    lastCozyRef.current = save.cozy;
  }, [save.cozy]);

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
        camera={{ fov: 48, near: 0.08, far: 180, position: [5, 5, 9] }}
        gl={{ antialias: true, alpha: false, powerPreference: coarse ? "default" : "high-performance" }}
        onCreated={({ gl }) => {
          gl.outputColorSpace = THREE.SRGBColorSpace;
          gl.toneMapping = THREE.ACESFilmicToneMapping;
          gl.toneMappingExposure = 1.08;
          gl.shadowMap.type = THREE.PCFSoftShadowMap;
        }}
      >
        <MallowWorld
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
          wish={wish}
          happy={happy}
        />
      </Canvas>

      <MallowIsleGrid
        locale={locale}
        save={save}
        tool={tool === "roam" ? null : tool}
        focus={gridCell}
        onFocusCell={focusGridCell}
        act={gridAct}
        resultText={gridResultText}
      />

      <div className="pointer-events-none absolute inset-0 border-12 border-(--mi-cream) opacity-10" />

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
          <button
            type="button"
            onClick={handleShareCard}
            className={`grid size-11 place-items-center transition hover:brightness-105 ${PAPER}`}
            aria-label={shareCardCopied ? goalText.copied : goalText.share}
            title={shareCardCopied ? goalText.copied : goalText.share}
          >
            {shareCardCopied ? <Check className="size-5 text-(--mi-sage-edge)" /> : <Share2 className="size-5" />}
          </button>
          <button
            type="button"
            onClick={onToggleAudio}
            className={`grid size-11 place-items-center transition hover:brightness-105 ${PAPER}`}
            aria-label={audioEnabled ? copy.soundOff : copy.soundOn}
            title={audioEnabled ? copy.soundOff : copy.soundOn}
          >
            {audioEnabled ? <Volume2 className="size-5" /> : <VolumeX className="size-5" />}
          </button>
          <button
            type="button"
            onClick={reset}
            className={`grid size-11 place-items-center transition hover:brightness-105 ${PAPER}`}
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

      {coarse && (
        <div className="pointer-events-auto absolute bottom-29.5 left-3 z-30 grid grid-cols-3 gap-1 sm:bottom-26">
          <span />
          <MoveButton label="↑" onChange={(value) => setMovement("z", value)} />
          <span />
          <MoveButton label="←" onChange={(value) => setMovement("x", -value)} />
          <MoveButton label="↓" onChange={(value) => setMovement("z", -value)} />
          <MoveButton label="→" onChange={(value) => setMovement("x", value)} />
        </div>
      )}

      <div className="pointer-events-auto absolute inset-x-2 bottom-2 z-30 flex items-end justify-center sm:inset-x-5 sm:bottom-5">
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
      </div>

      <div className={`pointer-events-none absolute bottom-28 right-3 sm:bottom-23 z-20 flex items-center gap-1 text-xs font-bold text-white transition-opacity ${lastSaved ? "opacity-100" : "opacity-0"}`}>
        <Save className="size-3" aria-hidden="true" /> {copy.saved}
      </div>
    </div>
  );
}

function MoveButton({ label, onChange }: { label: string; onChange: (value: number) => void }) {
  return (
    <button
      type="button"
      className={`grid size-12 place-items-center text-lg font-black ${PAPER}`}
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
  happy: { who: Neighbour; at: number } | null;
  /** The keyboard grid's focused cell on the island, or null when the grid does not have focus. */
  focusPoint: [number, number] | null;
  pulse: PressPulse | null;
}

function MallowWorld({ save, tool, movement, cameraControls, actAt, coarse, hitstop, focusPoint, pulse, pose, wish, happy }: WorldProps) {
  const { camera, scene } = useThree();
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
    scene.background = new THREE.Color(C.sky);
    scene.fog = new THREE.Fog(C.haze, 30, 130);
  }, [scene]);

  useEffect(() => {
    if (!cursor.current || !hovered) return;
    cursor.current.position.set(
      hovered[0],
      sampleTerrainHeight(save.heights, hovered[0], hovered[1]) + 0.035,
      hovered[1],
    );
  }, [hovered, save.heights]);

  useFrame((state, rawDelta) => {
    // Hit-stop on a goal clear: the rabbit and the camera hold for a beat (off with reduced motion).
    const delta = hitstop.consume(rawDelta * 1000) / 1000;
    if (delta <= 0) return;
    const controls = cameraControls.current;
    const input = movement.current;
    if (!controls || !input) return;
    pose.current = keepOutOfCottage(movePlayer(pose.current, input.x, input.z, controls.yaw, delta));
    const height = sampleTerrainHeight(save.heights, pose.current.x, pose.current.z);
    if (player.current) {
      player.current.position.set(pose.current.x, height + 0.08, pose.current.z);
      player.current.rotation.y = THREE.MathUtils.damp(player.current.rotation.y, pose.current.heading, 12, delta);
      const walking = Math.hypot(input.x, input.z) > 0.01;
      // 2026-09-30 G2: 동작 줄이기면 걷기 들썩임을 뺀다.
      player.current.position.y += walking && !reducedMotion ? Math.abs(Math.sin(state.clock.elapsedTime * 10)) * 0.06 : 0;
    }
    const goal = focusPoint ? { x: focusPoint[0], z: focusPoint[1] } : pose.current;
    const follow = reducedMotion ? 1 : 1 - Math.exp(-delta * 6);
    look.current.x += (goal.x - look.current.x) * follow;
    look.current.z += (goal.z - look.current.z) * follow;
    const lookHeight = sampleTerrainHeight(save.heights, look.current.x, look.current.z);
    cameraPosition.set(
      look.current.x + Math.sin(controls.yaw) * controls.distance,
      lookHeight + 2.8 + controls.pitch * 7,
      look.current.z + Math.cos(controls.yaw) * controls.distance,
    );
    camera.position.lerp(cameraPosition, 1 - Math.exp(-delta * 4.8));
    cameraTarget.set(look.current.x, lookHeight + 1.4, look.current.z);
    camera.lookAt(cameraTarget);
  });

  const updateCursor = (event: ThreeEvent<PointerEvent>) => {
    setHovered([event.point.x, event.point.z]);
    if (pointerDown.current && (tool === "raise" || tool === "lower")) actAt(event.point.x, event.point.z);
  };

  return (
    <>
      <hemisphereLight args={[C.skyLight, C.groundBounce, 1.35]} />
      <directionalLight
        castShadow={!coarse}
        position={[-13, 19, 9]}
        intensity={2.9}
        color={C.sun}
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

      <IsleScenery heights={save.heights} soft={models.soft} coarse={coarse} still={reducedMotion} />

      <TerrainMesh
        heights={save.heights}
        active={tool !== "roam"}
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

      {focusPoint && <GridFocusMarker point={focusPoint} heights={save.heights} reducedMotion={reducedMotion} />}
      {pulse && !reducedMotion && <PressPulseRing key={pulse.id} pulse={pulse} heights={save.heights} />}

      {save.decorations.map((decoration) => (
        <DecorationModel
          key={decoration.id}
          decoration={decoration}
          heights={save.heights}
          popIn={!reducedMotion && pulse?.placedId === decoration.id}
          models={models}
          coarse={coarse}
          still={reducedMotion}
        />
      ))}

      <group ref={player}>
        <ChibiAnimal kind="rabbit" body={C.rabbit[0]} accent={C.rabbit[1]} scale={0.8} />
        {coarse && <BlobShadow size={1.7} />}
      </group>
      {(["fox", "bear", "cat"] as const).map((kind, index) => (
        <WanderingVillager
          key={kind}
          kind={kind}
          heights={save.heights}
          phase={0.3 + index * 2.1}
          coarse={coarse}
          still={reducedMotion}
          wish={wish?.who === kind ? wish : null}
          happyAt={happy?.who === kind ? happy.at : 0}
          player={pose}
        />
      ))}
      {wish && (
        <WishMark
          wish={wish}
          heights={save.heights}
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
  active: boolean;
  onPointerMove: (event: ThreeEvent<PointerEvent>) => void;
  onPointerLeave: () => void;
  onPointerDown: (event: ThreeEvent<PointerEvent>) => void;
  onPointerUp: (event: ThreeEvent<PointerEvent>) => void;
}

function TerrainMesh({
  heights,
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
  const material = useMemo(createGroundMaterial, []);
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

type AnimalKind = "rabbit" | "fox" | "bear" | "cat";

function ChibiAnimal({
  kind,
  body,
  accent,
  scale = 1,
}: {
  kind: AnimalKind;
  body: string;
  accent: string;
  scale?: number;
}) {
  const isRabbit = kind === "rabbit";
  const isBear = kind === "bear";
  return (
    <group scale={scale}>
      <mesh castShadow position-y={0.58} scale={[0.72, 0.9, 0.66]}>
        <sphereGeometry args={[0.62, 28, 20]} />
        <meshStandardMaterial color={body} roughness={0.88} />
      </mesh>
      <mesh castShadow position-y={1.35} scale={[0.88, 0.82, 0.78]}>
        <sphereGeometry args={[0.66, 30, 22]} />
        <meshStandardMaterial color={body} roughness={0.88} />
      </mesh>
      {isRabbit ? (
        <>
          {[-0.28, 0.28].map((x) => (
            <group key={x} position={[x, 2.06, 0]} rotation-z={x * 0.22}>
              <mesh castShadow scale={[0.23, 0.72, 0.22]}>
                <sphereGeometry args={[0.62, 20, 14]} />
                <meshStandardMaterial color={body} roughness={0.9} />
              </mesh>
              <mesh position={[0, 0.05, 0.13]} scale={[0.11, 0.52, 0.05]}>
                <sphereGeometry args={[0.62, 10, 8]} />
                <meshStandardMaterial color={accent} roughness={0.9} />
              </mesh>
            </group>
          ))}
        </>
      ) : (
        [-0.43, 0.43].map((x) => (
          <mesh
            key={x}
            castShadow
            position={[x, isBear ? 1.78 : 1.8, 0]}
            rotation-z={x * (isBear ? 0.1 : 0.85)}
          >
            {isBear ? <sphereGeometry args={[0.23, 12, 10]} /> : <coneGeometry args={[0.24, 0.5, 14]} />}
            <meshStandardMaterial color={body} roughness={0.9} />
          </mesh>
        ))
      )}
      {[-0.24, 0.24].map((x) => (
        <mesh key={x} position={[x, 1.42, 0.56]} scale={[1, 1.18, 0.45]}>
          <sphereGeometry args={[0.068, 12, 10]} />
          <meshStandardMaterial color={C.eye} roughness={0.25} />
        </mesh>
      ))}
      <mesh castShadow position={[0, 0.98, 0.02]} rotation-x={Math.PI / 2 - 0.08} scale={[1, 0.94, 1.25]}>
        <torusGeometry args={[0.36, 0.105, 10, 28]} />
        <meshStandardMaterial color={C.scarf[kind]} roughness={0.95} />
      </mesh>
      <mesh castShadow position={[0.17, 0.82, 0.41]} rotation={[-0.25, 0, 0.3]} scale={[0.11, 0.2, 0.05]}>
        <sphereGeometry args={[1, 12, 8]} />
        <meshStandardMaterial color={C.scarf[kind]} roughness={0.95} />
      </mesh>
      {[-0.37, 0.37].map((x) => (
        <mesh key={`cheek-${x}`} position={[x, 1.24, 0.42]} scale={[1.2, 0.75, 0.5]}>
          <sphereGeometry args={[0.085, 10, 8]} />
          <meshStandardMaterial color={C.blush} roughness={1} />
        </mesh>
      ))}
      {(kind === "rabbit" || kind === "bear") && (
        <mesh castShadow position={[0, 0.42, -0.42]}>
          <sphereGeometry args={[0.17, 12, 10]} />
          <meshStandardMaterial color={body} roughness={0.95} />
        </mesh>
      )}
      <mesh position={[0, 1.22, 0.62]} scale={[1.25, 0.8, 0.7]}>
        <sphereGeometry args={[0.07, 8, 6]} />
        <meshStandardMaterial color={accent} roughness={0.85} />
      </mesh>
      <mesh castShadow position={[-0.28, 0.08, 0.05]} scale={[0.7, 0.38, 0.9]}>
        <sphereGeometry args={[0.34, 12, 8]} />
        <meshStandardMaterial color={body} roughness={0.9} />
      </mesh>
      <mesh castShadow position={[0.28, 0.08, 0.05]} scale={[0.7, 0.38, 0.9]}>
        <sphereGeometry args={[0.34, 12, 8]} />
        <meshStandardMaterial color={body} roughness={0.9} />
      </mesh>
      {(kind === "fox" || kind === "cat") && (
        <mesh castShadow position={[0.56, 0.62, -0.32]} rotation-z={-0.9} scale={[0.4, 0.88, 0.4]}>
          <sphereGeometry args={[0.45, 12, 8]} />
          <meshStandardMaterial color={kind === "fox" ? accent : body} roughness={0.9} />
        </mesh>
      )}
    </group>
  );
}

const WISH_ICON = { tree: TreePine, flowers: Flower2, bench: Armchair } as const;

function WanderingVillager({ kind, heights, phase, coarse, still, wish, happyAt, player }: {
  kind: Neighbour;
  heights: number[];
  phase: number;
  coarse: boolean;
  still: boolean;
  wish: IsleWish | null;
  /** Clock time (performance.now) of the last thank-you; the neighbour hops for a moment after it. */
  happyAt: number;
  player: RefObject<PlayerPose>;
}) {
  const group = useRef<THREE.Group>(null);
  const [homeX, homeZ] = NEIGHBOUR_HOME[kind];
  useFrame((state, delta) => {
    if (!group.current) return;
    const happy = happyAt > 0 && performance.now() - happyAt < 2_600;
    const time = state.clock.elapsedTime * 0.25 + phase;
    const roam = still ? 0 : 1;
    const x = homeX + Math.sin(time) * 0.75 * roam;
    const z = homeZ + Math.cos(time * 0.8) * 0.55 * roam;
    const hop = still ? 0 : happy ? Math.abs(Math.sin(state.clock.elapsedTime * 9)) * 0.42 : Math.abs(Math.sin(time * 8)) * 0.025;
    group.current.position.set(x, sampleTerrainHeight(heights, x, z) + hop, z);
    // A neighbour with a wish, or a happy one, looks at the rabbit; otherwise it looks where it walks.
    const facing = wish || happy
      ? Math.atan2(player.current.x - x, player.current.z - z)
      : Math.atan2(Math.cos(time) * 0.75, -Math.sin(time * 0.8) * 0.44);
    const turn = Math.atan2(Math.sin(facing - group.current.rotation.y), Math.cos(facing - group.current.rotation.y));
    group.current.rotation.y += turn * (still ? 1 : Math.min(1, delta * 5));
  });
  const Icon = wish ? WISH_ICON[wish.want] : null;
  return (
    <group ref={group}>
      <ChibiAnimal kind={kind} body={C[kind][0]} accent={C[kind][1]} scale={0.7} />
      {coarse && <BlobShadow size={1.5} />}
      {Icon && (
        <Html center position={[0, 2.15, 0]} zIndexRange={[15, 0]} pointerEvents="none">
          <span className={`grid size-11 place-items-center rounded-full rounded-bl-none motion-safe:animate-bounce ${PAPER}`} aria-hidden="true">
            <Icon className="size-6 text-(--mi-rose)" strokeWidth={2.4} />
          </span>
        </Html>
      )}
    </group>
  );
}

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
