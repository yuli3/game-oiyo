// 실측 우주 / True Orbit (2026-12-26).
// 세운이 "러스트와 C++ 사용해서 최신 모델로 우주 시뮬레이터"를 주문해서 만든 원작. 진짜 크기와 날짜의 태양계에서 점화 계획을 세우고,
// 탐사선이 잰 달·화성 지형에 직접 내린다. 무엇이 일어나는지는 Rust, 무엇이 보이는지는 C++(지형·WebGL2 그리기)가 맡고
// 둘은 wasm 파일 하나로 묶인다(wasm/true-orbit, scripts/build-true-orbit-wasm.sh). 이 파일은 버튼과 글자만 맡는다.
import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties, type PointerEvent as ReactPointerEvent } from "react";
import {
  Check, ChevronLeft, FastForward, Globe2, LifeBuoy, Maximize2, Minimize2, Minus, Plus, Rocket, RotateCcw, Share2, Star, Volume2, VolumeX, X,
} from "lucide-react";
import { useArcadePortal } from "../../lib/games/arcade-portal";
import { readMutedPref, writeMutedPref } from "../../lib/games/game-audio";
import { normalizeGameLocale } from "../../lib/games/game-text";
import { createHaptics, readHapticsEnabled, type Haptics } from "../../lib/games/haptics";
import { recordAchievementEvent, recordBest, recordResult } from "../../lib/games/records";
import { useClipboardShare } from "../../lib/games/use-clipboard-share";
import type { Locale } from "../../lib/i18n";
import { drawCard, shareCard } from "./true-orbit/card";
import { COPY, fill } from "./true-orbit/copy";
import { Deck } from "./true-orbit/Deck";
import { BODY_IDS, type BodyId } from "./true-orbit/core";
import type { Engine, EngineEvent, FlyHud, Label, LandHud, Slip } from "./true-orbit/engine";
import { formats } from "./true-orbit/format";
import { CHAPTERS, MISSIONS, missionById, type FlightMission, type LandingMission, type Mission } from "./true-orbit/missions";
import { again, fitted, lastCamp, lost, newRun, redrawn, STAGES, starsIn, won, type Run } from "./true-orbit/run";
import { loadSave, starsOf, totalStars, withResult, writeSave, type OrbitSave } from "./true-orbit/save";
import { createOrbitSfx, type OrbitSfx } from "./true-orbit/sfx";
import { DATA_SOURCES, FACT_SOURCES, PLACE_SOURCES, STORY_SOURCES } from "./true-orbit/sources";
import { GAUGE_END, startTime, stepOf, totalDv, type Burn, type PlanResult, type Score } from "./true-orbit/sim";
import { VOYAGE } from "./true-orbit/voyage-copy";
import { briefOf, nameOf, nearOf, truthOf, worldOf } from "./true-orbit/words";

const SLUG = "true-orbit";
const MUTE_KEY = "oiyo:true-orbit:muted";
const RATES = [0, 1, 3600, 86400, 30 * 86400];
const PLANETS: BodyId[] = ["sun", "mercury", "venus", "earth", "moon", "mars", "jupiter", "io", "europa", "ganymede", "callisto", "saturn", "enceladus", "titan", "uranus", "neptune", "triton", "pluto", "charon"];

type View = "title" | "map" | "deck" | "plan" | "fly" | "land" | "explore";
type Outcome =
  | { kind: "flight"; score: Score; plan: PlanResult; burns: Burn[]; slip: Slip | null; spoiled: boolean }
  | { kind: "landing"; score: Score; touch: number[]; fuel: number; spot: number | null };
/** A burn under way: its number, planned speed, and how it was cut once it has been. */
type Gauge = { burn: number; dv: number; zone: number; lit: boolean; error: number | null; back: boolean; dark: boolean };

const plate = "rounded-lg border border-orbit-line bg-orbit-panel/90 text-orbit-ink";
const icon = "pointer-events-auto inline-flex size-11 shrink-0 items-center justify-center rounded-lg border border-orbit-line bg-orbit-panel/85 text-orbit-ink transition-transform active:scale-95 disabled:opacity-40";
const main = "inline-flex min-h-12 items-center justify-center gap-2 rounded-lg bg-orbit-amber px-5 text-base font-black text-orbit-void transition-transform active:scale-95 disabled:opacity-40";
const side = "inline-flex min-h-11 items-center justify-center gap-2 rounded-lg border border-orbit-line bg-orbit-panel/85 px-3 text-sm font-bold text-orbit-ink transition-transform active:scale-95 disabled:opacity-40";
const tab = (on: boolean) => `min-h-11 shrink-0 rounded-lg border px-3 text-sm font-bold transition-transform active:scale-95 ${on ? "border-orbit-ink bg-orbit-ink text-orbit-void" : "border-orbit-line bg-orbit-panel/85 text-orbit-ink"}`;

/** Press once for one notch, hold for a run that gathers pace. */
function useRepeat() {
  const timer = useRef(0);
  const stop = useCallback(() => { window.clearTimeout(timer.current); window.clearInterval(timer.current); }, []);
  useEffect(() => stop, [stop]);
  return useCallback((f: (notches: number) => void) => ({
    onClick: (e: { detail: number }) => { if (e.detail === 0) f(1); }, // keyboard
    onPointerDown: () => { stop(); f(1); let n = 0; timer.current = window.setTimeout(() => { timer.current = window.setInterval(() => { n++; f(n < 25 ? 1 : n < 55 ? 4 : 12); }, 55); }, 380); },
    onPointerUp: stop, onPointerLeave: stop, onPointerCancel: stop,
  }), [stop]);
}

