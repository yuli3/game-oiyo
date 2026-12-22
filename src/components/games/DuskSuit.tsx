// 노을 슈트 / Dusk Suit (2026-12-22).
// 세운이 "아이언맨처럼 도심지 날아다니기 게임"을 주문해서 만든 오리지널. 비행의 느낌만 빌리고 주인공·슈트·도시·소리는
// 모두 우리 것: 가람시 옥상 구조대원 하루가 손바닥 분사 슈트로 노을 진 도시를 날며 고리를 지나고, 옥상의 사람을
// 구하고, 드론을 쫓는다. 규칙은 lib/games/dusk-suit/, 화면은 dusk-suit/scene.ts, 진행·조작은 dusk-suit/engine.ts.
import { useCallback, useEffect, useRef, useState, type CSSProperties } from "react";
import {
  ArrowDown, ArrowUp, ChevronLeft, Lock, Maximize2, Minimize2, Navigation, Play, RotateCcw, Route, Share2, Star, Volume2, VolumeX, Wind, Zap,
} from "lucide-react";
import { useArcadePortal } from "../../lib/games/arcade-portal";
import { readMutedPref, writeMutedPref } from "../../lib/games/game-audio";
import { normalizeGameLocale } from "../../lib/games/game-text";
import { createHaptics, readHapticsEnabled, type Haptics } from "../../lib/games/haptics";
import { recordAchievementEvent, recordBest, recordResult } from "../../lib/games/records";
import { useClipboardShare } from "../../lib/games/use-clipboard-share";
import { CHAPTERS, stages, type Stage } from "../../lib/games/dusk-suit/stages";
import { SUIT_COPY, fill, type GameLocale } from "../../lib/games/dusk-suit/copy";
import { isUnlocked, loadSave, nextStage, totalStars, withClear, writeSave, type SuitSave } from "../../lib/games/dusk-suit/save";
import { createSuitSfx, type SuitSfx } from "../../lib/games/dusk-suit/sfx";
import type { RunEvent } from "../../lib/games/dusk-suit/run";
import type { Arrow, Engine, Hud } from "./dusk-suit/engine";
import type { Locale } from "../../lib/i18n";

const SLUG = "dusk-suit";
const MUTE_KEY = "oiyo:dusk-suit:muted";

type View = "title" | "map" | "play" | "free";
type Result =
  | { kind: "cleared"; stars: 1 | 2 | 3; seconds: number; hull: number; best: boolean }
  | { kind: "failed"; reason: "crashed" | "timeout" };

const chip = "rounded-xl border border-suit-rim bg-suit-glass/80 text-suit-ink shadow backdrop-blur";
const iconButton = "inline-flex size-11 shrink-0 items-center justify-center rounded-xl border border-suit-rim bg-suit-glass/80 text-suit-ink backdrop-blur transition-transform active:scale-95 disabled:opacity-40";
const primaryButton = "inline-flex min-h-12 items-center justify-center gap-2 rounded-xl bg-suit-persimmon px-5 text-base font-black text-suit-night shadow-lg transition-transform active:scale-95 disabled:opacity-40";
const quietButton = "inline-flex min-h-12 items-center justify-center gap-2 rounded-xl border border-suit-rim bg-suit-glass/80 px-4 text-sm font-bold text-suit-ink backdrop-blur transition-transform active:scale-95 disabled:opacity-40";
const holdButton = "pointer-events-auto inline-flex size-14 select-none items-center justify-center rounded-full border border-suit-rim bg-suit-glass/70 text-suit-ink backdrop-blur active:bg-suit-persimmon active:text-suit-night";

const secs = (v: number) => v.toFixed(1);

