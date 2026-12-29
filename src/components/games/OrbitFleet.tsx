// 초거대 우주전함 함대 / Orbit Fleet (2026-12-29 · 새 판).
// 기존 public/prototypes/orbit-fleet.html 의 Three.js 1차 프로토타입을 자체 WebGL 2 렌더러 +
// 거리별 LOD 군집 + 12단계 무작위 전술 + 행성 파편 위성 띠 재편 + 감사 통과 12종 효과음·배경음 +
// 끝 화면(점수·등급·같은 판 도전 링크·결과 카드) + 영구 저장으로 새로 만든 판.
import { useCallback, useEffect, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import {
  ChevronLeft,
  Compass,
  Link2,
  Lock,
  Maximize2,
  Minimize2,
  Orbit,
  Play,
  RotateCcw,
  Share2,
  Shield,
  Shuffle,
  Sparkles,
  Star,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { useArcadePortal } from '../../lib/games/arcade-portal';
import { normalizeGameLocale } from '../../lib/games/game-text';
import { createHaptics, readHapticsEnabled, type Haptics } from '../../lib/games/haptics';
import { recordAchievementEvent, recordBest, recordResult } from '../../lib/games/records';
import { usePrefersReducedMotion } from '../../lib/games/reduced-motion';
import { useClipboardShare } from '../../lib/games/use-clipboard-share';
import {
  CAMERA_PRESETS,
  FORMATIONS,
  STAR_FLEET_STAGE_COUNT,
  applyFleetAction,
  bonusSectorAtPulse,
  freshFleetSeed,
  generateStarFleetStage,
  hazardsAtPulse,
  lockedSectorCount,
  replayFleetActions,
  ringCompletionRatio,
  startStarFleetRun,
  type FleetAction,
  type FormationKind,
  type StarFleetRun,
  type StarFleetStageSpec,
} from '../../lib/games/star-fleet';
import { STAR_FLEET_COPY } from '../../lib/games/star-fleet-copy';
import {
  buildChallengeUrl,
  clearedStarFleetStages,
  emptyStarFleetSave,
  loadStarFleetSave,
  parseChallengeParams,
  recordStarFleetClear,
  storeStarFleetSave,
  totalStarFleetStars,
  unlockedStarFleetStage,
  withStarFleetMuted,
  withStarFleetRun,
  type StarFleetSave,
} from '../../lib/games/star-fleet-save';
import { createStarFleetSfx, type StarFleetSfx } from '../../lib/games/star-fleet-sfx';
import type { Locale } from '../../lib/i18n';
import type { OrbitFleetRenderer, RendererTelemetry } from './orbit-fleet/renderer';

const SLUG = 'orbit-fleet';
type View = 'title' | 'play';

const panelSurface = 'rounded-2xl border border-fleet-rim bg-fleet-glass/90 text-fleet-ink shadow-lg backdrop-blur';
const iconBtn =
  'inline-flex size-11 shrink-0 items-center justify-center rounded-xl border border-fleet-rim bg-fleet-glass/85 text-fleet-ink transition-transform active:scale-95 disabled:opacity-40';
const primaryBtn =
  'inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-fleet-cyan px-5 text-sm font-black text-fleet-void shadow transition-transform active:scale-95 disabled:opacity-40';
const secondaryBtn =
  'inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-fleet-rim bg-fleet-glass/90 px-4 text-sm font-bold text-fleet-ink transition-transform active:scale-95 disabled:opacity-40';
const pillOff =
  'inline-flex min-h-11 items-center justify-center gap-1.5 rounded-xl border border-fleet-rim bg-fleet-void/75 px-3 text-xs font-bold text-fleet-dim transition-colors active:scale-95';
const pillOn =
  'inline-flex min-h-11 items-center justify-center gap-1.5 rounded-xl border border-fleet-cyan bg-fleet-cyan px-3 text-xs font-black text-fleet-void transition-colors active:scale-95';

function pickFirstSafeSector(spec: StarFleetStageSpec, run: StarFleetRun): number {
  const hazards = new Set(hazardsAtPulse(spec, run.pulse));
  for (let i = 0; i < spec.sectorCount; i += 1) {
    if (!run.locked[i] && !hazards.has(i)) return i;
  }
  for (let i = 0; i < spec.sectorCount; i += 1) {
    if (!run.locked[i]) return i;
  }
  return 0;
}

export default function OrbitFleet({ locale }: { locale: string }) {
  const lang = normalizeGameLocale(locale) as Locale;
  const c = STAR_FLEET_COPY[lang] ?? STAR_FLEET_COPY.en;
  const { isImmersive, containerRef, togglePortal } = useArcadePortal({ locale: lang });
  const reducedMotion = usePrefersReducedMotion();
  const { shareText: copyChallenge, copied: challengeCopied } = useClipboardShare();
  const { shareText: copyCard, copied: cardCopied } = useClipboardShare();

  const [save, setSave] = useState<StarFleetSave>(emptyStarFleetSave);
  const [view, setView] = useState<View>('title');
  const [spec, setSpec] = useState<StarFleetStageSpec>(() => generateStarFleetStage(1, 137042));
  const [run, setRun] = useState<StarFleetRun>(() => startStarFleetRun(generateStarFleetStage(1, 137042)));
  const [selectedSector, setSelectedSector] = useState(0);
  const [zoom, setZoom] = useState<number>(CAMERA_PRESETS.ring);
  const [telemetry, setTelemetry] = useState<RendererTelemetry | null>(null);
  const [webglFailed, setWebglFailed] = useState(false);
  const [isNewBest, setIsNewBest] = useState(false);
  const [hintText, setHintText] = useState<string>(c.hintReady);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const rendererRef = useRef<OrbitFleetRenderer | null>(null);
  const sfxRef = useRef<StarFleetSfx | null>(null);
  const hapticsRef = useRef<Haptics | null>(null);
  const saveRef = useRef<StarFleetSave>(save);
  const specRef = useRef<StarFleetStageSpec>(spec);
  const runRef = useRef<StarFleetRun>(run);
  const pointersRef = useRef<Map<number, { x: number; y: number }>>(new Map());
  const pinchStartRef = useRef<{ dist: number; zoom: number } | null>(null);
  const dragMovedRef = useRef(false);

  saveRef.current = save;
  specRef.current = spec;
  runRef.current = run;

  const persistSave = useCallback((next: StarFleetSave) => {
    saveRef.current = next;
    setSave(next);
    storeStarFleetSave(next);
  }, []);

  const launchStage = useCallback(
    (stageNum: number, seedNum: number, resumeActions?: readonly FleetAction[]) => {
      const nextSpec = generateStarFleetStage(stageNum, seedNum);
      const replayed = resumeActions ? replayFleetActions(nextSpec, resumeActions) : null;
      const nextRun = replayed && replayed.phase === 'active' ? replayed : startStarFleetRun(nextSpec);
      setSpec(nextSpec);
      setRun(nextRun);
      setSelectedSector(pickFirstSafeSector(nextSpec, nextRun));
      setIsNewBest(false);
      setHintText(c.hintReady);
      setView('play');
      setZoom(CAMERA_PRESETS.ring);
      rendererRef.current?.setZoom(CAMERA_PRESETS.ring);
      sfxRef.current?.select();
      sfxRef.current?.setAmbience(true);
      recordAchievementEvent(SLUG, 'played');
      if (!resumeActions) {
        persistSave(withStarFleetRun(saveRef.current, { stage: nextSpec.stage, seed: nextSpec.seed, actions: [] }));
      }
    },
    [c.hintReady, persistSave],
  );

  // Boot: load persistent save, parse ?stage=&seed= challenge link, mount WebGL2 engine.
  useEffect(() => {
    const loaded = loadStarFleetSave();
    setSave(loaded);
    saveRef.current = loaded;

    const sfx = createStarFleetSfx();
    sfx.setMuted(loaded.muted);
    sfxRef.current = sfx;
    hapticsRef.current = createHaptics({ enabled: readHapticsEnabled() });

    const linked = parseChallengeParams(window.location.search);
    if (linked.stage !== null && linked.seed !== null) {
      const s = generateStarFleetStage(linked.stage, linked.seed);
      const r = startStarFleetRun(s);
      setSpec(s);
      setRun(r);
      setSelectedSector(pickFirstSafeSector(s, r));
      setView('play');
    } else {
      const startStage = unlockedStarFleetStage(loaded);
      const previewSpec = generateStarFleetStage(startStage, freshFleetSeed());
      setSpec(previewSpec);
      setRun(startStarFleetRun(previewSpec));
    }

    recordAchievementEvent(SLUG, 'opened');

    let dead = false;
    const canvas = canvasRef.current;
    if (canvas) {
      void (async () => {
        try {
          const { OrbitFleetRenderer: RendererClass } = await import('./orbit-fleet/renderer');
          const isMobile =
            window.matchMedia?.('(pointer: coarse)').matches || (navigator.hardwareConcurrency ?? 8) <= 4;
          const instance = await RendererClass.create({
            canvas,
            isMobile,
            reducedMotion,
            onTelemetry: (t) => {
              if (!dead) setTelemetry(t);
            },
            onLodChange: () => {
              if (!dead) sfxRef.current?.zoomTick();
            },
          });
          if (dead) {
            instance?.dispose();
            return;
          }
          if (!instance) {
            setWebglFailed(true);
            return;
          }
          rendererRef.current = instance;
          instance.syncState(specRef.current, runRef.current, 0);
          instance.setZoom(CAMERA_PRESETS.ring);
          instance.start();
        } catch {
          if (!dead) setWebglFailed(true);
        }
      })();
    }

    const onResize = () => rendererRef.current?.resize();
    window.addEventListener('resize', onResize);
    return () => {
      dead = true;
      window.removeEventListener('resize', onResize);
      rendererRef.current?.dispose();
      rendererRef.current = null;
      sfxRef.current?.close();
    };
  }, [reducedMotion]);

  // Keep WebGL2 renderer synced whenever stage, run, or selected sector changes.
  useEffect(() => {
    rendererRef.current?.syncState(spec, run, selectedSector);
  }, [spec, run, selectedSector]);

  useEffect(() => {
    requestAnimationFrame(() => rendererRef.current?.resize());
  }, [isImmersive, view]);

  const executeAction = useCallback(
    (action: FleetAction) => {
      const curSpec = specRef.current;
      const curRun = runRef.current;
      const next = applyFleetAction(curSpec, curRun, action);
      if (next === curRun) {
        sfxRef.current?.deny();
        hapticsRef.current?.fire('fail');
        return;
      }

      setRun(next);
      setSelectedSector(pickFirstSafeSector(curSpec, next));

      const sfx = sfxRef.current;
      const hap = hapticsRef.current;

      if (next.lastEvent === 'formation_shift') {
        sfx?.formation(FORMATIONS.indexOf(next.formation));
        hap?.fire('tap');
      } else if (next.lastEvent === 'sector_locked') {
        sfx?.deploy();
        sfx?.ringLock();
        hap?.fire('place');
        setHintText(c.hintReady);
      } else if (next.lastEvent === 'harmonic_lock') {
        sfx?.deploy();
        sfx?.ringLock();
        hap?.fire('success');
        setHintText(c.hintHarmonic);
      } else if (next.lastEvent === 'overcharge_lock') {
        sfx?.deploy();
        sfx?.overcharge();
        hap?.fire('combo');
        setHintText(c.hintOvercharge);
      } else if (next.lastEvent === 'hazard_hit') {
        sfx?.shearHit();
        hap?.fire('fail');
        setHintText(c.hintHazard);
      } else if (next.lastEvent === 'mismatch_bounce') {
        sfx?.deny();
        sfx?.shearHit();
        hap?.fire('fail');
        setHintText(c.hintMismatch);
      } else if (next.lastEvent === 'stabilized') {
        sfx?.select();
        hap?.fire('tap');
        setHintText(c.hintStabilized);
      } else if (next.lastEvent === 'ring_complete') {
        sfx?.ringComplete();
        window.setTimeout(() => sfxRef.current?.fracture(), 260);
        window.setTimeout(() => sfxRef.current?.clear(), 850);
        hap?.fire('win');
        setHintText(c.hintRingComplete);
        // Pull camera smoothly to ring-to-system vantage so player watches the satellite belt form!
        setZoom(0.62);
        rendererRef.current?.setZoom(0.62);

        const prevBest = saveRef.current.bestScore[curSpec.stage - 1] ?? 0;
        const beatBest = next.score > prevBest;
        setIsNewBest(beatBest);

        const updated = recordStarFleetClear(
          saveRef.current,
          curSpec.stage,
          Math.max(1, next.stars) as 1 | 2 | 3,
          next.score,
          next.rank,
        );
        persistSave(updated);
        recordResult(SLUG, 'w');
        recordAchievementEvent(SLUG, 'cleared');
        recordBest(
          SLUG,
          totalStarFleetStars(updated),
          'score',
          `${clearedStarFleetStages(updated)}/${STAR_FLEET_STAGE_COUNT}`,
        );
        return;
      } else if (next.lastEvent === 'failed') {
        sfx?.fail();
        hap?.fire('fail');
        persistSave(withStarFleetRun(saveRef.current, null));
        recordResult(SLUG, 'l');
        return;
      }

      if (next.phase === 'active') {
        persistSave(withStarFleetRun(saveRef.current, { stage: curSpec.stage, seed: curSpec.seed, actions: next.actions }));
      }
    },
    [c, persistSave],
  );

  const handleZoomChange = useCallback((nextZoom: number) => {
    const clamped = Math.max(0, Math.min(1, nextZoom));
    setZoom(clamped);
    rendererRef.current?.setZoom(clamped);
  }, []);

  const toggleMute = useCallback(() => {
    const nextMuted = !saveRef.current.muted;
    sfxRef.current?.setMuted(nextMuted);
    persistSave(withStarFleetMuted(saveRef.current, nextMuted));
  }, [persistSave]);

  // Pointer orbit, 2-finger pinch zoom, and tap-to-pick ring sector directly on 3D canvas
  const onCanvasPointerDown = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    pointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    dragMovedRef.current = false;
    if (pointersRef.current.size === 2) {
      const [a, b] = [...pointersRef.current.values()];
      pinchStartRef.current = { dist: Math.hypot(a!.x - b!.x, a!.y - b!.y), zoom };
    }
  };

  const onCanvasPointerMove = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    const prev = pointersRef.current.get(e.pointerId);
    if (!prev) return;
    const dx = e.clientX - prev.x;
    const dy = e.clientY - prev.y;
    pointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });

    if (pointersRef.current.size === 2 && pinchStartRef.current) {
      const [a, b] = [...pointersRef.current.values()];
      const curDist = Math.hypot(a!.x - b!.x, a!.y - b!.y);
      const delta = (pinchStartRef.current.dist - curDist) / 280;
      handleZoomChange(pinchStartRef.current.zoom + delta);
      dragMovedRef.current = true;
      return;
    }

    if (Math.abs(dx) + Math.abs(dy) > 3) dragMovedRef.current = true;
    rendererRef.current?.orbitCamera(-dx * 0.0065, dy * 0.0055);
  };

  const onCanvasPointerUp = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    pointersRef.current.delete(e.pointerId);
    if (pointersRef.current.size < 2) pinchStartRef.current = null;
    if (!dragMovedRef.current && view === 'play' && runRef.current.phase === 'active') {
      const picked = rendererRef.current?.pickSector(e.clientX, e.clientY);
      if (picked !== null && picked !== undefined && !runRef.current.locked[picked]) {
        setSelectedSector(picked);
        sfxRef.current?.select();
      }
    }
  };

  // Keyboard shortcuts for desktop accessibility
  useEffect(() => {
    if (view !== 'play') return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const el = e.target as HTMLElement | null;
      if (el && /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName)) return;
      const k = e.key.toLowerCase();
      if (k === '1') executeAction({ type: 'formation', formation: 'equatorial' });
      else if (k === '2') executeAction({ type: 'formation', formation: 'polar' });
      else if (k === '3') executeAction({ type: 'formation', formation: 'cross' });
      else if (k === 'arrowright' || k === 'd') {
        setSelectedSector((s) => (s + 1) % specRef.current.sectorCount);
        sfxRef.current?.select();
      } else if (k === 'arrowleft' || k === 'a') {
        setSelectedSector((s) => (s - 1 + specRef.current.sectorCount) % specRef.current.sectorCount);
        sfxRef.current?.select();
      } else if (k === ' ' || k === 'enter') {
        if (el?.tagName === 'BUTTON') return;
        executeAction({ type: 'deploy', sector: selectedSector });
      } else if (k === 'h') executeAction({ type: 'stabilize' });
      else if (k === 'm') toggleMute();
      else if (k === 'r') launchStage(specRef.current.stage, specRef.current.seed);
      else if (k === '-') handleZoomChange(zoom + 0.14);
      else if (k === '=' || k === '+') handleZoomChange(zoom - 0.14);
      else return;
      e.preventDefault();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [executeAction, handleZoomChange, launchStage, selectedSector, toggleMute, view, zoom]);

  const nowHazards = useMemo(() => new Set(hazardsAtPulse(spec, run.pulse)), [spec, run.pulse]);
  const nextHazards = useMemo(() => new Set(hazardsAtPulse(spec, run.pulse + 1)), [spec, run.pulse]);
  const bonusIdx = useMemo(() => bonusSectorAtPulse(spec, run.pulse), [spec, run.pulse]);
  const lockedCount = lockedSectorCount(run);
  const pct = Math.round(ringCompletionRatio(run) * 100);
  const unlockedMax = unlockedStarFleetStage(save);
  const canResumeSaved = save.run !== null && save.run.actions.length > 0;

  const challengeUrl = useMemo(() => {
    if (typeof window === 'undefined') return `https://game.oiyo.net/${lang}/orbit-fleet/?stage=${spec.stage}&seed=${spec.seed}`;
    return buildChallengeUrl(window.location.origin, window.location.pathname, spec.stage, spec.seed);
  }, [lang, spec.stage, spec.seed]);

  const handleCopyChallenge = () => {
    sfxRef.current?.select();
    void copyChallenge(challengeUrl);
  };

  const handleCopyResultCard = () => {
    sfxRef.current?.select();
    const starText = '★'.repeat(run.stars) + '☆'.repeat(3 - run.stars);
    void copyCard(
      c.shareCardText({
        stage: spec.stage,
        seed: spec.seed,
        rank: run.rank,
        stars: starText,
        score: run.score,
        ships: run.ships,
        url: challengeUrl,
      }),
    );
  };

  const selectedSpec = spec.sectors[selectedSector];
  const selectedIsLocked = run.locked[selectedSector] === true;
  const selectedIsHazard = nowHazards.has(selectedSector);

  return (
    <div ref={containerRef} className={isImmersive ? 'arcade-shell flex h-dvh flex-col bg-fleet-void text-fleet-ink' : 'flex flex-col gap-3'}>
      {/* 3D WebGL2 Stage + Overlays */}
      <div
        className={`orbit-fleet-stage relative overflow-hidden rounded-2xl border border-fleet-rim bg-fleet-void text-fleet-ink ${isImmersive ? 'orbit-fleet-stage-full flex-1 rounded-none border-0' : ''}`}
      >
        <canvas
          ref={canvasRef}
          className="h-full w-full touch-none block"
          onPointerDown={onCanvasPointerDown}
          onPointerMove={onCanvasPointerMove}
          onPointerUp={onCanvasPointerUp}
          onPointerCancel={onCanvasPointerUp}
          onWheel={(e) => {
            e.preventDefault();
            handleZoomChange(zoom + e.deltaY * 0.0008);
          }}
        />

        {webglFailed && (
          <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center bg-fleet-void/90 p-6 text-center">
            <Orbit className="mb-2 size-10 text-fleet-cyan" />
            <p className="text-base font-black text-fleet-ink">{c.webglFallbackTitle}</p>
            <p className="mt-1 max-w-sm text-xs text-fleet-dim">{c.webglFallbackBody}</p>
          </div>
        )}

        {/* Top Bar (shared across Title & Play; flat single-layer chips) */}
        <div className="pointer-events-none absolute inset-x-0 top-0 flex items-start justify-between gap-2 p-3">
          <div className="pointer-events-auto flex flex-wrap items-center gap-2">
            {view === 'play' && (
              <button
                type="button"
                className={iconBtn}
                onClick={() => {
                  sfxRef.current?.select();
                  setView('title');
                }}
                aria-label={c.backToMap}
              >
                <ChevronLeft className="size-5" />
              </button>
            )}
            <div className="rounded-xl border border-fleet-rim bg-fleet-glass/85 px-3 py-2 backdrop-blur">
              <div className="flex items-center gap-2 text-xs font-black tracking-wide text-fleet-ink">
                <span>{view === 'play' ? `${c.stageLabel(spec.stage)} · ${c.chapters[spec.chapter]}` : c.title}</span>
                {view === 'play' && <span className="text-fleet-dim">{c.seedLabel(spec.seed)}</span>}
              </div>
              {view === 'play' && (
                <div className="mt-1 flex items-center gap-2 text-xs font-semibold tabular-nums text-fleet-dim">
                  <span className="text-fleet-cyan">{c.shipsUnit(run.ships.toLocaleString(lang))}</span>
                  <span>·</span>
                  <span>{c.ringProgress(pct, lockedCount, spec.sectorCount)}</span>
                </div>
              )}
            </div>
          </div>

          <div className="pointer-events-auto flex items-center gap-1.5">
            {telemetry && (
              <div className="hidden rounded-xl border border-fleet-rim bg-fleet-glass/85 px-2.5 py-2 text-xs font-semibold tabular-nums text-fleet-dim backdrop-blur sm:block">
                <span className="text-fleet-ink">{c.lodLabels[telemetry.lodLabel]}</span>
                {' · '}
                {telemetry.lodTier === 2
                  ? c.lodInstances(telemetry.renderedInstances, telemetry.logicalShips)
                  : `${telemetry.fps} FPS`}
              </div>
            )}
            <button
              type="button"
              className={iconBtn}
              onClick={toggleMute}
              aria-label={save.muted ? c.unmute : c.mute}
              aria-pressed={save.muted}
            >
              {save.muted ? <VolumeX className="size-5" /> : <Volume2 className="size-5" />}
            </button>
            <button
              type="button"
              className={iconBtn}
              onClick={togglePortal}
              aria-label={isImmersive ? c.exitFullscreen : c.fullscreen}
            >
              {isImmersive ? <Minimize2 className="size-5" /> : <Maximize2 className="size-5" />}
            </button>
          </div>
        </div>

        {/* Continuous Close-to-Star-System Camera Control (always accessible during play) */}
        {view === 'play' && (
          <div className="pointer-events-auto absolute right-3 top-18 flex flex-col items-end gap-1.5 sm:top-20">
            <div className="rounded-xl border border-fleet-rim bg-fleet-glass/85 px-3 py-2 backdrop-blur">
              <div className="flex items-center justify-between gap-2 text-xs font-bold text-fleet-dim">
                <span className="inline-flex items-center gap-1">
                  <Compass className="size-3.5 text-fleet-cyan" />
                  {c.cameraTitle}
                </span>
                <span className="tabular-nums text-fleet-ink">
                  {telemetry ? `${telemetry.cameraDistance}u` : `${Math.round(zoom * 100)}%`}
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={100}
                step={1}
                value={Math.round(zoom * 100)}
                aria-label={c.cameraTitle}
                onChange={(e) => handleZoomChange(Number(e.target.value) / 100)}
                className="orbit-fleet-zoom mt-1.5 w-36 sm:w-44"
              />
              <div className="mt-1.5 flex items-center gap-1">
                <button
                  type="button"
                  className={zoom < 0.25 ? 'rounded-lg bg-fleet-cyan px-2 py-1 text-xs font-black text-fleet-void' : 'rounded-lg bg-fleet-void/70 px-2 py-1 text-xs font-semibold text-fleet-dim'}
                  onClick={() => handleZoomChange(CAMERA_PRESETS.closeup)}
                >
                  {c.cameraClose}
                </button>
                <button
                  type="button"
                  className={zoom >= 0.25 && zoom < 0.72 ? 'rounded-lg bg-fleet-cyan px-2 py-1 text-xs font-black text-fleet-void' : 'rounded-lg bg-fleet-void/70 px-2 py-1 text-xs font-semibold text-fleet-dim'}
                  onClick={() => handleZoomChange(CAMERA_PRESETS.ring)}
                >
                  {c.cameraRing}
                </button>
                <button
                  type="button"
                  className={zoom >= 0.72 ? 'rounded-lg bg-fleet-cyan px-2 py-1 text-xs font-black text-fleet-void' : 'rounded-lg bg-fleet-void/70 px-2 py-1 text-xs font-semibold text-fleet-dim'}
                  onClick={() => handleZoomChange(CAMERA_PRESETS.system)}
                >
                  {c.cameraSystem}
                </button>
              </div>
            </div>
          </div>
        )}

        {/* TITLE & 12-STAGE SECTOR MAP OVERLAY (Single flat panel, zero card-in-card) */}
        {view === 'title' && (
          <div className="absolute inset-0 flex items-end justify-center p-3 sm:items-center sm:p-6">
            <div className={`${panelSurface} w-full max-w-xl p-4 sm:p-6`}>
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <h1 className="text-xl font-black tracking-tight text-fleet-ink sm:text-2xl">{c.title}</h1>
                <span className="text-xs font-bold text-fleet-gold">
                  ★ {totalStarFleetStars(save)} / {STAR_FLEET_STAGE_COUNT * 3} · {c.beltsFormedCount(save.beltsFormed)}
                </span>
              </div>
              <p className="mt-1.5 text-sm leading-relaxed text-fleet-dim">{c.subtitle}</p>

              <div className="mt-4 flex flex-wrap gap-2">
                {canResumeSaved && save.run && (
                  <button
                    type="button"
                    className={primaryBtn}
                    onClick={() => launchStage(save.run!.stage, save.run!.seed, save.run!.actions)}
                  >
                    <Play className="size-4" />
                    {c.resumeBtn} ({c.stageLabel(save.run.stage)})
                  </button>
                )}
                <button
                  type="button"
                  className={canResumeSaved ? secondaryBtn : primaryBtn}
                  onClick={() => launchStage(unlockedMax, freshFleetSeed())}
                >
                  <Play className="size-4" />
                  {c.startBtn} · {c.stageLabel(unlockedMax)}
                </button>
              </div>

              {/* 12 Escalating Stages Grid */}
              <div className="mt-4 border-t border-fleet-rim pt-3">
                <p className="mb-2 text-xs font-bold text-fleet-dim">{c.stageSelect}</p>
                <div className="grid grid-cols-4 gap-1.5 sm:grid-cols-6">
                  {Array.from({ length: STAR_FLEET_STAGE_COUNT }, (_, idx) => {
                    const n = idx + 1;
                    const open = n <= unlockedMax;
                    const stars = save.stars[idx] ?? 0;
                    const rank = save.bestRank[idx];
                    return (
                      <button
                        key={n}
                        type="button"
                        disabled={!open}
                        onClick={() => launchStage(n, freshFleetSeed())}
                        className={
                          open
                            ? 'flex min-h-12 flex-col items-center justify-center rounded-xl border border-fleet-rim bg-fleet-void/80 px-2 py-1.5 text-xs font-bold text-fleet-ink transition-colors hover:border-fleet-cyan disabled:opacity-40'
                            : 'flex min-h-12 flex-col items-center justify-center rounded-xl border border-fleet-rim/50 bg-fleet-void/40 px-2 py-1.5 text-xs font-semibold text-fleet-dim opacity-50'
                        }
                      >
                        <span className="flex items-center gap-1 tabular-nums">
                          {!open && <Lock className="size-3" />}
                          {n}
                          {rank && <span className="text-fleet-gold">{rank}</span>}
                        </span>
                        <span className="text-xs leading-none text-fleet-gold">
                          {stars > 0 ? '★'.repeat(stars) : open ? '···' : ''}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* END SCREEN / RESULT CARD (Clear & Fail; single flat panel, zero card-in-card) */}
        {view === 'play' && run.phase !== 'active' && (
          <div className="absolute inset-0 flex items-end justify-center p-3 sm:items-center sm:p-6">
            <div className={`${panelSurface} w-full max-w-md p-4 sm:p-6`}>
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-xs font-bold text-fleet-cyan">
                    {c.stageLabel(spec.stage)} · {c.seedLabel(spec.seed)}
                  </p>
                  <h2 className="mt-0.5 text-xl font-black text-fleet-ink">
                    {run.phase === 'belt_formed' ? c.clearTitle : c.failTitle}
                  </h2>
                  <p className="mt-1 text-xs text-fleet-dim">
                    {run.phase === 'belt_formed'
                      ? c.rankDesc[run.rank]
                      : run.failReason
                        ? c.failReasons[run.failReason]
                        : ''}
                  </p>
                </div>
                {run.phase === 'belt_formed' && (
                  <div className="flex flex-col items-center rounded-xl bg-fleet-gold px-3.5 py-2 text-fleet-void">
                    <span className="text-xs font-bold">{c.rankLabel}</span>
                    <span className="text-2xl font-black leading-none">{run.rank}</span>
                  </div>
                )}
              </div>

              {/* Clean flat stat row (no nested bordered cards) */}
              <div className="mt-4 grid grid-cols-3 gap-2 border-y border-fleet-rim py-3 text-center tabular-nums">
                <div>
                  <div className="text-xs font-semibold text-fleet-dim">{c.scoreLabel}</div>
                  <div className="mt-0.5 text-lg font-black text-fleet-ink">
                    {run.score.toLocaleString(lang)}
                  </div>
                  {isNewBest && <span className="text-xs font-bold text-fleet-gold">{c.newBestBadge}</span>}
                </div>
                <div>
                  <div className="text-xs font-semibold text-fleet-dim">{c.bestLabel}</div>
                  <div className="mt-0.5 text-lg font-black text-fleet-gold">
                    {(save.bestScore[spec.stage - 1] ?? run.score).toLocaleString(lang)}
                  </div>
                  <div className="flex justify-center gap-0.5 text-fleet-gold">
                    {[1, 2, 3].map((k) => (
                      <Star
                        key={k}
                        className={k <= run.stars ? 'size-3.5 fill-current' : 'size-3.5 opacity-30'}
                      />
                    ))}
                  </div>
                </div>
                <div>
                  <div className="text-xs font-semibold text-fleet-dim">{c.shipsUnit(run.ships.toLocaleString(lang))}</div>
                  <div className="mt-0.5 text-xs font-bold text-fleet-mint">
                    {run.beltFormed ? c.beltStatusFormed : c.beltStatusFailed}
                  </div>
                </div>
              </div>

              {run.phase === 'belt_formed' && spec.stage === STAR_FLEET_STAGE_COUNT && (
                <p className="mt-3 text-center text-xs font-bold text-fleet-gold">{c.allClearedNote}</p>
              )}

              {/* Challenge Link + Result Card Share Actions */}
              <div className="mt-4 grid grid-cols-2 gap-2">
                <button type="button" className={secondaryBtn} onClick={handleCopyChallenge}>
                  <Link2 className="size-4 text-fleet-cyan" />
                  <span>{challengeCopied ? c.challengeCopied : c.challengeLinkBtn}</span>
                </button>
                <button type="button" className={secondaryBtn} onClick={handleCopyResultCard}>
                  <Share2 className="size-4 text-fleet-gold" />
                  <span>{cardCopied ? c.resultCardCopied : c.resultCardBtn}</span>
                </button>
              </div>

              {/* Progression Actions */}
              <div className="mt-2.5 flex flex-wrap gap-2">
                {run.phase === 'belt_formed' && spec.stage < STAR_FLEET_STAGE_COUNT && (
                  <button
                    type="button"
                    className={`${primaryBtn} flex-1`}
                    onClick={() => launchStage(spec.stage + 1, freshFleetSeed())}
                  >
                    <Play className="size-4" />
                    {c.nextStageBtn} ({c.stageLabel(spec.stage + 1)})
                  </button>
                )}
                <button
                  type="button"
                  className={run.phase === 'failed' ? `${primaryBtn} flex-1` : secondaryBtn}
                  onClick={() => launchStage(spec.stage, spec.seed)}
                >
                  <RotateCcw className="size-4" />
                  {c.retrySameBtn}
                </button>
                <button
                  type="button"
                  className={secondaryBtn}
                  onClick={() => launchStage(spec.stage, freshFleetSeed())}
                >
                  <Shuffle className="size-4" />
                  {c.newBoard}
                </button>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Tactical Command Deck below 3D Stage (clean single-layer bar, zero card-in-card) */}
      {view === 'play' && (
        <div className={`${panelSurface} p-3 sm:p-4`}>
          {/* Status Strip: Ring Progress + Hull + Remaining Pulses + Hint */}
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex items-center gap-3 font-bold tabular-nums">
              <span className="inline-flex items-center gap-1 text-fleet-mint">
                <Shield className="size-4" />
                {c.hullLabel} {run.hull}/{run.maxHull}
              </span>
              <span className="inline-flex items-center gap-1 text-fleet-gold">
                <Sparkles className="size-4" />
                {c.pulsesLabel} {run.pulsesLeft}
              </span>
            </div>
            <p className="text-xs font-medium text-fleet-dim" aria-live="polite">
              {run.phase === 'belt_formed' ? c.hintBeltIntro : hintText}
            </p>
          </div>

          <progress className="orbit-fleet-progress mt-2 w-full" max={100} value={pct} />

          {/* Orbital Ring Sector Picker (all sectors readable at a glance on 375px & 1280px) */}
          <div className="mt-3 grid grid-cols-4 gap-1.5 sm:grid-cols-6">
            {spec.sectors.map((s) => {
              const locked = run.locked[s.index] === true;
              const hazard = !run.beltFormed && nowHazards.has(s.index);
              const nextHaz = !run.beltFormed && !hazard && nextHazards.has(s.index);
              const bonus = !run.beltFormed && !locked && !hazard && bonusIdx === s.index;
              const active = !locked && selectedSector === s.index && run.phase === 'active';

              let cls =
                'flex min-h-11 flex-col items-center justify-center rounded-xl border px-2 py-1 text-xs font-bold transition-colors';
              if (locked) cls += ' border-fleet-gold/70 bg-fleet-gold/20 text-fleet-gold';
              else if (hazard) cls += ' border-fleet-ember bg-fleet-ember/20 text-fleet-ember';
              else if (active) cls += ' border-fleet-cyan bg-fleet-cyan text-fleet-void';
              else if (bonus) cls += ' border-fleet-mint bg-fleet-mint/15 text-fleet-mint';
              else cls += ' border-fleet-rim bg-fleet-void/80 text-fleet-ink';

              return (
                <button
                  key={s.index}
                  type="button"
                  disabled={locked || run.phase !== 'active'}
                  onClick={() => {
                    setSelectedSector(s.index);
                    sfxRef.current?.select();
                  }}
                  className={cls}
                >
                  <span className="tabular-nums">
                    #{s.index + 1} · {c.formationShort[s.preferredFormation]}
                  </span>
                  <span className="text-xs opacity-90">
                    {locked
                      ? c.sectorLocked
                      : hazard
                        ? c.sectorHazard
                        : bonus
                          ? c.sectorBonus
                          : nextHaz
                            ? c.sectorNextHazard
                            : s.strictFormation
                              ? c.sectorStrict
                              : c.sectorLabel(s.index + 1)}
                  </span>
                </button>
              );
            })}
          </div>

          {/* Formation Stance + Primary Command Actions */}
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-fleet-rim pt-3">
            <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label={c.formationTitle}>
              {FORMATIONS.map((f) => (
                <button
                  key={f}
                  type="button"
                  disabled={run.phase !== 'active'}
                  onClick={() => executeAction({ type: 'formation', formation: f })}
                  className={run.formation === f ? pillOn : pillOff}
                >
                  {c.formations[f]}
                </button>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={run.phase !== 'active' || selectedIsLocked}
                onClick={() => executeAction({ type: 'deploy', sector: selectedSector })}
                className={primaryBtn}
              >
                <Orbit className="size-4" />
                {c.deployBtn(selectedSector + 1)}
                {selectedSpec?.strictFormation && run.formation !== selectedSpec.preferredFormation
                  ? ` (${c.formationShort[selectedSpec.preferredFormation]})`
                  : selectedIsHazard
                    ? ` · ${c.sectorHazard}`
                    : ''}
              </button>
              <button
                type="button"
                disabled={run.phase !== 'active'}
                onClick={() => executeAction({ type: 'stabilize' })}
                className={secondaryBtn}
              >
                <Shield className="size-4 text-fleet-mint" />
                {c.stabilizeBtn}
              </button>
              <button
                type="button"
                className={iconBtn}
                onClick={() => launchStage(spec.stage, spec.seed)}
                aria-label={c.restart}
              >
                <RotateCcw className="size-4" />
              </button>
              <button
                type="button"
                className={iconBtn}
                onClick={() => launchStage(spec.stage, freshFleetSeed())}
                aria-label={c.newBoard}
              >
                <Shuffle className="size-4" />
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