export default function TrueOrbit({ locale }: { locale: string }) {
  const lang = normalizeGameLocale(locale);
  const c = COPY[lang] ?? COPY.en;
  const v = VOYAGE[lang] ?? VOYAGE.en;
  const f = useMemo(() => formats(lang), [lang]);
  const { isImmersive, containerRef, togglePortal } = useArcadePortal({ locale: locale as Locale });
  const { copied, shareText } = useClipboardShare();
  const repeat = useRepeat();

  const [view, setView] = useState<View>("title");
  const [awake, setAwake] = useState(false);
  const [ready, setReady] = useState(false);
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  const [save, setSave] = useState<OrbitSave>({ stars: {}, best: {} });
  const [mission, setMission] = useState<Mission | null>(null);
  const [burns, setBurns] = useState<Burn[]>([]);
  const [plan, setPlan] = useState<PlanResult | null>(null);
  const [tuning, setTuning] = useState(false);
  const [which, setWhich] = useState(0);
  const [look, setLook] = useState<"whole" | "craft" | number>("whole");
  const [fly, setFly] = useState<FlyHud | null>(null);
  const [land, setLand] = useState<LandHud | null>(null);
  const [outcome, setOutcome] = useState<Outcome | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [muted, setMuted] = useState(false);
  const [focus, setFocus] = useState<BodyId>("earth");
  const [time, setTime] = useState(0);
  const [rate, setRate] = useState(1);
  const [spots, setSpots] = useState(false);
  const [gauge, setGauge] = useState<Gauge | null>(null);
  const [shown, setShown] = useState(false);
  /** Why the plan has to be mended on the way. */
  const [news, setNews] = useState<string | null>(null);
  /** What was about to be done when it turned out to cost a craft. */
  const [asking, setAsking] = useState<"leave" | "anew" | "go" | null>(null);
  const [cards, setCards] = useState<Mission[] | null>(null);

  const canvas = useRef<HTMLCanvasElement | null>(null);
  const stage = useRef<HTMLDivElement | null>(null);
  const panel = useRef<HTMLDivElement | null>(null);
  const head = useRef<HTMLDivElement | null>(null);
  const tags = useRef<HTMLDivElement | null>(null);
  const engine = useRef<Engine | null>(null);
  /** Starts the core if it has not been, and waits for it. */
  const boot = useRef<() => Promise<Engine | null>>(async () => null);
  const kit = useRef<typeof import("./true-orbit/engine") | null>(null);
  const sfx = useRef<OrbitSfx | null>(null);
  const buzz = useRef<Haptics | null>(null);
  const bar = useRef<HTMLDivElement | null>(null);
  const spot = useRef(0);
  const noteTimer = useRef(0);
  const draftTimer = useRef(0);
  const strayed = useRef(false);
  /** The voyage mission a help has been spent on. */
  const paid = useRef<Mission | null>(null);
  const live = useRef({ c, v, f, save, mission, view, burns, outcome, gauge, asking });
  live.current = { c, v, f, save, mission, view, burns, outcome, gauge, asking };

  const persist = useCallback((next: OrbitSave) => { live.current.save = next; setSave(next); writeSave(next); }, []);
  const flash = useCallback((text: string, ms = 2600) => {
    setNote(text);
    window.clearTimeout(noteTimer.current);
    noteTimer.current = window.setTimeout(() => setNote(null), ms);
  }, []);

  // ---- What the engine reports -----------------------------------------------------------------------------------

  const onEvent = useCallback((e: EngineEvent) => {
    const s = sfx.current;
    const now = live.current;
    const m = now.mission;
    if (e.type === "plan") {
      setBurns(e.burns);
      setPlan(e.result);
      setTuning(e.tuning);
      window.clearTimeout(draftTimer.current);
      draftTimer.current = window.setTimeout(() => {
        if (m && !m.voyage && live.current.mission === m && (engine.current?.locked ?? -1) < 0) persist({ ...live.current.save, draft: { mission: m.id, burns: e.burns, helped: engine.current?.wasHelped ?? false } });
      }, 500);
    } else if (e.type === "tuned") {
      setTuning(false);
      if (e.met) { s?.lock(); buzz.current?.fire("success"); flash(now.c.tuned); }
      else {
        flash(now.v.stuck, 5000);
        // A help that helped nobody is given back.
        if (paid.current && now.save.voyage) { paid.current = null; persist({ ...now.save, voyage: { ...now.save.voyage, helps: now.save.voyage.helps + 1 } }); }
      }
    } else if (e.type === "replan") {
      setGauge(null);
      setFly(null);
      setWhich(e.burn + 1);
      setLook("whole");
      setView("plan");
      s?.miss();
      setNews(fill(e.leak ? now.v.leaked : now.v.slipped, { v: now.f.dv(e.dv, true) }));
    } else if (e.type === "moved") { s?.near(); buzz.current?.fire("fail"); flash(now.v.moved, 4500); }
    else if (e.type === "shown") setShown(true);
    else if (e.type === "ready") setGauge({ burn: e.burn, dv: e.dv, zone: e.zone, lit: false, error: null, back: e.back, dark: e.dark });
    else if (e.type === "coast") setGauge(null);
    else if (e.type === "gauge") {
      // Moves every frame, so by hand.
      const at = bar.current;
      at?.style.setProperty("--x", String(e.x / GAUGE_END));
      const text = at?.querySelector("output");
      if (at && now.gauge?.dark) at.dataset.out = String(e.x > 0.45);
      if (text && now.gauge) text.textContent = now.f.dv(now.gauge.dv * e.given);
      s?.setEngine(e.x < 0.6 ? 0.8 : 0.5);
    } else if (e.type === "cut") {
      s?.setEngine(0);
      s?.cut();
      if (!e.error) s?.lock();
      buzz.current?.fire(e.error ? "fail" : "success");
      setGauge((g) => g && { ...g, error: e.error });
    } else if (e.type === "ignite") {
      setGauge((g) => g && { ...g, lit: true }); s?.ignite(Math.min(1, 0.4 + e.dv / 900)); buzz.current?.fire("place");
    }
    else if (e.type === "pass") { if (e.met) s?.pass(); else s?.miss(); }
    else if (e.type === "fly") setFly(e.hud);
    else if (e.type === "land") {
      setLand(e.hud);
      s?.setEngine(e.hud.throttle);
      const run = now.save.voyage;
      if (m?.voyage && run && !run.out && !e.hud.waiting && !e.hud.over) persist({ ...now.save, voyage: { ...run, out: true } });
    }
    else if (e.type === "near") { s?.near(); flash(now.c.contact); }
    else if (e.type === "touch") { s?.setEngine(0); if (e.ok) s?.contact(); else s?.crash(); buzz.current?.fire(e.ok ? "success" : "fail"); }
    else if (e.type === "time") setTime(e.t);
    else if (e.type === "focus") setFocus(e.id);
    else if (e.type === "lost") setError(true);
    else if (e.type === "flown" || e.type === "landed") {
      const free = e.type === "landed" && (engine.current?.isFree ?? false);
      const run = now.save.voyage;
      const tally = (q: OrbitSave) => recordBest(SLUG, totalStars(q) + (q.deep ?? 0) * 3, "score", q.deep ? `${q.deep}/${STAGES}` : `${Object.keys(q.stars).length}/${MISSIONS.length}`);
      if (m?.voyage) {
        if (run && run.stage === m.voyage.stage) {
          const next = e.score.done
            ? { ...now.save, voyage: won(run, m, e.score.stars.filter(Boolean).length), deep: Math.max(now.save.deep ?? 0, run.stage) }
            : { ...now.save, voyage: lost(run) };
          persist(next);
          if (e.score.done) tally(next);
        }
      } else if (m && !free && e.score.done) {
        const next = withResult(now.save, m.id, e.score.stars, e.type === "flown" ? e.result.dv : e.touch[0]);
        delete next.draft;
        persist(next);
        tally(next);
      }
      if (m && !free) {
        recordResult(SLUG, e.score.done ? "w" : "l");
        if (e.score.done) recordAchievementEvent(SLUG, "cleared");
      }
      if (e.score.done) { s?.clear(); buzz.current?.fire("win"); } else if (e.type === "flown") { s?.miss(); buzz.current?.fire("fail"); }
      setOutcome(e.type === "flown" ? { kind: "flight", score: e.score, plan: e.result, burns: now.burns, slip: e.slip, spoiled: e.planned && !e.score.done && !!e.slip } : { kind: "landing", score: e.score, touch: e.touch, fuel: e.fuel, spot: free ? spot.current : null });
      setGauge(null);
    }
  }, [flash, persist]);

  /** Names on the picture are moved by hand: they change every frame. */
  const onLabels = useCallback((list: Label[]) => {
    const box = tags.current;
    if (!box) return;
    const w = box.clientWidth;
    const h = box.clientHeight;
    const { c: t, mission: m } = live.current;
    // Names keep clear of the plate with the mission on it.
    const plate = head.current && { w: head.current.offsetLeft + head.current.offsetWidth, h: head.current.offsetTop + head.current.offsetHeight };
    const seen = new Set<string>();
    const moved: number[] = [];
    for (const l of list) {
      if (l.kind === "body" && l.r > h * 0.22) continue;
      seen.add(l.id);
      let el = box.querySelector<HTMLElement>(`[data-tag="${l.id}"]`);
      if (!el) {
        el = document.createElement("span");
        el.dataset.tag = l.id;
        el.dataset.kind = l.kind;
        el.className = "true-orbit-tag";
        el.append(document.createElement("i"), document.createElement("b"));
        box.append(el);
      }
      const goal = l.kind === "ghost" && m?.kind === "flight" ? m.goals[Number(l.id.slice(5))] : null;
      const text = l.kind === "body" ? t.bodies[l.id as BodyId]
        : goal && goal.kind === "flyby" ? fill(t.arrival, { body: t.bodies[goal.body] })
          : l.kind === "burn" ? fill(t.burn, { n: Number(l.id.slice(4)) + 1 }) : l.kind === "craft" ? t.craft : l.kind === "mate" ? t.mate : t.goal;
      const name = el.lastElementChild as HTMLElement;
      if (name.textContent !== text) name.textContent = text;
      const ring = el.firstElementChild as HTMLElement;
      const r = l.kind === "body" ? (l.r < 2 ? 2 : 0) : Math.max(l.kind === "ghost" ? 8 : 5, Math.min(l.r, h * 0.4));
      ring.style.width = ring.style.height = `${r * 2}px`;
      el.style.transform = `translate(${(l.x * w).toFixed(1)}px, ${(l.y * h).toFixed(1)}px)`;
      const drop = Math.max(l.kind === "body" ? l.r : r, 3) + 5;
      const hid = plate && l.x * w - 40 < plate.w && l.y * h + drop < plate.h + 4;
      // Two pushed out from under it side by side take a line each.
      const row = hid ? moved.filter((x) => Math.abs(x - l.x * w) < 90).length : 0;
      if (hid) moved.push(l.x * w);
      name.style.transform = `translate(-50%, ${hid ? plate.h + 4 + row * 18 - l.y * h : drop}px)`;
      el.hidden = false;
    }
    for (const el of box.children) if (!seen.has((el as HTMLElement).dataset.tag ?? "")) (el as HTMLElement).hidden = true;
  }, []);

  // The title is a picture until the core has loaded, once the page has settled. A button pressed before that waits for it.
  useEffect(() => {
    const quiet = readMutedPref(MUTE_KEY);
    setMuted(quiet);
    sfx.current = createOrbitSfx();
    sfx.current.setMuted(quiet);
    buzz.current = createHaptics({ enabled: readHapticsEnabled() });
    let kept = loadSave();
    if (kept.voyage?.out) {
      // The page was closed on the way.
      kept = { ...kept, voyage: lost(kept.voyage) };
      writeSave(kept);
      strayed.current = true;
    }
    setSave(kept);
    live.current.save = kept;
    let dead = false;
    let made: Promise<Engine | null> | null = null;
    const start = async (): Promise<Engine | null> => {
      try {
        const lib = (kit.current = await import("./true-orbit/engine"));
        if (dead || !canvas.current) return null;
        const e = await lib.Engine.create({
          canvas: canvas.current,
          reducedMotion: window.matchMedia?.("(prefers-reduced-motion: reduce)").matches === true,
          high: new URLSearchParams(window.location.search).get("quality") === "high",
          onEvent: (x) => { if (!dead) onEvent(x); },
          onLabels: (l) => { if (!dead) onLabels(l); },
        });
        if (dead) { e?.dispose(); return null; }
        if (!e) { setError(true); return null; }
        engine.current = e;
        const text = () => JSON.stringify({ view: live.current.view, mission: live.current.mission?.id, mode: e.mode, time: e.time, burns: live.current.burns, land: e.mode === "land" ? e.landHud() : undefined });
        Object.assign(window, { game: { engine: e, text }, render_game_to_text: text });
        setReady(true);
        return e;
      } catch (err) {
        console.error("true-orbit", err);
        if (!dead) setError(true);
        return null;
      }
    };
    boot.current = () => (made ??= start());
    setAwake(true);
    recordAchievementEvent(SLUG, "opened");
    const settle = () => { if (window.requestIdleCallback) window.requestIdleCallback(() => void boot.current(), { timeout: 1500 }); else window.setTimeout(() => void boot.current(), 200); };
    if (document.readyState === "complete") settle();
    else window.addEventListener("load", settle, { once: true });
    return () => {
      dead = true;
      window.removeEventListener("load", settle);
      window.clearTimeout(noteTimer.current);
      window.clearTimeout(draftTimer.current);
      engine.current?.dispose();
      engine.current = null;
      sfx.current?.close();
    };
  }, [onEvent, onLabels]);

  // Keep the subject in the part of the picture the controls leave free.
  useEffect(() => {
    const place = () => {
      const [e, s, p] = [engine.current, stage.current, panel.current];
      if (!e || !s) return;
      if (!p || outcome) return e.panel(0, view === "land" && !outcome ? 0.12 : 0);
      const [a, b] = [s.getBoundingClientRect(), p.getBoundingClientRect()];
      if (b.width < a.width * 0.6) e.panel(-b.width / a.width, 0);
      else e.panel(0, b.height / a.height - (head.current ? head.current.getBoundingClientRect().height / a.height : 0));
    };
    place();
    const o = new ResizeObserver(place);
    if (stage.current) o.observe(stage.current);
    if (panel.current) o.observe(panel.current);
    if (head.current) o.observe(head.current);
    return () => o.disconnect();
  }, [view, mission, isImmersive, ready, outcome, busy, spots]);

  // ---- Going places ----------------------------------------------------------------------------------------------

  const begin = useCallback(async (m: Mission, from?: { burns: Burn[]; helped: boolean }) => {
    sfx.current?.select();
    sfx.current?.setAmbience(true);
    setBusy(true);
    const e = engine.current ?? (await boot.current());
    if (!e) return setBusy(false);
    setOutcome(null);
    setNote(null);
    setNews(null);
    // Settled below, for a landing made up for the voyage.
    let flown = m;
    setMission(m);
    live.current.mission = m;
    setWhich(0);
    setLook("whole");
    setLand(null);
    setFly(null);
    setGauge(null);
    setPlan(null);
    try {
      flown = await e.mission(m, m.kind === "flight" ? from?.burns : undefined, from?.helped, m.voyage ? live.current.save.voyage?.perks : undefined);
    } catch (err) {
      console.error("true-orbit", err);
      setError(true);
      return;
    }
    if (paid.current !== flown) paid.current = null;
    setMission(flown);
    live.current.mission = flown;
    if (m.kind === "landing" && !m.voyage) persist({ ...live.current.save, draft: { mission: m.id, burns: [], helped: false } });
    setBusy(false);
    setView(m.kind === "flight" ? "plan" : "land");
    sfx.current?.beep();
    recordAchievementEvent(SLUG, "played");
    requestAnimationFrame(() => stage.current?.scrollIntoView({ block: "start" }));
  }, [persist]);

  /** Turning back once under way costs a craft of the voyage. Whether one was lost, and how many are left. */
  const away = useCallback(() => {
    const { mission: m, view: at, outcome: ended, save: kept } = live.current;
    const e = engine.current;
    if (!m?.voyage || !kept.voyage || !e || ended) return false;
    return at === "fly" || (at === "plan" && e.locked >= 0) || (at === "land" && !e.landHud().waiting && !e.landHud().over);
  }, []);
  const forfeit = useCallback((): number | null => {
    const kept = live.current.save;
    if (!away() || !kept.voyage) return null;
    const run = lost(kept.voyage);
    persist({ ...kept, voyage: run });
    return run.craft;
  }, [away, persist]);

  const leave = useCallback((to: "title" | "map" | "deck") => {
    sfx.current?.select();
    sfx.current?.setEngine(0);
    if (to === "title") sfx.current?.setAmbience(false);
    const { mission: m, view: from, outcome: ended, burns: kept } = live.current;
    const cost = forfeit();
    // The plan waits as it was left; the timer that saves it may not have fired yet.
    if (m?.kind === "flight" && !m.voyage && (engine.current?.locked ?? -1) < 0 && !ended && (from === "plan" || from === "fly")) persist({ ...live.current.save, draft: { mission: m.id, burns: kept, helped: engine.current?.wasHelped ?? false } });
    setAsking(null);
    setOutcome(null);
    setMission(null);
    live.current.mission = null;
    setNote(null);
    setGauge(null);
    setView(to);
    engine.current?.title();
    if (cost !== null) flash(live.current.v.left, 5000);
  }, [flash, forfeit, persist]);

  /** Between two stages. A run is begun here if there is none. */
  const sail = useCallback((run?: Run) => {
    const kept = live.current.save;
    if (run || !kept.voyage) persist({ ...kept, voyage: run ?? newRun(Math.floor(Math.random() * 2 ** 32)) });
    leave("deck");
    if (strayed.current) flash(live.current.v.left, 6000);
    strayed.current = false;
    requestAnimationFrame(() => stage.current?.scrollIntoView({ block: "start" }));
  }, [flash, leave, persist]);
  const restart = useCallback(() => {
    const run = live.current.save.voyage;
    if (run) sail(again(run, Math.floor(Math.random() * 2 ** 32)));
  }, [sail]);

  // The missions on offer, made while the deck is looked at.
  const run = save.voyage;
  const wanted = view === "deck" && run && !run.camp && run.craft > 0 && run.stage <= STAGES ? `${run.seed}/${run.stage}/${run.roll}` : "";
  useEffect(() => {
    setCards(null);
    if (!wanted) return;
    let stale = false;
    void (async () => {
      try {
        const [e, now] = [await boot.current(), live.current.save.voyage];
        if (stale || !e || !now) return;
        const list = await kit.current!.draw(now);
        if (!stale) setCards(list);
      } catch (err) {
        console.error("true-orbit", err);
        if (!stale) setError(true);
      }
    })();
    return () => { stale = true; };
  }, [wanted]);

  /** Spends a help on a voyage mission, once. False when there is none. */
  const spend = useCallback((): boolean => {
    const { mission: m, save: kept } = live.current;
    if (!m?.voyage || !kept.voyage || paid.current === m) return true;
    if (!kept.voyage.helps || m.voyage.twists.includes("alone")) return false;
    paid.current = m;
    persist({ ...kept, voyage: { ...kept.voyage, helps: kept.voyage.helps - 1 } });
    return true;
  }, [persist]);

  const anew = useCallback(() => {
    const m = live.current.mission;
    if (!m) return;
    const craft = forfeit();
    if (craft === 0) return leave("deck");
    void begin(m).then(() => { if (craft !== null) flash(fill(live.current.v.lostOne, { n: craft }), 4000); });
  }, [begin, flash, forfeit, leave]);

  /** Turning back that costs a craft is asked about first, and all stands still meanwhile. */
  const ask = useCallback((what: "leave" | "anew") => {
    if (away()) {
      engine.current?.pause(true);
      sfx.current?.setEngine(0);
      setAsking(what);
    } else if (what === "anew") anew();
    else leave(live.current.mission?.voyage ? "deck" : "map");
  }, [anew, away, leave]);
  const stay = useCallback(() => { setAsking(null); engine.current?.pause(false); }, []);

  const roam = useCallback(async () => {
    sfx.current?.select();
    sfx.current?.setAmbience(true);
    setBusy(true);
    const e = engine.current ?? (await boot.current());
    setBusy(false);
    if (!e) return;
    setOutcome(null);
    setMission(null);
    live.current.mission = null;
    setSpots(false);
    setRate(1);
    setView("explore");
    e.explore("earth");
    requestAnimationFrame(() => stage.current?.scrollIntoView({ block: "start" }));
    recordAchievementEvent(SLUG, "played");
  }, []);

  const drop = useCallback(async (i: number) => {
    spot.current = i;
    setBusy(true);
    setSpots(false);
    setLand(null);
    setOutcome(null);
    sfx.current?.select();
    try {
      await engine.current?.landAt(i);
      setView("land");
    } catch {
      setError(true);
    }
    setBusy(false);
  }, []);

  const change = useCallback((i: number, k: number, v: number) => {
    const m = live.current.mission;
    if (m?.kind !== "flight") return;
    const next = live.current.burns.map((b) => [...b] as Burn);
    const d = m.burns[i];
    const [lo, hi] = k === 0 ? d.t : k === 1 ? d.fwd : (k === 2 ? d.up : d.out) ?? [0, 0];
    let at = Math.min(hi, Math.max(lo, v));
    // Burns stay in order.
    const e = engine.current;
    if (e && i <= e.locked) return;
    if (k === 0 && e && e.locked >= 0) at = Math.max(at, e.time - startTime(m) + 60);
    if (k === 0 && i > 0) at = Math.max(at, next[i - 1][0] + 60);
    if (k === 0 && i + 1 < next.length) at = Math.min(at, next[i + 1][0] - 60);
    if (next[i][k] === at) return;
    next[i][k] = at;
    live.current.burns = next;
    setBurns(next);
    engine.current?.setBurns(next);
    sfx.current?.tick();
  }, []);

  /** From here on there is no turning back for free, not even by closing the page. */
  const depart = useCallback(() => {
    const { mission: m, save: kept } = live.current;
    if (m?.voyage && kept.voyage && !kept.voyage.out) persist({ ...kept, voyage: { ...kept.voyage, out: true } });
  }, [persist]);

  /** `sure`: the player has been told that this plan misses, and wants to fly it all the same. */
  const go = useCallback((sure = false) => {
    if (view !== "plan") return;
    const { mission: m } = live.current;
    if (!sure && m?.voyage && !engine.current?.sound) return setAsking("go");
    setAsking(null);
    sfx.current?.beep();
    setView("fly");
    setNote(null);
    depart();
    engine.current?.fly();
  }, [depart, view]);

  /** The plan was right and only the cut was off: straight back into the air. */
  const refly = useCallback(async (m: Mission, from: { burns: Burn[]; helped: boolean }) => {
    await begin(m, from);
    if (live.current.mission !== m || engine.current?.mode !== "plan") return;
    setView("fly");
    depart();
    engine.current.fly();
    // The way to the burn has been seen.
    engine.current.skip();
  }, [begin, depart]);

  const toggleMute = useCallback(() => {
    setMuted((was) => {
      writeMutedPref(MUTE_KEY, !was);
      sfx.current?.setMuted(!was);
      return !was;
    });
  }, []);

  const share = useCallback(() => {
    const name = mission ? `${mission.voyage ? `${fill(v.stage, { n: mission.voyage.stage })} · ` : ""}${nameOf(c, v, mission)}` : outcome?.kind === "landing" && outcome.spot !== null ? c.spots[kit.current!.SPOTS[outcome.spot].patch] : "";
    if (!outcome || !name) return;
    const detail = outcome.kind === "flight" ? f.dv(outcome.plan.dv) : `${c.touchdown} ${f.dv(outcome.touch[0])}`;
    const stars = outcome.score.stars.map((s) => (s ? "★" : "☆")).join("");
    const text = `${fill(c.shareText, { name, stars, detail })}\n${window.location.origin}${window.location.pathname}`;
    const scene = engine.current?.picture();
    if (!scene) return void shareText(text);
    void shareCard(drawCard(scene, { title: c.title, name, stars: outcome.score.stars, detail, site: window.location.host }), text).then((ok) => {
      if (!ok) return shareText(text);
      setSent(true);
      window.setTimeout(() => setSent(false), 2000);
    });
  }, [c, f, mission, outcome, shareText, v]);

  /** All thirty done: the world last flown past, with the stars won along the way. */
  const shareRun = useCallback(() => {
    const kept = live.current.save.voyage;
    if (!kept) return;
    const detail = fill(v.stars, { n: `${starsIn(kept)}/${STAGES * 3}` });
    const text = `${c.title} · ${v.all} ${detail}\n${window.location.origin}${window.location.pathname}`;
    const scene = engine.current?.picture();
    if (!scene) return void shareText(text);
    void shareCard(drawCard(scene, { title: c.title, name: v.all, stars: [], detail, site: window.location.host }), text).then((ok) => {
      if (!ok) return shareText(text);
      setSent(true);
      window.setTimeout(() => setSent(false), 2000);
    });
  }, [c, shareText, v]);

  // Arrows lean the lander, W and S set the descent; Space flies the plan or skips ahead.
  useEffect(() => {
    if (view !== "land" && view !== "plan" && view !== "fly") return;
    const held = new Set<string>();
    const steer = () => {
      const x = Number(held.has("arrowright") || held.has("d")) - Number(held.has("arrowleft") || held.has("a"));
      const y = Number(held.has("arrowup")) - Number(held.has("arrowdown"));
      engine.current?.steer(x * 0.6, y * 0.6);
    };
    const takeOver = () => { if (engine.current?.landHud().auto) engine.current.autopilot(false); };
    const down = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const at = e.target as HTMLElement | null;
      const k = e.key.toLowerCase();
      if (k === "escape") { if (live.current.asking) stay(); else ask("leave"); return; }
      if (live.current.asking) return;
      if (at && /^(INPUT|BUTTON|SELECT|TEXTAREA)$/.test(at.tagName) && !(view === "land" && at.tagName === "BUTTON" && k !== " " && k !== "enter")) return;
      if (view === "land") {
        if (["arrowup", "arrowdown", "arrowleft", "arrowright", "a", "d"].includes(k)) { takeOver(); held.add(k); steer(); }
        else if (k === "w" || k === "s") {
          takeOver();
          const v = engine.current?.landHud().wanted ?? 0;
          engine.current?.sinkAt(k === "w" ? Math.max(0, v * 0.9 - 0.1) : v * 1.1 + 0.1);
        } else if (k === " " || k === "enter") engine.current?.begin();
        else return;
      } else if (k === " " || k === "enter") { if (view === "plan") go(); else if (live.current.gauge && live.current.gauge.error === null) engine.current?.cut(); else engine.current?.skip(); }
      else return;
      e.preventDefault();
    };
    const up = (e: KeyboardEvent) => { if (held.delete(e.key.toLowerCase())) steer(); };
    // A key let go in another window never reports back.
    const drop = () => { if (held.size) { held.clear(); steer(); } };
    window.addEventListener("keydown", down);
    window.addEventListener("keyup", up);
    window.addEventListener("blur", drop);
    return () => { window.removeEventListener("keydown", down); window.removeEventListener("keyup", up); window.removeEventListener("blur", drop); };
  }, [ask, go, stay, view]);

  // ---- Pieces ----------------------------------------------------------------------------------------------------

  const tiltName = v.tilt;
  const goalLines = (m: FlightMission, r: PlanResult) => m.goals.map((g, i) => {
    const v = r.goals[i];
    if (g.kind === "orbit") return { met: v.met, name: `${c.low} · ${c.high}`, now: `${f.km(Math.max(0, v.a))} · ${Number.isFinite(v.b) ? f.km(v.b) : c.away}`, want: `${f.range(g.pe)} · ${f.range(g.ap)}` };
    if (g.kind === "flyby") return { met: v.met, name: fill(c.closest, { body: c.bodies[g.body] }), now: v.a < 0 ? f.km(0) : f.km(v.a), want: g.height[0] ? f.range(g.height) : `< ${f.km(g.height[1])}` };
    if (g.kind === "tilt") return { met: v.met, name: tiltName, now: f.deg(v.a), want: `${f.deg(g.inc[0])}–${f.deg(g.inc[1])}` };
    return { met: v.met, name: c.gap, now: f.km(v.a), want: `< ${f.km(g.within)}` };
  });
  /** Down in one piece, but not where it had to be. */
  const offPad = (m: Mission | null, o: Outcome) =>
    o.kind === "landing" && m?.kind === "landing" && !!m.faults?.pad && o.touch[4] > m.ring && o.touch[0] <= 3 && o.touch[1] <= 1.5 && o.touch[2] <= 12 && o.touch[3] <= 13;
  const failure = (m: Mission, o: Outcome): string => {
    if (o.kind === "landing") {
      const [down, across, lean, slope, miss] = o.touch;
      if (offPad(m, o)) return fill(v.outside, { d: f.m(miss), r: f.m((m as LandingMission).ring) });
      if (down > 3 && o.fuel <= 0.001) return fill(c.failFuel, { v: f.num(down) });
      if (down > 3) return fill(c.failSink, { v: f.num(down) });
      if (across > 1.5) return fill(c.failSide, { v: f.num(across) });
      if (lean > 12) return fill(c.failLean, { v: f.num(lean) });
      return fill(c.failSlope, { v: f.num(slope) });
    }
    const r = o.plan;
    if (m.kind !== "flight") return "";
    if (o.spoiled && o.slip) return fill(o.slip.dv > 0 ? c.ranLong : c.ranShort, { n: o.slip.burn + 1, v: f.dv(Math.abs(o.slip.dv)) });
    const i = r.goals.findIndex((g) => !g.met);
    const g = m.goals[i];
    if (r.hit >= 0) return fill(c.hit, { body: c.bodies[BODY_IDS[r.hit]] });
    if (!g) return r.dry ? fill(v.dry, { v: f.dv(r.dv - (m.tank ?? 0)) }) : "";
    if (g.kind === "tilt") return fill(v.tiltMiss, { a: f.deg(r.goals[i].a), g: `${f.deg(g.inc[0])}–${f.deg(g.inc[1])}` });
    if (g.kind === "flyby") return fill(c.missFar, { body: c.bodies[g.body], d: f.km(Math.max(0, r.goals[i].a)), g: f.range(g.height) });
    if (g.kind === "meet") return fill(c.missMeet, { d: f.km(r.goals[i].a), g: f.km(g.within) });
    return fill(c.missOrbit, { lo: f.km(r.goals[i].a), hi: Number.isFinite(r.goals[i].b) ? f.km(r.goals[i].b) : c.away, g: fill(c.orbitGoal, { lo: f.range(g.pe), hi: f.range(g.ap) }) });
  };

  const dial = (m: FlightMission, i: number, k: 0 | 1 | 2 | 3, name: string) => {
    const d = m.burns[i];
    const r = k === 0 ? d.t : k === 1 ? d.fwd : k === 2 ? d.up : d.out;
    const b = burns[i];
    if (!r || !b) return null;
    const step = stepOf(d, k);
    const made = i <= (engine.current?.locked ?? -1);
    const shown = k === 0 ? f.span(b[0]) : f.dv(b[k], true);
    return (
      <div key={k} className="flex items-center gap-1.5">
        <button type="button" className={icon} disabled={made} aria-label={`${name} ${c.less}`} {...repeat((n) => change(i, k, live.current.burns[i][k] - step * n))}><Minus className="size-4" aria-hidden="true" /></button>
        <label className="min-w-0 flex-1">
          <span className="flex items-baseline justify-between gap-2 text-xs font-semibold text-orbit-dim">
            <span>{name}</span><span className="text-sm font-bold tabular-nums text-orbit-ink">{shown}</span>
          </span>
          <input type="range" className="true-orbit-range" disabled={made} min={r[0]} max={r[1]} step={step} value={b[k]} aria-valuetext={shown} onChange={(e) => change(i, k, Number(e.target.value))} />
        </label>
        <button type="button" className={icon} disabled={made} aria-label={`${name} ${c.more}`} {...repeat((n) => change(i, k, live.current.burns[i][k] + step * n))}><Plus className="size-4" aria-hidden="true" /></button>
      </div>
    );
  };

  const flight = mission?.kind === "flight" ? mission : null;
  const lander = mission?.kind === "landing" ? mission : null;
  const index = mission ? MISSIONS.findIndex((m) => m.id === mission.id) : -1;
  const after = index >= 0 ? MISSIONS[index + 1] : undefined;
  const draft = save.draft ? missionById(save.draft.mission) : undefined;
  const good = !!plan?.met;
  const words = asking === "go" ? { says: v.askGo, yes: v.goAnyway, no: v.fix } : asking === "anew" ? { says: v.askAnew, yes: v.anew, no: v.stay } : { says: v.ask, yes: v.quit, no: v.stay };
  const trip = mission?.voyage;
  const quiet = !!trip?.twists.includes("alone");
  /** Whether a help can still be asked for. */
  const aid = !trip || (!quiet && (paid.current === mission || !!run?.helps));
  const dry = !!plan?.dry && plan.goals.every((g) => g.met);
  const untouched = burns.every((b) => !b[1] && !b[2] && !b[3]);
  const shotText = !fly ? "" : fly.shot === "search" ? v.seeking : fly.shot === "burn" ? c.igniting : fly.shot === "meet" ? c.meeting : fly.shot === "pass" ? fill(c.passing, { body: c.bodies[fly.around] }) : c.coasting;
  const stars = totalStars(save);

  return (
    <div ref={containerRef} data-game={SLUG} data-juice="off" className={isImmersive ? "arcade-shell fixed inset-0 z-50 flex h-dvh w-screen flex-col overscroll-none bg-orbit-void" : "mx-auto flex w-full max-w-6xl flex-col gap-2"}>
      <div ref={stage} data-view={outcome ? "result" : view} className={`true-orbit-stage relative w-full touch-none select-none overflow-hidden bg-orbit-void text-orbit-ink ${isImmersive ? "true-orbit-full" : "rounded-xl border border-orbit-line"}`}>
        {!shown && (view === "title" || view === "map" || view === "deck") ? (
          <picture>
            <source media="(max-width: 639px)" srcSet="/games/true-orbit/title-tall.webp" />
            <img src="/games/true-orbit/title.webp" alt="" fetchPriority="high" className="absolute inset-0 size-full object-cover" />
          </picture>
        ) : null}
        <canvas ref={canvas} className={`absolute inset-0 size-full touch-none transition-opacity duration-700 ${shown || (view !== "title" && view !== "map" && view !== "deck") ? "" : "opacity-0"}`} role="img" aria-label={c.help} />
        <div ref={tags} className={`pointer-events-none absolute inset-0 overflow-hidden ${view === "title" || view === "map" || view === "deck" || outcome || busy ? "invisible" : ""}`} aria-hidden="true" />

        {/* Top bar */}
        <div className={`pointer-events-none absolute inset-x-0 top-0 z-10 flex items-start gap-2 p-2 sm:p-3 ${view === "plan" || view === "explore" ? "true-orbit-beside" : ""}`}>
          {view !== "title" ? (
            <button type="button" className={icon} aria-label={c.back} onClick={() => (view === "map" || view === "deck" || view === "explore" ? leave("title") : mission ? ask("leave") : roam())}><ChevronLeft className="size-5" aria-hidden="true" /></button>
          ) : null}
          <div className="min-w-0 max-w-md flex-1">
            {mission && !outcome && (view === "plan" || view === "fly") ? (
              <div ref={head} className={`w-fit max-w-full px-3 py-1.5 ${plate}`}>
                <p className="flex flex-wrap items-baseline gap-x-2 text-sm font-black"><span>{nameOf(c, v, mission)}</span><span className="text-xs font-semibold text-orbit-dim">{view === "fly" && fly ? f.stamp(fly.t) : trip ? fill(v.stage, { n: trip.stage }) : f.day(mission.date)}</span></p>
                {view === "plan" ? news ? <p className="text-xs font-bold leading-snug text-orbit-amber sm:text-sm" role="status">{news}</p> : <p className={`text-xs font-medium leading-snug text-orbit-dim sm:block sm:text-sm ${untouched ? "" : "hidden"}`}>{briefOf(c, v, mission)}</p> : <p className="text-xs font-bold text-orbit-amber" role="status">{gauge && !gauge.lit ? c.ready : shotText}</p>}
              </div>
            ) : null}
          </div>
          <div className="ml-auto flex shrink-0 gap-1.5">
            {mission && !outcome && (view === "land" || (view === "plan" && !untouched)) ? <button type="button" className={icon} aria-label={c.retry} onClick={() => ask("anew")}><RotateCcw className="size-5" aria-hidden="true" /></button> : null}
            <button type="button" className={icon} aria-pressed={muted} aria-label={muted ? c.unmute : c.mute} onClick={toggleMute}>{muted ? <VolumeX className="size-5" aria-hidden="true" /> : <Volume2 className="size-5" aria-hidden="true" />}</button>
            <button type="button" className={icon} aria-label={isImmersive ? c.exitFull : c.full} onClick={togglePortal}>{isImmersive ? <Minimize2 className="size-5" aria-hidden="true" /> : <Maximize2 className="size-5" aria-hidden="true" />}</button>
          </div>
        </div>

        {error ? (
          <div className="absolute inset-0 z-20 flex flex-col items-center justify-center gap-4 bg-orbit-void p-6 text-center">
            <p className="text-base font-semibold">{c.error}</p>
            <button type="button" className={main} onClick={() => window.location.reload()}>{c.reload}</button>
          </div>
        ) : null}
        {busy ? <p className="absolute inset-0 z-10 flex items-center justify-center bg-orbit-void/70 text-sm font-bold" role="status">{c.loading}</p> : null}

        {/* Title */}
        {view === "title" && !error ? (
          <div className="true-orbit-title pointer-events-none absolute inset-0 flex flex-col justify-end gap-3 bg-linear-to-t from-orbit-void/90 via-orbit-void/20 to-transparent p-4 sm:justify-center sm:bg-linear-to-r sm:from-orbit-void/80 sm:p-10">
            <p role="heading" aria-level={2} className="font-sans text-5xl font-black tracking-tight sm:text-7xl">{c.title}</p>
            <p className="max-w-sm text-base font-medium sm:text-lg">{c.tagline}</p>
            <div className="pointer-events-auto flex w-full max-w-sm flex-col gap-2">
              <button type="button" className={main} disabled={!awake || busy} onClick={() => { sfx.current?.setAmbience(true); sail(); }}><Rocket className="size-5" aria-hidden="true" /><span>{run && (run.stage > 1 || run.craft < 3) && run.stage <= STAGES ? fill(v.resume, { n: run.stage }) : v.start}</span></button>
              {draft ? <button type="button" className={side} disabled={!awake || busy} onClick={() => void begin(draft, save.draft)}><span>{c.resume} · {c.mission[draft.id].name}</span></button> : null}
              <div className="grid grid-cols-2 gap-2">
                <button type="button" className={side} disabled={!awake || busy} onClick={() => { sfx.current?.select(); setView("map"); requestAnimationFrame(() => stage.current?.scrollIntoView({ block: "start" })); }}><Star className="size-4" aria-hidden="true" /><span>{c.missions}</span></button>
                <button type="button" className={side} disabled={!awake || busy} onClick={() => void roam()}><Globe2 className="size-4" aria-hidden="true" /><span>{c.explore}</span></button>
              </div>
            </div>
            <p className="min-h-5 max-w-sm text-sm font-semibold text-orbit-dim" role="status">{save.deep ? fill(v.best, { n: save.deep }) : v.lead}</p>
          </div>
        ) : null}

        {/* Missions */}
        {view === "map" ? (
          <div className="absolute inset-0 flex flex-col gap-3 overflow-y-auto overscroll-contain bg-orbit-void/75 p-3 pt-16 touch-pan-y sm:p-6 sm:pt-16">
            <p className="mx-auto w-full max-w-3xl text-sm font-semibold text-orbit-dim">{fill(c.ofStars, { n: stars, m: MISSIONS.length * 3 })}</p>
            {CHAPTERS.map((k) => (
              <section key={k} className="mx-auto w-full max-w-3xl">
                <h3 className="text-lg font-black">{c.chapters[k]}</h3>
                <p className="mb-2 text-sm font-medium text-orbit-dim">{c.notes[k]}</p>
                <ol className="flex flex-col">
                  {MISSIONS.map((m, i) => m.chapter !== k ? null : (
                    <li key={m.id} className="border-t border-orbit-line last:border-b">
                      <button type="button" onClick={() => void begin(m, save.draft?.mission === m.id && m.kind === "flight" ? save.draft : undefined)} className="flex min-h-14 w-full items-center gap-3 px-1 py-2 text-left transition-colors hover:bg-orbit-panel/80 active:bg-orbit-panel">
                        <span className="w-6 text-right text-sm font-bold tabular-nums text-orbit-dim">{i + 1}</span>
                        <span className="min-w-0 flex-1">
                          <span className="block text-base font-black leading-tight">{c.mission[m.id].name}</span>
                          <span className="block text-xs font-medium text-orbit-dim">{f.day(m.date)}</span>
                        </span>
                        <span className="flex text-orbit-gold" role="img" aria-label={`${starsOf(save, m.id).filter(Boolean).length}/3`}>{starsOf(save, m.id).map((on, n) => <Star key={n} className={`size-4 ${on ? "fill-current" : "opacity-35"}`} aria-hidden="true" />)}</span>
                      </button>
                    </li>
                  ))}
                </ol>
              </section>
            ))}
          </div>
        ) : null}

        {/* Between two stages */}
        {view === "deck" && run ? (
          <Deck run={run} cards={cards} note={note} c={c} v={v} f={f} onPick={(m) => void begin(m)}
            onRedraw={() => { sfx.current?.select(); persist({ ...save, voyage: redrawn(run) }); }}
            onFit={(p) => { sfx.current?.lock(); buzz.current?.fire("success"); persist({ ...save, voyage: fitted(run, p) }); }}
            onShare={shareRun} shared={copied || sent} onAgain={restart} onFresh={() => sail(newRun(Math.floor(Math.random() * 2 ** 32)))} />
        ) : null}

        {/* Planning */}
        {view === "plan" && flight && !busy ? (
          <div ref={panel} className="true-orbit-side absolute inset-x-0 bottom-0 flex max-h-2/3 flex-col gap-2 border-t border-orbit-line bg-orbit-panel/92 p-2.5 sm:bottom-auto sm:left-auto sm:right-3 sm:top-1/2 sm:max-h-full sm:w-80 sm:-translate-y-1/2 sm:rounded-xl sm:border sm:p-3">
            <div className="flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto overscroll-contain touch-pan-y">
            <div className="true-orbit-looks flex shrink-0 gap-1.5 overflow-x-auto" role="group" aria-label={c.help}>
              {(["whole", ...flight.goals.flatMap((g, i) => (g.kind === "flyby" ? [i] : [])), "craft"] as const).map((w) => (
                <button key={w} type="button" aria-pressed={look === w} className={tab(look === w)} onClick={() => { sfx.current?.select(); setLook(w); engine.current?.look(w); }}>
                  {w === "whole" ? c.whole : w === "craft" ? c.craft : fill(c.near, { body: c.bodies[(flight.goals[w] as { body: BodyId }).body] })}
                </button>
              ))}
            </div>
            {flight.burns.length > 1 ? (
              <div className="flex gap-1.5">{flight.burns.map((_, i) => <button key={i} type="button" aria-pressed={which === i} className={`flex-1 ${tab(which === i)}`} onClick={() => { sfx.current?.select(); setWhich(i); }}>{fill(c.burn, { n: i + 1 })}</button>)}</div>
            ) : null}
            <div className="flex flex-col gap-1.5">
              {dial(flight, which, 0, c.when)}{dial(flight, which, 1, c.fwd)}{dial(flight, which, 2, c.up)}{dial(flight, which, 3, c.out)}
            </div>
            </div>
            {plan ? (
              <div className="true-orbit-verdict shrink-0 text-xs font-semibold" role="status">
                {goalLines(flight, plan).map((g) => (
                  <p key={g.name} className="leading-snug">
                    <span className="flex items-baseline gap-1.5">
                    {g.met ? <Check className="size-3.5 shrink-0 self-center text-orbit-teal" aria-hidden="true" /> : <X className="size-3.5 shrink-0 self-center text-orbit-rose" aria-hidden="true" />}
                    <span className="text-orbit-dim">{g.name}</span><span className="ml-auto text-right text-sm font-bold tabular-nums">{g.now}</span>
                    </span>
                    <span className="flex justify-between gap-2 text-orbit-gold"><span>{c.goal}</span><span className="text-right tabular-nums">{g.want}</span></span>
                  </p>
                ))}
                {flight.goals.map((g, i) => g.kind === "flyby" && flight.goals.some((o) => o.kind === "orbit" && o.body === g.body) ? <p key={i} className="flex justify-between gap-2 text-orbit-dim"><span>{fill(v.nearest, { body: c.bodies[g.body] })}</span><span className="text-right tabular-nums">{f.span((plan.near ?? plan.goals[i].t) - startTime(flight))}</span></p> : null)}
                {flight.tank !== undefined ? <p className={`flex justify-between gap-2 ${plan.dry ? "text-orbit-rose" : "text-orbit-dim"}`}><span>{v.tank}</span><span className="text-right tabular-nums">{f.dv(totalDv(burns))} / {f.dv(flight.tank)}</span></p> : null}
                <p className={`mt-0.5 text-sm font-bold ${good ? "text-orbit-teal" : plan.hit >= 0 && !untouched ? "text-orbit-rose" : "text-orbit-dim"}`}>
                  {tuning ? c.tuning : note ?? (dry ? fill(v.dry, { v: f.dv(plan.dv - (flight.tank ?? 0)) }) : good ? c.good : untouched && (trip?.stage ?? 1) < 3 ? c.tip : plan.hit >= 0 ? fill(c.hit, { body: c.bodies[BODY_IDS[plan.hit]] }) : `${c.total} ${f.dv(totalDv(burns))} · ${c.par} ${f.dv(flight.par)}`)}
                </p>
              </div>
            ) : null}
            <div className="flex shrink-0 gap-2">
              <button type="button" className={side} disabled={tuning || good || !aid} onClick={() => { if (!spend()) return; sfx.current?.select(); setTuning(true); engine.current?.help(); }}><LifeBuoy className="size-4" aria-hidden="true" /><span>{quiet ? v.noHelp : c.tune}</span>{trip && !quiet ? <span className="tabular-nums text-orbit-dim">{run?.helps}</span> : null}</button>
              <button type="button" className={`flex-1 ${main}`} disabled={tuning} onClick={() => go()}><Rocket className="size-5" aria-hidden="true" /><span>{c.go}</span></button>
            </div>
          </div>
        ) : null}

        {/* Flying */}
        {view === "fly" && !outcome && fly ? (
          <div className="absolute inset-x-0 bottom-0 flex flex-col gap-3 p-3">
          {gauge ? (
            <div className={`true-orbit-burn mx-auto flex w-full max-w-md flex-col gap-2 p-3 ${plate}`}>
              <div ref={bar} className="flex flex-col gap-1.5" style={{ "--from": (1 - gauge.zone) / GAUGE_END, "--to": (1 + gauge.zone) / GAUGE_END } as CSSProperties}>
                <p className="flex items-baseline justify-between gap-3 text-sm font-bold">
                  <span className={gauge.error === null ? "" : gauge.error ? "text-orbit-rose" : "text-orbit-teal"} role="status">
                    {gauge.error === null ? (gauge.dark ? v.dark : c.cutTip) : !gauge.error ? c.cutGood : fill(gauge.error > 0 ? c.cutLong : c.cutShort, { v: f.dv(Math.abs(gauge.error) * gauge.dv) })}
                  </span>
                  <span className="shrink-0 tabular-nums"><output className="inline-block min-w-24 text-right text-lg font-black">{gauge.lit ? null : f.dv(0)}</output> <span className="text-xs text-orbit-gold">/ {f.dv(gauge.dv)}</span></span>
                </p>
                <div className="true-orbit-gauge" data-back={gauge.back} aria-hidden="true"><i /><b /></div>
              </div>
              {gauge.error === null ? <button type="button" className={`min-h-14 w-full ${main}`} disabled={!gauge.lit} onPointerDown={() => engine.current?.cut()} onClick={(e) => { if (e.detail === 0) engine.current?.cut(); }}>{c.cut}</button> : null}
            </div>
          ) : null}
          <div className="flex items-end justify-between gap-2">
            <dl className={`flex gap-5 px-3 py-1.5 tabular-nums ${plate}`}>
              <div><dt className="text-xs font-semibold text-orbit-dim">{c.speed}</dt><dd className="whitespace-nowrap text-lg font-black sm:text-xl">{f.kms(fly.speed)}</dd></div>
              <div><dt className="text-xs font-semibold text-orbit-dim">{c.bodies[fly.around]} · {c.height}</dt><dd className="whitespace-nowrap text-lg font-black sm:text-xl">{f.km(fly.height)}</dd></div>
            </dl>
            {(gauge && gauge.error === null) || fly.shot === "search" ? null : <button type="button" className={side} onClick={() => engine.current?.skip()}><FastForward className="size-4" aria-hidden="true" /><span>{c.skip}</span></button>}
          </div>
          </div>
        ) : null}

        {/* Landing */}
        {view === "land" && land && !outcome && !busy ? <Landing hud={land} c={c} f={f} engine={engine} v={v} note={note} mission={lander} teach={trip ? trip.stage < 4 : !save.stars[lander?.id ?? "eagle"]} aid={aid} helps={trip ? run?.helps : undefined} onAuto={(on) => { if (!on || spend()) engine.current?.autopilot(on); }} /> : null}

        {asking ? (
          <div className="absolute inset-0 z-20 flex items-center justify-center bg-orbit-void/70 p-4" role="alertdialog" aria-label={words.says}>
            <div className="flex w-full max-w-sm flex-col gap-3 rounded-xl border border-orbit-amber bg-orbit-panel p-4">
              <p className="text-base font-bold leading-snug">{words.says}</p>
              <div className="flex gap-2">
                <button type="button" className={side} onClick={() => { if (asking === "go") go(true); else if (asking === "anew") { setAsking(null); anew(); } else leave("deck"); }}>{words.yes}</button>
                <button type="button" autoFocus className={`flex-1 ${main}`} onClick={stay}>{words.no}</button>
              </div>
            </div>
          </div>
        ) : null}

        {/* Results */}
        {outcome ? (
          <div className="absolute inset-0 z-10 flex justify-center overflow-y-auto p-3 touch-pan-y sm:justify-end sm:p-8" role="dialog" data-orbit-result aria-label={outcome.score.done ? c.cleared : c.missed}>
            <div className={`true-orbit-result mt-auto flex h-fit w-full max-w-sm flex-col gap-3 rounded-xl border bg-orbit-panel/95 p-4 sm:my-auto ${outcome.score.done ? "border-orbit-gold" : "border-orbit-rose"}`}>
              <div>
                <p className="text-xs font-semibold text-orbit-dim">{mission ? `${trip ? `${fill(v.stage, { n: trip.stage })} · ` : ""}${nameOf(c, v, mission)}` : outcome.kind === "landing" && outcome.spot !== null ? `${c.freeDone} · ${c.spots[kit.current!.SPOTS[outcome.spot].patch]}` : c.freeDone}</p>
                <p className={`text-3xl font-black ${outcome.score.done ? "text-orbit-gold" : "text-orbit-rose"}`}>{outcome.kind === "landing" ? (outcome.score.done ? (outcome.spot !== null ? c.landed : c.cleared) : offPad(mission, outcome) ? c.missed : c.crashed) : outcome.score.done ? c.cleared : c.missed}</p>
              </div>
              {!outcome.score.done ? <p className="text-sm font-medium leading-relaxed">{mission || outcome.kind === "landing" ? failure(mission ?? MISSIONS[8], outcome) : ""}{trip && run ? <b className="mt-1 block text-orbit-rose">{run.craft ? fill(v.lostOne, { n: run.craft }) : v.over}</b> : null}</p> : (
                <ul className="flex flex-col gap-1.5 text-sm font-bold">
                  {(outcome.kind === "flight"
                    ? [[c.starDone, ""], [c.starFuel, outcome.slip ? fill(outcome.slip.dv > 0 ? c.cutLong : c.cutShort, { v: f.dv(Math.abs(outcome.slip.dv)) }) : `${f.dv(outcome.plan.dv)} / ${flight ? f.dv(flight.par) : ""}`], [c.starAlone, ""]]
                    : [[c.starDone, f.dv(outcome.touch[0])], [c.starAim, f.m(outcome.touch[4])], [c.starSoft, `${c.fuelLeft} ${f.pct(outcome.fuel)}`]]
                  ).map(([name, value], i) => (
                    <li key={name} className={`flex items-center gap-2 ${outcome.score.stars[i] ? "" : "text-orbit-dim"}`}>
                      <Star className={`size-5 ${outcome.score.stars[i] ? "fill-current text-orbit-gold" : "opacity-50"}`} aria-hidden="true" /><span>{name}</span><span className="ml-auto text-xs tabular-nums">{value}</span>
                    </li>
                  ))}
                </ul>
              )}
              {outcome.score.done && mission ? <p className="border-l-2 border-orbit-amber pl-3 text-sm font-medium leading-relaxed text-orbit-ink"><b className="text-orbit-amber">{trip ? v.real : c.real}</b> {truthOf(c, v, f, mission, trip ? engine.current?.facts(worldOf(mission)) : undefined)}</p> : null}
              {trip && mission && run ? (
                <div className="grid grid-cols-2 gap-2">
                  {outcome.score.done ? (
                    <>
                      <button type="button" className={`col-span-2 ${main}`} onClick={() => leave("deck")}><Rocket className="size-5" aria-hidden="true" /><span>{run.stage > STAGES ? v.all : fill(v.next, { n: run.stage })}</span></button>
                      <button type="button" className={`col-span-2 ${side}`} onClick={share}><Share2 className="size-4" aria-hidden="true" /><span>{copied || sent ? c.shared : c.share}</span></button>
                    </>
                  ) : run.craft ? (
                    <>
                      <button type="button" className={`col-span-2 ${main}`} onClick={() => void (outcome.kind === "flight" ? (outcome.spoiled ? refly : begin)(mission, { burns: outcome.burns, helped: engine.current?.wasHelped ?? false }) : begin(mission))}><RotateCcw className="size-5" aria-hidden="true" /><span>{outcome.kind === "landing" ? v.relanding : outcome.spoiled ? c.refly : c.adjust}</span></button>
                      {outcome.kind === "flight" && outcome.spoiled ? <button type="button" className={side} onClick={() => void begin(mission, { burns: outcome.burns, helped: engine.current?.wasHelped ?? false })}>{c.adjust}</button> : null}
                      <button type="button" className={`${outcome.kind === "flight" && outcome.spoiled ? "" : "col-span-2"} ${side}`} onClick={() => leave("deck")}>{v.other}</button>
                    </>
                  ) : <button type="button" className={`col-span-2 ${main}`} onClick={restart}><Rocket className="size-5" aria-hidden="true" /><span>{fill(v.again, { n: lastCamp(run.stage) })}</span></button>}
                </div>
              ) : (
              <div className="grid grid-cols-2 gap-2">
                {outcome.score.done && after ? <button type="button" className={`col-span-2 ${main}`} onClick={() => void begin(after)}><Rocket className="size-5" aria-hidden="true" /><span>{c.next}: {c.mission[after.id].name}</span></button> : null}
                {outcome.kind === "flight" && (outcome.spoiled || (outcome.score.done && outcome.slip)) && mission ? <button type="button" className={`col-span-2 ${outcome.score.done ? side : main}`} onClick={() => void refly(mission, { burns: outcome.burns, helped: engine.current?.wasHelped ?? false })}><RotateCcw className="size-5" aria-hidden="true" /><span>{c.refly}</span></button> : null}
                {outcome.kind === "flight" && outcome.spoiled && mission ? <button type="button" className={side} onClick={() => void begin(mission, { burns: outcome.burns, helped: engine.current?.wasHelped ?? false })}>{c.adjust}</button> : null}
                {outcome.kind === "landing" && outcome.spot !== null ? <button type="button" className={outcome.score.done ? side : `col-span-2 ${main}`} onClick={() => void drop(outcome.spot!)}><RotateCcw className="size-4" aria-hidden="true" /><span>{c.retry}</span></button> : null}
                {!outcome.score.done && mission && !(outcome.kind === "flight" && outcome.spoiled) ? <button type="button" className={`col-span-2 ${main}`} onClick={() => void begin(mission, outcome.kind === "flight" ? { burns: outcome.burns, helped: engine.current?.wasHelped ?? false } : undefined)}><RotateCcw className="size-5" aria-hidden="true" /><span>{outcome.kind === "flight" ? c.adjust : c.retry}</span></button> : null}
                {outcome.score.done ? <button type="button" className={side} onClick={share}><Share2 className="size-4" aria-hidden="true" /><span>{copied || sent ? c.shared : c.share}</span></button> : null}
                {outcome.score.done && mission ? <button type="button" className={side} onClick={() => void begin(mission, outcome.kind === "flight" ? { burns: outcome.burns, helped: engine.current?.wasHelped ?? false } : undefined)}><RotateCcw className="size-4" aria-hidden="true" /><span>{outcome.kind === "flight" ? c.adjust : c.retry}</span></button> : null}
                <button type="button" className={`${outcome.kind === "flight" && outcome.spoiled ? "" : "col-span-2"} ${side}`} onClick={() => (mission ? leave("map") : void roam())}>{mission ? c.toMap : c.explore}</button>
              </div>
              )}
            </div>
          </div>
        ) : null}

        {/* Free roaming */}
        {view === "explore" && !busy ? (
          <Roam c={c} f={f} engine={engine} focus={focus} time={time} rate={rate} spots={spots} spotList={kit.current?.SPOTS ?? []} panelRef={panel}
            onRate={(i) => { sfx.current?.select(); setRate(RATES[i]); engine.current?.setRate(RATES[i]); }} onSpots={() => setSpots((s) => !s)} onDrop={(i) => void drop(i)}
            onVisit={(b) => { sfx.current?.select(); setSpots(false); engine.current?.visit(b); }} />
        ) : null}
      </div>
      {isImmersive ? null : (
        <div className="px-1 text-xs leading-relaxed text-muted-foreground">
          <p>{c.credit}</p>
          <details>
            <summary className="flex min-h-11 w-fit cursor-pointer items-center font-semibold underline underline-offset-4">{c.sources}</summary>
            <ul className="grid gap-x-6 sm:grid-cols-2">
              {MISSIONS.map((m) => STORY_SOURCES[m.id] ? <li key={m.id}>{c.mission[m.id].name}: {STORY_SOURCES[m.id].map((u) => <a key={u} href={u} target="_blank" rel="noopener" className="mr-2 inline-block py-1 underline">{new URL(u).hostname}</a>)}</li> : null)}
              <li>{v.data}: {DATA_SOURCES.map((u) => <a key={u} href={u} target="_blank" rel="noopener" className="mr-2 inline-block py-1 underline">{new URL(u).hostname}</a>)}</li>
              {Object.entries(PLACE_SOURCES).map(([k, u]) => <li key={k}>{v.sites}: {locale === "ko" ? v.place[k].replace(/[이가]$/, "") : v.place[k]} <a href={u} target="_blank" rel="noopener" className="inline-block py-1 underline">{new URL(u).hostname}</a></li>)}
              {BODY_IDS.map((b) => <li key={b}>{c.bodies[b]}: <a href={FACT_SOURCES[b]} target="_blank" rel="noopener" className="inline-block py-1 underline">{new URL(FACT_SOURCES[b]).hostname}</a></li>)}
            </ul>
          </details>
        </div>
      )}
    </div>
  );
}

