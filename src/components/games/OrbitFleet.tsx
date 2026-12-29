// 초거대 우주전함 함대 / Orbit Fleet. 고리 위의 칸이 곧 버튼이다: 칸을 고르면 길·턴·폭풍이 미리 보이고,
// 출발하면 함대가 그대로 날아간다. 규칙은 lib/games/star-fleet.ts, 그림은 orbit-fleet/renderer.ts.
import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties, type PointerEvent as ReactPointerEvent } from 'react';
import {
  ChevronLeft,
  Camera,
  Clock,
  Hourglass,
  Repeat,
  Link2,
  Lock,
  Maximize2,
  Minimize2,
  Play,
  RotateCcw,
  Share2,
  Shield,
  Shuffle,
  Rocket,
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
  CLOSE_CALL_SCORE,
  MAX_STREAK,
  streakBonus,
  FORMATIONS,
  STAR_FLEET_STAGE_COUNT,
  applyFleetAction,
  bestRoute,
  freshFleetSeed,
  generateStarFleetStage,
  hazardsAtPulse,
  lockedSectorCount,
  previewRoute,
  replayFleetActions,
  startStarFleetRun,
  type FleetAction,
  type FleetRoute,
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
import type { FleetView, OrbitFleetRenderer } from './orbit-fleet/renderer';

const SLUG = 'orbit-fleet';
type View = 'title' | 'play';

const panelSurface = 'rounded-2xl border border-fleet-rim bg-fleet-glass/90 text-fleet-ink shadow-lg backdrop-blur';
const iconBtn =
  'inline-flex size-11 shrink-0 items-center justify-center rounded-xl border border-fleet-rim bg-fleet-glass/85 text-fleet-ink transition-transform active:scale-95 disabled:opacity-40';
const primaryBtn =
  'inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-fleet-cyan px-5 text-sm font-black text-fleet-void shadow transition-transform active:scale-95 disabled:opacity-40';
const secondaryBtn =
  'inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-fleet-rim bg-fleet-glass/90 px-4 text-sm font-bold text-fleet-ink transition-transform active:scale-95 disabled:opacity-40';
const resultBtn = 'min-w-0 px-2 text-xs leading-tight';

/** 대형은 색과 모양 둘 다로 구분한다. */
const KIND: Record<FormationKind, { glyph: string; open: string; held: string; text: string }> = {
  equatorial: { glyph: '●', open: 'border-fleet-cyan text-fleet-cyan', held: 'text-fleet-cyan', text: 'text-fleet-cyan' },
  polar: { glyph: '▲', open: 'border-fleet-gold text-fleet-gold', held: 'text-fleet-gold', text: 'text-fleet-gold' },
  cross: { glyph: '✚', open: 'border-fleet-mint text-fleet-mint', held: 'text-fleet-mint', text: 'text-fleet-mint' },
};
const VIEW_ORDER: readonly FleetView[] = ['ring', 'close', 'system'];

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
  const [route, setRoute] = useState<FleetRoute | null>(null);
  const [flying, setFlying] = useState(false);
  const [engineReady, setEngineReady] = useState(false);
  const [showResult, setShowResult] = useState(false);
  const [cameraView, setCameraView] = useState<FleetView>('ring');
  const [webglFailed, setWebglFailed] = useState(false);
  const [isNewBest, setIsNewBest] = useState(false);
  const [cheer, setCheer] = useState<{ id: number; close: number; streak: number } | null>(null);
  const [hintText, setHintText] = useState<string>(c.stageIntro[0]);

  const labelRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const settleRef = useRef<() => void>(() => {});
  const resultTimerRef = useRef(0);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const rendererRef = useRef<OrbitFleetRenderer | null>(null);
  const sfxRef = useRef<StarFleetSfx | null>(null);
  const hapticsRef = useRef<Haptics | null>(null);
  const saveRef = useRef<StarFleetSave>(save);
  const specRef = useRef<StarFleetStageSpec>(spec);
  const runRef = useRef<StarFleetRun>(run);
  const pointersRef = useRef<Map<number, { x: number; y: number }>>(new Map());
  const pinchDistRef = useRef(0);
  const dragMovedRef = useRef(false);

  saveRef.current = save;
  specRef.current = spec;
  runRef.current = run;

  const persistSave = useCallback((next: StarFleetSave) => {
    saveRef.current = next;
    setSave(next);
    storeStarFleetSave(next);
  }, []);

  const introFor = useCallback(
    (stage: number) => (stage <= 4 ? c.stageIntro[(stage - 1) as 0 | 1 | 2 | 3] : c.hintPick),
    [c],
  );

  const chooseView = useCallback((next: FleetView) => {
    setCameraView(next);
    rendererRef.current?.setView(next);
  }, []);

  const launchStage = useCallback(
    (stageNum: number, seedNum: number, resumeActions?: readonly FleetAction[]) => {
      const nextSpec = generateStarFleetStage(stageNum, seedNum);
      const replayed = resumeActions ? replayFleetActions(nextSpec, resumeActions) : null;
      const nextRun = replayed && replayed.phase === 'active' ? replayed : startStarFleetRun(nextSpec);
      window.clearTimeout(resultTimerRef.current);
      setSpec(nextSpec);
      setRun(nextRun);
      setRoute(null);
      setFlying(false);
      setShowResult(false);
      setIsNewBest(false);
      setCheer(null);
      setHintText(introFor(nextSpec.stage));
      setView('play');
      chooseView('ring');
      sfxRef.current?.select();
      sfxRef.current?.setAmbience(true);
      recordAchievementEvent(SLUG, 'played');
      // 두던 판은 새 판에서 첫 수를 둘 때까지 지우지 않는다. 잘못 눌러도 첫 화면에서 이어 할 수 있다.
      if (nextRun.actions.length > 0) persistSave(withStarFleetRun(saveRef.current, { stage: nextSpec.stage, seed: nextSpec.seed, actions: nextRun.actions }));
      // 도전 링크로 들어온 뒤 다른 판을 시작하면 주소의 옛 판 번호를 지운다.
      if (window.location.search) window.history.replaceState(null, '', window.location.pathname);
      requestAnimationFrame(() => containerRef.current?.scrollIntoView({ block: 'start', behavior: 'auto' }));
    },
    [chooseView, containerRef, introFor, persistSave],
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
      // 링크로 연 판도 새로고침하면 두던 데서 이어진다.
      const kept = loaded.run && loaded.run.stage === s.stage && loaded.run.seed === s.seed ? replayFleetActions(s, loaded.run.actions) : null;
      const r = kept && kept.phase === 'active' ? kept : startStarFleetRun(s);
      setSpec(s);
      setRun(r);
      setHintText(introFor(s.stage));
      setView('play');
      requestAnimationFrame(() => containerRef.current?.scrollIntoView({ block: 'start', behavior: 'auto' }));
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
            onLodChange: () => {
              if (!dead) sfxRef.current?.zoomTick();
            },
            onLayout: (i, x, y, visible) => {
              const el = labelRefs.current[i];
              if (!el) return;
              el.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) translate(-50%, -50%)`;
              el.style.opacity = visible ? '1' : '0';
              el.style.pointerEvents = visible ? 'auto' : 'none';
            },
            onSettled: () => {
              if (!dead) settleRef.current();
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
          instance.syncState(specRef.current, runRef.current, null);
          instance.start();
          setEngineReady(true);
        } catch {
          if (!dead) setWebglFailed(true);
        }
      })();
    }

    // 그래픽 연결이 끊기면(폰에서 앱을 오래 내려 둔 때) 평면 판으로 바꿔 두던 판을 이어 한다.
    const onContextLost = () => {
      if (dead) return;
      const instance = rendererRef.current;
      rendererRef.current = null;
      instance?.dispose();
      for (const el of labelRefs.current) el?.removeAttribute('style');
      setWebglFailed(true);
      settleRef.current();
    };
    canvas?.addEventListener('webglcontextlost', onContextLost);

    const onResize = () => rendererRef.current?.resize();
    window.addEventListener('resize', onResize);
    return () => {
      dead = true;
      window.removeEventListener('resize', onResize);
      canvas?.removeEventListener('webglcontextlost', onContextLost);
      rendererRef.current?.dispose();
      rendererRef.current = null;
      window.clearTimeout(resultTimerRef.current);
      sfxRef.current?.close();
    };
  }, [containerRef, introFor, reducedMotion]);

  // 첫 화면과 결과 판이 그림을 덮지 않게, 비어 있는 쪽으로 화면을 옮긴다.
  useEffect(() => {
    const covered = view === 'title' || showResult;
    const wide = window.matchMedia('(min-width: 640px)').matches;
    rendererRef.current?.setStageRoom(covered && wide ? -0.42 : 0, covered && !wide ? (view === 'title' ? 0.48 : 0.5) : 0, view === 'title');
  }, [view, showResult, engineReady]);

  // 규칙 상태가 바뀔 때마다 3D 화면에 넘긴다. 비행이 끝나면 화면이 onSettled로 알려 준다.
  useEffect(() => {
    rendererRef.current?.syncState(spec, run, route);
  }, [spec, run, route]);

  useEffect(() => {
    requestAnimationFrame(() => rendererRef.current?.resize());
  }, [isImmersive, view]);

  const repairedRef = useRef(false);
  /** 함대가 도착한 순간: 소리·진동·안내·저장된 결과를 화면과 함께 보여 준다. */
  settleRef.current = () => {
    const sfx = sfxRef.current;
    const hap = hapticsRef.current;
    const r = runRef.current;
    setFlying(false);
    if (r.phase === 'belt_formed') {
      sfx?.ringComplete();
      window.setTimeout(() => sfxRef.current?.fracture(), 260);
      window.setTimeout(() => sfxRef.current?.clear(), 1500);
      hap?.fire('win');
      setHintText(c.hintRingComplete);
      chooseView('finale');
      resultTimerRef.current = window.setTimeout(() => setShowResult(true), reducedMotion ? 600 : 3000);
      return;
    }
    if (r.phase === 'failed') {
      sfx?.shearHit();
      sfx?.fail();
      hap?.fire('fail');
      setHintText(r.failReason ? c.failReasons[r.failReason] : '');
      resultTimerRef.current = window.setTimeout(() => setShowResult(true), 900);
      return;
    }
    const open = r.locked.length - lockedSectorCount(r);
    if (r.lastEvent === 'storm_hit' || r.lastEvent === 'sector_burst') {
      sfx?.shearHit();
      hap?.fire('fail');
      setHintText(r.lastEvent === 'storm_hit' ? c.hintStorm : c.hintBurst);
    } else if (r.lastEvent === 'stabilized') {
      sfx?.select();
      setHintText(repairedRef.current ? c.hintWait : c.hintWaited);
    } else {
      const near = r.lastRoute?.close ?? 0;
      sfx?.ringLock(lockedSectorCount(r) - 2);
      hap?.fire(near > 0 ? 'win' : 'place');
      if (near > 0) {
        sfx?.overcharge();
      }
      if (near > 0 || r.streak >= 2) setCheer((old) => ({ id: (old?.id ?? 0) + 1, close: near, streak: r.streak }));
      setHintText(near > 0 ? c.hintClose(near * CLOSE_CALL_SCORE) : r.pulsesLeft <= open + 1 ? c.hintFewTurns : lockedSectorCount(r) <= 2 ? c.hintLocked : c.hintPick);
    }
  };

  const executeAction = useCallback(
    (action: FleetAction) => {
      if (flying) return;
      const curSpec = specRef.current;
      const curRun = runRef.current;
      const next = applyFleetAction(curSpec, curRun, action);
      if (next === curRun) {
        sfxRef.current?.deny();
        return;
      }
      repairedRef.current = next.hull > curRun.hull;
      runRef.current = next;
      setRun(next);
      setRoute(null);
      setFlying(true);
      hapticsRef.current?.fire('tap');
      if (action.type === 'deploy') {
        if (next.formation !== curRun.formation) sfxRef.current?.formation(FORMATIONS.indexOf(next.formation));
        sfxRef.current?.deploy();
      }

      if (next.phase === 'belt_formed') {
        setIsNewBest(next.score > (saveRef.current.bestScore[curSpec.stage - 1] ?? 0));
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
        recordBest(SLUG, totalStarFleetStars(updated), 'score', `${clearedStarFleetStages(updated)}/${STAR_FLEET_STAGE_COUNT}`);
      } else if (next.phase === 'failed') {
        persistSave(withStarFleetRun(saveRef.current, null));
        recordResult(SLUG, 'l');
      } else {
        persistSave(withStarFleetRun(saveRef.current, { stage: curSpec.stage, seed: curSpec.seed, actions: next.actions }));
      }
      if (!rendererRef.current) settleRef.current();
    },
    [flying, persistSave],
  );

  const goRoute = useCallback(
    (r: FleetRoute) => executeAction({ type: 'deploy', sector: r.to, dir: r.dir }),
    [executeAction],
  );

  /** 첫 번째 누름은 미리보기, 같은 칸을 다시 누르면 출발. */
  const pressSector = useCallback(
    (sector: number) => {
      if (flying || runRef.current.phase !== 'active') return;
      if (route?.to === sector) {
        goRoute(route);
        return;
      }
      const r = bestRoute(specRef.current, runRef.current, sector);
      if (!r) return;
      // 도전 링크로 바로 들어온 판도 첫 손길부터 함교 소리가 난다.
      sfxRef.current?.setAmbience(true);
      setRoute(r);
      sfxRef.current?.select();
    },
    [flying, goRoute, route],
  );

  const flipRoute = useCallback(() => {
    if (!route || flying) return;
    setRoute(previewRoute(specRef.current, runRef.current, route.to, route.dir === 1 ? -1 : 1));
    sfxRef.current?.select();
  }, [flying, route]);

  const toggleMute = useCallback(() => {
    const nextMuted = !saveRef.current.muted;
    sfxRef.current?.setMuted(nextMuted);
    persistSave(withStarFleetMuted(saveRef.current, nextMuted));
  }, [persistSave]);

  // 끌면 카메라가 돌고, 두 손가락이나 휠로 가까이·멀리 본다.
  const onCanvasPointerDown = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    rendererRef.current?.skipCinema();
    pointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    pinchDistRef.current = 0;
    dragMovedRef.current = false;
  };

  const onCanvasPointerMove = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    const prev = pointersRef.current.get(e.pointerId);
    if (!prev) return;
    const dx = e.clientX - prev.x;
    const dy = e.clientY - prev.y;
    pointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (Math.abs(dx) + Math.abs(dy) > 3) dragMovedRef.current = true;
    if (pointersRef.current.size === 2) {
      const [a, b] = [...pointersRef.current.values()];
      const dist = Math.hypot(a!.x - b!.x, a!.y - b!.y);
      if (pinchDistRef.current > 0) rendererRef.current?.nudgeZoom((pinchDistRef.current - dist) / 280);
      pinchDistRef.current = dist;
      return;
    }
    rendererRef.current?.orbitCamera(-dx * 0.0065, dy * 0.0055);
  };

  const onCanvasPointerUp = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    pointersRef.current.delete(e.pointerId);
    pinchDistRef.current = 0;
    if (!dragMovedRef.current && !flying && runRef.current.phase !== 'active') setShowResult(true);
  };

  // 휠은 페이지가 함께 밀리지 않게 직접 붙인다(React의 onWheel은 막을 수 없다).
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || view !== 'play') return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      rendererRef.current?.nudgeZoom(e.deltaY * 0.0006);
    };
    canvas.addEventListener('wheel', onWheel, { passive: false });
    return () => canvas.removeEventListener('wheel', onWheel);
  }, [view]);

  useEffect(() => {
    if (view !== 'play') return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const el = e.target as HTMLElement | null;
      if (el && /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName)) return;
      const k = e.key.toLowerCase();
      if (k === 'arrowright' || k === 'arrowleft') {
        const step = k === 'arrowright' ? 1 : -1;
        const n = specRef.current.sectorCount;
        let at = route?.to ?? runRef.current.position;
        for (let i = 0; i < n; i += 1) {
          at = (at + step + n) % n;
          if (!runRef.current.locked[at]) break;
        }
        if (at !== route?.to) pressSector(at);
      } else if (k === ' ' || k === 'enter') {
        if (el?.tagName === 'BUTTON' || !route) return;
        goRoute(route);
      } else if (k === 'f') flipRoute();
      else if (k === 'w') executeAction({ type: 'stabilize' });
      else if (k === 'm') toggleMute();
      else if (k === 'r') launchStage(specRef.current.stage, specRef.current.seed);
      else return;
      e.preventDefault();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [executeAction, flipRoute, goRoute, launchStage, pressSector, route, toggleMute, view]);

  const best = useMemo(
    () => spec.sectors.map((s) => (view === 'play' ? bestRoute(spec, run, s.index) : null)),
    [spec, run, view],
  );
  const otherRoute = route ? previewRoute(spec, run, route.to, route.dir === 1 ? -1 : 1) : null;
  const lockedCount = lockedSectorCount(run);
  const storms = useMemo(() => new Set(hazardsAtPulse(spec, run.pulse)), [spec, run.pulse]);
  // 평면 판에는 3D 화살표가 없어서 폭풍이 도는 방향을 칸에 적는다.
  const stormDir = useMemo(
    () => new Map(spec.storms.map((s) => [hazardsAtPulse({ sectorCount: spec.sectorCount, storms: [s] }, run.pulse)[0] ?? -1, s.dir])),
    [spec, run.pulse],
  );
  const routeNote = !route
    ? null
    : [
        route.hits.length > 0 ? c.routeStorm(route.hits.length) : null,
        route.bursts.length > 0 ? c.routeBurst(route.bursts.length) : null,
        route.hits.length + route.bursts.length === 0 ? (route.close > 0 ? c.routeClose(route.close * CLOSE_CALL_SCORE) : c.routeSafe) : null,
        route.refit ? c.routeRefit(c.formations[spec.sectors[route.to]!.preferredFormation]) : null,
      ]
        .filter(Boolean)
        .join(' · ');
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

  return (
    <div ref={containerRef} data-hold-result-tool={view === 'play' ? '' : undefined} data-result={view === 'play' && run.phase !== 'active' ? '' : undefined} className={isImmersive ? 'arcade-shell flex h-dvh flex-col bg-fleet-void text-fleet-ink' : 'orbit-fleet-root flex flex-col gap-2'}>
      {/* 3D WebGL2 Stage + Overlays */}
      <div
        className={`orbit-fleet-stage relative overflow-hidden rounded-2xl border border-fleet-rim bg-fleet-void text-fleet-ink ${isImmersive ? 'orbit-fleet-stage-full flex-1 rounded-none border-0' : ''}`}
      >
        <canvas
          ref={canvasRef}
          className={`h-full w-full touch-none block ${webglFailed ? 'opacity-0' : ''}`}
          onPointerDown={onCanvasPointerDown}
          onPointerMove={onCanvasPointerMove}
          onPointerUp={onCanvasPointerUp}
          onPointerCancel={onCanvasPointerUp}
        />

        {webglFailed && (
          <p className="pointer-events-none absolute left-1/2 top-1/2 w-44 -translate-x-1/2 -translate-y-1/2 text-center text-xs font-semibold text-fleet-dim">
            {c.webglFallbackBody}
          </p>
        )}

        {/* 고리 위 칸 버튼: 위치는 3D 화면이 프레임마다 옮겨 준다. */}
        {view === 'play' && !showResult && (
          <div className="pointer-events-none absolute inset-0">
            {spec.sectors.map((s, i) => {
              const kind = KIND[s.preferredFormation];
              const locked = run.locked[i] === true && !(flying && run.lastRoute?.to === i);
              const home = run.position === i && !flying;
              const r = best[i];
              const picked = route?.to === i;
              const harm = r ? r.hits.length + r.bursts.length : 0;
              const left = s.deadline !== null && !run.burst[i] ? s.deadline - run.pulse : null;
              return (
                <button
                  key={`${spec.seed}-${spec.stage}-${i}`}
                  ref={(el) => {
                    labelRefs.current[i] = el;
                  }}
                  type="button"
                  disabled={locked || flying || run.phase !== 'active'}
                  aria-pressed={picked}
                  aria-label={
                    home
                      ? c.homeAria
                      : c.sectorAria(i + 1, c.formations[s.preferredFormation], r?.turns ?? 0, r?.hits.length ?? 0) +
                        (left !== null && !locked ? `, ${c.deadlineAria(left)}` : '')
                  }
                  onClick={() => pressSector(i)}
                  style={
                    webglFailed
                      ? ({ '--arc-x': `${50 + 38 * Math.cos(s.angleRad)}%`, '--arc-y': `${54 + 34 * Math.sin(s.angleRad)}%` } as CSSProperties)
                      : undefined
                  }
                  className={`${webglFailed ? 'orbit-fleet-arc-flat' : 'orbit-fleet-arc'} absolute flex size-12 flex-col items-center justify-center rounded-full text-sm font-black leading-none tabular-nums ${
                    locked
                      ? `pointer-events-none ${kind.held}`
                      : picked
                        ? `pointer-events-auto border-2 ${harm > 0 ? 'border-fleet-ember bg-fleet-ember' : 'border-fleet-ink bg-fleet-ink'} text-fleet-void`
                        : `pointer-events-auto border-2 ${storms.has(i) && !flying ? 'bg-fleet-storm' : 'bg-fleet-void/85'} ${kind.open} ${left !== null ? 'orbit-fleet-arc-due z-10' : ''}`
                  }`}
                >
                  {locked ? (
                    home ? (webglFailed ? <span className="text-lg">▲</span> : null) : <span className="text-xs opacity-70">{kind.glyph}</span>
                  ) : (
                    <>
                      <span className="text-xs">{webglFailed && storms.has(i) ? (stormDir.get(i) === 1 ? '↻' : '↺') : kind.glyph}</span>
                      <span className={`mt-0.5 ${!picked && harm > 0 ? 'text-fleet-ember' : ''}`}>{flying ? '·' : (r?.turns ?? '·')}</span>
                      {left !== null && (
                        <span className="absolute -top-3.5 left-1/2 inline-flex -translate-x-1/2 items-center gap-0.5 rounded-full bg-fleet-ember px-1.5 py-0.5 text-xs text-fleet-void">
                          <Clock className="size-3" />
                          {left > 0 ? left : '!'}
                        </span>
                      )}
                    </>
                  )}
                </button>
              );
            })}
          </div>
        )}

        {cheer && view === 'play' && !showResult && (
          <p key={cheer.id} aria-hidden="true" className="orbit-fleet-close pointer-events-none absolute inset-x-0 top-1/3 text-center text-3xl font-black text-fleet-gold">
            {cheer.close > 0 && <span className="block">{c.closeLabel}</span>}
            {cheer.streak >= 2 && (
              <span className="block text-2xl text-fleet-cyan">
                {c.streakLabel} ×{Math.min(MAX_STREAK, cheer.streak)}
                <span className="ml-2 text-base">+{streakBonus(cheer.streak)}</span>
              </span>
            )}
          </p>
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
            <div className={`orbit-fleet-chip min-h-11 flex-col justify-center rounded-xl border border-fleet-rim bg-fleet-glass/85 px-3 py-1 backdrop-blur ${view === 'play' && !showResult ? 'hidden sm:flex' : 'hidden'}`}>
              <div className="flex items-center gap-2 text-xs font-black tracking-wide text-fleet-ink">
                <span>
                  {c.stageLabel(spec.stage)}
                  <span className="hidden sm:inline"> · {c.chapters[spec.chapter]}</span>
                </span>
                {view === 'play' && <span className="hidden text-fleet-dim sm:inline">{c.seedLabel(spec.seed)}</span>}
              </div>
              {view === 'play' && (
                <div className="flex items-center gap-2 text-xs font-semibold tabular-nums text-fleet-dim">
                  <span className="text-fleet-cyan">
                    {lockedCount}/{spec.sectorCount}
                  </span>
                  <span className="hidden sm:inline">{c.shipsUnit(run.ships.toLocaleString(lang))}</span>
                </div>
              )}
            </div>
          </div>

          <div className="orbit-fleet-corner pointer-events-auto flex items-center gap-1.5">
            {view === 'play' && run.phase === 'active' && (
              <button
                type="button"
                className={iconBtn}
                onClick={() => chooseView(VIEW_ORDER[(VIEW_ORDER.indexOf(cameraView) + 1) % VIEW_ORDER.length]!)}
                aria-label={`${c.cameraLabel}: ${cameraView === 'close' ? c.cameraClose : cameraView === 'system' ? c.cameraSystem : c.cameraRing}`}
              >
                <Camera className="size-5" />
              </button>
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

        {/* TITLE & 12-STAGE SECTOR MAP OVERLAY (Single flat panel, zero card-in-card) */}
        {view === 'title' && (
          <div className="absolute inset-0 flex items-end justify-center p-3 pt-16 sm:items-center sm:justify-end sm:p-6">
            <div className={`${panelSurface} max-h-full w-full max-w-xl overflow-y-auto p-4 sm:max-w-md sm:p-6`}>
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
        {view === 'play' && showResult && run.phase !== 'active' && (
          <div className="absolute inset-0 flex items-end justify-center p-2 sm:items-center sm:justify-end sm:p-6">
            <div className={`${panelSurface} max-h-full w-full max-w-md overflow-y-auto p-3 sm:p-5`}>
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-xs font-bold text-fleet-cyan">
                    {c.stageLabel(spec.stage)} · {c.seedLabel(spec.seed)}
                  </p>
                  <h2 className="mt-0.5 text-lg font-black leading-snug text-fleet-ink sm:text-xl">
                    {run.phase === 'belt_formed' ? c.clearTitle : c.failTitle}
                  </h2>
                  <p className="mt-1 text-xs text-fleet-dim">
                    {run.phase === 'belt_formed'
                      ? `${c.rankDesc[run.rank]} · ${c.turnsResult(run.pulse, spec.par)}${run.closeCalls > 0 ? ` · ${c.closeLabel} ${run.closeCalls}` : ''}${run.bestStreak >= 2 ? ` · ${c.streakLabel} ×${Math.min(MAX_STREAK, run.bestStreak)}` : ''}`
                      : run.failReason
                        ? c.failReasons[run.failReason]
                        : ''}
                  </p>
                </div>
                {run.phase === 'belt_formed' && (
                  <div className="flex flex-col items-center rounded-xl bg-fleet-gold px-3.5 py-2 text-fleet-void">
                    <span className="whitespace-nowrap text-xs font-bold">{c.rankLabel}</span>
                    <span className="text-2xl font-black leading-none">{run.rank}</span>
                  </div>
                )}
              </div>

              {/* Clean flat stat row (no nested bordered cards) */}
              <div className="mt-3 grid grid-cols-2 gap-2 border-y border-fleet-rim py-2.5 text-center tabular-nums">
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
                    {save.bestScore[spec.stage - 1] ? save.bestScore[spec.stage - 1]!.toLocaleString(lang) : '–'}
                  </div>
                  <div className="flex justify-center gap-0.5 text-fleet-gold">
                    {[1, 2, 3].map((k) => (
                      <Star
                        key={k}
                        className={k <= (save.stars[spec.stage - 1] ?? 0) ? 'size-3.5 fill-current' : 'size-3.5 opacity-30'}
                      />
                    ))}
                  </div>
                </div>
              </div>

              {run.phase === 'belt_formed' && spec.stage === STAR_FLEET_STAGE_COUNT && (
                <p className="mt-2 text-center text-xs font-bold text-fleet-gold">{c.allClearedNote}</p>
              )}

              {run.phase === 'belt_formed' && spec.stage < STAR_FLEET_STAGE_COUNT && (
                <button type="button" className={`${primaryBtn} mt-3 w-full`} onClick={() => launchStage(spec.stage + 1, freshFleetSeed())}>
                  <Play className="size-4" />
                  {c.nextStageBtn} ({c.stageLabel(spec.stage + 1)})
                </button>
              )}
              <div className="mt-2 grid grid-cols-2 gap-2">
                <button
                  type="button"
                  className={`${run.phase === 'failed' ? primaryBtn : secondaryBtn} ${resultBtn}`}
                  onClick={() => launchStage(spec.stage, spec.seed)}
                >
                  <RotateCcw className="size-4 shrink-0" />
                  {c.retrySameBtn}
                </button>
                <button type="button" className={`${secondaryBtn} ${resultBtn}`} onClick={() => launchStage(spec.stage, freshFleetSeed())}>
                  <Shuffle className="size-4 shrink-0" />
                  {c.newBoard}
                </button>
                <button type="button" className={`${secondaryBtn} ${resultBtn} ${run.phase === 'belt_formed' ? '' : 'col-span-2'}`} onClick={handleCopyChallenge}>
                  <Link2 className="size-4 shrink-0 text-fleet-cyan" />
                  {challengeCopied ? c.challengeCopied : c.challengeLinkBtn}
                </button>
                {run.phase === 'belt_formed' && (
                  <button type="button" className={`${secondaryBtn} ${resultBtn}`} onClick={handleCopyResultCard}>
                    <Share2 className="size-4 shrink-0 text-fleet-gold" />
                    {cardCopied ? c.resultCardCopied : c.resultCardBtn}
                  </button>
                )}
              </div>
            </div>
          </div>
        )}
      </div>

      {view === 'play' && (
        <div className={`orbit-fleet-deck ${panelSurface} px-3 py-2.5 sm:px-4 ${isImmersive ? 'rounded-none border-x-0 border-b-0' : ''}`}>
          <div className="flex items-center gap-3 text-sm font-black tabular-nums">
            <span className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap text-fleet-gold">
              <Hourglass className="size-4" />
              {c.turnsLabel} {run.pulsesLeft}
              {route && <span className="text-fleet-dim">→ {Math.max(0, run.pulsesLeft - route.turns)}</span>}
            </span>
            <span className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap text-fleet-mint">
              <Shield className="size-4" />
              {c.hullLabel} {run.hull}/{run.maxHull}
            </span>
            <span className="orbit-fleet-stage-tag ml-auto min-w-0 truncate text-xs text-fleet-dim sm:hidden">
              {lockedCount}/{spec.sectorCount} · {c.stageLabel(spec.stage)}
            </span>
            <span className={`ml-auto hidden text-xs sm:inline ${KIND[run.formation].text}`}>
              {KIND[run.formation].glyph} {c.formations[run.formation]}
            </span>
          </div>
          <p
            className={`mt-1 flex min-h-9 items-center text-xs font-semibold leading-snug sm:min-h-6 ${route && route.hits.length + route.bursts.length > 0 ? 'text-fleet-ember' : 'text-fleet-ink'}`}
            aria-live="polite"
          >
            {routeNote ?? hintText}
          </p>
          <div className={`orbit-fleet-keys mt-1.5 flex items-stretch gap-2 ${run.phase !== 'active' && !flying ? 'invisible' : ''}`}>
            <button
              type="button"
              disabled={!route || flying || run.phase !== 'active'}
              onClick={() => route && goRoute(route)}
              className={`${primaryBtn} min-w-0 flex-1 overflow-hidden whitespace-nowrap px-1.5 text-xs min-[360px]:px-2 min-[360px]:text-sm`}
            >
              <Rocket className="hidden size-4 shrink-0 min-[360px]:block" />
              {route ? c.launch(route.turns) : c.pickFirst}
            </button>
            {otherRoute && (
              <button type="button" disabled={flying} onClick={flipRoute} className={`${secondaryBtn} shrink-0 whitespace-nowrap px-3 text-xs`}>
                <Repeat className="hidden size-4 shrink-0 sm:block" />
                {c.otherWay(otherRoute.turns)}
              </button>
            )}
            {!route && (
              <button
                type="button"
                disabled={flying || run.phase !== 'active'}
                onClick={() => executeAction({ type: 'stabilize' })}
                className={`${secondaryBtn} shrink-0 whitespace-nowrap px-3 text-xs`}
              >
                <Hourglass className="hidden size-4 shrink-0 text-fleet-mint sm:block" />
                {c.wait}
              </button>
            )}
            <button type="button" className={iconBtn} onClick={() => launchStage(spec.stage, spec.seed)} aria-label={c.restart}>
              <RotateCcw className="size-4" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
