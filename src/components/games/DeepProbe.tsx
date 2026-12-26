// 심해 탐사정 / Deep Probe (2026-12-26).
// 세운이 "해저 탐험 시뮬레이터"를 주문해서 만든 오리지널. 해저 지형·물살·동물은 C++(wasm/deep-probe/cpp), 탐사정·규칙·
// 잠수 설계는 Rust(wasm/deep-probe/src), 그림은 3D 엔진 없이 WebGL2로 직접 그린다(deep-probe/scene.ts). 30번의 잠수가
// 점점 깊고 어려워지며, 잠수할 때마다 바닥·일감·바다 상황이 새로 정해진다. 여기는 패널과 소리·저장만 맡는다.
import { useCallback, useEffect, useRef, useState, type CSSProperties, type PointerEvent as ReactPointerEvent } from "react";
import { ArrowDown, ArrowUp, CalendarDays, Camera, Check, ChevronLeft, CircleDot, Gem, LifeBuoy, Lock, Maximize2, Minimize2, Navigation, Package, Play, Radar, RotateCcw, Route, ScanLine, Share2, Shuffle, Star, Thermometer, Volume2, VolumeX, X, type LucideIcon } from "lucide-react";
import { useArcadePortal } from "../../lib/games/arcade-portal";
import { dayIndex, todayKey } from "../../lib/games/daily";
import { getDailyStreak, recordDailyPuzzleClear } from "../../lib/games/daily-calendar";
import { readMutedPref, writeMutedPref } from "../../lib/games/game-audio";
import { normalizeGameLocale } from "../../lib/games/game-text";
import { createHaptics, readHapticsEnabled, type Haptics } from "../../lib/games/haptics";
import { recordAchievementEvent, recordBest, recordResult } from "../../lib/games/records";
import { useClipboardShare } from "../../lib/games/use-clipboard-share";
import { DEEP_COPY, fill, type GameLocale } from "../../lib/games/deep-probe/copy";
import { dailyDive, DIVES, emptySave, freshSeed, isUnlocked, loadSave, MUTE_KEY, nextDive, PER_ZONE, readDaily, totalStars, withClear, writeDaily, writeSave, type DailyBest, type DeepSave } from "../../lib/games/deep-probe/save";
import { createDeepSfx, type DeepSfx } from "../../lib/games/deep-probe/sfx";
import { DT, type Job, type JobKind, type SimEvent } from "../../lib/games/deep-probe/sim";
import type { Arrow, Engine, Hud } from "./deep-probe/engine";
import type { Locale } from "../../lib/i18n";

const SLUG = "deep-probe";
type View = "title" | "map" | "play";
type Dive = { index: number; seed: number; daily: string | null };
type Result =
  | { kind: "won"; stars: number; seconds: number; hull: number; battery: number; depth: number; best: boolean }
  | { kind: "lost"; reason: "crushed" | "flat"; cause: "rock" | "heat" | "deep" | null; idle: boolean; seconds: number; losses: [number, number, number]; done: number; total: number };

const chip = "rounded-xl border border-abyss-rim bg-abyss-glass/80 text-abyss-ink shadow backdrop-blur";
const iconButton = "inline-flex size-11 shrink-0 items-center justify-center rounded-xl border border-abyss-rim bg-abyss-glass/80 text-abyss-ink backdrop-blur transition-transform active:scale-95 disabled:opacity-40";
const primaryButton = "inline-flex min-h-12 items-center justify-center gap-2 rounded-xl bg-abyss-lamp px-5 text-base font-black text-abyss-night shadow-lg transition-transform active:scale-95 disabled:opacity-50";
const quietButton = "inline-flex min-h-12 items-center justify-center gap-2 rounded-xl border border-abyss-rim bg-abyss-glass/80 px-3 text-sm font-bold text-abyss-ink backdrop-blur transition-transform active:scale-95 disabled:opacity-50";
const JOB_ICON: Record<JobKind | "home", LucideIcon> = { sample: Gem, photo: Camera, rings: CircleDot, beacon: Radar, sensor: Thermometer, survey: ScanLine, float: LifeBuoy, tow: Package, home: ArrowUp };
const secs = (v: number) => Math.round(v).toString();
/** Same depth bands and job counts as wasm/deep-probe/src/plan.rs (ZONES, job count). */
const ZONE_DEPTHS: readonly (readonly [number, number])[] = [[60, 190], [320, 950], [1200, 3600], [4100, 5900], [6400, 10900]];
const depthBand = (i: number, locale: string) => {
  const [lo, hi] = ZONE_DEPTHS[Math.floor(i / PER_ZONE)], step = i % PER_ZONE, r = (v: number) => (Math.round(v / 10) * 10).toLocaleString(locale);
  return `${r(lo + ((hi - lo) * step) / PER_ZONE)}–${r(lo + ((hi - lo) * (step + 1)) / PER_ZONE)} m`;
};
const jobCount = (i: number) => 2 + Number(i >= 2) + Number(i >= 8);

function Meter({ label, value, text, tone }: { label: string; value: number; text: string; tone: string }) {
  return (
    <div>
      <div className="flex items-center justify-between gap-2 text-xs font-semibold"><span className="text-abyss-dim">{label}</span><span className="whitespace-nowrap tabular-nums">{text}</span></div>
      <div className="mt-0.5 h-1.5 overflow-hidden rounded-full bg-abyss-rim"><div className={`h-full w-(--abyss-fill) rounded-full ${tone}`} style={{ "--abyss-fill": `${Math.max(0, Math.min(100, value))}%` } as CSSProperties} /></div>
    </div>
  );
}