type Shared = { c: typeof COPY.en; f: ReturnType<typeof formats>; engine: { current: Engine | null } };

/** The lander's instruments: a stick for the lean, a lever for the rate of descent, and a plan view of the target. */
function Landing({ hud, c, v, f, engine, note, mission, teach, aid, helps, onAuto }: Shared & {
  hud: LandHud; v: (typeof VOYAGE)["en"]; note: string | null; mission: LandingMission | null; teach: boolean;
  /** Whether the autopilot can be had, and how many helps are left on a voyage. */
  aid: boolean; helps?: number; onAuto(on: boolean): void;
}) {
  const [knob, setKnob] = useState({ x: 0, y: 0 });
  const top = useRef(Math.max(12, hud.wanted * 1.35));
  const pad = useRef(0);
  const lever = (e: ReactPointerEvent<HTMLDivElement>) => {
    const b = e.currentTarget.getBoundingClientRect();
    const p = Math.min(1, Math.max(0, (e.clientY - b.top - 14) / (b.height - 28)));
    engine.current?.sinkAt(top.current * p * p);
  };
  const stick = (e: ReactPointerEvent<HTMLDivElement>) => {
    const b = e.currentTarget.getBoundingClientRect();
    let x = ((e.clientX - b.left) / b.width) * 2 - 1;
    let y = 1 - ((e.clientY - b.top) / b.height) * 2;
    const l = Math.max(1, Math.hypot(x, y));
    x /= l;
    y /= l;
    setKnob({ x, y });
    engine.current?.steer(x, y);
  };
  const loose = () => { pad.current = 0; setKnob({ x: 0, y: 0 }); engine.current?.steer(0, 0); };
  const far = (v: [number, number], full: number): [number, number] => {
    const d = Math.hypot(...v) || 1;
    const r = 42 * Math.min(1, Math.sqrt(d / full));
    return [50 + (v[0] / d) * r, 50 - (v[1] / d) * r];
  };
  const [sx, sy] = far(hud.site, 1500);
  const [dx, dy] = far(hud.drift, 40);
  const fast = hud.alt < 60 && hud.sink > 3;
  const slide = hud.alt < 60 && hud.side > 1.5;
  const low = hud.fuel < 0.15;
  const at = Math.sqrt(Math.min(1, hud.wanted / top.current));
  // What to do now, until this place has been landed on once. Room to stop: speed squared over twice a full lean's pull.
  const stop = (hud.side * hud.side) / 1.9 + 25;
  const step = hud.alt < 30 && hud.sink > 3 ? c.slow : hud.room < 45 && hud.side < 1.5 ? c.lower : hud.side > 3 ? (hud.room > stop ? c.coast : c.brake) : hud.room > 45 ? c.creep : c.brake;
  const tip = hud.over ? null : hud.waiting || hud.auto || !teach ? note : step;
  return (
    <div className="true-orbit-cockpit pointer-events-none absolute inset-0 flex flex-col justify-between p-2 pt-16 sm:p-3 sm:pt-16">
      <div className="true-orbit-gauges flex items-start justify-between gap-2">
        <dl className={`true-orbit-dial grid items-baseline gap-x-3 px-3 py-2 tabular-nums ${plate}`}>
          <dt className="text-xs font-semibold text-orbit-dim">{c.alt}</dt><dd className="text-right text-xl font-black">{f.m(Math.max(0, hud.alt))}{hud.stale !== null ? <span className="block text-xs text-orbit-rose">{fill(v.blind, { n: Math.floor(hud.stale) })}</span> : null}</dd>
          <dt className="text-xs font-semibold text-orbit-dim">{c.sink}</dt><dd className={`text-right text-sm font-bold ${fast ? "text-orbit-rose" : ""}`}>{f.dv(hud.sink)}</dd>
          <dt className="text-xs font-semibold text-orbit-dim">{c.side}</dt><dd className={`text-right text-sm font-bold ${slide ? "text-orbit-rose" : ""}`}>{f.dv(hud.side)}</dd>
          <dt className="text-xs font-semibold text-orbit-dim">{c.fuel}</dt><dd className={`text-right text-sm font-bold ${low ? "text-orbit-rose" : ""}`}>{f.pct(hud.fuel)}</dd>
        </dl>
        <div className={`flex w-28 flex-col items-center p-1.5 ${plate}`}>
          <svg viewBox="0 0 100 100" className="size-24" aria-hidden="true">
            <circle cx="50" cy="50" r="46" fill="none" className="stroke-orbit-line" strokeWidth="1.5" />
            <path d="M50 4V96M4 50H96" className="stroke-orbit-line" strokeWidth="0.8" />
            <line x1="50" y1="50" x2={dx} y2={dy} className="stroke-orbit-amber" strokeWidth="3.5" strokeLinecap="round" />
            <circle cx={sx} cy={sy} r="7" fill="none" className="stroke-orbit-gold" strokeWidth="2.5" /><circle cx={sx} cy={sy} r="2" className="fill-orbit-gold" />
            <path d="M50 44L55 56L50 53L45 56Z" className="fill-orbit-ink" />
          </svg>
          <p className="text-center text-xs font-bold leading-tight"><span className="text-orbit-dim">{c.site}</span> <span className="whitespace-nowrap tabular-nums">{f.m(hud.room)}</span></p>
        </div>
      </div>
      {hud.waiting ? (
        <div className={`true-orbit-start pointer-events-auto mx-auto flex max-w-sm flex-col gap-2 p-3 text-center ${plate}`}>
          {mission ? <p className="text-sm font-bold leading-snug">{mission.voyage ? nameOf(c, v, mission) : briefOf(c, v, mission)}</p> : null}
          {mission?.voyage ? <p className="text-xs font-semibold text-orbit-dim">{nearOf(v, f, mission)}</p> : null}
          {mission?.voyage?.twists.length ? (
            <ul className="flex flex-col gap-0.5 text-left text-sm leading-snug">{mission.voyage.twists.map((t) => <li key={t}><b className="text-orbit-amber">{v.twist[t][0]}</b> <span className="text-orbit-dim">{v.twist[t][1]}</span></li>)}</ul>
          ) : null}
          {teach ? <p className="text-sm font-medium leading-snug text-orbit-dim">{c.landTip}</p> : null}
          <p className="true-orbit-keys text-xs font-semibold text-orbit-dim">{c.keys}</p>
          <button type="button" className={main} onClick={() => engine.current?.begin()}><Rocket className="size-5" aria-hidden="true" /><span>{c.begin}</span></button>
        </div>
      ) : null}
      <div className="flex flex-col gap-3">
      {tip ? <p className={`true-orbit-tip mx-auto max-w-sm sm:absolute sm:left-1/2 sm:top-16 sm:-translate-x-1/2 lg:top-3 px-3 py-1.5 text-center text-sm font-bold ${plate}`} role="status">{tip}</p> : null}
      <div className="flex items-end justify-between gap-3">
        <div className="pointer-events-auto flex flex-col items-center gap-1">
          <div role="application" aria-label={`${c.lean}. ${c.keys}`} className="true-orbit-stick relative size-32 touch-none rounded-full border-2 border-orbit-line bg-orbit-panel/60"
            onPointerDown={(e) => { pad.current = 1; e.currentTarget.setPointerCapture(e.pointerId); if (hud.auto) engine.current?.autopilot(false); stick(e); }} onPointerMove={(e) => { if (pad.current) stick(e); }} onPointerUp={loose} onPointerCancel={loose}>
            <span className="true-orbit-knob absolute size-14 rounded-full border border-orbit-ink/60 bg-orbit-ink/25" style={{ "--x": knob.x, "--y": -knob.y } as CSSProperties} />
          </div>
          <span className="true-orbit-word text-xs font-bold drop-shadow">{c.lean}</span>
        </div>
        {hud.alone ? null : <button type="button" aria-pressed={hud.auto} className={`pointer-events-auto mb-6 ${hud.waiting ? "invisible" : ""} ${hud.auto ? main : side}`} disabled={!aid} onClick={() => onAuto(!hud.auto)}><LifeBuoy className="size-4" aria-hidden="true" /><span>{hud.auto ? c.autoOn : c.auto}</span>{helps !== undefined && !hud.auto ? <span className="tabular-nums opacity-70">{helps}</span> : null}</button>}
        <div className="pointer-events-auto flex flex-col items-center gap-1">
          <span className="true-orbit-word text-xs font-bold drop-shadow">{c.slower}</span>
          <div role="slider" tabIndex={0} aria-label={c.rate} aria-orientation="vertical" aria-valuemin={0} aria-valuemax={Math.round(top.current)} aria-valuenow={Math.round(hud.wanted * 10) / 10} className="true-orbit-throttle relative h-40 w-16 touch-none rounded-xl border-2 border-orbit-line bg-orbit-panel/60"
            onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); if (hud.auto) engine.current?.autopilot(false); lever(e); }} onPointerMove={(e) => { if (e.buttons) lever(e); }}>
            <span className="true-orbit-lever absolute inset-x-1 flex h-7 items-center justify-center rounded-lg bg-orbit-ink text-sm font-black tabular-nums text-orbit-void" style={{ "--at": at } as CSSProperties}>{hud.auto ? "–" : f.num(hud.wanted)}</span>
          </div>
          <span className="true-orbit-word text-xs font-bold drop-shadow">{c.faster}</span>
        </div>
      </div>
      </div>
    </div>
  );
}