export default function DuskSuit({ locale }: { locale: string }) {
  const lang = normalizeGameLocale(locale) as GameLocale;
  const c = SUIT_COPY[lang] ?? SUIT_COPY.en;
  const { isImmersive, containerRef, togglePortal } = useArcadePortal({ locale: locale as Locale });
  const { copied, shareText } = useClipboardShare();
  const [view, setView] = useState<View>("title");
  const [ready, setReady] = useState(false);
  const [error, setError] = useState(false);
  const [save, setSave] = useState<SuitSave>({ stars: {}, best: {} });
  const [chapter, setChapter] = useState(0);
  const [stage, setStage] = useState<Stage | null>(null);
  const [hud, setHud] = useState<Hud | null>(null);
  const [result, setResult] = useState<Result | null>(null);
  const [muted, setMuted] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const [touch, setTouch] = useState(false);
  const [moved, setMoved] = useState(false);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const arrowRef = useRef<HTMLDivElement | null>(null);
  const knobRef = useRef<HTMLDivElement | null>(null);
  const engine = useRef<Engine | null>(null);
  const sfx = useRef<SuitSfx | null>(null);
  const haptics = useRef<Haptics | null>(null);
  const saveRef = useRef(save);
  const stageRef = useRef<Stage | null>(null);
  const noteTimer = useRef(0);
  const cRef = useRef(c);
  cRef.current = c;
  saveRef.current = save;
  stageRef.current = stage;

  const persist = useCallback((next: SuitSave) => { saveRef.current = next; setSave(next); writeSave(next); }, []);
  const flash = useCallback((text: string) => {
    setNote(text);
    window.clearTimeout(noteTimer.current);
    noteTimer.current = window.setTimeout(() => setNote(null), 2400);
  }, []);

  const onEvent = useCallback((ev: RunEvent) => {
    const s = sfx.current;
    const buzz = haptics.current;
    if (ev.type === "ring") { s?.ring(); buzz?.fire("tap"); }
    else if (ev.type === "pickup") { s?.pickup(); buzz?.fire("success"); }
    else if (ev.type === "drop") { s?.drop(); buzz?.fire("success"); }
    else if (ev.type === "tag") { s?.tag(); buzz?.fire("combo"); }
    else if (ev.type === "boost") s?.boost();
    else if (ev.type === "dry") { s?.dry(); flash(cRef.current.dry); }
    else if (ev.type === "bump") { s?.bump(Math.min(1, ev.damage / 30 + 0.3)); buzz?.fire("place"); }
    else if (ev.type === "cleared") {
      const st = stageRef.current;
      if (!st) return;
      s?.clear();
      buzz?.fire("win");
      const before = saveRef.current.best[st.id];
      const next = withClear(saveRef.current, st.id, ev.stars, ev.seconds);
      persist(next);
      recordResult(SLUG, "w");
      recordAchievementEvent(SLUG, "cleared");
      recordBest(SLUG, totalStars(next), "score", `${Object.keys(next.stars).length}/${stages().length}`);
      setResult({ kind: "cleared", stars: ev.stars, seconds: ev.seconds, hull: ev.hull, best: before === undefined || ev.seconds < before - 1e-9 });
    } else if (ev.type === "crashed" || ev.type === "timeout") {
      if (ev.type === "crashed") s?.crash(); else s?.timeout();
      buzz?.fire("fail");
      recordResult(SLUG, "l");
      setResult({ kind: "failed", reason: ev.type });
    }
  }, [flash, persist]);

  const onArrow = useCallback((a: Arrow) => {
    const el = arrowRef.current;
    if (el) {
      el.hidden = !a.visible;
      if (a.visible) {
        el.style.transform = `translate(${Math.round(a.x)}px, ${Math.round(a.y)}px)`;
        el.dataset.onscreen = a.onScreen ? "1" : "0";
        const pointer = el.firstElementChild as HTMLElement | null;
        if (pointer) pointer.style.transform = a.onScreen ? "rotate(90deg)" : `rotate(${(a.angle * 180) / Math.PI + 90}deg)`;
        const label = el.lastElementChild as HTMLElement | null;
        if (label) label.textContent = fill(cRef.current.meters, { d: Math.round(a.distance) });
      }
    }
    const knob = knobRef.current;
    const st = engine.current?.stickState();
    if (knob) {
      knob.hidden = !st;
      if (st) knob.style.transform = `translate(${Math.round(st.x0)}px, ${Math.round(st.y0)}px)`;
      const dot = knob.firstElementChild as HTMLElement | null;
      if (dot && st) dot.style.transform = `translate(${Math.round(st.dx * 40)}px, ${Math.round(st.dy * 40)}px)`;
      if (st) setMoved(true);
    }
  }, []);

  // Boot: the scene loads after the first paint, so the page stays light.
  useEffect(() => {
    const mu = readMutedPref(MUTE_KEY);
    setMuted(mu);
    sfx.current = createSuitSfx();
    sfx.current.setMuted(mu);
    haptics.current = createHaptics({ enabled: readHapticsEnabled() });
    const loaded = loadSave();
    setSave(loaded);
    saveRef.current = loaded;
    setChapter(stages()[nextStage(loaded)].chapter);
    setTouch(window.matchMedia?.("(pointer: coarse)").matches === true);
    let dead = false;
    const canvas = canvasRef.current;
    if (!canvas) return;
    void (async () => {
      try {
        const { Engine: EngineClass } = await import("./dusk-suit/engine");
        const params = new URLSearchParams(window.location.search);
        const coarse = window.matchMedia?.("(pointer: coarse)").matches || (navigator.hardwareConcurrency ?? 8) <= 4;
        const quality = params.get("quality") === "low" || (params.get("quality") !== "high" && coarse) ? "low" : "high";
        const made = await EngineClass.create({
          canvas, quality, reducedMotion: window.matchMedia?.("(prefers-reduced-motion: reduce)").matches === true,
          onHud: (h) => { if (!dead) setHud(h); },
          onEvent: (e) => { if (!dead) onEvent(e); },
          onArrow,
          onFlight: (thrust, speed, boosting) => sfx.current?.setFlight(thrust, speed, boosting),
        });
        if (dead) { made.dispose(); return; }
        engine.current = made;
        (window as Window & { __suit?: Engine }).__suit = made;
        made.showcase(CHAPTERS[stages()[nextStage(loaded)].chapter]);
        await made.warm();
        if (dead) return;
        setReady(true);
        recordAchievementEvent(SLUG, "opened");
      } catch {
        if (!dead) setError(true);
      }
    })();
    return () => {
      dead = true;
      window.clearTimeout(noteTimer.current);
      engine.current?.dispose();
      engine.current = null;
      sfx.current?.close();
    };
  }, [onEvent, onArrow]);

  useEffect(() => {
    const hidden = () => engine.current?.setPaused(document.hidden);
    document.addEventListener("visibilitychange", hidden);
    return () => document.removeEventListener("visibilitychange", hidden);
  }, []);

  useEffect(() => { requestAnimationFrame(() => engine.current?.scene.resize()); }, [isImmersive, view]);

  const begin = useCallback((s: Stage) => {
    const e = engine.current;
    if (!e) return;
    setStage(s);
    stageRef.current = s;
    setResult(null);
    setView("play");
    setMoved(false);
    e.startStage(s);
    if (new URLSearchParams(window.location.search).get("auto") === "1") e.autopilot(true);
    sfx.current?.select();
    sfx.current?.setAmbience(true);
    recordAchievementEvent(SLUG, "played");
    requestAnimationFrame(() => containerRef.current?.scrollIntoView({ block: "start" }));
  }, [containerRef]);

  const free = useCallback((ch: number) => {
    const e = engine.current;
    if (!e) return;
    setStage(null);
    setResult(null);
    setView("free");
    e.startFree(CHAPTERS[ch]);
    sfx.current?.select();
    sfx.current?.setAmbience(true);
    flash(c.freeNote);
    recordAchievementEvent(SLUG, "played");
  }, [c.freeNote, flash]);

  const toMap = useCallback((at?: number) => {
    const ch = at ?? stageRef.current?.chapter ?? chapter;
    setChapter(ch);
    setResult(null);
    setStage(null);
    setView("map");
    engine.current?.showcase(CHAPTERS[ch]);
    sfx.current?.select();
    sfx.current?.setAmbience(false);
  }, [chapter]);

  const toTitle = useCallback(() => {
    setResult(null);
    setStage(null);
    setView("title");
    engine.current?.showcase(CHAPTERS[stages()[nextStage(saveRef.current)].chapter]);
    sfx.current?.setAmbience(false);
  }, []);

  const pickChapter = useCallback((i: number) => {
    setChapter(i);
    engine.current?.showcase(CHAPTERS[i]);
    sfx.current?.select();
  }, []);

  const toggleMute = useCallback(() => {
    setMuted((was) => {
      const next = !was;
      writeMutedPref(MUTE_KEY, next);
      sfx.current?.setMuted(next);
      return next;
    });
  }, []);

  const share = useCallback(() => {
    if (!stage || result?.kind !== "cleared") return;
    const text = fill(c.shareText, { name: c.stage[stage.id], time: secs(result.seconds), stars: "★".repeat(result.stars) + "☆".repeat(3 - result.stars) });
    void shareText(`${text}\n${window.location.origin}${window.location.pathname}`);
  }, [c, result, shareText, stage]);

  // Keys outside flight: R retries, M mutes, Esc goes back.
  useEffect(() => {
    if (view !== "play" && view !== "free") return;
    const down = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const k = e.key.toLowerCase();
      if (k === "r" && stageRef.current) begin(stageRef.current);
      else if (k === "m") toggleMute();
      else if (k === "escape") toMap();
      else return;
      e.preventDefault();
    };
    window.addEventListener("keydown", down);
    return () => window.removeEventListener("keydown", down);
  }, [begin, toMap, toggleMute, view]);

  const all = stages();
  const goal = stage && hud ? stage.goals[Math.min(hud.goal, stage.goals.length - 1)] : null;
  const ringsBefore = stage && hud ? stage.goals.slice(0, hud.goal + 1).filter((g) => g.type === "ring").length : 0;
  const goalText = !goal || !stage ? "" : goal.type === "ring" ? fill(c.ring, { n: ringsBefore, m: stage.goals.length })
    : goal.type === "pickup" ? c.pickup : goal.type === "drop" ? (goal.p.y < 3 ? c.dropPlaza : c.dropRoof) : c.chase;
  const brief = stage ? (stage.kind === "rings" ? c.briefRings : stage.kind === "rescue" ? c.briefRescue : c.briefChase) : "";
  const flying = (view === "play" || view === "free") && hud && !result;
  const hold = (button: "up" | "down" | "boost") => ({
    onPointerDown: (e: React.PointerEvent) => { e.preventDefault(); (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId); engine.current?.setButton(button, true); setTouch(true); },
    onPointerUp: () => engine.current?.setButton(button, false),
    onPointerCancel: () => engine.current?.setButton(button, false),
    onLostPointerCapture: () => engine.current?.setButton(button, false),
    onContextMenu: (e: React.MouseEvent) => e.preventDefault(),
  });
  const stars = totalStars(save);

  return (
    <div
      ref={containerRef}
      data-game={SLUG}
      data-juice="off"
      className={isImmersive ? "arcade-shell fixed inset-0 z-50 flex h-dvh w-screen flex-col gap-2 overscroll-none bg-suit-night p-2" : "mx-auto flex w-full max-w-6xl scroll-mt-16 flex-col gap-2"}
    >
      <div className={`dusk-suit-stage relative w-full touch-none select-none overflow-hidden rounded-2xl border border-suit-rim bg-suit-night text-suit-ink ${isImmersive ? "dusk-suit-stage-full" : ""}`}>
        <canvas ref={canvasRef} className="absolute inset-0 size-full touch-none" role="img" aria-label={c.help} onPointerDown={(e) => { if (e.pointerType === "touch") setTouch(true); }} />

        {/* Where the goal is: a marker on it, or an arrow at the edge pointing to it. */}
        <div ref={arrowRef} hidden className="dusk-suit-float pointer-events-none -ml-5 -mt-5 flex size-10 flex-col items-center">
          <Navigation className="size-8 fill-suit-brass text-suit-night drop-shadow" aria-hidden="true" />
          <span className="mt-0.5 whitespace-nowrap rounded bg-suit-night/70 px-1 text-xs font-bold tabular-nums text-suit-brass" />
        </div>
        <div ref={knobRef} hidden className="dusk-suit-float pointer-events-none -ml-14 -mt-14 flex size-28 items-center justify-center rounded-full border-2 border-suit-ink/30 bg-suit-night/20">
          <div className="size-12 rounded-full bg-suit-ink/40" />
        </div>

        {/* Top bar */}
        <div className="pointer-events-none absolute inset-x-0 top-0 flex items-start gap-2 p-2 sm:p-3">
          {view !== "title" ? (
            <button type="button" className={`pointer-events-auto ${iconButton}`} aria-label={c.back} onClick={() => (view === "map" ? toTitle() : view === "free" ? toMap() : toMap())}>
              <ChevronLeft className="size-5" aria-hidden="true" />
            </button>
          ) : null}
          {view === "play" && stage && hud ? (
            <div className={`min-w-0 flex-1 px-3 py-1.5 ${chip}`}>
              <p className="truncate text-xs font-semibold text-suit-dim">{stage.index + 1}. {c.stage[stage.id]} · <span className="tabular-nums">{secs(hud.seconds)}s</span> / {c.par} {stage.par}s</p>
              <p className="text-sm font-bold leading-snug">{goalText}</p>
              {stage.goals.length > 1 ? (
                <div className="mt-1 flex flex-wrap gap-1" aria-hidden="true">
                  {stage.goals.map((_, i) => <span key={i} className={`h-1.5 w-4 rounded-full ${i < hud.goal ? "bg-suit-leaf" : i === hud.goal ? "bg-suit-brass" : "bg-suit-rim"}`} />)}
                </div>
              ) : null}
              {hud.hold > 0 ? <p className="mt-0.5 text-xs font-bold text-suit-leaf">{fill(c.hold, { p: Math.round(hud.hold * 100) })}</p> : hud.carrying ? <p className="mt-0.5 text-xs font-bold text-suit-teal">{c.carrying}</p> : null}
            </div>
          ) : <div className="flex-1" />}
          <div className="pointer-events-auto flex shrink-0 gap-1.5">
            {view === "play" && stage ? (
              <button type="button" className={iconButton} aria-label={c.retry} title={c.retry} onClick={() => begin(stage)}><RotateCcw className="size-5" aria-hidden="true" /></button>
            ) : null}
            <button type="button" className={iconButton} aria-pressed={muted} aria-label={muted ? c.unmute : c.mute} onClick={toggleMute}>
              {muted ? <VolumeX className="size-5" aria-hidden="true" /> : <Volume2 className="size-5" aria-hidden="true" />}
            </button>
            <button type="button" className={iconButton} aria-label={isImmersive ? c.exitFull : c.full} onClick={togglePortal}>
              {isImmersive ? <Minimize2 className="size-5" aria-hidden="true" /> : <Maximize2 className="size-5" aria-hidden="true" />}
            </button>
          </div>
        </div>

        {error ? (
          <div className="absolute inset-0 flex items-center justify-center bg-suit-night p-6 text-center">
            <p className="text-base font-semibold">{c.error}</p>
          </div>
        ) : null}

        {/* Title */}
        {!error && view === "title" ? (
          <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-end gap-3 bg-linear-to-t from-suit-night via-suit-night/30 to-transparent p-4 pb-5 text-center sm:items-start sm:justify-center sm:bg-linear-to-r sm:pl-10 sm:text-left">
            <p className="text-xs font-bold tracking-widest text-suit-brass">{c.hero}</p>
            <h2 className="text-5xl font-black tracking-tight drop-shadow-lg sm:text-7xl">{c.title}</h2>
            <p className="max-w-md text-sm font-medium text-suit-ink drop-shadow sm:text-base">{c.tagline}</p>
            <div className="pointer-events-auto mt-1 flex w-full max-w-sm flex-col gap-2">
              <button type="button" disabled={!ready} className={primaryButton} onClick={() => begin(all[nextStage(save)])}>
                <Play className="size-5" aria-hidden="true" /><span>{c.start}</span>
              </button>
              <div className="grid grid-cols-2 gap-2">
                <button type="button" disabled={!ready} className={quietButton} onClick={() => toMap(all[nextStage(save)].chapter)}>
                  <Route className="size-4" aria-hidden="true" /><span>{c.stages}</span>
                </button>
                <button type="button" disabled={!ready} className={quietButton} onClick={() => free(all[nextStage(save)].chapter)}>
                  <Wind className="size-4" aria-hidden="true" /><span>{c.free}</span>
                </button>
              </div>
            </div>
            {ready ? (
              <p className="flex items-center gap-1 text-xs font-semibold text-suit-brass"><Star className="size-3.5 fill-current" aria-hidden="true" /><span>{fill(c.allStars, { n: stars, m: all.length * 3 })}</span></p>
            ) : (
              <p className="text-xs font-semibold text-suit-dim" role="status">{c.loading}</p>
            )}
          </div>
        ) : null}

        {/* Stage map */}
        {ready && view === "map" ? (
          <div className="absolute inset-x-0 bottom-0 top-14 flex flex-col gap-2 overflow-y-auto p-2 sm:top-16 sm:p-3">
            <div className="grid grid-cols-4 gap-1.5">
              {c.chapters.map((name, i) => (
                <button key={name} type="button" aria-pressed={chapter === i} onClick={() => pickChapter(i)} className={`min-h-11 rounded-xl border px-1 text-xs font-bold backdrop-blur transition-transform active:scale-95 sm:text-sm ${chapter === i ? "border-suit-brass bg-suit-brass text-suit-night" : "border-suit-rim bg-suit-glass/80 text-suit-ink"}`}>
                  {name}
                </button>
              ))}
            </div>
            <p className={`mx-auto px-3 py-1 text-center text-xs font-medium ${chip}`}>{c.chapterNotes[chapter]}</p>
            <div className="mt-auto flex snap-x gap-2 overflow-x-auto pb-1">
              {all.filter((s) => s.chapter === chapter).map((s) => {
                const open = isUnlocked(save, s.index);
                const got = save.stars[s.id] ?? 0;
                const best = save.best[s.id];
                return (
                  <button key={s.id} type="button" disabled={!open} onClick={() => begin(s)} aria-label={open ? `${s.index + 1}. ${c.stage[s.id]}` : `${s.index + 1}. ${c.locked}`} className="flex min-h-24 w-40 shrink-0 snap-start flex-col items-start gap-1 rounded-xl border border-suit-rim bg-suit-glass/85 p-2.5 text-left backdrop-blur transition-transform active:scale-95 disabled:opacity-55">
                    <span className="flex w-full items-center justify-between gap-1 text-xs font-semibold text-suit-dim">
                      <span>{s.index + 1}</span>
                      {open ? (
                        <span className="flex text-suit-brass" aria-hidden="true">{[1, 2, 3].map((n) => <Star key={n} className={`size-3.5 ${n <= got ? "fill-current" : "opacity-30"}`} />)}</span>
                      ) : <Lock className="size-3.5" aria-hidden="true" />}
                    </span>
                    <span className="text-sm font-bold leading-tight">{c.stage[s.id]}</span>
                    <span className="mt-auto text-xs text-suit-dim tabular-nums">{c.par} {s.par}s{best !== undefined ? ` · ${c.best} ${secs(best)}s` : ""}</span>
                  </button>
                );
              })}
            </div>
            <button type="button" className={`mx-auto ${quietButton}`} onClick={() => free(chapter)}><Wind className="size-4" aria-hidden="true" /><span>{c.free} · {c.chapters[chapter]}</span></button>
          </div>
        ) : null}

        {/* Flight */}
        {flying ? (
          <>
            {note ? <p className={`pointer-events-none absolute left-1/2 top-28 -translate-x-1/2 px-3 py-1 text-center text-xs font-bold ${chip}`} role="status">{note}</p> : null}
            {view === "play" && stage && !moved && hud.seconds < 6 ? (
              <p className={`pointer-events-none absolute inset-x-2 top-28 mx-auto w-fit max-w-xl px-3 py-1.5 text-center text-xs font-semibold sm:text-sm ${chip}`}>
                {brief}<br /><span className="text-suit-dim">{touch ? c.touch : c.keys}</span>
              </p>
            ) : null}
            <div className="pointer-events-none absolute inset-x-0 bottom-0 flex items-end justify-between gap-2 p-2 sm:p-3">
              <div className={`w-40 px-2.5 py-1.5 sm:w-52 ${chip}`}>
                <div className="flex items-center justify-between text-xs font-semibold"><span className="text-suit-dim">{c.hull}</span><span className="tabular-nums">{Math.round(hud.hull)}</span></div>
                <div className="mt-0.5 h-1.5 overflow-hidden rounded-full bg-suit-rim"><div className={`h-full w-(--suit-fill) rounded-full ${hud.hull < 35 ? "bg-suit-persimmon" : "bg-suit-leaf"}`} style={{ '--suit-fill': `${hud.hull}%` } as CSSProperties} /></div>
                <div className="mt-1 flex items-center justify-between text-xs font-semibold"><span className="text-suit-dim">{c.charge}</span><span className="tabular-nums">{Math.round(hud.charge)}</span></div>
                <div className="mt-0.5 h-1.5 overflow-hidden rounded-full bg-suit-rim"><div className={`h-full w-(--suit-fill) rounded-full ${hud.lockout ? "bg-suit-rim" : hud.boosting ? "bg-suit-brass" : "bg-suit-teal"}`} style={{ '--suit-fill': `${hud.charge}%` } as CSSProperties} /></div>
                <p className="mt-1 text-xs tabular-nums text-suit-dim">{Math.round(hud.speed * 3.6)} km/h · {Math.round(hud.altitude)} m</p>
              </div>
              {touch ? (
                <div className="flex items-end gap-2">
                  <div className="flex flex-col gap-2">
                    <button type="button" className={holdButton} aria-label={c.up} {...hold("up")}><ArrowUp className="size-6" aria-hidden="true" /></button>
                    <button type="button" className={holdButton} aria-label={c.down} {...hold("down")}><ArrowDown className="size-6" aria-hidden="true" /></button>
                  </div>
                  <button type="button" className={`${holdButton} size-20 border-suit-persimmon`} aria-label={c.boost} {...hold("boost")}><Zap className="size-8" aria-hidden="true" /></button>
                </div>
              ) : null}
            </div>
          </>
        ) : null}

        {/* Result */}
        {view === "play" && stage && result ? (
          <div className="absolute inset-0 flex items-end justify-center overflow-y-auto p-3 sm:items-center" role="dialog" aria-label={result.kind === "cleared" ? c.cleared : c.retry}>
            <div className={`flex w-full max-w-sm flex-col gap-3 rounded-2xl border p-4 shadow-lg backdrop-blur ${result.kind === "cleared" ? "border-suit-brass bg-suit-glass/90" : "border-suit-persimmon bg-suit-night/90"}`}>
              {result.kind === "cleared" ? (
                <>
                  <p className="text-center text-xs font-semibold text-suit-dim">{stage.index + 1}. {c.stage[stage.id]}</p>
                  <p className="text-center text-2xl font-black text-suit-brass">{c.cleared}</p>
                  <p className="flex justify-center gap-1 text-suit-brass" role="img" aria-label={`${result.stars}/3`}>
                    {[1, 2, 3].map((n) => <Star key={n} className={`size-9 ${n <= result.stars ? "fill-current" : "opacity-25"}`} aria-hidden="true" />)}
                  </p>
                  {result.best ? <p className="text-center text-sm font-bold text-suit-leaf">{c.newBest}</p> : null}
                  <dl className="grid grid-cols-2 gap-x-4 gap-y-1 text-sm">
                    <dt className="text-suit-dim">{c.time}</dt><dd className="text-right font-mono font-bold tabular-nums">{secs(result.seconds)}s</dd>
                    <dt className="text-suit-dim">{c.par}</dt><dd className="text-right font-mono font-bold tabular-nums">{stage.par}s</dd>
                    <dt className="text-suit-dim">{c.best}</dt><dd className="text-right font-mono font-bold tabular-nums">{secs(save.best[stage.id] ?? result.seconds)}s</dd>
                    <dt className="text-suit-dim">{c.hull}</dt><dd className="text-right font-mono font-bold tabular-nums">{result.hull}</dd>
                  </dl>
                  <div className="grid grid-cols-2 gap-2">
                    {all[stage.index + 1] && isUnlocked(save, stage.index + 1) ? (
                      <button type="button" className={`col-span-2 ${primaryButton}`} onClick={() => begin(all[stage.index + 1])}><Play className="size-5" aria-hidden="true" /><span>{c.next}</span></button>
                    ) : null}
                    <button type="button" className={quietButton} onClick={() => begin(stage)}><RotateCcw className="size-4" aria-hidden="true" /><span>{c.retry}</span></button>
                    <button type="button" className={quietButton} onClick={share}><Share2 className="size-4" aria-hidden="true" /><span>{copied ? c.shared : c.share}</span></button>
                    <button type="button" className={`col-span-2 ${quietButton}`} onClick={() => toMap()}>{c.menu}</button>
                  </div>
                </>
              ) : (
                <>
                  <p className="text-center text-xl font-black text-suit-persimmon">{result.reason === "crashed" ? c.crashed : c.timeout}</p>
                  <p className="text-center text-sm text-suit-dim">{brief}</p>
                  <div className="grid grid-cols-2 gap-2">
                    <button type="button" className={`col-span-2 ${primaryButton}`} onClick={() => begin(stage)}><RotateCcw className="size-5" aria-hidden="true" /><span>{c.retry}</span></button>
                    <button type="button" className={`col-span-2 ${quietButton}`} onClick={() => toMap()}>{c.menu}</button>
                  </div>
                </>
              )}
            </div>
          </div>
        ) : null}
      </div>
      <p className="px-1 text-xs text-muted-foreground">{c.credit}</p>
    </div>
  );
}
