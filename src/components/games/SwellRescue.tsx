// 너울 구조대 / Swell Rescue (2026-12-26).
// 세운이 "러스트와 C++로 해양시뮬레이터"를 주문해서 만든 오리지널. 바다는 C++(wasm/swell-rescue/cpp), 배와 규칙은 Rust
// (wasm/swell-rescue/src), 그림은 3D 엔진 없이 WebGL2로 직접 그린다(swell-rescue/scene.ts). 여기는 패널과 소리·저장만 맡는다.
import { useCallback, useEffect, useRef, useState, type CSSProperties } from "react";
import { ArrowBigLeft, ArrowBigRight, Cable, CalendarDays, Camera, Check, ChevronLeft, CloudFog, Droplets, Ear, Flame, Gauge, Hammer, Hand, Infinity as Endless, LifeBuoy, Link2, Lock, Maximize2, Minimize2, Moon, Mountain, Navigation, Play, RotateCcw, Route, Share2, Shield, Ship, SlidersHorizontal, Spline, Star, ThermometerSun, Timer, Users, Volume2, VolumeX, Waves, X, type LucideIcon } from "lucide-react";
import { useArcadePortal } from "../../lib/games/arcade-portal";
import { dayIndex, todayKey } from "../../lib/games/daily";
import { getDailyStreak, recordDailyPuzzleClear } from "../../lib/games/daily-calendar";
import { readMutedPref, writeMutedPref } from "../../lib/games/game-audio";
import { normalizeGameLocale } from "../../lib/games/game-text";
import { createHaptics, readHapticsEnabled, type Haptics } from "../../lib/games/haptics";
import { recordAchievementEvent, recordBest, recordResult } from "../../lib/games/records";
import { useClipboardShare } from "../../lib/games/use-clipboard-share";
import { fill, SWELL_COPY, type GameLocale } from "../../lib/games/swell-rescue/copy";
import { chapterDone, isUnlocked, loadSave, MUTE_KEY, nextStage, readDaily, readLast, readRun, totalStars, withClear, writeDaily, writeLast, writeRun, writeSave, type DailyBest, type KeptRun, type SwellSave } from "../../lib/games/swell-rescue/save";
import { FULL_WATCH, type Wish } from "../../lib/games/swell-rescue/calls";
import { Scout, stageFrom } from "../../lib/games/swell-rescue/scout";
import { createSwellSfx, type SwellSfx } from "../../lib/games/swell-rescue/sfx";
import { MAX_FLOATERS, type SimEvent } from "../../lib/games/swell-rescue/sim";
import { SEAS, stageOfDay, starHull, stages, starChecks, starsFor, type Kind, type Stage, type Twist } from "../../lib/games/swell-rescue/stages";
import { afterLoss, afterWin, CHANCES, fit, fitted, gearOf, MEND, newWatch, QUICK_MEND, readWatch, readWatchBest, withFits, writeWatch, writeWatchBest, type Fit, type Watch } from "../../lib/games/swell-rescue/watch";
import type { Arrow, Engine, Hud, LabState } from "./swell-rescue/engine";
import { beaufort, LAB_PRESETS, LabPanel } from "./swell-rescue/LabPanel";
import { letter, send } from "./swell-rescue/picture";
import type { Locale } from "../../lib/i18n";

const SLUG = "swell-rescue";
type View = "title" | "map" | "play" | "lab";
type Loss = "wrecked" | "capsized" | "cold" | "late" | "lost" | "burnt";
/** What cost the most: rocks, dropping off crests, breakers on the side, running into people, the heat of a fire. */
type Cause = "rocks" | "drops" | "breakers" | "heat" | "ran" | null;
type Result = { kind: "cleared"; stars: 1 | 2 | 3; seconds: number; hull: number; ran: number; best: boolean } | { kind: "failed"; reason: Loss; cause: Cause; /** Overrides the usual advice. */ tip: string; seconds: number; tolls: readonly number[] };

const chip = "rounded-xl border border-swell-rim bg-swell-glass/80 text-swell-ink shadow backdrop-blur";
const iconButton = "inline-flex size-11 shrink-0 items-center justify-center rounded-xl border border-swell-rim bg-swell-glass/80 text-swell-ink backdrop-blur transition-transform active:scale-95 disabled:opacity-40";
const primaryButton = "inline-flex min-h-12 items-center justify-center gap-2 rounded-xl bg-swell-signal px-5 text-base font-black text-swell-night shadow-lg transition-transform active:scale-95 disabled:opacity-50";
const quietButton = "inline-flex min-h-12 items-center justify-center gap-2 rounded-xl border border-swell-rim bg-swell-glass/80 px-3 text-sm font-bold text-swell-ink backdrop-blur transition-transform active:scale-95 disabled:opacity-50";
const KIND_ICON: Record<Kind, LucideIcon> = { run: Navigation, rescue: LifeBuoy, fire: Flame, spill: Spline, search: Ear, tow: Link2 };
const FIT_ICON: Record<Fit, LucideIcon> = { repair: Hammer, engine: Gauge, armour: Shield, net: Hand, blanket: ThermometerSun, pump: Droplets, rope: Cable, spare: Ship };
const TWIST_ICON: Record<Twist, LucideIcon> = { night: Moon, fog: CloudFog, reef: Mountain, rush: Timer, crowd: Users };
const OVER: ReadonlySet<string> = new Set(["wrecked", "capsized", "cold", "late", "lost", "burnt"]);
const secs = (v: number) => v.toFixed(1);

function Meter({ label, value, tone }: { label: string; value: number; tone: string }) {
  return (
    <div>
      <div className="flex items-center justify-between gap-2 text-xs font-semibold"><span className="text-swell-dim">{label}</span><span className="tabular-nums">{Math.round(value)}</span></div>
      <div className="mt-0.5 h-1.5 overflow-hidden rounded-full bg-swell-rim"><div className={`h-full w-(--swell-fill) rounded-full ${tone}`} style={{ "--swell-fill": `${Math.max(0, Math.min(100, value))}%` } as CSSProperties} /></div>
    </div>
  );
}

/** What makes this call harder than its number says. */
function Twists({ list, names }: { list: readonly Twist[]; names: Record<Twist, string> }) {
  return list.map((t) => { const Icon = TWIST_ICON[t]; return <span key={t} className="inline-flex items-center gap-1 font-bold"><Icon className="size-4 shrink-0" aria-hidden="true" />{names[t]}</span>; });
}