function Roam({ c, f, engine, focus, time, rate, spots, spotList, panelRef, onRate, onSpots, onDrop, onVisit }: Shared & {
  focus: BodyId; time: number; rate: number; spots: boolean; spotList: { patch: keyof typeof c.spots; body: "moon" | "mars" }[]; panelRef: { current: HTMLDivElement | null };
  onRate(i: number): void; onSpots(): void; onDrop(i: number): void; onVisit(b: BodyId): void;
}) {
  const v = engine.current?.facts(focus);
  const canLand = focus === "moon" || focus === "mars";
  return (
    <div ref={panelRef} className="true-orbit-side true-orbit-roam absolute inset-x-0 bottom-0 flex flex-col gap-2 overflow-y-auto border-t border-orbit-line bg-orbit-panel/92 p-2.5 sm:bottom-3 sm:left-auto sm:right-3 sm:w-80 sm:rounded-xl sm:border sm:p-3 lg:w-96">
      <div className="true-orbit-worlds flex shrink-0 gap-1.5 overflow-x-auto touch-pan-x" role="group" aria-label={c.explore}>
        {PLANETS.map((b) => <button key={b} type="button" aria-pressed={focus === b} className={tab(focus === b)} onClick={() => onVisit(b)}>{c.bodies[b]}</button>)}
      </div>
      <div className="hidden gap-1.5 sm:flex">
        <button type="button" className={`flex-1 ${side}`} onClick={() => engine.current?.overview(false)}>{c.inner}</button>
        <button type="button" className={`flex-1 ${side}`} onClick={() => engine.current?.overview(true)}>{c.all}</button>
      </div>
      <p className="text-sm font-semibold leading-snug"><b className="text-orbit-amber">{c.bodies[focus]}</b> {c.facts[focus]}</p>
      {v ? (
        <dl className="grid grid-cols-2 gap-x-4 gap-y-0.5 text-xs font-semibold">
          <div className="flex justify-between gap-2"><dt className="text-orbit-dim">{c.radius}</dt><dd className="tabular-nums">{f.km(v.radius)}</dd></div>
          <div className="flex justify-between gap-2"><dt className="text-orbit-dim">{c.gravity}</dt><dd className="tabular-nums">{f.g(v.gravity)}</dd></div>
          {focus !== "sun" ? <div className="flex justify-between gap-2"><dt className="text-orbit-dim">{c.fromSun}</dt><dd className="tabular-nums">{f.km(v.sun)}</dd></div> : null}
          {focus !== "earth" ? <div className="flex justify-between gap-2"><dt className="text-orbit-dim">{c.fromEarth}</dt><dd className="text-right tabular-nums">{f.km(v.earth)}</dd></div> : null}
          {focus !== "earth" ? <div className="col-span-2 text-right text-orbit-dim">{fill(c.light, { t: f.span(v.earth / 299792.458) })}</div> : null}
        </dl>
      ) : null}
      {canLand ? (
        spots ? (
          <div className="flex flex-wrap gap-1.5">{spotList.map((s, i) => s.body !== focus ? null : <button key={s.patch} type="button" className={side} onClick={() => onDrop(i)}>{c.spots[s.patch]}</button>)}</div>
        ) : <button type="button" className={main} onClick={onSpots}><Rocket className="size-5" aria-hidden="true" /><span>{c.landHere}</span></button>
      ) : null}
      <div className="flex items-center gap-1.5">
        <label className="min-w-0 flex-1"><span className="sr-only">{c.date}</span>
          <input type="date" min="1801-01-01" max="2049-12-31" value={f.isoDay(time)} onChange={(e) => { const t = Date.parse(`${e.target.value}T12:00:00Z`); if (Number.isFinite(t)) engine.current?.setTime((t - Date.UTC(2000, 0, 1, 12)) / 1000); }} className="h-11 w-full rounded-lg border border-orbit-line bg-orbit-void px-2 text-base text-orbit-ink scheme-dark" />
        </label>
        <button type="button" className={side} onClick={() => { engine.current?.setTime((Date.now() - Date.UTC(2000, 0, 1, 12)) / 1000); onRate(1); }}>{c.now}</button>
      </div>
      <div className="flex shrink-0 gap-1.5 overflow-x-auto touch-pan-x sm:flex-wrap" role="group" aria-label={c.when}>
        {RATES.map((r, i) => <button key={r} type="button" aria-pressed={rate === r} className={tab(rate === r)} onClick={() => onRate(i)}>{c.rates[i]}</button>)}
      </div>
    </div>
  );
}