export default function DeepProbe({ locale }: { locale: string }) {
  const lang = normalizeGameLocale(locale) as GameLocale;
  const c = DEEP_COPY[lang] ?? DEEP_COPY.en;
  const { isImmersive, containerRef, togglePortal } = useArcadePortal({ locale: locale as Locale });
  const { copied, shareText } = useClipboardShare();
  const [view, setView] = useState<View>("title");
  const [ready, setReady] = useState(false);
  const [awake, setAwake] = useState(false);
  const [waiting, setWaiting] = useState(false);
  const [error, setError] = useState<"none" | "unsupported" | "lost">("none");
  const [save, setSave] = useState<DeepSave>(emptySave);
  const [zone, setZone] = useState(0);
  const [dive, setDive] = useState<Dive | null>(null);
  const [briefing, setBriefing] = useState(false);
  const [hud, setHud] = useState<Hud | null>(null);
  const [result, setResult] = useState<Result | null>(null);
  const [muted, setMuted] = useState(false);
  const [note, setNote] = useState<{ text: string; bad: boolean } | null>(null);
  const [touch, setTouch] = useState(false);
  const [short, setShort] = useState(false);
  const [hit, setHit] = useState(0);
  const [good, setGood] = useState(0);
  const [today, setToday] = useState<Dive | null>(null);
  const [done, setDone] = useState<DailyBest | null>(null);
  const [streak, setStreak] = useState(0);
  const [plan, setPlan] = useState<{ quirks: number[]; depth: number; rating: number; par: number; jobs: Job[] } | null>(null);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const arrowRef = useRef<HTMLDivElement | null>(null);
  // No goal arrow behind the briefing or the result card.
  const quietArrow = useRef(false);
  const knobRef = useRef<HTMLDivElement | null>(null);
  const stickRef = useRef<{ id: number; x: number; y: number }>({ id: -1, x: 0, y: 0 });
  const pending = useRef<(() => void) | null>(null);
  const engine = useRef<Engine | null>(null);
  const sfx = useRef<DeepSfx | null>(null);
  const haptics = useRef<Haptics | null>(null);
  const saveRef = useRef(save);
  const diveRef = useRef<Dive | null>(null);
  const noteTimer = useRef(0);
  const leaving = useRef(0);
  /** Deepest point of the dive under way, for the result card. */
  const deepest = useRef(0);
  const lowSaid = useRef(false);
  const cRef = useRef(c);
  cRef.current = c;
  saveRef.current = save;

  const flash = useCallback((text: string, bad = false) => {
    setNote({ text, bad });
    window.clearTimeout(noteTimer.current);
    noteTimer.current = window.setTimeout(() => setNote(null), 2800);
  }, []);

  const onEvent = useCallback((e: SimEvent) => {
    const s = sfx.current, buzz = haptics.current, now = cRef.current, en = engine.current;
    const jobs = en?.sim.jobs() ?? [];
    switch (e.type) {
      case "ping": s?.ping(); break;
      case "found": s?.found(); buzz?.fire("success"); flash(now.foundNote); break;
      case "echo": s?.echo(); flash(now.echoNote); break;
      case "nothing": flash(now.nothingNote); break;
      case "sample": s?.sample(); setGood((n) => n + 1); buzz?.fire("success"); flash(now.sampleNote); break;
      case "got": s?.sensor(); setGood((n) => n + 1); buzz?.fire("success"); flash(now.gotNote); break;
      case "photo": s?.photo(); setGood((n) => n + 1); buzz?.fire("success"); flash(now.photoNote); break;
      case "ring": {
        const j = jobs.find((x) => x.kind === "rings" && !x.done) ?? jobs.find((x) => x.kind === "rings");
        s?.ring(e.value); buzz?.fire("tap"); flash(fill(now.ringNote, { n: e.value, m: j?.extra ?? e.value })); break;
      }
      case "missedRing": s?.missed(); flash(now.missedNote, true); break;
      case "sensor": s?.sensor(); setGood((n) => n + 1); buzz?.fire("success"); flash(now.sensorNote); break;
      case "hook": s?.hook(); buzz?.fire("tap"); flash(now.hookNote); break;
      case "drop": s?.drop(); buzz?.fire("fail"); flash(now.dropNote, true); break;
      case "deliver": s?.deliver(); setGood((n) => n + 1); buzz?.fire("success"); flash(now.deliverNote); break;
      case "caught": s?.caught(); setGood((n) => n + 1); buzz?.fire("success"); flash(now.caughtNote); break;
      case "knock": s?.knock(); buzz?.fire("place"); flash(now.knockNote, true); break;
      case "cell": {
        const j = jobs.find((x) => x.kind === "survey" && !x.done);
        s?.cell(e.value); if (j) flash(fill(now.cellNote, { n: e.value, m: j.extra })); break;
      }
      case "surveyed": s?.surveyed(); setGood((n) => n + 1); buzz?.fire("success"); flash(now.surveyedNote); break;
      case "bump": s?.bump(Math.min(1, Math.max(0.2, (e.value - 0.6) / 2.4))); buzz?.fire("place"); if (e.value > 0.9) setHit((n) => n + 1); if (e.value > 1.5) flash(now.bumpNote, true); break;
      case "sting": s?.sting(); buzz?.fire("fail"); setHit((n) => n + 1); flash(now.stingNote, true); break;
      case "hot": s?.hot(); buzz?.fire("fail"); setHit((n) => n + 1); flash(now.hotNote, true); break;
      case "creak": s?.creak(); flash(now.creakNote, true); break;
      case "low": if (!lowSaid.current) { lowSaid.current = true; s?.low(); flash(now.lowNote, true); } break;
      case "scared": s?.scared(); flash(now.scaredNote, true); break;
      case "allDone": s?.allDone(); buzz?.fire("success"); flash(now.doneNote); break;
      case "won": {
        const d = diveRef.current;
        if (!d || !en) return;
        const info = en.describe();
        const stars = Math.max(1, Math.min(3, info.stars));
        const seconds = info.seconds;
        s?.clear(); buzz?.fire("win");
        recordResult(SLUG, "w");
        recordAchievementEvent(SLUG, "cleared");
        const depth = Math.round(Math.max(deepest.current, 1.5 - en.sim.plan[14]));
        if (d.daily) {
          const old = readDaily(d.daily);
          setDone(writeDaily({ date: d.daily, seconds, stars }));
          recordDailyPuzzleClear(SLUG, d.daily);
          setStreak(getDailyStreak(SLUG, d.daily));
          setResult({ kind: "won", stars, seconds, hull: info.hull, battery: info.battery, depth, best: !old || seconds < old.seconds });
          return;
        }
        const before = saveRef.current.best[d.index];
        const next = withClear(saveRef.current, d.index, stars, seconds);
        saveRef.current = next;
        setSave(next);
        writeSave(next);
        recordBest(SLUG, totalStars(next), "score", `${next.stars.filter((v) => v > 0).length}/${DIVES}`);
        setResult({ kind: "won", stars, seconds, hull: info.hull, battery: info.battery, depth, best: !before || seconds < before });
        break;
      }
      case "crushed": case "flat": {
        s?.fail(); buzz?.fire("fail");
        recordResult(SLUG, "l");
        const st = en?.sim.state;
        const losses: [number, number, number] = st ? [st[32], st[33], st[34]] : [0, 0, 0];
        const worst = losses[0] >= losses[1] && losses[0] >= losses[2] ? "rock" : losses[1] >= losses[2] ? "heat" : "deep";
        const info = en?.describe();
        setResult({ kind: "lost", reason: e.type, cause: e.type === "crushed" ? worst : null, idle: (info?.jobs.filter((j) => j.done).length ?? 0) === 0 && (info?.seconds ?? 0) > 60 && (diveRef.current?.index ?? 0) < 6, seconds: info?.seconds ?? 0, losses: losses.map((v) => Math.round(v)) as [number, number, number], done: info?.jobs.filter((j) => j.done).length ?? 0, total: info?.jobs.length ?? 0 });
        break;
      }
      default: break;
    }
  }, [flash]);

  const onArrow = useCallback((a: Arrow) => {
    const el = arrowRef.current;
    if (!el) return;
    el.hidden = !a.visible || quietArrow.current;
    if (el.hidden) return;
    el.style.transform = `translate(${Math.round(a.x)}px, ${Math.round(a.y)}px)`;
    const pointer = el.firstElementChild as HTMLElement | null;
    // The icon points up-right at rest.
    if (pointer) pointer.style.transform = `rotate(${(a.angle * 180) / Math.PI + 45}deg)`;
    const label = el.lastElementChild as HTMLElement | null;
    if (label) label.textContent = a.kind === "echo" ? "?" : fill(cRef.current.meters, { d: Math.round(a.distance) });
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
    sfx.current = createDeepSfx();
    sfx.current.setMuted(mu);
    haptics.current = createHaptics({ enabled: readHapticsEnabled() });
    const loaded = loadSave();
    setSave(loaded);
    saveRef.current = loaded;
    setZone(Math.floor(nextDive(loaded) / PER_ZONE));
    const key = todayKey();
    setToday({ ...dailyDive(dayIndex(), key), daily: key });
    setDone(readDaily(key));
    setStreak(getDailyStreak(SLUG, key));
    setTouch(window.matchMedia?.("(pointer: coarse)").matches === true);
    const low = window.matchMedia?.("(max-height: 30rem) and (orientation: landscape)");
    const onLow = () => setShort(low?.matches === true);
    onLow();
    low?.addEventListener("change", onLow);
    return () => { low?.removeEventListener("change", onLow); window.clearTimeout(noteTimer.current); sfx.current?.close(); };
  }, []);

  // Boot: the sea loads at the first sign of a visitor.
  useEffect(() => {
    if (!awake) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    let dead = false;
    void (async () => {
      try {
        const { Engine: EngineClass } = await import("./deep-probe/engine");
        if (dead) return;
        const params = new URLSearchParams(window.location.search);
        const asked = params.get("quality");
        const coarse = window.matchMedia?.("(pointer: coarse)").matches === true;
        const quality = asked === "low" || asked === "high" ? asked : coarse || (navigator.hardwareConcurrency ?? 8) <= 4 ? "low" : "high";
        const made = await EngineClass.create({
          canvas, quality, reducedMotion: window.matchMedia?.("(prefers-reduced-motion: reduce)").matches === true,
          onHud: (h) => { if (dead) return; setHud(h); if (h.mode === "play") deepest.current = Math.max(deepest.current, h.depth); },
          onEvent: (e) => { if (!dead) onEvent(e); },
          onArrow, onSound: (s) => sfx.current?.setDive(s), onLost: () => { if (!dead) setError("lost"); },
        });
        if (dead) { made.dispose(); return; }
        engine.current = made;
        const text = () => JSON.stringify(made.describe());
        const keyEvent = (type: "keydown" | "keyup", key: string) => window.dispatchEvent(new KeyboardEvent(type, { key, bubbles: true }));
        const w = window as Window & { __deep?: Engine; render_game_to_text?: () => string; game?: unknown };
        w.__deep = made;
        w.render_game_to_text = text;
        w.game = {
          get scene() { return made.mode; }, get state() { return made.describe(); }, text,
          step: (n = 1) => { for (let i = 0; i < n; i += 1) made.frame(DT); },
          press: (key: string) => { keyEvent("keydown", key); keyEvent("keyup", key); },
          hold: (key: string, sec: number) => { keyEvent("keydown", key); for (let i = 0; i < Math.round(sec / DT); i += 1) made.frame(DT); keyEvent("keyup", key); },
        };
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
  }, [awake, onEvent, onArrow]);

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
      engine.current?.setPaused(rest || briefing);
      sfx.current?.setAmbience(!rest && engine.current !== null && engine.current.mode === "play" && !briefing);
    };
    settle();
    // Reading the guide below, or another tab: the sea rests.
    const watch = typeof IntersectionObserver === "undefined" ? null : new IntersectionObserver(([e]) => { if (e.isIntersecting !== seen) { seen = e.isIntersecting; settle(); } });
    if (canvasRef.current) watch?.observe(canvasRef.current);
    document.addEventListener("visibilitychange", settle);
    return () => { watch?.disconnect(); document.removeEventListener("visibilitychange", settle); };
  }, [briefing, ready]);

  const begin = useCallback((d: Dive) => {
    const e = engine.current;
    if (!e) return;
    setDive(d);
    diveRef.current = d;
    setResult(null);
    setNote(null);
    setView("play");
    lowSaid.current = false;
    deepest.current = 0;
    // The briefing opens next: keep the goal arrow hidden for the first frame too.
    quietArrow.current = true;
    e.start(d.index, d.seed);
    if (new URLSearchParams(window.location.search).get("auto") === "1") e.autopilot(true);
    e.frame(0);
    const p = e.sim.plan;
    setPlan({ quirks: [p[10], p[11]].filter((q) => q > 0), depth: Math.round(1.5 - p[14]), rating: Math.round(p[3]), par: Math.round(p[25]), jobs: e.sim.jobs() });
    setBriefing(true);
    sfx.current?.select();
    recordAchievementEvent(SLUG, "played");
    requestAnimationFrame(() => containerRef.current?.scrollIntoView({ block: "start" }));
  }, [containerRef]);
  const go = useCallback(() => { setBriefing(false); sfx.current?.select(); }, []);

  const toMap = useCallback((at?: number) => {
    const z = at ?? Math.floor((diveRef.current?.index ?? nextDive(saveRef.current)) / PER_ZONE);
    setZone(z);
    setResult(null);
    setDive(null);
    diveRef.current = null;
    setBriefing(false);
    setView("map");
    engine.current?.showcase(z * PER_ZONE + 2);
    sfx.current?.select();
    requestAnimationFrame(() => containerRef.current?.scrollIntoView({ block: "start" }));
  }, [containerRef]);
  const toTitle = useCallback(() => {
    setResult(null);
    setDive(null);
    diveRef.current = null;
    setBriefing(false);
    setView("title");
    engine.current?.showcase();
  }, []);
  /** Giving up a dive under way takes a second press, so a slip of the thumb does not throw it away. */
  const leave = useCallback((then: () => void) => {
    const at = performance.now(), run = engine.current;
    if (run?.mode === "play" && run.describe().seconds > 10 && at - leaving.current > 2800) { leaving.current = at; flash(cRef.current.quitNote, true); return; }
    leaving.current = 0;
    then();
  }, [flash]);
  const again = useCallback(() => { const d = diveRef.current; if (d) begin({ ...d, seed: d.daily ? d.seed : freshSeed() }); }, [begin]);

  const toggleMute = useCallback(() => {
    setMuted((was) => { const next = !was; writeMutedPref(MUTE_KEY, next); sfx.current?.setMuted(next); return next; });
  }, []);
  const share = useCallback(() => {
    if (!dive || result?.kind !== "won") return;
    const stars = "★".repeat(result.stars) + "☆".repeat(3 - result.stars);
    const text = dive.daily ? fill(c.dailyShare, { date: dive.daily, time: secs(result.seconds), stars }) : fill(c.shareText, { n: dive.index + 1, depth: result.depth, time: secs(result.seconds), stars });
    void shareText(`${text}\n${window.location.origin}${window.location.pathname}`);
  }, [c, dive, result, shareText]);

  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const k = e.key.toLowerCase();
      if (k === "enter" && !e.repeat && e.target === document.body) {
        const button = containerRef.current?.querySelector<HTMLButtonElement>("[data-primary]");
        if (button) { e.preventDefault(); button.click(); }
        return;
      }
      if (view !== "play") return;
      if (briefing && /^(w|a|s|d|arrowup|arrowdown|arrowleft|arrowright)$/.test(k)) { go(); return; }
      if (k === "m") toggleMute();
      else if (k === "escape") leave(() => toMap());
      else return;
      e.preventDefault();
    };
    window.addEventListener("keydown", down);
    return () => window.removeEventListener("keydown", down);
  }, [briefing, containerRef, go, leave, toMap, toggleMute, view]);

  // The thumb stick: the knob follows the finger up to 44 px from the middle.
  const stickMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    const s = stickRef.current;
    if (e.pointerId !== s.id) return;
    const r = e.currentTarget.getBoundingClientRect();
    let dx = e.clientX - (r.left + r.width / 2), dy = e.clientY - (r.top + r.height / 2);
    const l = Math.hypot(dx, dy);
    if (l > 44) { dx *= 44 / l; dy *= 44 / l; }
    knobRef.current?.style.setProperty("--abyss-x", `${dx}px`);
    knobRef.current?.style.setProperty("--abyss-y", `${dy}px`);
    const dead = (v: number) => (Math.abs(v) < 0.12 ? 0 : v);
    engine.current?.setStick(dead(-dy / 44), dead(dx / 44), true);
  };
  const stickEnd = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (e.pointerId !== stickRef.current.id) return;
    stickRef.current.id = -1;
    knobRef.current?.style.setProperty("--abyss-x", "0px");
    knobRef.current?.style.setProperty("--abyss-y", "0px");
    engine.current?.setStick(0, 0, false);
  };
  const holdButton = (v: number) => ({
    onPointerDown: (e: ReactPointerEvent<HTMLButtonElement>) => { e.preventDefault(); e.currentTarget.setPointerCapture(e.pointerId); engine.current?.setRise(v); if (briefing) go(); },
    onPointerUp: () => engine.current?.setRise(0),
    onPointerCancel: () => engine.current?.setRise(0),
  });

  quietArrow.current = briefing || !!result;
  const next = nextDive(save);
  const zoneName = (i: number) => c.zones[Math.floor(i / PER_ZONE)];
  const label = (d: Dive) => (d.daily ? `${c.daily} · ${zoneName(d.index)}` : `${fill(c.dive, { n: d.index + 1 })} · ${zoneName(d.index)}`);
  const jobText = (j: Job, jobs: Job[]) => {
    if (j.kind === "photo") {
      const bigs = engine.current?.sim.bigPlan();
      const kind = bigs ? Math.round(bigs[j.extra * 7 + 6] ?? -1) : -1;
      return fill(c.jobs.photo, { animal: c.animals[kind] ?? "" });
    }
    if (j.kind === "rings") return fill(c.jobs.rings, { n: j.count, m: j.extra });
    if (j.kind === "survey") return fill(c.jobs.survey, { m: j.extra });
    // Two of the same kind get numbers, so the list does not read as one line twice.
    const same = jobs.filter((o) => o.kind === j.kind);
    return same.length > 1 ? `${c.jobs[j.kind]} ${same.indexOf(j) + 1}` : c.jobs[j.kind];
  };
  const playing = view === "play" && hud && !result && !briefing && hud.mode !== "title";
  const goalKind: JobKind | "home" | null = hud?.allDone ? "home" : (hud?.jobs.find((j) => j.kind === "tow" && !j.done && j.count > 0)?.kind ?? hud?.jobs.find((j) => !j.done && (j.kind !== "beacon" || j.count > 0))?.kind ?? hud?.jobs.find((j) => !j.done)?.kind ?? null);
  const hintText = !hud ? "" : hud.depth > hud.rating ? c.deepWarn : hud.hint ? c[hud.hint] : goalKind ? c.hints[goalKind] : "";
  const urgent = !!hud && (hud.depth > hud.rating || hud.heat > 0.2);
  const depthShare = hud ? hud.depth / Math.max(1, hud.rating) : 0;
  const meters = hud ? (
    <div className={`grid gap-1 px-2.5 py-1.5 ${chip} ${touch && short ? "pointer-events-none absolute right-2 top-14 w-44" : `w-40 sm:w-52 ${touch ? "mb-1" : ""}`}`}>
      <Meter label={c.depth} value={depthShare * 100} text={`${Math.round(hud.depth).toLocaleString(locale)}/${Math.round(hud.rating).toLocaleString(locale)} m`} tone={depthShare > 1 ? "bg-abyss-signal" : depthShare > 0.97 ? "bg-abyss-lamp" : "bg-abyss-glow"} />
      <Meter label={c.battery} value={hud.battery * 100} text={`${Math.round(hud.battery * 100)}%`} tone={hud.battery < 0.2 ? "bg-abyss-signal" : "bg-abyss-lamp"} />
      <Meter label={c.hull} value={hud.hull} text={`${Math.round(hud.hull)}`} tone={hud.hull < 35 ? "bg-abyss-signal" : "bg-abyss-leaf"} />
      <p className="flex justify-between text-xs"><span className="text-abyss-dim">{c.floor}</span><span className="tabular-nums">{fill(c.meters, { d: hud.altitude.toFixed(1) })}</span></p>
    </div>
  ) : null;
  const lossTip = (r: Extract<Result, { kind: "lost" }>) => r.reason === "crushed" ? (r.cause === "heat" ? c.heatTip : r.cause === "deep" ? c.deepTip : c.rockTip) : r.idle ? (touch ? c.touch : c.idleTip) : c.flatTip;

  return (
    <div ref={containerRef} data-game={SLUG} data-juice="off" className={isImmersive ? "arcade-shell fixed inset-0 z-50 flex h-dvh w-screen flex-col gap-2 overscroll-none bg-abyss-night p-2" : "mx-auto flex w-full max-w-6xl scroll-mt-18 flex-col gap-2"}>
      <div className={`abyss-stage relative w-full select-none overflow-hidden rounded-2xl border border-abyss-rim bg-abyss-night text-abyss-ink ${isImmersive ? "abyss-stage-full" : ""}`}>
        <canvas ref={canvasRef} className={`absolute inset-0 size-full ${view === "play" ? "touch-none" : ""}`} role="img" aria-label={c.help} onPointerDown={(e) => { if (e.pointerType === "touch") setTouch(true); }} />

        <img src="/games/deep-probe-keyart.webp" alt="" width={1280} height={720} fetchPriority="high" className={`pointer-events-none absolute inset-0 size-full object-cover transition-opacity duration-700 ${ready ? "opacity-0" : ""}`} />

        <div ref={arrowRef} hidden className="abyss-float pointer-events-none -ml-8 -mt-5 w-16">
          <Navigation className="mx-auto size-8 fill-abyss-lamp text-abyss-night drop-shadow" aria-hidden="true" />
          <span className="mx-auto mt-0.5 block w-fit whitespace-nowrap rounded bg-abyss-night/75 px-1.5 text-xs font-bold tabular-nums text-abyss-lamp" />
        </div>

        {error !== "none" ? (
          <div className="absolute inset-0 z-20 flex flex-col items-center justify-center gap-3 bg-abyss-night/90 p-6 text-center">
            <p className="max-w-sm text-base font-semibold">{error === "lost" ? c.lost : c.error}</p>
            {error === "lost" ? <button type="button" data-primary className={primaryButton} onClick={() => window.location.reload()}>{c.reload}</button> : null}
          </div>
        ) : null}

        <div className="pointer-events-none absolute inset-x-0 top-0 z-10 flex flex-wrap items-start gap-2 p-2 sm:flex-nowrap sm:p-3">
          {view !== "title" ? (
            <button type="button" className={`pointer-events-auto ${iconButton}`} aria-label={c.back} onClick={() => (view === "play" ? leave(() => toMap()) : toTitle())}><ChevronLeft className="size-5" aria-hidden="true" /></button>
          ) : null}
          {view === "play" && dive && hud && !briefing && !result ? (
            <div className={`order-last min-w-0 basis-full px-3 py-1.5 sm:order-none sm:max-w-md sm:flex-1 sm:basis-0 ${chip}`}>
              <p className="flex gap-1.5 text-xs font-semibold text-abyss-dim"><span className="truncate">{label(dive)}</span>{hud.jobs.length >= 4 && hud.jobs.some((j) => j.done) ? <span className="flex shrink-0 items-center gap-0.5 text-abyss-leaf"><Check className="size-3.5" aria-hidden="true" />{hud.jobs.filter((j) => j.done).length}/{hud.jobs.length}</span> : null}<span className="ml-auto shrink-0 tabular-nums text-abyss-ink">{fill(c.sec, { n: secs(hud.seconds) })}</span></p>
              <ul className="mt-0.5 grid gap-0.5 text-sm">
                {hud.jobs.map((j, i) => {
                  // With many jobs, finished ones fold into the count line so the card stays short.
                  if (j.done && hud.jobs.length >= 4) return null;
                  const Icon = JOB_ICON[j.kind];
                  const hidden = j.kind === "beacon" && j.count === 0 && !j.done;
                  return (
                    <li key={i} className={`flex items-center gap-1.5 ${j.done ? "text-abyss-dim line-through" : "font-semibold"}`}>
                      {j.done ? <Check className="size-4 shrink-0 text-abyss-leaf" aria-label="✓" /> : <Icon className={`size-4 shrink-0 ${hidden ? "text-abyss-dim" : "text-abyss-glow"}`} aria-hidden="true" />}
                      <span className="truncate">{jobText(j, hud.jobs)}</span>
                      {!j.done && j.hold > 0 && j.kind !== "rings" ? <span className="ml-auto h-1.5 w-10 shrink-0 overflow-hidden rounded-full bg-abyss-rim"><span className="block h-full w-(--abyss-fill) bg-abyss-leaf" style={{ "--abyss-fill": `${j.hold * 100}%` } as CSSProperties} /></span> : null}
                    </li>
                  );
                })}
                {hud.allDone ? <li className="flex items-center gap-1.5 font-bold text-abyss-lamp"><ArrowUp className="size-4 shrink-0" aria-hidden="true" /><span>{c.jobs.home}</span></li> : null}
              </ul>
              {hintText ? <p className={`mt-0.5 text-xs font-semibold leading-snug ${urgent ? "text-abyss-signal" : "text-abyss-lamp"}`} role="status">{hintText}</p> : null}
              {note && playing ? <p className={`mt-1 rounded-lg bg-abyss-night/70 px-2 py-1 text-center text-sm font-bold ${note.bad ? "text-abyss-signal" : "text-abyss-ink"}`} role="status">{note.text}</p> : null}
            </div>
          ) : null}
          <div className="pointer-events-auto ml-auto flex shrink-0 gap-1.5">
            {view === "play" && dive ? <button type="button" className={iconButton} aria-label={c.retry} title={c.retryNote} onClick={() => leave(again)}><RotateCcw className="size-5" aria-hidden="true" /></button> : null}
            <button type="button" className={iconButton} aria-pressed={muted} aria-label={muted ? c.unmute : c.mute} onClick={toggleMute}>{muted ? <VolumeX className="size-5" aria-hidden="true" /> : <Volume2 className="size-5" aria-hidden="true" />}</button>
            <button type="button" className={iconButton} aria-label={isImmersive ? c.exitFull : c.full} onClick={togglePortal}>{isImmersive ? <Minimize2 className="size-5" aria-hidden="true" /> : <Maximize2 className="size-5" aria-hidden="true" />}</button>
          </div>
        </div>

        {/* Title */}
        {error === "none" && view === "title" ? (
          <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-end gap-2.5 bg-linear-to-t from-abyss-night via-abyss-night/35 to-transparent p-4 pb-5 text-center max-sm:pb-20 sm:items-start sm:justify-center sm:bg-linear-to-r sm:from-abyss-night/85 sm:pl-10 sm:text-left">
            <p className="abyss-tall-only text-xs font-bold text-abyss-glow">{c.badge}</p>
            <h2 className="abyss-name max-w-lg text-balance text-4xl font-black tracking-tight drop-shadow-lg sm:text-6xl">{c.title}</h2>
            <p className="abyss-tall-only max-w-sm text-pretty text-sm font-medium drop-shadow sm:text-base">{c.tagline}</p>
            <div className="pointer-events-auto mt-1 flex w-full max-w-sm flex-col gap-2">
              <button type="button" data-primary disabled={waiting} className={primaryButton} onClick={() => whenReady(() => begin({ index: next, seed: freshSeed(), daily: null }))}><Play className="size-5" aria-hidden="true" /><span>{waiting ? c.loading : next > 0 ? fill(c.goOn, { n: next + 1 }) : c.start}</span></button>
              {/* Always laid out, so the buttons do not jump when today's dive is worked out after load. */}
              <button type="button" disabled={waiting || !today} className={quietButton} onClick={() => today && whenReady(() => begin(today))}>
                <CalendarDays className="size-4 shrink-0 text-abyss-lamp" aria-hidden="true" />
                <span>{c.daily}{today ? ` · ${zoneName(today.index)}` : ""}{done ? <span className="ml-1.5 text-abyss-lamp">{"★".repeat(done.stars)}</span> : null}{streak > 1 ? <span className="ml-1.5 text-abyss-leaf">{fill(c.streak, { n: streak })}</span> : null}</span>
              </button>
              <p className="abyss-tall-only -mt-1 text-xs text-abyss-dim">{c.dailyNote}</p>
              <button type="button" disabled={waiting} className={quietButton} onClick={() => whenReady(() => toMap(Math.floor(next / PER_ZONE)))}><Route className="size-4 shrink-0" aria-hidden="true" /><span>{c.dives}</span><span className="text-xs font-bold tabular-nums text-abyss-dim" data-stage-count>{next + 1} / {DIVES}</span></button>
            </div>
            <p className="flex items-center gap-3 text-xs font-semibold"><span className="flex items-center gap-1 text-abyss-lamp"><Star className="size-3.5 fill-current" aria-hidden="true" />{fill(c.allStars, { n: totalStars(save), m: DIVES * 3 })}</span><span className="flex items-center gap-1 text-abyss-glow"><Shuffle className="size-3.5" aria-hidden="true" />{c.random}</span></p>
          </div>
        ) : null}

        {/* Layers and dives */}
        {view === "map" ? (
          <div className="absolute inset-x-0 bottom-0 top-14 flex flex-col gap-2 overflow-y-auto p-2 sm:top-16 sm:p-3">
            <div role="tablist" aria-label={c.zones.join(" · ")} className="grid grid-cols-3 gap-1.5 sm:grid-cols-5">
              {c.zones.map((name, i) => (
                <button key={name} type="button" role="tab" aria-selected={zone === i} onClick={() => { setZone(i); engine.current?.showcase(i * PER_ZONE + 2); sfx.current?.select(); }} className={`min-h-11 rounded-xl border px-1 text-sm font-bold backdrop-blur transition-transform active:scale-95 ${zone === i ? "border-abyss-lamp bg-abyss-lamp text-abyss-night" : "border-abyss-rim bg-abyss-glass/80 text-abyss-ink"}`}>{name}</button>
              ))}
            </div>
            <p className={`mx-auto px-3 py-1 text-center text-xs font-medium ${chip}`}>{c.zoneNotes[zone]}</p>
            <div className="mt-auto grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
              {Array.from({ length: PER_ZONE }, (_, k) => zone * PER_ZONE + k).map((i) => {
                const open = isUnlocked(save, i);
                const got = save.stars[i];
                return (
                  <button key={i} type="button" disabled={!open} onClick={() => begin({ index: i, seed: freshSeed(), daily: null })} aria-label={open ? fill(c.dive, { n: i + 1 }) : `${fill(c.dive, { n: i + 1 })} ${c.locked}`} className="flex min-h-20 flex-col items-start gap-1 rounded-xl border border-abyss-rim bg-abyss-glass/85 p-2.5 text-left backdrop-blur transition-transform active:scale-95 disabled:opacity-60">
                    <span className="flex w-full items-center justify-between gap-1 text-sm font-bold">
                      <span>{fill(c.dive, { n: i + 1 })}</span>
                      {open ? <span className="flex text-abyss-lamp" aria-hidden="true">{[1, 2, 3].map((n) => <Star key={n} className={`size-3.5 ${n <= got ? "fill-current" : "opacity-40"}`} />)}</span> : <Lock className="size-3.5" aria-hidden="true" />}
                    </span>
                    <span className="mt-auto text-xs font-semibold tabular-nums">{depthBand(i, locale)}</span>
                    <span className="flex w-full items-center gap-1 text-xs tabular-nums text-abyss-dim">{Array.from({ length: jobCount(i) }, (_, k) => <span key={k} className="size-1.5 rounded-full bg-abyss-glow" aria-hidden="true" />)}{save.best[i] > 0 ? <span className="ml-auto">{c.best} {fill(c.sec, { n: secs(save.best[i]) })}</span> : null}</span>
                  </button>
                );
              })}
            </div>
          </div>
        ) : null}

        {/* Briefing before the descent */}
        {view === "play" && dive && plan && briefing && !result ? (
          <div className={`absolute inset-0 z-10 flex overflow-y-auto ${short ? "px-3 pb-2 pt-14" : "p-3"}`} role="dialog" aria-label={c.briefing}>
            <div className={`mx-auto mt-auto flex w-full flex-col rounded-2xl border border-abyss-rim bg-abyss-glass/90 shadow-lg backdrop-blur sm:my-auto ${short ? "max-w-xl gap-1.5 p-2.5" : "max-w-sm gap-2 p-3 sm:p-4"}`}>
              <p className="text-center text-xs font-semibold text-abyss-dim">{label(dive)}</p>
              <p className="text-center text-2xl font-black tabular-nums">{fill(c.meters, { d: plan.depth.toLocaleString(locale) })}</p>
              <p className="text-center text-xs text-abyss-dim">{c.rating} {fill(c.meters, { d: plan.rating.toLocaleString(locale) })}</p>
              <ul className={`grid gap-1 rounded-xl border border-abyss-rim px-3 py-2 text-sm ${short ? "grid-cols-2 py-1.5" : ""}`}>
                {plan.jobs.map((j, i) => { const Icon = JOB_ICON[j.kind]; return <li key={i} className="flex items-center gap-2"><Icon className="size-4 shrink-0 text-abyss-glow" aria-hidden="true" /><span>{jobText(j, plan.jobs)}</span></li>; })}
                <li className="flex items-center gap-2 text-abyss-dim"><ArrowUp className="size-4 shrink-0" aria-hidden="true" /><span>{c.jobs.home}</span></li>
              </ul>
              {plan.quirks.length ? (
                <ul className="grid gap-1 text-sm">
                  {plan.quirks.map((q) => <li key={q} className="rounded-lg bg-abyss-night/60 px-2.5 py-1.5"><b className={q >= 9 ? "text-abyss-leaf" : "text-abyss-lamp"}>{c.quirks[q]}</b> <span className={short ? "sr-only" : "text-abyss-dim"}>{c.quirkNotes[q]}</span></li>)}
                </ul>
              ) : null}
              <ul className="flex flex-wrap justify-center gap-x-3 gap-y-0.5 text-xs font-semibold text-abyss-lamp" aria-label={c.three}>
                {[fill(c.condDone, { t: fill(c.sec, { n: secs(plan.par) }) }), c.condHull, c.condBattery].map((t) => <li key={t} className="flex items-center gap-1 whitespace-nowrap"><Star className="size-3 fill-current" aria-hidden="true" />{t}</li>)}
              </ul>
              {short ? null : <p className="text-center text-xs text-abyss-dim">{touch ? c.touch : c.keys}</p>}
              {/* Kept in view on short landscape screens, where a long briefing would push it below the fold. */}
              <button type="button" data-primary className={`${primaryButton} sticky bottom-0`} onClick={go}><ArrowDown className="size-5" aria-hidden="true" /><span>{c.go}</span></button>
            </div>
          </div>
        ) : null}

        {/* Under way */}
        {playing ? (
          <>
            {hit ? <div key={hit} className="abyss-hit pointer-events-none absolute inset-0" aria-hidden="true" /> : null}
            {good ? <div key={`g${good}`} className="abyss-good pointer-events-none absolute inset-0" aria-hidden="true" /> : null}
            {hud.depth > hud.rating ? <p className="abyss-warn pointer-events-none absolute inset-x-0 top-1/2 mx-auto w-fit rounded-xl bg-abyss-signal px-3 py-2 text-sm font-black text-abyss-night shadow-lg" role="alert">{c.deepWarn}</p> : null}
            {touch && short ? meters : null}
            <div className="pointer-events-none absolute inset-x-0 bottom-0 flex items-end justify-between gap-2 p-2 sm:p-3">
              {touch ? (
                <div
                  className="pointer-events-auto relative flex size-32 touch-none items-center justify-center rounded-full border-2 border-abyss-rim bg-abyss-glass/50 backdrop-blur"
                  role="group" aria-label={c.stick}
                  onPointerDown={(e) => { e.preventDefault(); e.currentTarget.setPointerCapture(e.pointerId); stickRef.current = { id: e.pointerId, x: e.clientX, y: e.clientY }; stickMove(e); }}
                  onPointerMove={stickMove} onPointerUp={stickEnd} onPointerCancel={stickEnd}
                >
                  <div ref={knobRef} className="abyss-knob size-14 rounded-full bg-abyss-ink/70 shadow" />
                </div>
              ) : null}
              {touch && short ? null : meters}
              <div className="pointer-events-auto flex flex-col items-end gap-2">
                <button type="button" className={`${quietButton} min-w-24 ${hud.pingWait > 0 ? "opacity-60" : "border-abyss-glow text-abyss-glow"}`} onClick={() => engine.current?.ping()} aria-label={c.sonar}>
                  <Radar className="size-5 shrink-0" aria-hidden="true" /><span>{hud.pingWait > 0 ? c.sonarWait : c.sonarReady}</span>
                </button>
                {touch ? (
                  <div className="flex gap-2">
                    <button type="button" className={`${iconButton} size-14 touch-none`} aria-label={c.sink} {...holdButton(-1)}><ArrowDown className="size-6" aria-hidden="true" /></button>
                    <button type="button" className={`${iconButton} size-14 touch-none`} aria-label={c.rise} {...holdButton(1)}><ArrowUp className="size-6" aria-hidden="true" /></button>
                  </div>
                ) : null}
              </div>
            </div>
          </>
        ) : null}

        {/* Result */}
        {view === "play" && dive && result ? (
          <div className="absolute inset-0 z-10 flex overflow-y-auto p-3" role="dialog" aria-label={result.kind === "won" ? c.won : c[result.reason]}>
            <div className={`mx-auto mt-auto flex w-full max-w-sm flex-col gap-2 rounded-2xl border p-3 shadow-lg backdrop-blur sm:my-auto sm:p-4 ${result.kind === "won" ? "border-abyss-lamp bg-abyss-glass/90" : "border-abyss-signal bg-abyss-night/90"}`}>
              <p className="text-center text-xs font-semibold text-abyss-dim">{label(dive)}</p>
              {result.kind === "won" ? (
                <>
                  <p className="text-center text-2xl font-black text-abyss-lamp">{c.won}</p>
                  {!dive.daily && dive.index === DIVES - 1 ? <p className="text-balance text-center text-sm font-semibold">{c.finale}</p> : null}
                  {dive.daily && streak > 1 ? <p className="flex items-center justify-center gap-1 text-sm font-bold text-abyss-leaf"><CalendarDays className="size-4" aria-hidden="true" /><span>{fill(c.streak, { n: streak })}</span></p> : null}
                  <p className="flex justify-center gap-1 text-abyss-lamp" role="img" aria-label={`${result.stars}/3`}>{[1, 2, 3].map((n) => <Star key={n} className={`size-9 ${n <= result.stars ? "fill-current" : "opacity-25"}`} aria-hidden="true" />)}</p>
                  <p className="text-center text-sm tabular-nums"><span className="text-abyss-dim">{c.time} </span><b>{fill(c.sec, { n: secs(result.seconds) })}</b><span className="text-abyss-dim"> · {c.depth} </span><b>{fill(c.meters, { d: result.depth.toLocaleString(locale) })}</b>{result.best ? <span className="font-bold text-abyss-leaf"> · {c.newBest}</span> : null}</p>
                  <div className="rounded-xl border border-abyss-rim px-3 py-2 text-sm">
                    <p className="text-xs font-semibold text-abyss-dim">{c.three}</p>
                    <ul>
                      {([[fill(c.condDone, { t: fill(c.sec, { n: secs(plan?.par ?? 0) }) }), result.seconds <= (plan?.par ?? 0)], [c.condHull, result.hull >= 70], [c.condBattery, result.battery >= 25]] as const).map(([text, ok]) => (
                        <li key={text} className={`flex items-center gap-2 py-0.5 ${ok ? "" : "font-bold text-abyss-lamp"}`}>{ok ? <Check className="size-4 shrink-0 text-abyss-leaf" aria-label="✓" /> : <X className="size-4 shrink-0" aria-label="✗" />}<span>{text}</span></li>
                      ))}
                    </ul>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    {!dive.daily && dive.index + 1 < DIVES ? <button type="button" data-primary className={`col-span-2 ${primaryButton}`} onClick={() => begin({ index: dive.index + 1, seed: freshSeed(), daily: null })}><Play className="size-5" aria-hidden="true" /><span>{c.next}</span></button> : null}
                    <button type="button" className={quietButton} onClick={again} title={c.retryNote}><RotateCcw className="size-4" aria-hidden="true" /><span>{c.retry}</span></button>
                    <button type="button" className={quietButton} onClick={share}><Share2 className="size-4 shrink-0" aria-hidden="true" /><span>{copied ? c.shared : c.share}</span></button>
                    <button type="button" className={`col-span-2 ${quietButton}`} onClick={() => toMap()}>{c.menu}</button>
                  </div>
                </>
              ) : (
                <>
                  <p className="text-center text-2xl font-black text-abyss-signal">{c[result.reason]}</p>
                  <p className="text-balance break-keep text-center text-sm">{lossTip(result)}</p>
                  <p className="text-center text-xs tabular-nums text-abyss-dim">{fill(c.jobsDone, { n: result.done, m: result.total })} · {c.time} {fill(c.sec, { n: secs(result.seconds) })}{result.losses.some((v) => v > 0) ? <span> · {c.lostTo}: {([[c.lossRock, result.losses[0]], [c.lossHeat, result.losses[1]], [c.lossDeep, result.losses[2]]] as const).filter(([, v]) => v > 0).map(([n, v]) => `${n} ${v}`).join(", ")}</span> : null}</p>
                  <div className="grid gap-2">
                    <button type="button" data-primary className={primaryButton} onClick={again}><RotateCcw className="size-5" aria-hidden="true" /><span>{c.retry}</span></button>
                    <p className="text-center text-xs text-abyss-dim">{dive.daily ? "" : c.retryNote}</p>
                    <button type="button" className={quietButton} onClick={() => toMap()}>{c.menu}</button>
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
