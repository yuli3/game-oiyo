// 바이애슬론 / Biathlon (2026-12-28). 유니티 판을 분해해 규칙·모형·그림을 모두 C++로 다시 만든 판이다(wasm/biathlon).
// 여기는 글자와 단추, 소리, 저장만 맡는다. WebGL2가 없는 기기에서는 예전 2D 판(Biathlon.tsx)이 대신 나온다.
import { lazy, Suspense, useCallback, useEffect, useRef, useState, type CSSProperties } from "react";
import { ChevronLeft, Heart, List, Maximize2, Minimize2, MoveLeft, MoveRight, Pause, Play, RotateCcw, Share2, Star, Volume2, VolumeX } from "lucide-react";
import { useArcadePortal } from "../../lib/games/arcade-portal";
import { BIATHLON_SLUG, SHOTS, STAGE_COUNT } from "../../lib/games/biathlon";
import { createBiathlonSfx, type BiathlonSfx } from "../../lib/games/biathlon-sfx";
import { loadBest, withResult, type BiathlonBest } from "../../lib/games/biathlon-best";
import { readMutedPref, writeMutedPref } from "../../lib/games/game-audio";
import { normalizeGameLocale } from "../../lib/games/game-text";
import { createHaptics, readHapticsEnabled, type Haptics } from "../../lib/games/haptics";
import { recordAchievementEvent, recordBest, recordResult } from "../../lib/games/records";
import { loadClearedStages, markStageCleared, nextOpenStage } from "../../lib/games/stage-progress";
import { useClipboardShare } from "../../lib/games/use-clipboard-share";
import type { Locale } from "../../lib/i18n";
import { BIATHLON_COPY, fill, type L } from "./biathlon/copy";
import { loadCore, type Bridge, type Core } from "./biathlon/core";

const Flat = lazy(() => import("./Biathlon"));

const MUTE_KEY = "oiyo:biathlon:muted";
const EV = { range: 1, hit: 2, miss: 4, leave: 8, finish: 16 } as const;
const PER_CHAPTER = 6;
type View = "title" | "list" | "play" | "paused" | "over";
interface Hud { t: number; hr: number; mine: number; rival: number; phase: number; leg: number; shot: number; penalty: number; wind: number; hits: number; misses: number; stars: number; won: boolean; rangeT: number }
interface Over { won: boolean; stars: number; time: number; hits: number; misses: number; best: boolean }

const chip = "rounded-xl border border-nordic-rim bg-nordic-glass/85 text-nordic-ink shadow backdrop-blur";
const iconButton = "pointer-events-auto inline-flex size-11 shrink-0 items-center justify-center rounded-xl border border-nordic-rim bg-nordic-glass/85 text-nordic-ink backdrop-blur transition-transform active:scale-95";
const primaryButton = "inline-flex min-h-12 items-center justify-center gap-2 rounded-xl bg-nordic-bib px-5 text-base font-black text-nordic-night shadow-lg transition-transform active:scale-95";
const quietButton = "inline-flex min-h-12 items-center justify-center gap-2 rounded-xl border border-nordic-rim bg-nordic-glass/85 px-3 text-sm font-bold text-nordic-ink backdrop-blur transition-transform active:scale-95";

const legsOf = (i: number) => (i < 15 ? 2 : 3);
const courseOf = (i: number) => legsOf(i) * (130 + (i % 15) * 5);
const secs = (n: number) => n.toFixed(1);

function Stars({ n, size = "size-4" }: { n: number; size?: string }) {
  return (
    <span className="inline-flex gap-0.5" role="img" aria-label={`${n}/3`}>
      {[0, 1, 2].map((i) => <Star key={i} className={`${size} ${i < n ? "fill-nordic-rival text-nordic-rival" : "text-nordic-rim"}`} aria-hidden="true" />)}
    </span>
  );
}

