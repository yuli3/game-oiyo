// 그래비티 아틀라스 / Gravity Atlas (2026-12-15).
// 세운이 "최신 AI의 한계를 보여 줄 웹 우주 시뮬레이터 대작"을 주문해서 만든 원작. 진짜 N체 중력(Rust -> WebAssembly)
// 위에서 점화 한 번으로 항로를 내는 24개 임무와, 먼지 수만 개가 도는 창조 모드. 그림은 전부 셰이더 계산이고
// 그림 파일은 없다. 규칙은 lib/games/gravity-atlas/run.ts, 화면은 gravity-atlas/scene.ts, 진행은 gravity-atlas/engine.ts.
import { useCallback, useEffect, useRef, useState } from "react";
import {
  ArrowDown, ArrowLeft, ArrowRight, ArrowUp, ChevronLeft, Eraser, Eye, Flame, Globe, Lock, Maximize2, Minimize2, Orbit, Play,
  RotateCcw, Route, Share2, Sparkles, Star, Sun, Volume2, VolumeX, CircleDot, Hand,
} from "lucide-react";
import { useArcadePortal } from "../../lib/games/arcade-portal";
import { readMutedPref, writeMutedPref } from "../../lib/games/game-audio";
import { normalizeGameLocale } from "../../lib/games/game-text";
import { createHaptics, readHapticsEnabled, type Haptics } from "../../lib/games/haptics";
import { recordAchievementEvent, recordBest, recordResult } from "../../lib/games/records";
import { useClipboardShare } from "../../lib/games/use-clipboard-share";
import { ATLAS_COPY, fill } from "../../lib/games/gravity-atlas/copy";
import { CHAPTERS, MISSIONS, type Mission, type Objective } from "../../lib/games/gravity-atlas/missions";
import { isUnlocked, loadSave, nextMission, totalStars, withClear, withFlight, writeSave, type AtlasSave } from "../../lib/games/gravity-atlas/save";
import { createAtlasSfx, type AtlasSfx } from "../../lib/games/gravity-atlas/sfx";
import { SYSTEMS } from "../../lib/games/gravity-atlas/systems";
import type { Engine, EngineEvent, Hud, Label, SandboxPreset, SandboxTool } from "./gravity-atlas/engine";
import type { Locale } from "../../lib/i18n";

const SLUG = "gravity-atlas";
const MUTE_KEY = "oiyo:gravity-atlas:muted";
const WARP_STEPS = [1, 4, 16, 64];
const PRESETS: SandboxPreset[] = ["collision", "feast", "nursery"];
const TOOLS: SandboxTool[] = ["look", "planet", "star", "hole"];

type View = "title" | "map" | "play" | "sandbox";
type Result =
  | { kind: "cleared"; stars: 1 | 2 | 3; used: number; seconds: number; burns: number; best: boolean }
  | { kind: "failed"; reason: "crashed" | "lost" | "timeout"; body: number };

const chip = "rounded-xl border border-atlas-rim bg-atlas-glass/80 text-atlas-ink shadow backdrop-blur";
const iconButton = "inline-flex size-11 shrink-0 items-center justify-center rounded-xl border border-atlas-rim bg-atlas-glass/80 text-atlas-ink backdrop-blur transition-transform active:scale-95 disabled:opacity-40";
const iconButtonOn = "inline-flex size-11 shrink-0 items-center justify-center rounded-xl border border-atlas-cyan bg-atlas-cyan text-atlas-void transition-transform active:scale-95";
const primaryButton = "inline-flex min-h-12 items-center justify-center gap-2 rounded-xl bg-atlas-gold px-5 text-base font-black text-atlas-void shadow-lg transition-transform active:scale-95 disabled:opacity-40";
const quietButton = "inline-flex min-h-12 items-center justify-center gap-2 rounded-xl border border-atlas-rim bg-atlas-glass/80 px-4 text-sm font-bold text-atlas-ink backdrop-blur transition-transform active:scale-95 disabled:opacity-40";

const fmt = (v: number) => (v >= 100 ? v.toFixed(0) : v >= 10 ? v.toFixed(1) : v.toFixed(2));
const fmt1 = (v: number) => (Math.round(v * 10) / 10).toFixed(1);
const clock = (seconds: number) => `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, "0")}`;