export default function SwellRescue({ locale }: { locale: string }) {
  const lang = normalizeGameLocale(locale) as GameLocale;
  const c = SWELL_COPY[lang] ?? SWELL_COPY.en;
  const { isImmersive, containerRef, togglePortal } = useArcadePortal({ locale: locale as Locale });
  const { copied, shareText } = useClipboardShare();
  const [view, setView] = useState<View>("title");
  const [ready, setReady] = useState(false);
  // The picture stands in for the sea until the visitor moves, so a passer-by's phone does no work.
  const [awake, setAwake] = useState(false);
  const [waiting, setWaiting] = useState(false);
  const [error, setError] = useState<"none" | "unsupported" | "lost">("none");
  const [save, setSave] = useState<SwellSave>({ stars: {}, best: {} });
  const [kept, setKept] = useState<KeptRun | null>(null);
  const [last, setLast] = useState<number | null>(null);
  const [chapter, setChapter] = useState(0);
  const [stage, setStage] = useState<Stage | null>(null);
  const [hud, setHud] = useState<Hud | null>(null);
  const [result, setResult] = useState<Result | null>(null);
  const [muted, setMuted] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const [touch, setTouch] = useState(false);
  const [lab, setLab] = useState<LabState>(LAB_PRESETS[1]);
  const [panel, setPanel] = useState(true);
  const [ducks, setDucks] = useState(0);
  const [lever, setLever] = useState(0);
  const [today, setToday] = useState<Stage | null>(null);
  const [done, setDone] = useState<DailyBest | null>(null);
  const [streak, setStreak] = useState(0);
  const [watch, setWatch] = useState<Watch | null>(null);
  const [watchBest, setWatchBest] = useState(0);
  /** The next call of the watch, shown before it is sailed. */
  const [ahead, setAhead] = useState<Stage | null>(null);
  const [photo, setPhoto] = useState<HTMLCanvasElement | null>(null);
  const [photoSaved, setPhotoSaved] = useState(false);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const arrowRef = useRef<HTMLDivElement | null>(null);
  const wheelRef = useRef<HTMLDivElement | null>(null);
  const reachRef = useRef<HTMLDivElement | null>(null);
  const leaving = useRef(0);
  const watchRef = useRef<Watch | null>(null);
  const scout = useRef<Scout | null>(null);
  /** Stages started on this visit: the first go is always the layout made by hand. */
  const tried = useRef(new Set<string>());
  /** What went wrong with the barrier last time, for the loss card. */
  const spillTip = useRef("");
  /** The picture worth keeping from a fire: the jet at work on the last flame. */
  const shotRef = useRef<HTMLCanvasElement | null>(null);
  const pending = useRef<(() => void) | null>(null);
  const engine = useRef<Engine | null>(null);
  const sfx = useRef<SwellSfx | null>(null);
  const haptics = useRef<Haptics | null>(null);
  const saveRef = useRef(save);
  const stageRef = useRef<Stage | null>(null);
  const noteTimer = useRef(0);
  const cRef = useRef(c);
  cRef.current = c;
  saveRef.current = save;

  const flash = useCallback((text: string) => {
    setNote(text);
    window.clearTimeout(noteTimer.current);
    noteTimer.current = window.setTimeout(() => setNote(null), 2800);
  }, []);

  const keepWatch = useCallback((w: Watch | null) => { watchRef.current = w; setWatch(w); writeWatch(w); }, []);
  /** Settle what the next call of the watch is, so that it can be shown and will be the same after a reload. */
  const lookAhead = useCallback((w: Watch): Watch => {
    const wish: Wish = { level: w.done + 1, not: w.past };
    const call = w.call ?? scout.current?.take(wish) ?? null;
    if (!call) return w;
    setAhead(stageFrom(wish, call));
    return { ...w, call };
  }, []);

  const onEvent = useCallback((e: SimEvent) => {
    const s = sfx.current, buzz = haptics.current;
    const now = cRef.current;
    if (e.type === "won" || OVER.has(e.type)) writeRun(null);
    if (e.type === "gate") { s?.gate(); buzz?.fire("tap"); }
    else if (e.type === "pickup") { s?.pickup(); buzz?.fire("success"); }
    else if (e.type === "hooked") { s?.hooked(); buzz?.fire("success"); }
    else if (e.type === "snapped") { s?.snapped(); buzz?.fire("fail"); flash(cRef.current.snappedNote); }
    else if (e.type === "slam") { s?.slam(e.value / 9); if (e.value > 5) buzz?.fire("place"); if (e.value > 6.2 && (engine.current?.driving ?? 0) > 0.6) flash(cRef.current.slamNote); }
    else if (e.type === "breaker") { s?.slam(1); buzz?.fire("fail"); flash(cRef.current.hitNote); }
    else if (e.type === "dodged") { s?.select(); buzz?.fire("tap"); if (stageRef.current) flash(cRef.current.dodgedNote); }
    else if (e.type === "ran") { s?.bump(0.4); buzz?.fire("fail"); flash(cRef.current.ranNote); }
    else if (e.type === "bump") { s?.bump(Math.min(1, e.value / 30)); buzz?.fire("place"); }
    else if (e.type === "nearCold") { s?.cold(); flash(cRef.current.coldNote); }
    else if (e.type === "home") s?.home();
    else if (e.type === "doused") { s?.doused(); buzz?.fire("success"); if (e.value === 1) shotRef.current = engine.current?.photograph() ?? null; if (e.value > 0) flash(now.dousedNote); }
    else if (e.type === "relit") { s?.relit(); buzz?.fire("fail"); flash(now.relitNote); }
    else if (e.type === "fast") { s?.fast(); buzz?.fire("success"); flash(now.fastNote); }
    else if (e.type === "closed") { s?.closed(); buzz?.fire("success"); }
    else if (e.type === "missed") { spillTip.current = fill(now.missedNote, { n: e.value }); s?.short(); buzz?.fire("fail"); flash(fill(now.missedNote, { n: e.value })); }
    else if (e.type === "torn") { spillTip.current = now.tornNote; s?.torn(); buzz?.fire("fail"); flash(now.tornNote); }
    else if (e.type === "short") { spillTip.current = now.shortNote; s?.short(); buzz?.fire("fail"); flash(now.shortNote); }
    else if (e.type === "heard") { s?.whistle(1 - Math.min(1, e.value / 260), engine.current?.earPan() ?? 0); buzz?.fire("tap"); }
    else if (e.type === "found") { s?.found(); buzz?.fire("success"); flash(now.foundNote); }
    else if (e.type === "won") {
      const st = stageRef.current, en = engine.current;
      if (!st || !en) return;
      const { seconds, ran } = en.describe();
      const stars = starsFor(st, seconds, e.value, ran);
      s?.clear();
      buzz?.fire("win");
      setPhoto(shotRef.current ?? en.photograph());
      setPhotoSaved(false);
      recordResult(SLUG, "w");
      recordAchievementEvent(SLUG, "cleared");
      if (st.level && watchRef.current) {
        const old = readWatchBest(), won = afterWin(watchRef.current, st.kind, e.value, seconds <= st.par);
        const w = lookAhead({ ...won, record: won.record || won.done > old });
        setWatchBest(writeWatchBest(w.done));
        keepWatch(w);
        setResult({ kind: "cleared", stars, seconds, hull: Math.round(e.value), ran, best: w.done > old });
        return;
      }
      if (st.daily) {
        const old = readDaily(st.daily);
        setDone(writeDaily({ date: st.daily, seconds, stars }));
        recordDailyPuzzleClear(SLUG, st.daily);
        setStreak(getDailyStreak(SLUG, st.daily));
        setResult({ kind: "cleared", stars, seconds, hull: Math.round(e.value), ran, best: !old || seconds < old.seconds - 1e-9 });
        return;
      }
      const before = saveRef.current.best[st.id], had = saveRef.current.stars[st.id] ?? 0;
      const next = withClear(saveRef.current, st.id, stars, st.drawn ? undefined : seconds);
      saveRef.current = next;
      setSave(next);
      writeSave(next);
      writeLast("");
      setLast(null);
      recordBest(SLUG, totalStars(next), "score", `${Object.keys(next.stars).length}/${stages().length}`);
      // Another layout is another distance, so there only the stars compare.
      setResult({ kind: "cleared", stars, seconds, hull: Math.round(e.value), ran, best: st.drawn ? stars > had : before === undefined || seconds < before - 1e-9 });
    } else if (OVER.has(e.type)) {
      s?.fail();
      buzz?.fire("fail");
      recordResult(SLUG, "l");
      const d = engine.current?.describe(), st = stageRef.current;
      if (st?.level && watchRef.current) {
        const w = afterLoss(watchRef.current, st.kind);
        if (w.chances > 0) keepWatch(lookAhead(w)); else { watchRef.current = w; setWatch(w); writeWatch(null); }
      }
      const tolls = d ? ([["rocks", d.rocks], ["drops", d.drops], ["breakers", d.breakers], ["heat", d.scorch]] as const) : [];
      const worst = tolls.reduce<readonly [Cause, number]>((a, b) => (b[1] > a[1] ? b : a), [null, 0]);
      setResult({ kind: "failed", reason: e.type as Loss, cause: e.type === "cold" ? (d?.ran ? "ran" : null) : e.type === "wrecked" ? worst[0] : null, tip: d && d.went < 35 && (e.type === "late" || e.type === "cold" || e.type === "burnt") ? now.idleTip : e.type === "late" && st?.kind === "spill" ? spillTip.current || (st.spill?.goods ? now.briefGoods : now.briefSpill) : e.type === "late" && st?.kind === "tow" && !d?.hooked ? now.briefTow : e.type === "cold" && st?.kind === "search" && d && d.unseen > 0 ? now.briefSearch : "", seconds: d?.seconds ?? 0, tolls: tolls.map((t) => Math.round(t[1])) });
    }
  }, [flash, keepWatch, lookAhead]);

  const onArrow = useCallback((a: Arrow) => {
    const el = arrowRef.current;
    if (el) {
      el.hidden = !a.visible;
      if (a.visible) {
        el.style.transform = `translate(${Math.round(a.x)}px, ${Math.round(a.y)}px)`;
        const pointer = el.firstElementChild as HTMLElement | null;
        // The icon points up-right at rest.
        if (pointer) pointer.style.transform = `rotate(${(a.angle * 180) / Math.PI + 45}deg)`;
        const label = el.lastElementChild as HTMLElement | null;
        // A whistle only gives a rough idea of how far.
        if (label) label.textContent = a.kind === "ear" ? `~${fill(cRef.current.meters, { d: Math.max(50, Math.round(a.distance / 50) * 50) })}` : fill(cRef.current.meters, { d: Math.round(a.distance) });
      }
    }
    const wheel = wheelRef.current, w = engine.current?.wheel();
    if (wheel) {
      wheel.hidden = !w;
      if (w) {
        wheel.style.transform = `translate(${Math.round(w.x)}px, ${Math.round(w.y)}px)`;
        const dot = wheel.firstElementChild as HTMLElement | null;
        if (dot) dot.style.transform = `translateX(${Math.round(w.turn * 44)}px)`;
      }
    }
    const ring = reachRef.current, reach = engine.current?.reach();
    if (ring) {
      ring.hidden = !reach;
      if (reach) {
        ring.style.transform = `translate(${reach.x - reach.rx}px, ${reach.y - reach.ry}px)`;
        ring.style.width = `${reach.rx * 2}px`;
        ring.style.height = `${reach.ry * 2}px`;
        ring.dataset.ok = String(reach.ok);
      }
    }
  }, []);

  useEffect(() => {
    const kinds = ["pointermove", "pointerdown", "touchstart", "keydown", "wheel", "scroll"] as const;
    const wake = () => { setAwake(true); kinds.forEach((k) => window.removeEventListener(k, wake)); };
    kinds.forEach((k) => window.addEventListener(k, wake, { passive: true }));
    return () => kinds.forEach((k) => window.removeEventListener(k, wake));
  }, []);

  useEffect(() => {
    const mu = readMutedPref(MUTE_KEY);
    setMuted(mu);
    sfx.current = createSwellSfx();
    sfx.current.setMuted(mu);
    haptics.current = createHaptics({ enabled: readHapticsEnabled() });
    const loaded = loadSave();
    setSave(loaded);
    saveRef.current = loaded;
    const first = stages()[nextStage(loaded)];
    setChapter(first.chapter);
    setLast(readLast(loaded));
    setKept(readRun(loaded));
    const key = todayKey();
    setToday(stageOfDay(dayIndex(), key));
    setDone(readDaily(key));
    setStreak(getDailyStreak(SLUG, key));
    const old = readWatch();
    watchRef.current = old;
    setWatch(old);
    setWatchBest(readWatchBest());
    const coarse = window.matchMedia?.("(pointer: coarse)").matches === true;
    setTouch(coarse);
    return () => { window.clearTimeout(noteTimer.current); sfx.current?.close(); scout.current?.dispose(); };
  }, []);

  // Boot: the sea loads at the first sign of a visitor.
  useEffect(() => {
    if (!awake) return;
    const coarse = window.matchMedia?.("(pointer: coarse)").matches === true;
    const first = stages()[nextStage(saveRef.current)];
    let dead = false;
    const canvas = canvasRef.current;
    if (!canvas) return;
    void (async () => {
      try {
        const { Engine: EngineClass } = await import("./swell-rescue/engine");
        if (dead) return;
        const params = new URLSearchParams(window.location.search);
        const asked = params.get("quality");
        const quality = asked === "low" || asked === "high" ? asked : coarse || (navigator.hardwareConcurrency ?? 8) <= 4 ? "low" : "high";
        const made = await EngineClass.create({
          canvas, quality, lockScale: params.has("swell-hq"), reducedMotion: window.matchMedia?.("(prefers-reduced-motion: reduce)").matches === true,
          onHud: (h) => { if (!dead) setHud(h); },
          onEvent: (e) => { if (!dead) onEvent(e); },
          onLate: () => { if (dead) return; sfx.current?.whistle(1, 0); haptics.current?.fire("place"); flash(cRef.current.lateNote); },
          onArrow, onSound: (s) => sfx.current?.setSea(s), onThunder: () => sfx.current?.thunder(), onSurge: () => sfx.current?.surge(), onLost: () => { if (!dead) setError("lost"); },
        }, first.sea);
        if (dead) { made.dispose(); return; }
        engine.current = made;
        scout.current = new Scout(() => new Worker(new URL("../../workers/swell-scout.worker.ts", import.meta.url), { type: "module" }));
        const kept = watchRef.current;
        if (!kept?.call) scout.current.want({ level: (kept?.done ?? 0) + 1, not: kept?.past ?? [] });
        const w = window as Window & { __swell?: Engine; render_game_to_text?: () => string };
        w.__swell = made;
        w.render_game_to_text = () => JSON.stringify(made.describe());
        setReady(true);
        recordAchievementEvent(SLUG, "opened");
      } catch {
        if (!dead) setError("unsupported");
      }
    })();
    return () => {
      dead = true;
      engine.current?.dispose();
      engine.current = null;
    };
  }, [awake, flash, onEvent, onArrow]);

  /** Runs now, or as soon as the sea is ready. */
  const whenReady = useCallback((go: () => void) => {
    if (engine.current) { go(); return; }
    pending.current = go;
    setWaiting(true);
    setAwake(true);
  }, []);
  useEffect(() => {
    if (!ready) return;
    const go = pending.current;
    pending.current = null;
    setWaiting(false);
    go?.();
  }, [ready]);

  useEffect(() => {
    let seen = true;
    const settle = () => {
      const rest = document.hidden || !seen;
      engine.current?.setPaused(rest);
      sfx.current?.setAmbience(!rest && engine.current !== null && engine.current.mode !== "title");
    };
    // Reading the guide below, or another tab: the sea rests.
    const watch = typeof IntersectionObserver === "undefined" ? null : new IntersectionObserver(([e]) => { if (e.isIntersecting !== seen) { seen = e.isIntersecting; settle(); } });
    if (canvasRef.current) watch?.observe(canvasRef.current);
    document.addEventListener("visibilitychange", settle);
    return () => { watch?.disconnect(); document.removeEventListener("visibilitychange", settle); };
  }, []);
  useEffect(() => { requestAnimationFrame(() => engine.current?.scene.resize()); }, [isImmersive, view]);

  const pull = useCallback((v: number) => { setLever(v); if (engine.current) engine.current.lever = v; }, []);

  const begin = useCallback((s: Stage, from: KeptRun | null = null) => {
    const e = engine.current;
    if (!e) return;
    setStage(s);
    stageRef.current = s;
    const w = s.level ? watchRef.current : null;
    if (!s.daily && !w) { writeLast(s.id); setLast(s.index); tried.current.add(s.id); }
    setPhoto(null);
    shotRef.current = null;
    spillTip.current = "";
    setResult(null);
    setNote(null);
    setView("play");
    writeRun(null);
    setKept(null);
    if (from) e.resume(s, from.run);
    else if (w) {
      const boat = { hull: w.hull, gear: gearOf(w) };
      if (w.run) e.resume(withFits(s, w), w.run, boat); else e.start(withFits(s, w), boat);
    } else e.start(s);
    // While this one is on, find the one after it.
    if (w) scout.current?.want({ level: w.done + 2, not: [s.kind, ...w.past].slice(0, 2) }); else if (!s.daily) scout.current?.want({ stage: s.index });
    if (s.drawn && !s.level && !from) flash(cRef.current.redrawn);
    pull(0);
    if (new URLSearchParams(window.location.search).get("auto") === "1") e.autopilot(true);
    sfx.current?.select();
    sfx.current?.setAmbience(true);
    recordAchievementEvent(SLUG, "played");
    requestAnimationFrame(() => containerRef.current?.scrollIntoView({ block: "start" }));
  }, [containerRef, flash, pull]);

  /** A stage by its place in the list. The first go is the chart made by hand; after that every go is drawn afresh. */
  const sail = useCallback((index: number) => {
    const s = stages()[index], wish: Wish = { stage: index };
    const found = saveRef.current.stars[s.id] || tried.current.has(s.id) ? scout.current?.take(wish) : undefined;
    begin(found ? stageFrom(wish, found) : s);
  }, [begin]);
  const resume = useCallback((k: KeptRun) => {
    const s = stages().find((x) => x.id === k.id);
    if (s) begin(k.from ? stageFrom({ stage: s.index }, k.from) : s, k);
  }, [begin]);
  /** Out on the next call of the watch, a new one if none is under way. */
  const sailWatch = useCallback((choice?: Fit) => {
    const was = watchRef.current;
    let w = was && was.chances > 0 ? was : newWatch();
    if (choice) w = fit(w, choice);
    // Coming back to a watch with something still to choose: show the choice again.
    if (!choice && w.offer) { keepWatch(lookAhead(w)); setView("play"); setStage(null); setResult(null); return; }
    w = lookAhead(w);
    if (!w.call) return;
    keepWatch(w);
    begin(stageFrom({ level: w.done + 1, not: w.past }, w.call));
  }, [begin, keepWatch, lookAhead]);
  const again = useCallback((s: Stage) => { if (s.daily) begin(s); else if (!s.level) sail(s.index); }, [begin, sail]);

  /** The run under way, put by: a stage on its own, a call with its watch. */
  const keepRun = useCallback(() => {
    const k = engine.current?.keep();
    if (!k) return;
    if (stageRef.current?.level) { if (watchRef.current) keepWatch({ ...watchRef.current, run: k.run }); } else writeRun(k);
  }, [keepWatch]);
  // A run is kept every few seconds, and when the page goes away.
  useEffect(() => {
    if (view !== "play") return;
    const timer = window.setInterval(keepRun, 4000);
    window.addEventListener("pagehide", keepRun);
    return () => { window.clearInterval(timer); window.removeEventListener("pagehide", keepRun); };
  }, [keepRun, view]);

  const openLab = useCallback(() => {
    const e = engine.current;
    if (!e) return;
    setStage(null);
    stageRef.current = null;
    setResult(null);
    setView("lab");
    setDucks(0);
    setPanel(!window.matchMedia?.("(max-width: 639px)").matches);
    e.startLab(lab);
    pull(0);
    flash(cRef.current.labNote);
    sfx.current?.select();
    sfx.current?.setAmbience(true);
    recordAchievementEvent(SLUG, "played");
    requestAnimationFrame(() => containerRef.current?.scrollIntoView({ block: "start" }));
  }, [containerRef, flash, lab, pull]);

  const toMap = useCallback((at?: number) => {
    if (stageRef.current) writeRun(null);
    const ch = at ?? stageRef.current?.chapter ?? 0;
    setChapter(ch);
    setResult(null);
    setStage(null);
    stageRef.current = null;
    setView("map");
    requestAnimationFrame(() => containerRef.current?.scrollIntoView({ block: "start" }));
    engine.current?.showcase(SEAS[ch].id);
    sfx.current?.select();
    sfx.current?.setAmbience(false);
  }, []);
  const toTitle = useCallback(() => {
    if (stageRef.current?.level) keepRun();
    setResult(null);
    setStage(null);
    stageRef.current = null;
    setView("title");
    engine.current?.showcase(stages()[nextStage(saveRef.current)].sea);
    sfx.current?.setAmbience(false);
  }, [keepRun]);
  /** Giving up a run under way takes a second press, so a slip of the thumb does not throw it away. A call of the watch is kept. */
  const leave = useCallback((go: () => void) => {
    const at = performance.now(), run = engine.current;
    if (run?.mode === "play" && !stageRef.current?.level && run.describe().seconds > 8 && at - leaving.current > 2800) { leaving.current = at; flash(cRef.current.quitNote); return; }
    leaving.current = 0;
    go();
  }, [flash]);
  const pickSea = useCallback((i: number) => { setChapter(i); engine.current?.showcase(SEAS[i].id); sfx.current?.select(); }, []);

  const toggleMute = useCallback(() => {
    setMuted((was) => { const next = !was; writeMutedPref(MUTE_KEY, next); sfx.current?.setMuted(next); return next; });
  }, []);
  const wonText = useCallback((s: Stage, seconds: number, stars: number) => fill(s.daily ? c.dailyShare : c.shareText, { date: s.daily ?? "", name: c.stage[s.id], time: secs(seconds), stars: "★".repeat(stars) + "☆".repeat(3 - stars) }), [c]);
  const share = useCallback(() => {
    if (!stage || result?.kind !== "cleared") return;
    void shareText(`${wonText(stage, result.seconds, result.stars)}\n${window.location.origin}${window.location.pathname}`);
  }, [result, shareText, stage, wonText]);
  const sharePhoto = useCallback(async () => {
    if (!photo || !stage || result?.kind !== "cleared") return;
    const blob = await letter(photo, { title: stage.daily ? `${c.title} · ${c.daily} ${stage.daily}` : c.title, name: c.stage[stage.id], line: `${c.time} ${fill(c.sec, { n: secs(result.seconds) })} · ${c.hull} ${result.hull}`, stars: result.stars, site: `${window.location.host}${window.location.pathname}` });
    if (!blob) return;
    if (await send(blob, wonText(stage, result.seconds, result.stars), `${window.location.origin}${window.location.pathname}`) === "saved") { setPhotoSaved(true); window.setTimeout(() => setPhotoSaved(false), 2500); }
  }, [c, photo, result, stage, wonText]);
  const changeLab = useCallback((l: LabState) => { setLab(l); engine.current?.setLab(l); }, []);
  const spectrum = useCallback((w: number) => engine.current?.sim.energy(w) ?? 0, []);
  const dropDucks = useCallback(() => { engine.current?.ducks(8); setDucks((n) => Math.min(MAX_FLOATERS, n + 8)); sfx.current?.duck(); }, []);
  const clearDucks = useCallback(() => { engine.current?.clearDucks(); setDucks(0); sfx.current?.select(); }, []);

  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const k = e.key.toLowerCase();
      // Enter goes on from the title and the result card, unless something else has the focus.
      if (k === "enter" && !e.repeat && e.target === document.body) {
        const button = containerRef.current?.querySelector<HTMLButtonElement>("[data-primary]");
        if (button) { e.preventDefault(); button.click(); }
        return;
      }
      if (view !== "play" && view !== "lab") return;
      if (k === "r" && stageRef.current) { const now = stageRef.current; if (!now.level) leave(() => again(now)); }
      else if (k === "m") toggleMute();
      else if (k === "escape") { if (view === "lab") toTitle(); else leave(() => (stageRef.current?.level ? toTitle() : toMap())); }
      else return;
      e.preventDefault();
    };
    window.addEventListener("keydown", down);
    return () => window.removeEventListener("keydown", down);
  }, [again, containerRef, leave, toMap, toTitle, toggleMute, view]);

  const all = stages();
  /** Whoever knows the ropes is offered the watch first; a newcomer, or somebody with a stage half done, that stage. */
  const watchFirst = !kept && (totalStars(save) > 0 || watch !== null || watchBest > 0);
  const next = all.find((s) => s.id === kept?.id) ?? all[last ?? nextStage(save)];
  const brief = !stage ? "" : { run: c.briefRun, rescue: c.briefRescue, tow: c.briefTow, fire: c.briefFire, search: c.briefSearch, spill: stage.spill?.goods ? c.briefGoods : c.briefSpill }[stage.kind];
  const crowd = (s: Stage) => (s.people?.length ?? 0) + (s.rafts?.length ?? 0) > 0;
  const wonTitle = !stage || crowd(stage) ? c.cleared : { run: c.clearedRun, fire: c.clearedFire, spill: stage.spill?.goods ? c.clearedGoods : c.clearedSpill, tow: c.cleared, rescue: c.cleared, search: c.cleared }[stage.kind];
  const aim = hud?.fire?.aim;
  const lossText = { wrecked: [c.wrecked, c.wreckedTip], capsized: [c.capsized, c.capsizedTip], cold: [c.cold, c.coldTip], late: [c.late, c.lateTip], lost: [c.lostTow, c.lostTowTip], burnt: [c.burnt, c.burntTip] } as const;
  const goalText = !stage || !hud ? "" : result?.kind === "failed" ? lossText[result.reason][0] : stage.kind === "run" ? fill(c.gate, { n: Math.min(hud.gate + 1, stage.gates?.length ?? 1), m: stage.gates?.length ?? 1 })
    : hud.fire ? fill(aim === "ok" ? c.fireOk : c.fireGoal, { n: hud.fire.left })
    : hud.spill ? (hud.spill.laying ? c.spillRing : c.spillPost)
    : hud.ear && !hud.slow ? fill(hud.ear.heard ? c.heard : hud.ear.quiet ? c.listening : c.listen, { n: hud.ear.unseen })
    : stage.kind === "tow" ? (hud.hooked ? c.tow : c.hook) : hud.left > 0 ? fill(c.pickup, { n: hud.left }) : stage.home ? c.home : wonTitle;
  const docking = !!stage && crowd(stage) && hud?.left === 0;
  const ripping = (hud?.spill?.strain ?? 0) > 0.75;
  const wrong = ripping ? c.spillFast : aim === "near" ? c.fireNear : aim === "turn" ? c.fireTurn : aim === "far" ? c.fireFar : "";
  const tight = hud?.hooked === true && hud.tension > 0.6;
  const holdText = !stage || !hud ? "" : tight ? c.tightNote : wrong ? wrong : hud.hold > 0 ? (docking ? c.dock : c.slow) : hud.slow ? (hud.slow.ok ? "" : fill(c.slowTo, { n: hud.slow.most })) : hud.far ? c.farNote : "";
  const hurry = tight || wrong !== "" || hud?.slow?.ok === false || hud?.far === true;
  const sailing = ((view === "play" && stage) || view === "lab") && hud && !result;
  const lossTip = (r: Extract<Result, { kind: "failed" }>) => r.tip || (r.reason === "burnt" ? c.burntTip : r.cause === "heat" ? c.heatTip : r.cause === "breakers" ? c.breakerTip : r.cause === "drops" ? c.slamTip : r.cause === "ran" ? c.ranTip : lossText[r.reason][1]);
  const label = (s: Stage) => (s.level ? `${fill(c.watchCall, { n: s.level })} · ${c.kinds[s.kind]}` : s.daily ? `${c.daily} · ${c.stage[s.id]}` : `${s.index + 1}. ${c.stage[s.id]}`);
  const conditions = (st: Stage, r: Extract<Result, { kind: "cleared" }>): [string, boolean][] => {
    const ok = starChecks(st, r.seconds, r.hull, r.ran);
    const list: [string, boolean][] = [[fill(c.condTime, { n: st.par }), ok.time], [fill(c.condHull, { n: starHull(st) }), ok.hull]];
    return crowd(st) ? [...list, [c.condRan, ok.clean]] : list;
  };
  const shareWatch = () => { if (watch) void shareText(`${fill(c.watchShare, { n: watch.done })}\n${window.location.origin}${window.location.pathname}`); };
  const NextIcon = ahead ? KIND_ICON[ahead.kind] : null;
  const over = watch?.chances === 0;
  const lostNow = result?.kind === "failed" ? result : null;
  const watchCard = !watch ? null : (
    <div className={`swell-card mx-auto mt-auto flex w-full max-w-sm flex-col gap-2 rounded-2xl border p-3 shadow-lg backdrop-blur sm:my-auto sm:p-4 ${lostNow ? "border-swell-signal bg-swell-night/90" : "border-swell-lamp bg-swell-glass/90"}`}>
      <p className={`text-balance text-center text-2xl font-black ${lostNow && !over ? "text-swell-signal" : "text-swell-lamp"}`}>{over ? fill(c.watchOver, { n: watch.done }) : lostNow ? lossText[lostNow.reason][0] : fill(c.watchWon, { n: watch.done })}</p>
      {over && watch.record ? <p className="text-center text-base font-black text-swell-leaf">{c.newRecord}</p> : null}
      {lostNow ? <p className="text-balance break-keep text-center text-sm">{over ? <b className="block">{lossText[lostNow.reason][0]}</b> : null}{lossTip(lostNow)}</p>
        : watch.done === FULL_WATCH ? <p className="text-balance break-keep text-center text-sm font-semibold">{c.watchFull}</p>
        : result?.kind === "cleared" && stage ? <p className="text-center text-sm text-swell-leaf">{result.seconds <= stage.par ? fill(c.quickMended, { n: QUICK_MEND }) : fill(c.mended, { n: MEND })}</p> : null}
      <div className="flex gap-0.5" role="img" aria-label={`${watch.done}/${FULL_WATCH}`}>
        {Array.from({ length: FULL_WATCH }, (_, i) => <span key={i} className={`h-2 flex-1 rounded-sm ${i < watch.done ? "bg-swell-lamp" : i === watch.done && !over ? "bg-swell-ink" : "bg-swell-rim"}`} />)}
      </div>
      {over ? null : (
        <div className="flex items-end gap-3">
          <div className="flex-1"><Meter label={c.hull} value={watch.hull} tone={watch.hull < 35 ? "bg-swell-signal" : "bg-swell-leaf"} /></div>
          <span className="flex gap-0.5 text-swell-signal" role="img" aria-label={fill(c.chances, { n: watch.chances })}>{Array.from({ length: CHANCES }, (_, i) => <LifeBuoy key={i} className={`size-5 ${i < watch.chances ? "" : "opacity-25"}`} aria-hidden="true" />)}</span>
        </div>
      )}
      {ahead && NextIcon && !over ? (
        <p className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-sm">
          <span className="text-swell-dim">{c.nextUp}</span>
          <span className="inline-flex items-center gap-1 font-bold"><NextIcon className="size-4 shrink-0 text-swell-sea" aria-hidden="true" />{c.kinds[ahead.kind]}</span>
          <span className="inline-flex items-center gap-1 font-bold"><Waves className="size-4 shrink-0 text-swell-sea" aria-hidden="true" />{c.beaufort[beaufort(ahead.weather.wind)]}</span>
          <span className="contents text-swell-lamp"><Twists list={ahead.twists ?? []} names={c.twists} /></span>
        </p>
      ) : null}
      <div className="grid gap-2">
        {over ? (
          <>
            <button type="button" data-primary className={primaryButton} onClick={() => sailWatch()}><RotateCcw className="size-5" aria-hidden="true" /><span>{c.watchRestart}</span></button>
            <button type="button" className={quietButton} onClick={shareWatch}><Share2 className="size-4 shrink-0" aria-hidden="true" /><span>{copied ? c.shared : c.share}</span></button>
            <button type="button" className={quietButton} onClick={toTitle}>{c.back}</button>
          </>
        ) : watch.offer ? (
          <>
            <p className="text-center text-xs font-semibold text-swell-dim">{c.pick}</p>
            {watch.offer.map((f) => { const Icon = FIT_ICON[f], n = fitted(watch, f); return (
              <button key={f} type="button" className="flex min-h-12 items-center gap-3 rounded-xl border border-swell-rim bg-swell-glass/80 px-3 py-1.5 text-left transition-transform active:scale-95" onClick={() => sailWatch(f)}>
                <Icon className="size-6 shrink-0 text-swell-lamp" aria-hidden="true" />
                <span className="min-w-0"><span className="text-sm font-bold">{c.fits[f]}{n ? <span className="ml-1.5 text-xs font-semibold text-swell-leaf">{fill(c.have, { n })}</span> : null}</span><span className="block text-xs text-swell-dim">{c.fitNotes[f]}</span></span>
              </button>
            ); })}
          </>
        ) : (
          <>
            {lostNow ? <p className="text-center text-sm font-semibold">{fill(c.chances, { n: watch.chances })} · {fill(c.spareBoat, { n: watch.hull })}</p> : null}
            <button type="button" data-primary className={primaryButton} onClick={() => sailWatch()}><Play className="size-5" aria-hidden="true" /><span>{c.goNext}</span></button>
          </>
        )}
      </div>
    </div>
  );
  const leverAt = (e: React.PointerEvent<HTMLDivElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    const v = 1 - ((e.clientY - r.top - 22) / (r.height - 44)) * 1.5;
    pull(Math.abs(v) < 0.1 ? 0 : Math.max(-0.5, Math.min(1, v)));
  };

  return (
    <div ref={containerRef} data-game={SLUG} data-juice="off" className={isImmersive ? "arcade-shell fixed inset-0 z-50 flex h-dvh w-screen flex-col gap-2 overscroll-none bg-swell-night p-2" : "mx-auto flex w-full max-w-6xl scroll-mt-16 flex-col gap-2"}>
      <div className={`swell-stage relative w-full select-none overflow-hidden rounded-2xl border border-swell-rim bg-swell-night text-swell-ink ${isImmersive ? "swell-stage-full" : ""}`}>
        <canvas ref={canvasRef} className={`absolute inset-0 size-full ${view === "play" || view === "lab" ? "touch-none" : ""}`} role="img" aria-label={c.help} onPointerDown={(e) => { if (e.pointerType === "touch") setTouch(true); }} />

        <img src="/games/swell-rescue-keyart.webp" alt="" width={1280} height={720} fetchPriority="high" className={`pointer-events-none absolute inset-0 size-full object-cover transition-opacity duration-700 ${ready ? "opacity-0" : ""}`} />

        <div ref={arrowRef} hidden className="swell-float pointer-events-none -ml-8 -mt-5 w-16">
          <Navigation className="mx-auto size-8 fill-swell-lamp text-swell-night drop-shadow" aria-hidden="true" />
          <span className="mx-auto mt-0.5 block w-fit whitespace-nowrap rounded bg-swell-night/75 px-1.5 text-xs font-bold tabular-nums text-swell-lamp" />
        </div>
        <div ref={reachRef} hidden className="swell-float swell-reach pointer-events-none" aria-hidden="true" />
        <div ref={wheelRef} hidden className="swell-float pointer-events-none -ml-16 -mt-7">
          <div className="absolute left-9 top-0 z-10 size-14 rounded-full bg-swell-ink/60 shadow" />
          <div className="h-14 w-32 rounded-full border-2 border-swell-ink/35 bg-swell-night/30" />
        </div>

        {error !== "none" ? (
          <div className="absolute inset-0 z-20 flex flex-col items-center justify-center gap-3 bg-swell-night/90 p-6 text-center">
            <p className="max-w-sm text-base font-semibold">{error === "lost" ? c.lost : c.error}</p>
            {error === "lost" ? <button type="button" data-primary className={primaryButton} onClick={() => window.location.reload()}>{c.reload}</button> : null}
          </div>
        ) : null}

        <div className="pointer-events-none absolute inset-x-0 top-0 z-10 flex flex-wrap items-start gap-2 p-2 sm:flex-nowrap sm:p-3">
          {view !== "title" ? (
            <button type="button" className={`pointer-events-auto ${iconButton}`} aria-label={c.back} onClick={() => (view === "play" ? leave(() => (stage?.level || !stage ? toTitle() : toMap())) : toTitle())}><ChevronLeft className="size-5" aria-hidden="true" /></button>
          ) : null}
          {view === "play" && stage && hud ? (
            <div className={`order-last min-w-0 basis-full px-3 py-1.5 sm:order-none sm:max-w-md sm:flex-1 sm:basis-0 ${chip}`}>
              <p className="flex gap-1.5 text-xs font-semibold text-swell-dim"><span className="truncate">{label(stage)}</span><span className="ml-auto shrink-0 tabular-nums text-swell-ink">{fill(c.sec, { n: secs(hud.seconds) })}</span></p>
              <p className={`text-sm font-bold leading-snug ${hurry && holdText ? "text-swell-lamp" : ""}`} role="status">{holdText || goalText}</p>
              {hud.hold > 0 ? <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-swell-rim"><div className="h-full w-(--swell-fill) rounded-full bg-swell-leaf" style={{ "--swell-fill": `${hud.hold * 100}%` } as CSSProperties} /></div> : null}
            </div>
          ) : null}
          <div className="pointer-events-auto ml-auto flex shrink-0 gap-1.5">
            {view === "play" && stage && !stage.level ? <button type="button" className={iconButton} aria-label={c.retry} title={c.retry} onClick={() => leave(() => again(stage))}><RotateCcw className="size-5" aria-hidden="true" /></button> : null}
            {view === "lab" ? <button type="button" className={iconButton} aria-label={c.panel} aria-expanded={panel} onClick={() => setPanel((p) => !p)}><SlidersHorizontal className="size-5" aria-hidden="true" /></button> : null}
            <button type="button" className={iconButton} aria-pressed={muted} aria-label={muted ? c.unmute : c.mute} onClick={toggleMute}>{muted ? <VolumeX className="size-5" aria-hidden="true" /> : <Volume2 className="size-5" aria-hidden="true" />}</button>
            <button type="button" className={iconButton} aria-label={isImmersive ? c.exitFull : c.full} onClick={togglePortal}>{isImmersive ? <Minimize2 className="size-5" aria-hidden="true" /> : <Maximize2 className="size-5" aria-hidden="true" />}</button>
          </div>
        </div>

        {/* Title */}
        {error === "none" && view === "title" ? (
          <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-end gap-2.5 bg-linear-to-t from-swell-night via-swell-night/35 to-transparent p-4 pb-5 text-center sm:items-start sm:justify-center sm:bg-linear-to-r sm:from-swell-night/85 sm:pl-10 sm:text-left">
            <p className="swell-tall-only rounded-lg bg-swell-night/70 px-2 py-0.5 text-xs font-bold text-swell-lamp">{c.badge}</p>
            <h2 className="swell-name max-w-lg text-balance text-4xl font-black tracking-tight drop-shadow-lg sm:text-6xl">{c.title}</h2>
            <p className="swell-tall-only max-w-sm text-pretty text-sm font-medium drop-shadow sm:text-base">{c.tagline}</p>
            <div className="pointer-events-auto mt-1 flex w-full max-w-sm flex-col gap-2">
              <button type="button" data-primary={watchFirst ? undefined : true} disabled={waiting} className={watchFirst ? quietButton : primaryButton} onClick={() => whenReady(() => (kept ? resume(kept) : sail(next.index)))}><Play className="size-5" aria-hidden="true" /><span>{waiting ? c.loading : kept ? fill(c.goOn, { n: next.index + 1 }) : last !== null ? fill(c.again, { n: next.index + 1 }) : next.index > 0 ? c.resume : c.start}</span></button>
              <button type="button" disabled={waiting} data-primary={watchFirst ? true : undefined} className={watchFirst ? `${primaryButton} order-first` : `${quietButton} border-swell-lamp`} onClick={() => whenReady(() => sailWatch())}>
                <Endless className={`size-5 shrink-0 ${watchFirst ? "" : "text-swell-lamp"}`} aria-hidden="true" />
                <span className="text-pretty">{c.watch}<span className={`block text-xs font-semibold ${watchFirst ? "" : "text-swell-dim"}`}>{watch && (watch.done > 0 || watch.run) && watch.chances > 0 ? fill(c.watchOn, { n: watch.done + 1 }) : watchBest > 0 ? fill(c.watchBest, { n: watchBest }) : c.watchTeaser}</span></span>
              </button>
              {today ? (
                <button type="button" disabled={waiting} className={quietButton} onClick={() => whenReady(() => begin(today))}>
                  <CalendarDays className="size-4 shrink-0 text-swell-lamp" aria-hidden="true" />
                  <span>{c.daily}: {c.stage[today.id]}{done ? <span className="ml-1.5 text-swell-lamp">{"★".repeat(done.stars)}</span> : null}{streak > 1 ? <span className="ml-1.5 text-swell-leaf">{fill(c.streak, { n: streak })}</span> : null}</span>
                </button>
              ) : null}
              <div className="grid grid-cols-2 gap-2">
                <button type="button" disabled={waiting} className={quietButton} onClick={() => whenReady(() => toMap(next.chapter))}><Route className="size-4 shrink-0" aria-hidden="true" /><span>{fill(c.stages, { n: all.length })}</span></button>
                <button type="button" disabled={waiting} className={quietButton} onClick={() => whenReady(openLab)}><Waves className="size-4 shrink-0" aria-hidden="true" /><span>{c.lab}</span></button>
              </div>
            </div>
            <p className="flex items-center gap-1 text-xs font-semibold text-swell-lamp"><Star className="size-3.5 fill-current" aria-hidden="true" /><span>{fill(c.allStars, { n: totalStars(save), m: all.length * 3 })}</span></p>
          </div>
        ) : null}

        {/* Seas and calls */}
        {view === "map" ? (
          <div className="absolute inset-x-0 bottom-0 top-14 flex flex-col gap-2 overflow-y-auto p-2 sm:top-16 sm:p-3">
            <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4">
              {c.seas.map((name, i) => (
                <button key={name} type="button" aria-pressed={chapter === i} onClick={() => pickSea(i)} className={`min-h-11 rounded-xl border px-1 text-sm font-bold backdrop-blur transition-transform active:scale-95 ${chapter === i ? "border-swell-lamp bg-swell-lamp text-swell-night" : "border-swell-rim bg-swell-glass/80 text-swell-ink"}`}>{name} <span className="text-xs tabular-nums opacity-80">{chapterDone(save, i)}/6</span></button>
              ))}
            </div>
            <p className={`mx-auto px-3 py-1 text-center text-xs font-medium ${chip}`}>{isUnlocked(save, chapter * 6) ? c.seaNotes[chapter] : c.seaShut}</p>
            <div className="mt-auto grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
              {all.filter((s) => s.chapter === chapter).map((s) => {
                const open = isUnlocked(save, s.index);
                const got = save.stars[s.id] ?? 0;
                const KindIcon = KIND_ICON[s.kind];
                return (
                  <button key={s.id} type="button" disabled={!open} onClick={() => sail(s.index)} aria-label={open ? `${s.index + 1}. ${c.stage[s.id]}` : `${s.index + 1}. ${c.locked}`} className="flex min-h-24 flex-col items-start gap-1 rounded-xl border border-swell-rim bg-swell-glass/85 p-2.5 text-left backdrop-blur transition-transform active:scale-95 disabled:opacity-60">
                    <span className="flex w-full items-center justify-between gap-1 text-xs font-semibold text-swell-dim">
                      <span className="flex min-w-0 items-center gap-1"><span>{s.index + 1}</span><KindIcon className="size-3.5 shrink-0 text-swell-sea" aria-hidden="true" /><span className="truncate">{c.kinds[s.kind]}</span></span>
                      {open ? <span className="flex text-swell-lamp" aria-hidden="true">{[1, 2, 3].map((n) => <Star key={n} className={`size-3.5 ${n <= got ? "fill-current" : "opacity-40"}`} />)}</span> : <Lock className="size-3.5" aria-hidden="true" />}
                    </span>
                    <span className="text-sm font-bold leading-tight">{c.stage[s.id]}</span>
                    <span className="mt-auto text-xs tabular-nums text-swell-dim">{c.par} {fill(c.sec, { n: s.par })}</span>
                  </button>
                );
              })}
            </div>
          </div>
        ) : null}

        {/* At sea */}
        {sailing ? (
          <>
            {hud.surge === "steady" ? (
              <p className="pointer-events-none absolute inset-x-0 top-3/10 mx-auto flex w-fit items-center gap-1.5 rounded-xl bg-swell-leaf px-3 py-2 text-sm font-black text-swell-night shadow-lg" role="status">
                <Check className="size-5 shrink-0" aria-hidden="true" /><span>{c.steady}</span>
              </p>
            ) : hud.surge ? (
              <p className={`swell-surge pointer-events-none absolute top-3/10 flex items-center gap-1.5 rounded-xl bg-swell-signal px-3 py-2 text-sm font-black text-swell-night shadow-lg ${hud.surge === "left" ? "left-2 sm:left-1/4" : "right-2 flex-row-reverse sm:right-1/4"}`} role="alert">
                {hud.surge === "left" ? <ArrowBigLeft className="size-7 shrink-0 fill-current" aria-hidden="true" /> : <ArrowBigRight className="size-7 shrink-0 fill-current" aria-hidden="true" />}<span>{c.surge}</span>
              </p>
            ) : null}
            {note && !hud.surge ? <p className={`pointer-events-none absolute inset-x-2 top-32 sm:top-20 mx-auto w-fit px-3 py-1.5 text-center text-sm font-bold ${chip}`} role="status">{note}</p>
              : view === "play" && stage && hud.seconds < 5 ? <p className={`pointer-events-none absolute inset-x-2 top-32 sm:top-20 mx-auto w-fit max-w-md px-3 py-1.5 text-center text-sm font-semibold ${chip}`}>{brief}{stage.twists?.length ? <span className="my-1 flex flex-wrap justify-center gap-x-3 text-swell-lamp"><Twists list={stage.twists} names={c.twists} /></span> : <br />}<span className="text-xs text-swell-dim">{touch ? c.touch : c.keys}</span></p> : null}
            <div className="pointer-events-none absolute inset-x-0 bottom-0 flex items-end justify-between gap-2 p-2 sm:p-3">
              <div className={`grid w-36 gap-1 px-2.5 py-1.5 sm:w-48 ${chip}`}>
                <p className="flex items-baseline justify-between gap-2"><span className={`text-xl font-black tabular-nums ${!hud.slow ? "" : hud.slow.ok ? "text-swell-leaf" : "text-swell-signal"}`}>{Math.round(hud.knots)}<span className="ml-1 text-xs font-semibold text-swell-dim">kn</span></span><span className="truncate text-xs tabular-nums text-swell-dim">{c.waves} {hud.waves.toFixed(1)} m</span></p>
                {view === "play" ? <Meter label={c.hull} value={hud.hull} tone={hud.hull < 35 ? "bg-swell-signal" : "bg-swell-leaf"} /> : null}
                {hud.fire ? <Meter label={c.hulk} value={hud.fire.hulk * 100} tone={hud.fire.hulk < 0.35 ? "bg-swell-signal" : "bg-swell-lamp"} /> : null}
                {hud.spill ? <Meter label={c.drum} value={hud.spill.drum * 100} tone={hud.spill.drum < 0.2 ? "bg-swell-signal" : "bg-swell-sea"} /> : null}
                {hud.spill?.laying ? <Meter label={c.strain} value={hud.spill.strain * 100} tone={ripping ? "bg-swell-signal" : "bg-swell-lamp"} /> : null}
                {stage && crowd(stage) && hud.left > 0 ? <Meter label={c.warmth} value={hud.coldest * 100} tone={hud.coldest < 0.25 ? "bg-swell-signal" : "bg-swell-lamp"} /> : null}
                {stage?.kind === "tow" && hud.hooked ? <Meter label={c.rope} value={hud.tension * 100} tone={tight ? "bg-swell-signal" : "bg-swell-sea"} /> : null}
              </div>
              {touch && !(view === "lab" && panel) ? (
                <div
                  role="slider" tabIndex={0} aria-label={c.throttle} aria-orientation="vertical" aria-valuemin={-50} aria-valuemax={100} aria-valuenow={Math.round(lever * 100)}
                  className="pointer-events-auto relative h-48 w-16 touch-none rounded-2xl border border-swell-rim bg-swell-glass/70 backdrop-blur"
                  style={{ "--swell-lever": (1 - lever) / 1.5 } as CSSProperties}
                  onPointerDown={(e) => { e.preventDefault(); e.currentTarget.setPointerCapture(e.pointerId); leverAt(e); }}
                  onPointerMove={(e) => { if (e.currentTarget.hasPointerCapture(e.pointerId)) leverAt(e); }}
                  onKeyDown={(e) => { if (e.key === "ArrowUp" || e.key === "ArrowDown") { e.preventDefault(); pull(Math.max(-0.5, Math.min(1, lever + (e.key === "ArrowUp" ? 0.1 : -0.1)))); } }}
                >
                  <span className="swell-lever-rest" aria-hidden="true" />
                  <span className="swell-lever-knob" aria-hidden="true" />
                </div>
              ) : null}
            </div>
            {view === "lab" && panel ? (
              <div className={`absolute inset-x-2 bottom-2 top-16 mt-auto h-fit max-h-1/2 touch-pan-y overflow-y-auto p-3 sm:left-auto sm:right-3 sm:top-16 sm:mt-0 sm:max-h-5/6 sm:w-80 ${chip}`}>
                <LabPanel c={c} lab={lab} waves={hud.waves} ducks={ducks} spectrum={spectrum} onChange={changeLab} onDucks={dropDucks} onClearDucks={clearDucks} />
              </div>
            ) : null}
          </>
        ) : null}

        {/* Result */}
        {view === "play" && stage && result ? (
          <div className="pointer-events-none absolute inset-0 z-10 flex overflow-y-auto p-3 *:pointer-events-auto" role="dialog" aria-label={result.kind === "cleared" ? wonTitle : lossText[result.reason][0]}>
            {stage.level && watch ? watchCard : <div className={`swell-card mx-auto mt-auto flex w-full max-w-sm flex-col gap-2 rounded-2xl border p-3 sm:my-auto sm:p-4 shadow-lg backdrop-blur ${result.kind === "cleared" ? "border-swell-lamp bg-swell-glass/90" : "border-swell-signal bg-swell-night/90"}`}>
              <p className="text-center text-xs font-semibold text-swell-dim">{label(stage)}</p>
              {result.kind === "cleared" ? (
                <>
                  <p className="text-center text-2xl font-black text-swell-lamp">{wonTitle}</p>
                  {stage.daily ? (streak > 1 ? <p className="flex items-center justify-center gap-1 text-sm font-bold text-swell-leaf"><CalendarDays className="size-4" aria-hidden="true" /><span>{fill(c.streak, { n: streak })}</span></p> : null) : stage.index === all.length - 1 ? <p className="text-balance text-center text-sm font-semibold">{c.finale}</p> : null}
                  <p className="flex justify-center gap-1 text-swell-lamp" role="img" aria-label={`${result.stars}/3`}>{[1, 2, 3].map((n) => <Star key={n} className={`size-9 ${n <= result.stars ? "fill-current" : "opacity-25"}`} aria-hidden="true" />)}</p>
                  <p className="text-center text-sm tabular-nums"><span className="text-swell-dim">{c.time} </span><b>{fill(c.sec, { n: secs(result.seconds) })}</b><span className="text-swell-dim"> · {c.hull} </span><b>{result.hull}</b>{result.best ? <span className="font-bold text-swell-leaf"> · {c.newBest}</span> : null}</p>
                  <div className="rounded-xl border border-swell-rim px-3 py-2 text-sm">
                    <p className="text-xs font-semibold text-swell-dim">{c.three}</p>
                    <ul>
                      {conditions(stage, result).map(([text, ok]) => (
                        <li key={text} className={`flex items-center gap-2 py-0.5 ${ok ? "" : "font-bold text-swell-lamp"}`}>{ok ? <Check className="size-4 shrink-0 text-swell-leaf" aria-label="✓" /> : <X className="size-4 shrink-0" aria-label="✗" />}<span>{text}</span></li>
                      ))}
                    </ul>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    {!stage.daily && all[stage.index + 1] ? <button type="button" data-primary className={`col-span-2 ${primaryButton}`} onClick={() => sail(stage.index + 1)}><Play className="size-5" aria-hidden="true" /><span>{c.next}</span></button> : null}
                    <button type="button" className={quietButton} onClick={() => again(stage)}><RotateCcw className="size-4" aria-hidden="true" /><span>{c.retry}</span></button>
                    <button type="button" className={quietButton} disabled={!photo} onClick={() => void sharePhoto()}><Camera className="size-4 shrink-0" aria-hidden="true" /><span>{photoSaved ? c.photoSaved : c.photo}</span></button>
                    <button type="button" className={quietButton} onClick={share}><Share2 className="size-4 shrink-0" aria-hidden="true" /><span>{copied ? c.shared : c.share}</span></button>
                    <button type="button" className={quietButton} onClick={() => toMap()}>{c.menu}</button>
                  </div>
                </>
              ) : (
                <>
                  <p className="text-center text-2xl font-black text-swell-signal">{lossText[result.reason][0]}</p>
                  <p className="text-balance break-keep text-center text-sm">{lossTip(result)}</p>
                  <p className="text-center text-xs tabular-nums text-swell-dim">{c.time} {fill(c.sec, { n: secs(result.seconds) })}{result.tolls.some((t) => t > 0) ? <span> · {c.toll}: {[c.tollRocks, c.tollDrops, c.tollBreakers, c.tollHeat].map((name, i) => [name, result.tolls[i]] as const).filter(([, t]) => t > 0).map(([name, t]) => `${name} ${t}`).join(", ")}</span> : null}</p>
                  <div className="grid gap-2">
                    <button type="button" data-primary className={primaryButton} onClick={() => again(stage)}><RotateCcw className="size-5" aria-hidden="true" /><span>{c.retry}</span></button>
                    <button type="button" className={quietButton} onClick={() => toMap()}>{c.menu}</button>
                  </div>
                </>
              )}
            </div>}
          </div>
        ) : null}
        {view === "play" && !stage && watch?.offer ? <div className="pointer-events-none absolute inset-0 z-10 flex overflow-y-auto p-3 pt-16 *:pointer-events-auto">{watchCard}</div> : null}
      </div>
      <p className="px-1 text-xs text-muted-foreground">{c.credit}</p>
    </div>
  );
}