export default function BiathlonRace({ locale: pageLocale }: { locale?: string }) {
  const locale = normalizeGameLocale(pageLocale) as L;
  const c = BIATHLON_COPY[locale] ?? BIATHLON_COPY.en;
  const { isImmersive, containerRef, togglePortal } = useArcadePortal({ locale: locale as Locale });
  const { copied, shareText } = useClipboardShare();

  const [view, setView] = useState<View>("title");
  const [flat, setFlat] = useState(false);
  // A phone short of graphics memory drops the picture. The first time we ask again for less; only then the 2D game steps in.
  const [light, setLight] = useState(false);
  // The picture stands in for the course until the visitor moves, so a passer-by's phone does no work.
  const [awake, setAwake] = useState(false);
  const [ready, setReady] = useState(false);
  const [waiting, setWaiting] = useState(false);
  const [stage, setStage] = useState(0);
  const [goal, setGoal] = useState(0);
  const [best, setBest] = useState<BiathlonBest>({});
  const [cleared, setCleared] = useState<number[]>([]);
  const [hud, setHud] = useState<Hud | null>(null);
  const [marks, setMarks] = useState<boolean[]>([]);
  const [note, setNote] = useState<{ text: string; good: boolean; n: number } | null>(null);
  const [over, setOver] = useState<Over | null>(null);
  const [muted, setMuted] = useState(false);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const engine = useRef<{ core: Core; bridge: Bridge } | null>(null);
  const viewRef = useRef<View>("title");
  const stageRef = useRef(0);
  const goalRef = useRef(0);
  const held = useRef(false);
  const underway = useRef(false);
  const events = useRef(0);
  const shotsHere = useRef<boolean[]>([]);
  const sfx = useRef<BiathlonSfx | null>(null);
  const haptics = useRef<Haptics | null>(null);
  const noteTimer = useRef(0);
  const pending = useRef<number | null>(null);
  viewRef.current = view;

  const flash = useCallback((text: string, good: boolean) => {
    setNote((was) => ({ text, good, n: (was?.n ?? 0) + 1 }));
    window.clearTimeout(noteTimer.current);
    noteTimer.current = window.setTimeout(() => setNote(null), 1100);
  }, []);

  const setUp = useCallback((i: number) => {
    const e = engine.current;
    stageRef.current = i;
    setStage(i);
    if (!e) return;
    const g = e.core.stage_open(i, (Math.random() * 0xffffffff) >>> 0);
    e.core.scene_open();
    goalRef.current = g;
    setGoal(g);
    underway.current = held.current = false;
    events.current = 0;
    shotsHere.current = [];
    setMarks([]);
    setOver(null);
    setNote(null);
    setHud(null);
  }, []);

  const start = useCallback((i: number) => {
    setWaiting(false);
    if (!engine.current) {
      pending.current = i;
      stageRef.current = i;
      setStage(i);
      setWaiting(true);
      setAwake(true);
      return;
    }
    setUp(i);
    setView("play");
    sfx.current?.select();
    sfx.current?.setAmbience(true, i >= 6 && i < 18 ? 1 : 0.2);
    recordAchievementEvent(BIATHLON_SLUG, "played");
    requestAnimationFrame(() => containerRef.current?.scrollIntoView({ block: "start" }));
  }, [containerRef, setUp]);
  const startRef = useRef(start);
  startRef.current = start;

  useEffect(() => {
    const done = loadClearedStages(BIATHLON_SLUG, STAGE_COUNT);
    setCleared(done);
    setBest(loadBest());
    stageRef.current = nextOpenStage(done, STAGE_COUNT);
    setStage(stageRef.current);
    const mu = readMutedPref(MUTE_KEY);
    setMuted(mu);
    sfx.current = createBiathlonSfx();
    sfx.current.setMuted(mu);
    haptics.current = createHaptics({ enabled: readHapticsEnabled() });
    const kinds = ["pointermove", "pointerdown", "touchstart", "keydown", "wheel", "scroll"] as const;
    const wake = () => { setAwake(true); kinds.forEach((k) => window.removeEventListener(k, wake)); };
    kinds.forEach((k) => window.addEventListener(k, wake, { passive: true }));
    return () => { kinds.forEach((k) => window.removeEventListener(k, wake)); window.clearTimeout(noteTimer.current); sfx.current?.close(); };
  }, []);

  // Shots and arrivals, whether they come from a tap or from the clock.
  const handle = useCallback((ev: number, h: Hud) => {
    const s = sfx.current, buzz = haptics.current;
    if (ev & EV.range) { shotsHere.current = []; setMarks([]); s?.arrive(); buzz?.fire("place"); }
    if (ev & (EV.hit | EV.miss)) {
      const good = (ev & EV.hit) !== 0;
      shotsHere.current = [...shotsHere.current, good];
      setMarks(shotsHere.current);
      if (good) s?.hit(shotsHere.current.filter(Boolean).length - 1); else s?.miss();
      buzz?.fire(good ? "success" : "fail");
      const clean = (ev & EV.leave) !== 0 && shotsHere.current.every(Boolean);
      flash(clean ? c.clean : good ? c.hit : c.miss, good);
    }
    if (ev & EV.leave) s?.leave();
    if (ev & EV.finish) {
      const i = stageRef.current;
      const kept = withResult(loadBest(), i, h.stars, h.t, h.won);
      setBest(kept.best);
      setOver({ won: h.won, stars: h.stars, time: h.t, hits: h.hits, misses: h.misses, best: kept.better });
      if (h.won) {
        setCleared(markStageCleared(BIATHLON_SLUG, i, STAGE_COUNT));
        recordBest(BIATHLON_SLUG, h.stars, "score", `stage-${i + 1}`);
        recordAchievementEvent(BIATHLON_SLUG, "cleared");
      }
      recordResult(BIATHLON_SLUG, h.won ? "w" : "l");
      s?.finish(h.won);
      buzz?.fire(h.won ? "win" : "fail");
      setView("over");
    }
  }, [c, flash]);
  const handleRef = useRef(handle);
  handleRef.current = handle;

  // Boot, then one loop for as long as the page is open.
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!awake || !canvas) return;
    let dead = false, raf = 0, last = 0, seen = true, scale = 1, slow = 0, told = 0, beat = 0, stroke = 0;
    const still = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches === true ? 1 : 0;
    const coarse = window.matchMedia?.("(pointer: coarse)").matches === true;
    const fixed = new URLSearchParams(window.location.search).has("hq");
    const lost = () => {
      if (dead) return;
      if (light) { setFlat(true); return; }
      setReady(false);
      if (viewRef.current !== "title" && viewRef.current !== "list") setView("title");
      setLight(true);
    };
    // A long press on an iPhone selects the nearest text and cancels the touch, which would let go of the poles.
    const keepTouch = (e: TouchEvent) => { if (viewRef.current === "play" && e.cancelable) e.preventDefault(); };
    canvas.addEventListener("touchstart", keepTouch, { passive: false });
    canvas.addEventListener("webglcontextlost", lost);
    const watch = typeof IntersectionObserver === "undefined" ? null : new IntersectionObserver(([e]) => {
      seen = e.isIntersecting;
      if (!seen && viewRef.current === "play") setView("paused");
    });
    watch?.observe(canvas);
    const read = (core: Core): Hud => {
      const h = new Float32Array(core.memory.buffer, core.hud_ptr(), 16);
      return { t: h[0], hr: h[1], mine: h[3], rival: h[4], phase: h[6], leg: h[7], shot: h[8], penalty: h[9], wind: h[10], hits: h[11], misses: h[12], stars: h[13], won: h[14] > 0, rangeT: h[15] };
    };
    const size = () => {
      const r = canvas.getBoundingClientRect(), dpr = Math.min(window.devicePixelRatio || 1, light ? 1.1 : coarse ? 1.6 : 1.75) * scale;
      const w = Math.max(2, Math.round(r.width * dpr)), h = Math.max(2, Math.round(r.height * dpr));
      if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
    };
    const loop = (now: number) => {
      raf = requestAnimationFrame(loop);
      const e = engine.current;
      if (!e || document.hidden || !seen) { last = now; return; }
      const raw = last ? (now - last) / 1000 : 0, dt = Math.min(0.05, raw);
      last = now;
      const playing = viewRef.current === "play", moving = viewRef.current !== "paused";
      let ev = events.current;
      events.current = 0;
      if (playing) {
        const before = read(e.core);
        if (held.current && before.phase === 0) underway.current = true;
        e.core.push(held.current && before.phase === 0 ? 1 : 0);
        if (underway.current) ev |= e.core.tick(dt);
      }
      size();
      e.core.render(canvas.width, canvas.height, moving ? dt : 0, still);
      const h = read(e.core);
      if (ev & EV.range) held.current = false;
      if (ev) handleRef.current(ev, h);
      if (playing) {
        beat += (dt * h.hr) / 60;
        if (beat >= 1 && underway.current) {
          beat %= 1;
          const k = (h.hr - 70) / 125;
          if (h.phase === 1 || k > 0.55) sfx.current?.heart(h.phase === 1 ? 0.35 + k : k * 0.6);
          if (h.phase === 1) haptics.current?.fire("tap");
        }
        if (held.current && h.phase === 0) {
          stroke += dt * 1.9;
          if (stroke >= 1) { stroke = 0; sfx.current?.stroke(0.7); }
        } else stroke = 0.9;
      }
      if (ev || now - told > 66) { told = now; if (viewRef.current !== "title" && viewRef.current !== "list") setHud(h); }
      // A phone that cannot keep up gets a softer picture, never a slower race.
      if (!fixed && raw > 0 && raw < 0.4) {
        slow += (raw - slow) * 0.04;
        if (slow > 0.027 && scale > 0.5) { scale = Math.max(0.5, scale * 0.85); slow = 0.018; }
      }
    };
    void loadCore(canvas, light).then((made) => {
      if (dead) { made.bridge.dispose(); return; }
      engine.current = made;
      setUp(stageRef.current);
      setReady(true);
      recordAchievementEvent(BIATHLON_SLUG, "opened");
      const w = window as Window & { __biathlon?: Core };
      w.__biathlon = made.core;
      raf = requestAnimationFrame(loop);
      if (pending.current !== null) { const i = pending.current; pending.current = null; startRef.current(i); }
    }).catch(lost);
    return () => {
      dead = true;
      cancelAnimationFrame(raf);
      watch?.disconnect();
      canvas.removeEventListener("webglcontextlost", lost);
      canvas.removeEventListener("touchstart", keepTouch);
      engine.current?.bridge.dispose();
      engine.current = null;
    };
  }, [awake, light, setUp]);

  const press = useCallback(() => {
    const e = engine.current;
    if (!e || viewRef.current !== "play") return;
    held.current = true;
    events.current |= e.core.shoot();
  }, []);
  const release = useCallback(() => { held.current = false; }, []);
  const pause = useCallback((on: boolean) => { held.current = false; setView(on ? "paused" : "play"); }, []);

  useEffect(() => {
    const hide = () => { if (document.hidden && viewRef.current === "play") pause(true); };
    const down = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.key === " " && viewRef.current === "play") { e.preventDefault(); if (!e.repeat) press(); }
      else if ((e.key === "p" || e.key === "Escape") && viewRef.current === "play") pause(true);
      else if (e.key === "p" && viewRef.current === "paused") pause(false);
      else if (e.key === "Enter" && !e.repeat && e.target === document.body) {
        const button = containerRef.current?.querySelector<HTMLButtonElement>("[data-primary]");
        if (button) { e.preventDefault(); button.click(); }
      }
    };
    const up = (e: KeyboardEvent) => { if (e.key === " ") release(); };
    document.addEventListener("visibilitychange", hide);
    window.addEventListener("keydown", down);
    window.addEventListener("keyup", up);
    window.addEventListener("blur", release);
    return () => { document.removeEventListener("visibilitychange", hide); window.removeEventListener("keydown", down); window.removeEventListener("keyup", up); window.removeEventListener("blur", release); };
  }, [containerRef, pause, press, release]);

  useEffect(() => { if (view === "title" || view === "list") sfx.current?.setAmbience(false); }, [view]);

  const toggleMute = () => setMuted((was) => { writeMutedPref(MUTE_KEY, !was); sfx.current?.setMuted(!was); return !was; });
  const toList = () => { setView("list"); setUp(stageRef.current); };

  if (flat) return <Suspense fallback={null}><Flat locale={locale} /></Suspense>;

  const chapter = Math.floor(stage / PER_CHAPTER), total = courseOf(stage);
  const racing = (view === "play" || view === "paused") && hud !== null;
  const range = racing && hud.phase === 1;
  const gap = hud ? Math.round(hud.mine - hud.rival) : 0;
  const pulse = hud ? Math.round(hud.hr) : 90;
  const hot = pulse >= 165 ? "text-nordic-bib" : pulse >= 120 ? "text-nordic-rival" : "text-nordic-leaf";
  const WindArrow = hud && hud.wind < 0 ? MoveLeft : MoveRight;
  const hint = !hud ? ""
    : range ? (hud.rangeT < 0.6 ? c.ready : pulse > 115 ? c.calm : c.fire)
    : hud.penalty > 0 ? fill(c.loop, secs(hud.penalty))
    : pulse >= 182 ? c.glide : "";
  const along = (m: number) => `${Math.max(0, Math.min(100, (m / total) * 100))}%`;
  const lastStage = stage >= STAGE_COUNT - 1;
  const share = () => { if (over) void shareText(`${fill(c.shareText, stage + 1, secs(over.time), over.hits, over.hits + over.misses, "★".repeat(over.stars) + "☆".repeat(3 - over.stars))}\n${window.location.origin}${window.location.pathname}`); };

  return (
    <div ref={containerRef} data-game={BIATHLON_SLUG} data-juice="off" className={isImmersive ? "arcade-shell fixed inset-0 z-50 flex h-dvh w-screen flex-col overscroll-none bg-nordic-night p-2" : "mx-auto flex w-full max-w-6xl scroll-mt-16 flex-col"}>
      <div className={`nordic-stage relative w-full select-none overflow-hidden rounded-2xl border border-nordic-rim bg-nordic-night text-nordic-ink ${isImmersive ? "nordic-stage-full" : ""}`}>
        <canvas
          key={light ? "light" : "full"}
          ref={canvasRef}
          role="img"
          aria-label={`${c.how1}. ${c.how2}. ${c.how3}.`}
          className={`absolute inset-0 size-full ${view === "play" ? "touch-none" : ""}`}
          onPointerDown={(e) => { if (view !== "play") return; e.currentTarget.setPointerCapture(e.pointerId); press(); }}
          onPointerUp={release}
          onPointerCancel={release}
          onContextMenu={(e) => e.preventDefault()}
        />
        <picture className={`pointer-events-none absolute inset-0 transition-opacity duration-500 ${ready ? "opacity-0" : ""}`}>
          <source media="(max-width: 639px)" srcSet="/games/biathlon/poster-tall.webp" />
          <img src="/games/biathlon/poster.webp" alt="" width={1280} height={720} fetchPriority="high" className="size-full object-cover" />
        </picture>

        <div className="pointer-events-none absolute inset-x-0 top-0 z-10 flex flex-col gap-2 p-2 sm:p-3">
          <div className="flex items-start gap-2">
            {view === "list" ? <button type="button" className={iconButton} aria-label={c.resume} onClick={() => setView("title")}><ChevronLeft className="size-5" aria-hidden="true" /></button> : null}
            {racing ? (
              <div className={`min-w-0 px-3 py-1 ${chip}`}>
                <p className="text-xl font-black leading-6 tabular-nums">{fill(c.sec, secs(hud.t))}</p>
                <p className="whitespace-nowrap text-xs font-semibold tabular-nums text-nordic-dim">{fill(c.goal, secs(goal))}</p>
              </div>
            ) : null}
            <div className="ml-auto flex shrink-0 gap-1.5">
              {view === "play" ? <button type="button" className={iconButton} aria-label={c.pause} onClick={() => pause(true)}><Pause className="size-5" aria-hidden="true" /></button> : null}
              <button type="button" className={iconButton} aria-pressed={muted} aria-label={muted ? c.unmute : c.mute} onClick={toggleMute}>{muted ? <VolumeX className="size-5" aria-hidden="true" /> : <Volume2 className="size-5" aria-hidden="true" />}</button>
              <button type="button" className={iconButton} aria-label={isImmersive ? c.exit : c.full} onClick={togglePortal}>{isImmersive ? <Minimize2 className="size-5" aria-hidden="true" /> : <Maximize2 className="size-5" aria-hidden="true" />}</button>
            </div>
          </div>
          {racing ? (
            <div className={`mx-auto w-full max-w-xl px-3 py-1.5 ${chip}`}>
              <div className="flex items-center justify-between gap-2 text-xs font-bold">
                <span className="truncate text-nordic-dim">{fill(c.stage, stage + 1)}</span>
                <span className={`shrink-0 tabular-nums ${gap >= 0 ? "text-nordic-leaf" : "text-nordic-rival"}`}>{Math.abs(gap) < 2 ? c.level : fill(gap > 0 ? c.ahead : c.behind, Math.abs(gap))}</span>
              </div>
              <div className="relative mt-1.5 h-4" aria-hidden="true">
                <div className="absolute inset-x-0 top-1.5 h-1 rounded-full bg-nordic-rim" />
                {Array.from({ length: legsOf(stage) - 1 }, (_, i) => <span key={i} className="absolute left-(--nordic-at) top-0.5 h-3 w-1 -translate-x-1/2 rounded-sm bg-nordic-ink" style={{ "--nordic-at": along(((i + 1) * total) / legsOf(stage)) } as CSSProperties} />)}
                <span className="absolute left-(--nordic-at) top-0.5 size-3 -translate-x-1/2 rounded-full border border-nordic-night bg-nordic-rival" style={{ "--nordic-at": along(hud.rival) } as CSSProperties} />
                <span className="absolute left-(--nordic-at) top-0 size-4 -translate-x-1/2 rounded-full border-2 border-nordic-ink bg-nordic-bib" style={{ "--nordic-at": along(hud.mine) } as CSSProperties} />
              </div>
            </div>
          ) : null}
        </div>

        {racing && view === "play" ? (
          <div className="pointer-events-none absolute inset-x-0 bottom-0 z-10 flex flex-col items-center gap-2 p-3">
            {note ? <p key={note.n} className={`rounded-xl px-4 py-1.5 text-xl font-black shadow-lg ${note.good ? "bg-nordic-leaf text-nordic-night" : "bg-nordic-bib text-nordic-night"}`} role="status">{note.text}</p>
              : hud.t === 0 ? (
                <div className={`max-w-sm px-4 py-2 text-center ${chip}`}>
                  <p className="text-lg font-black">{stage + 1}. {c.names[stage]}</p>
                  <p className="mt-0.5 text-balance break-keep text-sm text-nordic-dim">{c.rules[chapter]}</p>
                  <p className="mt-1.5 text-base font-black text-nordic-rival">{c.hold}</p>
                </div>
              ) : hint ? <p className={`max-w-sm text-balance break-keep px-3 py-1.5 text-center text-base font-bold ${chip}`}>{hint}</p> : null}
            <div className="flex flex-wrap items-center justify-center gap-2">
              <span className={`inline-flex items-center gap-2 px-3 py-1.5 text-lg font-black tabular-nums ${chip}`}>
                <Heart className={`nordic-beat size-6 fill-current ${hot}`} style={{ "--nordic-beat": `${(60 / Math.max(60, pulse)).toFixed(2)}s` } as CSSProperties} aria-hidden="true" />
                {fill(c.bpm, pulse)}
              </span>
              {range ? (
                <span className={`inline-flex items-center gap-1.5 px-3 py-2 ${chip}`} role="img" aria-label={`${fill(c.stage, stage + 1)} ${c.hits} ${marks.filter(Boolean).length}/${SHOTS}`}>
                  {Array.from({ length: SHOTS }, (_, i) => <span key={i} className={`size-5 rounded-full border-2 ${i < marks.length ? (marks[i] ? "border-nordic-leaf bg-nordic-ink" : "border-nordic-bib bg-nordic-bib") : i === marks.length ? "border-nordic-rival bg-nordic-night" : "border-nordic-rim bg-nordic-night"}`} />)}
                </span>
              ) : null}
              {range && Math.abs(hud.wind) > 0.1 ? (
                <span className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-sm font-bold tabular-nums ${chip}`}>{c.wind}<WindArrow className="size-6 text-nordic-rival" aria-hidden="true" />{Math.abs(hud.wind).toFixed(1)}</span>
              ) : null}
            </div>
          </div>
        ) : null}

        {view === "title" ? (
          <div className="absolute inset-0 z-0 flex flex-col justify-end gap-3 bg-linear-to-t from-nordic-night/90 via-nordic-night/35 to-transparent p-4 sm:p-6">
            <div>
              <p className="text-4xl font-black drop-shadow-lg sm:text-5xl">{c.title}</p>
              <p className="mt-1 text-balance break-keep text-base font-semibold drop-shadow">{c.tag}</p>
            </div>
            <ul className="nordic-tall-only space-y-1 text-sm font-medium text-nordic-ink">
              {[c.how1, c.how2, c.how3].map((t, i) => <li key={i} className="flex gap-2 break-keep"><span className="mt-1.5 size-2 shrink-0 rounded-full bg-nordic-bib" aria-hidden="true" />{t}</li>)}
            </ul>
            <div className="flex flex-wrap items-center gap-2">
              <button type="button" data-primary className={primaryButton} onClick={() => start(stage)}><Play className="size-5 fill-current" aria-hidden="true" /><span>{waiting ? c.loading : fill(c.play, stage + 1)}</span></button>
              <button type="button" className={quietButton} onClick={() => { setAwake(true); setView("list"); }}><List className="size-5" aria-hidden="true" /><span>{c.list}</span></button>
              <span className="hidden text-xs text-nordic-dim sm:inline">{c.key}</span>
            </div>
          </div>
        ) : null}

        {view === "list" ? (
          <div className="absolute inset-0 overflow-y-auto overscroll-contain bg-nordic-night/90 p-3 pt-16 sm:p-6 sm:pt-16">
            <div className="mx-auto grid max-w-4xl gap-5 pb-4">
              {c.chapters.map((name, ch) => (
                <section key={ch} aria-label={name}>
                  <h2 className="text-lg font-black">{name}</h2>
                  <p className="mb-2 break-keep text-sm text-nordic-dim">{c.rules[ch]}</p>
                  <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-3">
                    {Array.from({ length: PER_CHAPTER }, (_, k) => {
                      const i = ch * PER_CHAPTER + k, b = best[i], n = b?.stars ?? (cleared.includes(i) ? 1 : 0);
                      return (
                        <button key={i} type="button" onClick={() => start(i)} aria-current={i === stage ? "step" : undefined} className={`flex min-h-14 flex-col justify-center gap-1 rounded-xl border px-3 py-1.5 text-left transition-transform active:scale-95 ${i === stage ? "border-nordic-bib bg-nordic-glass" : "border-nordic-rim bg-nordic-glass/70"}`}>
                          <span className="break-keep text-sm font-bold leading-tight">{i + 1}. {c.names[i]}</span>
                          <span className="flex items-center justify-between gap-2"><Stars n={n} />{b ? <span className="text-xs tabular-nums text-nordic-dim">{fill(c.sec, secs(b.time))}</span> : null}</span>
                        </button>
                      );
                    })}
                  </div>
                </section>
              ))}
            </div>
          </div>
        ) : null}

        {view === "paused" ? (
          <div className="absolute inset-0 z-20 flex flex-col items-center justify-center gap-2 bg-nordic-night/75 p-4">
            <p className="mb-1 text-2xl font-black">{c.pause}</p>
            <button type="button" data-primary className={`w-full max-w-xs ${primaryButton}`} onClick={() => pause(false)}><Play className="size-5 fill-current" aria-hidden="true" />{c.resume}</button>
            <button type="button" className={`w-full max-w-xs ${quietButton}`} onClick={() => start(stage)}><RotateCcw className="size-5" aria-hidden="true" />{c.restart}</button>
            <button type="button" className={`w-full max-w-xs ${quietButton}`} onClick={toList}><List className="size-5" aria-hidden="true" />{c.menu}</button>
          </div>
        ) : null}

        {view === "over" && over ? (
          <div className="absolute inset-0 z-20 flex items-end justify-center overflow-y-auto bg-nordic-night/40 p-3 sm:items-center">
            <div className="flex w-full max-w-sm flex-col gap-2.5 rounded-2xl border border-nordic-rim bg-nordic-night/90 p-4 text-center shadow-xl" role="status">
              <p className={`text-balance break-keep text-2xl font-black ${over.won ? "text-nordic-leaf" : "text-nordic-bib"}`}>{over.won ? (lastStage ? c.all : c.win) : c.lose}</p>
              {over.won ? <div className="flex justify-center"><Stars n={over.stars} size="size-9" /></div> : <p className="text-base font-bold">{fill(c.loseTip, secs(Math.max(0.1, over.time - goal)))}</p>}
              <dl className="grid grid-cols-3 gap-1 border-y border-nordic-rim py-2">
                {[[c.time, fill(c.sec, secs(over.time))], [c.hits, `${over.hits}/${over.hits + over.misses}`], [c.penalty, fill(c.sec, over.misses * 10)]].map(([k, v]) => <div key={k}><dt className="text-xs text-nordic-dim">{k}</dt><dd className="text-lg font-black tabular-nums">{v}</dd></div>)}
              </dl>
              {over.won ? <p className="text-sm font-semibold text-nordic-dim">{over.best ? <span className="text-nordic-rival">{c.best} </span> : null}{over.stars < 3 ? fill(c.three, secs(goal * 0.95)) : null}</p> : <p className="text-balance break-keep text-sm text-nordic-dim">{over.misses ? fill(c.tipMiss, over.misses, over.misses * 10) : c.tipSlow}</p>}
              <button type="button" data-primary className={primaryButton} onClick={() => start(over.won && !lastStage ? stage + 1 : stage)}>{over.won && !lastStage ? <Play className="size-5 fill-current" aria-hidden="true" /> : <RotateCcw className="size-5" aria-hidden="true" />}{over.won && !lastStage ? c.next : c.again}</button>
              <div className="grid grid-cols-2 gap-2">
                {over.won && !lastStage ? <button type="button" className={quietButton} onClick={() => start(stage)}><RotateCcw className="size-4" aria-hidden="true" />{c.again}</button> : <button type="button" className={quietButton} onClick={toList}><List className="size-4" aria-hidden="true" />{c.menu}</button>}
                <button type="button" className={quietButton} onClick={share}><Share2 className="size-4" aria-hidden="true" />{copied ? c.shared : c.share}</button>
              </div>
            </div>
          </div>
        ) : null}
      </div>
    </div>
  );
}