export default function GravityAtlas({ locale }: { locale: string }) {
  const c = ATLAS_COPY[normalizeGameLocale(locale)] ?? ATLAS_COPY.en;
  const { isImmersive, containerRef, togglePortal } = useArcadePortal({ locale: locale as Locale });
  const { copied, shareText } = useClipboardShare();
  const [view, setView] = useState<View>("title");
  const [ready, setReady] = useState(false);
  const [error, setError] = useState(false);
  const [save, setSave] = useState<AtlasSave>({ stars: {}, best: {} });
  const [chapter, setChapter] = useState(0);
  const [mission, setMission] = useState<Mission | null>(null);
  const [hud, setHud] = useState<Hud | null>(null);
  const [result, setResult] = useState<Result | null>(null);
  const [muted, setMuted] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const [preset, setPreset] = useState<SandboxPreset>("collision");
  const [tool, setTool] = useState<SandboxTool>("look");
  const [touched, setTouched] = useState(false);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const dustCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const labelRefs = useRef(new Map<string, HTMLSpanElement>());
  const engine = useRef<Engine | null>(null);
  const sfx = useRef<AtlasSfx | null>(null);
  const haptics = useRef<Haptics | null>(null);
  const saveRef = useRef(save);
  const missionRef = useRef<Mission | null>(null);
  const viewRef = useRef<View>("title");
  const noteTimer = useRef(0);
  const cRef = useRef(c);
  cRef.current = c;
  saveRef.current = save;
  missionRef.current = mission;
  viewRef.current = view;

  const persist = useCallback((next: AtlasSave) => { saveRef.current = next; setSave(next); writeSave(next); }, []);

  const flash = useCallback((text: string) => {
    setNote(text);
    window.clearTimeout(noteTimer.current);
    noteTimer.current = window.setTimeout(() => setNote(null), 2200);
  }, []);

  const repeatTimer = useRef(0);
  const stopRepeat = useCallback(() => { window.clearTimeout(repeatTimer.current); window.clearInterval(repeatTimer.current); repeatTimer.current = 0; }, []);
  const onEvent = useCallback((event: EngineEvent) => {
    const s = sfx.current;
    const buzz = haptics.current;
    if (event.type === "aim") { s?.tick(); setTouched(true); }
    else if (event.type === "burn") { s?.ignite(Math.min(1, event.dv / Math.max(0.5, (missionRef.current?.fuel ?? 4) * 0.5))); buzz?.fire("place"); }
    else if (event.type === "objective") { if (event.objective.type === "gate") s?.gate(); else s?.objective(); buzz?.fire("success"); }
    else if (event.type === "warp") s?.warp(true);
    else if (event.type === "slow") { s?.slow(); flash(cRef.current.slowed); }
    else if (event.type === "apex") { s?.slow(); flash(cRef.current.apex); }
    else if (event.type === "spawn") { s?.spawn(); buzz?.fire("place"); }
    else if (event.type === "merge") { s?.merge(); buzz?.fire("combo"); }
    else if (event.type === "cleared") {
      const m = missionRef.current;
      if (!m) return;
      s?.clear();
      buzz?.fire("win");
      const before = saveRef.current.best[m.id];
      const next = withClear(saveRef.current, m.id, event.stars, event.used);
      persist(next);
      recordResult(SLUG, "w");
      recordAchievementEvent(SLUG, "cleared");
      recordBest(SLUG, totalStars(next), "score", `${Object.keys(next.stars).length}/${MISSIONS.length}`);
      setResult({ kind: "cleared", stars: event.stars, used: event.used, seconds: event.seconds, burns: event.burns, best: before === undefined || event.used < before - 1e-9 });
    } else if (event.type === "failed") {
      if (event.reason === "crashed") s?.crash(); else s?.lost();
      buzz?.fire("fail");
      persist(withFlight(saveRef.current, undefined));
      recordResult(SLUG, "l");
      setResult({ kind: "failed", reason: event.reason, body: event.body });
    }
  }, [flash, persist]);

  const onLabels = useCallback((labels: readonly Label[]) => {
    for (const label of labels) {
      const el = labelRefs.current.get(label.id);
      if (!el) continue;
      el.hidden = !label.visible;
      if (label.visible) el.style.transform = `translate(${Math.round(label.x)}px, ${Math.round(label.y + 14)}px) translateX(-50%)`;
    }
  }, []);

  // Boot: the wasm core and the scene load after the first paint, so the page itself stays light.
  useEffect(() => {
    const mu = readMutedPref(MUTE_KEY);
    setMuted(mu);
    sfx.current = createAtlasSfx();
    sfx.current.setMuted(mu);
    haptics.current = createHaptics({ enabled: readHapticsEnabled() });
    const loaded = loadSave();
    setSave(loaded);
    saveRef.current = loaded;
    setChapter(MISSIONS[nextMission(loaded)].chapter);
    let dead = false;
    const canvas = canvasRef.current;
    if (!canvas) return;
    void (async () => {
      try {
        const { Engine: EngineClass } = await import("./gravity-atlas/engine");
        const params = new URLSearchParams(window.location.search);
        const coarse = window.matchMedia?.("(pointer: coarse)").matches || (navigator.hardwareConcurrency ?? 8) <= 4;
        const quality = params.get("quality") === "low" || (params.get("quality") !== "high" && coarse) ? "low" : "high";
        const made = await EngineClass.create({
          canvas, dustCanvas: dustCanvasRef.current, quality, reducedMotion: window.matchMedia?.("(prefers-reduced-motion: reduce)").matches === true,
          onHud: (h) => { if (!dead) setHud(h); },
          onEvent: (e) => { if (!dead) onEvent(e); },
          onLabels,
        });
        if (dead) { made.dispose(); return; }
        engine.current = made;
        (window as Window & { __atlas?: Engine }).__atlas = made;
        made.showcase(CHAPTERS[MISSIONS[nextMission(loaded)].chapter]);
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
  }, [onEvent, onLabels]);

  // Keep the flight in progress: a refresh or a closed tab resumes where the ship was.
  useEffect(() => {
    if (view !== "play") return;
    const store = () => {
      const flight = engine.current?.flight();
      if (flight) writeSave(withFlight(saveRef.current, flight));
    };
    const timer = window.setInterval(store, 3000);
    const hidden = () => { if (document.hidden) { store(); engine.current?.setPaused(true); } else engine.current?.setPaused(false); };
    document.addEventListener("visibilitychange", hidden);
    return () => { window.clearInterval(timer); document.removeEventListener("visibilitychange", hidden); };
  }, [view]);

  useEffect(() => { requestAnimationFrame(() => engine.current?.scene.resize()); }, [isImmersive, view]);

  const begin = useCallback((m: Mission, resume = false) => {
    const e = engine.current;
    if (!e) return;
    const flight = resume ? saveRef.current.flight : undefined;
    if (!resume) persist(withFlight(saveRef.current, undefined));
    setMission(m);
    missionRef.current = m;
    setResult(null);
    setTouched(false);
    setView("play");
    e.startMission(m, flight);
    sfx.current?.select();
    sfx.current?.setAmbience(true);
    recordAchievementEvent(SLUG, "played");
    requestAnimationFrame(() => containerRef.current?.scrollIntoView({ block: "start" }));
  }, [containerRef, persist]);

  const toMap = useCallback((at?: number) => {
    const e = engine.current;
    const flight = e?.flight();
    if (flight) persist(withFlight(saveRef.current, flight));
    const ch = at ?? missionRef.current?.chapter ?? chapter;
    setChapter(ch);
    setResult(null);
    setMission(null);
    setView("map");
    e?.showcase(CHAPTERS[ch]);
    sfx.current?.select();
  }, [chapter, persist]);

  const toTitle = useCallback(() => {
    setResult(null);
    setMission(null);
    setView("title");
    engine.current?.showcase(CHAPTERS[MISSIONS[nextMission(saveRef.current)].chapter]);
    sfx.current?.setAmbience(false);
  }, []);

  const toSandbox = useCallback((p: SandboxPreset) => {
    setPreset(p);
    setTool("look");
    if (engine.current) engine.current.tool = "look";
    setResult(null);
    setMission(null);
    setView("sandbox");
    engine.current?.startSandbox(p);
    sfx.current?.select();
    sfx.current?.setAmbience(true);
    recordAchievementEvent(SLUG, "played");
  }, []);

  const pickChapter = useCallback((i: number) => {
    setChapter(i);
    engine.current?.showcase(CHAPTERS[i]);
    sfx.current?.select();
  }, []);

  const main = useCallback(() => {
    const e = engine.current;
    if (!e || result) return;
    if (e.phase === "plan") e.ignite();
    else if (e.phase === "fly") { e.plan(); sfx.current?.select(); }
  }, [result]);

  const toggleMute = useCallback(() => {
    setMuted((was) => {
      const next = !was;
      writeMutedPref(MUTE_KEY, next);
      sfx.current?.setMuted(next);
      return next;
    });
  }, []);

  const share = useCallback(() => {
    if (!mission || result?.kind !== "cleared") return;
    const text = fill(c.shareText, { name: c.mission[mission.id].name, stars: "★".repeat(result.stars) + "☆".repeat(3 - result.stars), used: fmt(result.used), par: fmt(mission.par) });
    void shareText(`${text}\n${window.location.origin}${window.location.pathname}`);
  }, [c, mission, result, shareText]);

  // Keyboard: arrows fine-tune the burn, Space fires or plans, 1-4 set the clock.
  useEffect(() => {
    if (view !== "play") return;
    const down = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const target = e.target as HTMLElement | null;
      if (target && /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName)) return;
      const k = e.key.toLowerCase();
      const eng = engine.current;
      if (!eng) return;
      if (k === "arrowup" || k === "w") eng.nudge(1, 0);
      else if (k === "arrowdown" || k === "s") eng.nudge(-1, 0);
      else if (k === "arrowleft" || k === "a") eng.nudge(0, 1);
      else if (k === "arrowright" || k === "d") eng.nudge(0, -1);
      else if (k === " " || k === "enter") { if (target?.tagName === "BUTTON") return; main(); }
      else if (k >= "1" && k <= "4") eng.setWarp(WARP_STEPS[Number(k) - 1]);
      else if (k === "r" && missionRef.current) begin(missionRef.current);
      else if (k === "m") toggleMute();
      else if (k === "escape") toMap();
      else return;
      e.preventDefault();
    };
    window.addEventListener("keydown", down);
    return () => window.removeEventListener("keydown", down);
  }, [begin, main, toMap, toggleMute, view]);

  const bodyName = (m: Mission, index: number) => c.bodies[SYSTEMS[m.system].bodies[index]?.id] ?? "";
  const objectiveText = (m: Mission, o: Objective, i: number) => {
    if (o.type === "flyby") return fill(c.flyby, { body: bodyName(m, o.body), d: fmt(o.within) });
    if (o.type === "orbit") return fill(c.orbit, { body: bodyName(m, o.body), t: o.hold });
    if (o.type === "escape") return c.escape;
    const gates = m.objectives.filter((x) => x.type === "gate").length;
    return fill(c.gate, { n: m.objectives.slice(0, i + 1).filter((x) => x.type === "gate").length, m: gates });
  };

  const playing = view === "play" && mission && hud;
  const phase = hud?.phase;
  const current = playing ? mission.objectives[Math.min(hud.objective, mission.objectives.length - 1)] : null;
  const stars = totalStars(save);
  const labelIds = mission ? SYSTEMS[mission.system].bodies.map((b) => b.id) : [];
  const nextIndex = mission ? mission.index + 1 : 0;
  const canNext = Boolean(mission && MISSIONS[nextIndex] && isUnlocked(save, nextIndex));
  const orbitText = hud?.orbit ? fill(c.orbitNow, { lo: fmt1(hud.orbit.low), hi: fmt1(hud.orbit.high), min: fmt1(hud.orbit.min), max: fmt1(hud.orbit.max) }) : "";
  const forecastText = !hud || hud.forecast === "none" ? "" : hud.forecast === "crash" ? c.crashAhead : orbitText ? (hud.forecast === "top" ? `${orbitText} · ${c.orbitTop}` : hud.forecast === "meets" ? `${orbitText} · ${c.meets}` : orbitText) : hud.forecast === "meets" ? c.meets : fill(c.misses, { d: fmt(hud.closest) });
  const repeat = (prograde: number, radial: number) => ({
    onPointerDown: () => {
      stopRepeat();
      repeatTimer.current = window.setTimeout(() => {
        repeatTimer.current = window.setInterval(() => engine.current?.nudge(prograde, radial), 70);
      }, 320);
    },
    onPointerUp: stopRepeat, onPointerLeave: stopRepeat, onPointerCancel: stopRepeat,
  });
  const forecastClass = hud?.forecast === "meets" ? "text-atlas-gold" : hud?.forecast === "top" ? "text-atlas-leaf" : hud?.forecast === "crash" ? "text-atlas-ember" : "text-atlas-dim";

  return (
    <div
      ref={containerRef}
      data-game={SLUG}
      data-juice="off"
      className={isImmersive ? "arcade-shell fixed inset-0 z-50 flex h-dvh w-screen flex-col gap-2 overscroll-none bg-atlas-void p-2" : "mx-auto flex w-full max-w-6xl flex-col gap-2"}
    >
      <div className={`gravity-atlas-stage relative w-full touch-none select-none overflow-hidden rounded-2xl border border-atlas-rim bg-atlas-void text-atlas-ink ${isImmersive ? "gravity-atlas-stage-full" : ""}`}>
        <canvas ref={canvasRef} className="absolute inset-0 size-full touch-none" role="img" aria-label={c.help} />
        <canvas ref={dustCanvasRef} className="pointer-events-none absolute inset-0 size-full" aria-hidden="true" />

        {/* Names under the worlds, moved by the engine every frame. */}
        {view === "play" ? labelIds.map((id) => (
          <span key={id} ref={(el) => { if (el) labelRefs.current.set(id, el); else labelRefs.current.delete(id); }} hidden className="gravity-atlas-label pointer-events-none rounded-md bg-atlas-void/60 px-1.5 py-0.5 text-xs font-semibold text-atlas-dim">
            {c.bodies[id]}
          </span>
        )) : null}

        {/* Top bar */}
        <div className="pointer-events-none absolute inset-x-0 top-0 flex items-start gap-2 p-2 sm:p-3">
          {view !== "title" ? (
            <button type="button" className={`pointer-events-auto ${iconButton}`} aria-label={view === "map" ? c.title : c.menu} onClick={() => (view === "map" ? toTitle() : view === "sandbox" ? toTitle() : toMap())}>
              <ChevronLeft className="size-5" aria-hidden="true" />
            </button>
          ) : null}
          {playing ? (
            <div className={`min-w-0 flex-1 px-3 py-1.5 ${chip}`}>
              <p className="truncate text-xs font-semibold text-atlas-dim">{mission.index + 1}. {c.mission[mission.id].name}</p>
              <p className="text-sm font-bold leading-snug">{current ? objectiveText(mission, current, Math.min(hud.objective, mission.objectives.length - 1)) : ""}</p>
              {mission.objectives.length > 1 ? (
                <div className="mt-1 flex gap-1" aria-hidden="true">
                  {mission.objectives.map((_, i) => <span key={i} className={`h-1.5 w-5 rounded-full ${i < hud.objective ? "bg-atlas-leaf" : i === hud.objective ? "bg-atlas-gold" : "bg-atlas-rim"}`} />)}
                </div>
              ) : null}
              {hud.holdNeed > 0 && hud.hold > 0 ? <p className="mt-0.5 text-xs font-bold text-atlas-leaf">{fill(c.hold, { n: hud.hold.toFixed(1), m: hud.holdNeed })}</p> : null}
            </div>
          ) : <div className="flex-1" />}
          <div className="pointer-events-auto flex shrink-0 gap-1.5">
            {playing ? (
              <button type="button" className={iconButton} aria-label={c.retry} title={c.retry} onClick={() => begin(mission)}><RotateCcw className="size-5" aria-hidden="true" /></button>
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
          <div className="absolute inset-0 flex items-center justify-center bg-atlas-void p-6 text-center">
            <p className="text-base font-semibold">{c.error}</p>
          </div>
        ) : null}

        {/* Title */}
        {!error && view === "title" ? (
          <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-end gap-3 bg-linear-to-t from-atlas-void via-atlas-void/30 to-transparent p-4 pb-5 text-center sm:justify-center sm:bg-none sm:pb-4">
            <h2 className="text-4xl font-black tracking-tight drop-shadow-lg sm:text-6xl">{c.title}</h2>
            <p className="max-w-md text-sm font-medium text-atlas-ink drop-shadow sm:text-base">{c.tagline}</p>
            <div className="pointer-events-auto mt-1 flex w-full max-w-sm flex-col gap-2">
              {save.flight ? (
                <button type="button" disabled={!ready} className={primaryButton} onClick={() => { const m = MISSIONS.find((x) => x.id === save.flight?.mission); if (m) begin(m, true); }}>
                  <Play className="size-5" aria-hidden="true" /><span>{c.resume}</span>
                </button>
              ) : (
                <button type="button" disabled={!ready} className={primaryButton} onClick={() => begin(MISSIONS[nextMission(save)])}>
                  <Flame className="size-5" aria-hidden="true" /><span>{c.start}</span>
                </button>
              )}
              <div className="grid grid-cols-2 gap-2">
                <button type="button" disabled={!ready} className={quietButton} onClick={() => toMap(MISSIONS[nextMission(save)].chapter)}>
                  <Route className="size-4" aria-hidden="true" /><span>{c.missions}</span>
                </button>
                <button type="button" disabled={!ready} className={quietButton} onClick={() => toSandbox("collision")}>
                  <Sparkles className="size-4" aria-hidden="true" /><span>{c.sandbox}</span>
                </button>
              </div>
            </div>
            {ready ? (
              <p className="flex items-center gap-1 text-xs font-semibold text-atlas-gold"><Star className="size-3.5 fill-current" aria-hidden="true" /><span>{fill(c.allStars, { n: stars, m: MISSIONS.length * 3 })}</span></p>
            ) : (
              <p className="flex items-center gap-1 text-xs font-semibold text-atlas-dim" role="status"><Orbit className="size-3.5 animate-spin" aria-hidden="true" /><span>{c.loading}</span></p>
            )}
          </div>
        ) : null}

        {/* Mission map */}
        {ready && view === "map" ? (
          <div className="absolute inset-x-0 bottom-0 top-14 flex flex-col gap-2 overflow-y-auto p-2 sm:top-16 sm:p-3">
            <div className="grid grid-cols-4 gap-1.5">
              {c.chapters.map((name, i) => (
                <button key={name} type="button" aria-pressed={chapter === i} onClick={() => pickChapter(i)} className={`min-h-11 rounded-xl border px-1 text-xs font-bold backdrop-blur transition-transform active:scale-95 sm:text-sm ${chapter === i ? "border-atlas-gold bg-atlas-gold text-atlas-void" : "border-atlas-rim bg-atlas-glass/80 text-atlas-ink"}`}>
                  {name}
                </button>
              ))}
            </div>
            <p className="text-center text-xs font-medium text-atlas-dim">{c.chapterNotes[chapter]}</p>
            <div className="mt-auto flex snap-x gap-2 overflow-x-auto pb-1">
              {MISSIONS.filter((m) => m.chapter === chapter).map((m) => {
                const open = isUnlocked(save, m.index);
                const got = save.stars[m.id] ?? 0;
                return (
                  <button key={m.id} type="button" disabled={!open} onClick={() => begin(m)} aria-label={open ? `${m.index + 1}. ${c.mission[m.id].name}` : `${m.index + 1}. ${c.locked}`} className="flex min-h-20 w-40 shrink-0 snap-start flex-col items-start gap-1 rounded-xl border border-atlas-rim bg-atlas-glass/85 p-2.5 text-left backdrop-blur transition-transform active:scale-95 disabled:opacity-55">
                    <span className="flex w-full items-center justify-between gap-1 text-xs font-semibold text-atlas-dim">
                      <span>{m.index + 1}</span>
                      {open ? (
                        <span className="flex text-atlas-gold" aria-hidden="true">{[1, 2, 3].map((n) => <Star key={n} className={`size-3.5 ${n <= got ? "fill-current" : "opacity-30"}`} />)}</span>
                      ) : <Lock className="size-3.5" aria-hidden="true" />}
                    </span>
                    <span className="text-sm font-bold leading-tight">{c.mission[m.id].name}</span>
                  </button>
                );
              })}
            </div>
          </div>
        ) : null}

        {/* Flight */}
        {playing && !result ? (
          <>
            {note ? <p className={`pointer-events-none absolute left-1/2 top-24 -translate-x-1/2 px-3 py-1 text-xs font-bold ${chip}`} role="status">{note}</p> : null}
              {phase === "plan" && !touched && !note && hud.objective === 0 ? (
                <p className={`pointer-events-none absolute inset-x-2 top-20 mx-auto flex w-fit max-w-xl items-center gap-1.5 px-3 py-1.5 text-center text-xs font-semibold sm:text-sm ${chip}`}>
                  <Hand className="size-4 shrink-0 text-atlas-gold" aria-hidden="true" /><span>{mission.index < 3 ? c.mission[mission.id].brief : c.planHint}</span>
                </p>
              ) : null}
            <div className="pointer-events-none absolute inset-x-0 bottom-0 flex flex-col gap-2 p-2 sm:p-3">
              <div className="flex items-end justify-between gap-2">
                <div className={`pointer-events-auto flex gap-1 p-1 ${chip}`} role="group" aria-label={c.warp}>
                  {WARP_STEPS.map((w) => (
                    <button key={w} type="button" aria-pressed={hud.warp === w} disabled={phase !== "fly"} onClick={() => engine.current?.setWarp(w)} className={`min-h-11 min-w-11 rounded-lg px-1 text-sm font-black tabular-nums transition-transform active:scale-95 disabled:opacity-40 ${hud.warp === w ? "bg-atlas-cyan text-atlas-void" : "text-atlas-ink"}`}>
                      {w}×
                    </button>
                  ))}
                </div>
                <div className="pointer-events-auto flex gap-1.5">
                  <button type="button" className={iconButton} aria-label={c.viewRoute} title={c.viewRoute} onClick={() => engine.current?.frameRoute()}><Route className="size-5" aria-hidden="true" /></button>
                  <button type="button" className={iconButton} aria-label={c.viewShip} title={c.viewShip} onClick={() => engine.current?.frameShip()}><Eye className="size-5" aria-hidden="true" /></button>
                </div>
              </div>
              {phase === "plan" ? (
                <div className="pointer-events-auto flex items-center justify-center gap-1.5">
                  <button type="button" className={iconButton} aria-label={c.radialIn} title={c.radialIn} onClick={() => engine.current?.nudge(0, 1)} {...repeat(0, 1)}><ArrowLeft className="size-5" aria-hidden="true" /></button>
                  <button type="button" className={iconButton} aria-label={c.retrograde} title={c.retrograde} onClick={() => engine.current?.nudge(-1, 0)} {...repeat(-1, 0)}><ArrowDown className="size-5" aria-hidden="true" /></button>
                  <button type="button" className={iconButton} aria-label={c.prograde} title={c.prograde} onClick={() => engine.current?.nudge(1, 0)} {...repeat(1, 0)}><ArrowUp className="size-5" aria-hidden="true" /></button>
                  <button type="button" className={iconButton} aria-label={c.radialOut} title={c.radialOut} onClick={() => engine.current?.nudge(0, -1)} {...repeat(0, -1)}><ArrowRight className="size-5" aria-hidden="true" /></button>
                  <button type="button" className={iconButton} aria-label={c.clearAim} disabled={hud.aim <= 0} onClick={() => engine.current?.setAim(0, 0)}><Eraser className="size-5" aria-hidden="true" /></button>
                </div>
              ) : null}
              <div className={`pointer-events-auto flex items-center gap-3 p-2 ${chip}`}>
                <div className="min-w-0 flex-1">
                  <div className="flex items-baseline justify-between gap-2 text-xs font-semibold">
                    <span className="text-atlas-dim">{c.fuel} <span className="font-mono text-sm font-black tabular-nums text-atlas-ink">{fmt(Math.max(0, hud.fuel - hud.aim))}</span><span className="font-mono tabular-nums"> / {fmt(hud.fuelMax)}</span></span>
                    <span className="font-mono tabular-nums text-atlas-dim">{clock(hud.seconds)}</span>
                  </div>
                  <progress className="gravity-atlas-fuel mt-1 h-2 w-full overflow-hidden rounded-full" value={Math.max(0, hud.fuel - hud.aim)} max={hud.fuelMax} aria-label={c.fuel} />
                  <p className={`mt-1 min-h-4 text-xs font-bold leading-snug ${forecastClass}`} role="status">{forecastText}</p>
                </div>
                <button type="button" className={primaryButton} disabled={phase === "fly" && hud.fuel <= 0.0001} onClick={main}>
                  {phase === "plan" ? <Flame className="size-5" aria-hidden="true" /> : <Route className="size-5" aria-hidden="true" />}
                  <span>{phase === "plan" ? (hud.aim > 0 ? `${c.burn} ${fmt(hud.aim)}` : c.coast) : c.planBurn}</span>
                </button>
              </div>
            </div>
          </>
        ) : null}

        {/* Result */}
        {view === "play" && mission && result ? (
          <div className="absolute inset-0 flex items-end justify-center overflow-y-auto p-3 sm:items-center" role="dialog" aria-label={result.kind === "cleared" ? c.cleared : c.retry}>
            <div className={`flex w-full max-w-sm flex-col gap-3 rounded-2xl border p-4 shadow-lg backdrop-blur ${result.kind === "cleared" ? "border-atlas-gold bg-atlas-glass/90" : "border-atlas-ember bg-atlas-void/90"}`}>
              {result.kind === "cleared" ? (
                <>
                  <p className="text-center text-xs font-semibold text-atlas-dim">{mission.index + 1}. {c.mission[mission.id].name}</p>
                  <p className="text-center text-2xl font-black text-atlas-gold">{c.cleared}</p>
                  <p className="flex justify-center gap-1 text-atlas-gold" role="img" aria-label={`${result.stars}/3`}>
                    {[1, 2, 3].map((n) => <Star key={n} className={`size-9 ${n <= result.stars ? "fill-current" : "opacity-25"}`} aria-hidden="true" />)}
                  </p>
                  <dl className="grid grid-cols-2 gap-x-4 gap-y-1 text-sm">
                    <dt className="text-atlas-dim">{c.used}</dt><dd className="text-right font-mono font-bold tabular-nums">{fmt(result.used)}</dd>
                    <dt className="text-atlas-dim">{c.par}</dt><dd className="text-right font-mono font-bold tabular-nums">{fmt(mission.par)}</dd>
                    <dt className="text-atlas-dim">{c.time}</dt><dd className="text-right font-mono font-bold tabular-nums">{clock(result.seconds)}</dd>
                    <dt className="text-atlas-dim">{c.burns}</dt><dd className="text-right font-mono font-bold tabular-nums">{result.burns}</dd>
                  </dl>
                  <div className="grid grid-cols-2 gap-2">
                    {canNext ? (
                      <button type="button" className={`col-span-2 ${primaryButton}`} onClick={() => begin(MISSIONS[nextIndex])}><Play className="size-5" aria-hidden="true" /><span>{c.next}</span></button>
                    ) : null}
                    <button type="button" className={quietButton} onClick={() => begin(mission)}><RotateCcw className="size-4" aria-hidden="true" /><span>{c.retry}</span></button>
                    <button type="button" className={quietButton} onClick={share}><Share2 className="size-4" aria-hidden="true" /><span>{copied ? c.shared : c.share}</span></button>
                    <button type="button" className={`col-span-2 ${quietButton}`} onClick={() => toMap()}>{c.menu}</button>
                  </div>
                </>
              ) : (
                <>
                  <p className="text-center text-xl font-black text-atlas-ember">
                    {result.reason === "crashed" ? fill(c.crashed, { body: bodyName(mission, result.body) }) : result.reason === "lost" ? c.lost : c.timeout}
                  </p>
                  <p className="text-center text-sm text-atlas-dim">{c.mission[mission.id].brief}</p>
                  <div className="grid grid-cols-2 gap-2">
                    <button type="button" className={`col-span-2 ${primaryButton}`} onClick={() => begin(mission)}><RotateCcw className="size-5" aria-hidden="true" /><span>{c.retry}</span></button>
                    <button type="button" className={`col-span-2 ${quietButton}`} onClick={() => toMap()}>{c.menu}</button>
                  </div>
                </>
              )}
            </div>
          </div>
        ) : null}

        {/* Sandbox */}
        {ready && view === "sandbox" && hud ? (
          <div className="pointer-events-none absolute inset-x-0 bottom-0 flex flex-col gap-2 p-2 sm:p-3">
            <p className={`mx-auto px-3 py-1 text-center text-xs font-semibold ${chip}`}>
              {tool === "look" ? c.sandboxNote : c.sandboxHint} · {fill(c.bodiesCount, { n: hud.bodies })} · {fill(c.dustCount, { n: hud.dust.toLocaleString() })}
            </p>
            <div className="pointer-events-auto flex flex-wrap items-center justify-center gap-1.5">
              {TOOLS.map((t) => {
                const Icon = t === "look" ? Eye : t === "planet" ? Globe : t === "star" ? Sun : CircleDot;
                return (
                  <button key={t} type="button" aria-pressed={tool === t} aria-label={c.tools[t]} title={c.tools[t]} className={tool === t ? iconButtonOn : iconButton} onClick={() => { setTool(t); if (engine.current) engine.current.tool = t; sfx.current?.select(); }}>
                    <Icon className="size-5" aria-hidden="true" />
                  </button>
                );
              })}
              <div className={`flex gap-1 p-1 ${chip}`} role="group" aria-label={c.warp}>
                {WARP_STEPS.slice(0, 3).map((w) => (
                  <button key={w} type="button" aria-pressed={hud.warp === w} onClick={() => engine.current?.setWarp(w)} className={`min-h-11 min-w-11 rounded-lg px-1 text-sm font-black tabular-nums ${hud.warp === w ? "bg-atlas-cyan text-atlas-void" : "text-atlas-ink"}`}>
                    {w}×
                  </button>
                ))}
              </div>
            </div>
            <div className="pointer-events-auto grid grid-cols-3 gap-1.5">
              {PRESETS.map((p) => (
                <button key={p} type="button" aria-pressed={preset === p} onClick={() => toSandbox(p)} className={`min-h-11 rounded-xl border px-1 text-xs font-bold backdrop-blur transition-transform active:scale-95 sm:text-sm ${preset === p ? "border-atlas-gold bg-atlas-gold text-atlas-void" : "border-atlas-rim bg-atlas-glass/80 text-atlas-ink"}`}>
                  {c.presets[p]}
                </button>
              ))}
            </div>
          </div>
        ) : null}
      </div>
      <p className="px-1 text-xs text-muted-foreground">{c.credit}</p>
    </div>
  );
}
