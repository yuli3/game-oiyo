import { useCallback, useEffect, useRef, useState } from "react";
import { CalendarDays, ChevronDown, Clapperboard, ImageDown, Link2, Play, RotateCcw, Soup, Volume2, VolumeX } from "lucide-react";
import StageBar from "./StageBar";
import type { Locale } from "../../lib/i18n";
import {
  CATCH_LIVES, CATCH_SPEED, CATCH_STAGE_COUNT, GREAT_SEC, advanceShift, applyHappening, catchRank, closeLid, finishStage,
  makeCatchRound, parseSavedRun, sRingAlpha, startRun, startShift, type CatchGrade, type CatchRound, type CatchRun, type Shift,
} from "../../lib/games/quake-catch";
import { CATCH_COPY } from "../../lib/games/quake-catch-copy";
import { createQuakeCatchSfx, type QuakeCatchSfx } from "../../lib/games/quake-wave-sim-sfx";
import { QuakeWaveWebGlRenderer, overlayInsets } from "../../lib/games/quake-wave-renderer";
import { OFFICIAL_LINKS, P_WAVE_SPEED_KM_S, S_WAVE_SPEED_KM_S, surfaceWaveRadiusKm } from "../../lib/games/quake-wave";
import { KOREA_BOUNDS, computeViewportTransform, geoToCanvas, type ViewportTransform } from "../../lib/games/korea-map-data";
import { createHaptics, readHapticsEnabled, type Haptics } from "../../lib/games/haptics";
import { buildChallengeUrl, parseChallengeUrl } from "../../lib/games/seed-challenge";
import { copyOrDownloadShareCard } from "../../lib/games/share-card";
import { drawNoodleCard } from "../../lib/games/quake-catch-card";
import { createBurstField, type BurstPreset } from "../../lib/games/juice";
import { useClipboardShare } from "../../lib/games/use-clipboard-share";
import { loadClearedStages, markStageCleared } from "../../lib/games/stage-progress";
import { getBest, recordAchievementEvent, recordBest } from "../../lib/games/records";
import { coachSeenKey } from "./FirstPlayCoach";
import { celebrate } from "../../lib/games/celebration";
import { dayIndex } from "../../lib/games/daily";

const SLUG = "quake-wave-sim";
const ART = ["open", "lid", "wobble", "spill"] as const;
type Art = (typeof ART)[number];
type Phase = "intro" | "ready" | "play" | "judged" | "end" | "replay";
/** 육지와 제주가 화면을 채우는 범위. 맨 위 컵과 글자가 잘리지 않게 북쪽을 넉넉히 둔다. */
const GAME_BOUNDS = { ...KOREA_BOUNDS, minLon: 125.7, maxLon: 130.1, minLat: 33.35, maxLat: 38.75 };
const CUP_PX = 88;
const READY_SEC = 0.7;
/** 고리가 보이는 방식이 바뀌는 단계는 안내를 읽을 틈을 더 준다. */
const READ_SEC = 2.4;
/** 단계가 끝나고 다음 단계가 저절로 이어지기까지. */
const AUTO_NEXT_SEC = 1.1;
const FLASH_SEC = 0.9;
const MUTE_KEY = "oiyo:quake-noodles:muted";
/** 오늘의 지진은 누구에게나 같은 판이다. */
const DAILY_BASE = 910_000;
const RUN_KEY = "oiyo:quake-noodles:run";
/** 명장면 영상은 가장 잘 막은 순간의 이만큼 앞에서 시작한다. */
const CLIP_LEAD_SEC = 2;
const STEAM: BurstPreset = { shapes: ["star"], count: 16, speed: [60, 170], gravity: -130, drag: 0.5, lifeMs: [500, 950], size: [7, 15], spin: 1, angle: -Math.PI / 2, spread: Math.PI * 1.1, rings: 0 };
const WISP: BurstPreset = { shapes: ["star"], count: 1, speed: [18, 40], gravity: -40, drag: 0.6, lifeMs: [700, 1300], size: [6, 12], spin: 1, angle: -Math.PI / 2, spread: 0.7, rings: 0 };
const SPARKLE: BurstPreset = { shapes: ["spark"], count: 34, speed: [180, 430], gravity: 160, drag: 0.4, lifeMs: [420, 850], size: [3, 7], spin: 3, angle: -Math.PI / 2, spread: Math.PI * 2, rings: 0 };
const BROTH: BurstPreset = { shapes: ["coin"], count: 40, speed: [170, 480], gravity: 950, drag: 0.4, lifeMs: [600, 1100], size: [4, 11], spin: 2, angle: -Math.PI / 2, spread: Math.PI * 1.1, rings: 0 };
const VIDEO_TYPES = ["video/mp4;codecs=avc1", "video/webm;codecs=vp9", "video/webm;codecs=vp8", "video/webm"];

interface CupLook { shutAt: number; popAt: number; hitAt: number; grade: CatchGrade | null; line: string }
interface Tap { cup: number; at: number }
interface Clip { round: CatchRound; taps: Tap[]; from: number; to: number; points: number }
/** 어떤 판을 시작할지. 「다시 하기」가 같은 종류의 판을 되풀이하게 남겨 둔다. */
interface StartHow { seed?: number; run?: CatchRun; practice?: number }
interface Live {
  how: StartHow;
  phase: Phase; round: CatchRound; shift: Shift; run: CatchRun; cups: CupLook[]; t: number; hold: number; shake: number;
  points: number; auto: number; rattleAt: number; rattleCup: number; taps: Tap[]; hits: { at: number; points: number }[];
  fx: { i: number; kind: "lid" | "perfect" | "spill" }[]; best: Clip | null; seed: number; practice: boolean; keep: boolean; won: boolean; recorder: MediaRecorder | null;
}

const freshSeed = () => (crypto.getRandomValues(new Uint32Array(1))[0] % 0x7fffffff) + 1;
const freshCups = (round: CatchRound): CupLook[] => round.cups.map(() => ({ shutAt: -9, popAt: -9, hitAt: -9, grade: null, line: "" }));
const pick = <T,>(xs: readonly T[]): T => xs[Math.floor(Math.random() * xs.length)];
const store = {
  get: (k: string) => { try { return window.localStorage.getItem(k); } catch { return null; } },
  set: (k: string, v: string | null) => { try { if (v === null) window.localStorage.removeItem(k); else window.localStorage.setItem(k, v); } catch { /* 저장이 막힌 창 */ } },
};
/** 이 컵에 P파는 닿았고 S파는 아직인 지진이 있는지. */
const rattling = (shift: Shift, cup: number, t: number) => shift.round.events.some((e) => e.cup === cup && t >= e.pSec && t < e.sSec);
const artFor = (l: Pick<Live, "shift" | "cups" | "t">, i: number): Art => {
  if (l.shift.lids[i] !== null) return "lid";
  const look = l.cups[i];
  if (l.t - look.hitAt < FLASH_SEC && look.grade) return look.grade === "spill" ? "spill" : "lid";
  return rattling(l.shift, i, l.t) ? "wobble" : "open";
};

export default function QuakeNoodleGame({ locale }: { locale: Locale }) {
  const c = CATCH_COPY[locale] ?? CATCH_COPY.en;
  const num = useCallback((n: number) => Math.round(n).toLocaleString(locale), [locale]);

  const sectionRef = useRef<HTMLElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const glRef = useRef<HTMLCanvasElement>(null);
  const viewRef = useRef<HTMLCanvasElement>(null);
  const live = useRef<Live | null>(null);
  const sfx = useRef<QuakeCatchSfx | null>(null);
  const haptics = useRef<Haptics | null>(null);
  const [, redraw] = useState(0);
  const refresh = useCallback(() => redraw((n) => n + 1), []);
  const [muted, setMuted] = useState(false);
  const [cleared, setCleared] = useState<number[]>([]);
  const [best, setBest] = useState(0);
  const [newBest, setNewBest] = useState(false);
  const [rival, setRival] = useState<number | null>(null);
  const [saved, setSaved] = useState<{ seed: number; run: CatchRun } | null>(null);
  const [cardDone, setCardDone] = useState("");
  const [picking, setPicking] = useState(false);
  const [recording, setRecording] = useState(false);
  const [artOk, setArtOk] = useState(true);
  const { copied, shareText } = useClipboardShare();
  const shared = useRef<number | null>(null);

  if (!live.current) {
    const round = makeCatchRound(7, 0);
    live.current = { how: {}, phase: "intro", round, shift: startShift(round), run: startRun(), cups: freshCups(round), t: 0, hold: 0, shake: 0, points: 0, auto: 0, rattleAt: -9, rattleCup: 0, taps: [], hits: [], fx: [], best: null, seed: 7, practice: false, keep: false, won: false, recorder: null };
  }

  useEffect(() => {
    sfx.current = createQuakeCatchSfx();
    // 시작 화면이 방법을 알려 준다. 첫 안내 카드는 뚜껑 단추를 가리므로 띄우지 않는다.
    store.set(coachSeenKey(SLUG), "1");
    if (store.get(MUTE_KEY) === "1") { setMuted(true); sfx.current.setMuted(true); }
    setSaved(parseSavedRun(store.get(RUN_KEY)));
    haptics.current = createHaptics({ enabled: readHapticsEnabled() });
    setCleared(loadClearedStages(SLUG, CATCH_STAGE_COUNT));
    setBest(getBest(SLUG)?.value ?? 0);
    const link = parseChallengeUrl(window.location.search);
    if (link.isChallenge) {
      shared.current = link.seed;
      setRival(link.challengerScore ?? null);
    }
    const onHide = () => {
      sfx.current?.setPaused(document.hidden);
      // 돌아오면 숨 돌릴 틈을 준다.
      if (!document.hidden) (live.current as Live).hold = 1;
    };
    document.addEventListener("visibilitychange", onHide);
    return () => {
      document.removeEventListener("visibilitychange", onHide);
      const rec = (live.current as Live).recorder;
      if (rec) { rec.onstop = null; rec.stop(); rec.stream.getTracks().forEach((t) => t.stop()); }
      sfx.current?.close();
    };
  }, []);

  const beginStage = useCallback((run: CatchRun) => {
    const l = live.current as Live;
    l.run = run;
    const lastView = l.phase === "judged" ? l.round.view : null;
    l.round = makeCatchRound(l.seed, run.stage);
    l.shift = startShift(l.round);
    l.cups = freshCups(l.round);
    Object.assign(l, { t: lastView === l.round.view ? -READY_SEC : -READ_SEC, hold: 0, points: 0, rattleAt: -9, taps: [], hits: [], phase: "ready" });
    if (l.keep && run.stage > 0) store.set(RUN_KEY, JSON.stringify({ seed: l.seed, run }));
    sfx.current?.setAmbience(true, run.stage / (CATCH_STAGE_COUNT - 1));
    refresh();
  }, [refresh]);

  const start = useCallback((how: StartHow = {}) => {
    const l = live.current as Live;
    l.how = how;
    l.seed = how.seed ?? shared.current ?? freshSeed();
    l.practice = how.practice !== undefined;
    // 오늘의 지진과 도전 판은 하던 판을 덮어쓰지 않는다.
    l.keep = !!how.run || (!l.practice && how.seed === undefined && shared.current === null);
    l.won = false;
    l.best = null;
    setNewBest(false);
    setCardDone("");
    sfx.current?.pick();
    recordAchievementEvent(SLUG, "played");
    beginStage(how.run ?? startRun(how.practice ?? 0));
    // 단추까지 한 화면에 들어오게 맞춘다.
    sectionRef.current?.scrollIntoView({ block: "start" });
  }, [beginStage]);

  const tapCup = useCallback((i: number) => {
    const l = live.current as Live;
    if (l.phase !== "play" || !l.cups[i] || !closeLid(l.shift, i, l.t)) return;
    l.taps.push({ cup: i, at: l.t });
    l.cups[i].shutAt = l.t;
    l.fx.push({ i, kind: "lid" });
    sfx.current?.lid(0.2, 0);
    haptics.current?.fire("success");
    refresh();
  }, [refresh]);

  const endStage = useCallback(() => {
    const l = live.current as Live;
    const clean = l.run.clean, livesBefore = l.run.lives;
    // 가장 점수가 높은 연속 세 번을 명장면으로 남긴다.
    l.hits.forEach((h, k) => {
      const points = l.hits.slice(Math.max(0, k - 2), k + 1).reduce((a, x) => a + x.points, 0);
      if (points > (l.best?.points ?? 0)) l.best = { round: l.round, taps: l.taps, from: l.hits[Math.max(0, k - 2)].at - CLIP_LEAD_SEC, to: h.at + 1, points };
    });
    if (l.run.outcome === "playing") setCleared(markStageCleared(SLUG, l.run.stage, CATCH_STAGE_COUNT));
    const next = finishStage(l.run);
    if (next.outcome === "playing" && !l.practice) {
      l.run = next;
      l.phase = "judged";
      l.auto = AUTO_NEXT_SEC + (clean && next.lives > livesBefore ? 0.6 : 0);
      l.won = next.lives > livesBefore;
      sfx.current?.clear();
    } else {
      l.won = next.outcome !== "lost";
      l.run = { ...next, stage: l.run.stage };
      l.phase = "end";
      sfx.current?.setAmbience(false);
      sfx.current?.finish(l.won);
      if (!l.practice) {
        if (l.keep) { store.set(RUN_KEY, null); setSaved(null); }
        if (l.won) {
          recordAchievementEvent(SLUG, "cleared");
          celebrate(stageRef.current, { preset: "sparks" });
        }
        if (next.score > 0) {
          setNewBest(next.score > (getBest(SLUG)?.value ?? 0));
          setBest(recordBest(SLUG, next.score, "score").value);
        }
      }
    }
    refresh();
  }, [refresh]);

  // 그리기와 시간
  useEffect(() => {
    const gl = glRef.current;
    const view = viewRef.current;
    const box = stageRef.current;
    if (!gl || !view || !box) return;
    const renderer = QuakeWaveWebGlRenderer.create(gl);
    renderer?.setBounds(GAME_BOUNDS);
    const ctx = view.getContext("2d");
    const imgs = Object.fromEntries(ART.map((a) => { const im = new Image(); im.src = `/games/quake-catch/${a}.webp`; return [a, im]; })) as Record<Art, HTMLImageElement>;
    const burst = createBurstField(220);
    const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const resize = () => {
      renderer?.resize();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      view.width = Math.max(2, Math.round(view.clientWidth * dpr));
      view.height = Math.max(2, Math.round(view.clientHeight * dpr));
    };
    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(view);

    const step = (dt: number) => {
      const l = live.current as Live;
      l.shake = Math.max(0, l.shake - dt * 1.9);
      if (l.phase === "intro" || l.phase === "end") return;
      if (l.hold > 0) { l.hold -= dt; return; }
      const before = l.t;
      l.t += dt;
      if (l.phase === "judged") {
        l.auto -= dt;
        if (l.auto <= 0) beginStage(l.run);
        return;
      }
      if (l.phase === "ready" && l.t >= 0) { l.phase = "play"; refresh(); }
      if (l.phase === "ready") return;
      const replay = l.phase === "replay";
      if (!replay && l.run.outcome === "lost") {
        // 마지막 라면이 쏟아지는 장면을 보여 주고 끝낸다.
        if (l.t > Math.max(...l.cups.map((x) => x.hitAt)) + FLASH_SEC) endStage();
        return;
      }
      if (l.round.quakes.some((q) => q.startSec >= before && q.startSec < l.t)) { sfx.current?.rupture(); l.shake = Math.max(l.shake, 0.3); }
      const seen = (list: ReturnType<typeof advanceShift>) => list.forEach((h) => {
        const look = l.cups[h.cup];
        if (h.kind === "p") {
          l.rattleAt = h.at;
          l.rattleCup = h.cup;
          l.shake = Math.max(l.shake, 0.22);
          sfx.current?.pArrive();
          return;
        }
        const res = applyHappening(l.run, h);
        if (!replay) { l.run = res.run; l.points += res.points; }
        if (h.kind === "soggy") {
          look.popAt = h.at;
          look.line = pick(c.soggy);
          sfx.current?.soggy();
          haptics.current?.fire("fail");
          return;
        }
        look.hitAt = h.at;
        look.grade = h.grade;
        look.line = pick(c.grades[h.grade]);
        const safe = h.grade !== "spill";
        l.fx.push({ i: h.cup, kind: !safe ? "spill" : h.grade === "perfect" ? "perfect" : "lid" });
        if (safe) {
          sfx.current?.sSafe(Math.min(1, (h.event.mmi - 2) / 5));
          sfx.current?.lid(h.grade === "perfect" ? 1 : h.grade === "great" ? 0.6 : 0.2, res.run.combo - 1);
          if (!replay) l.hits.push({ at: h.at, points: res.points });
        } else {
          sfx.current?.spill();
          // 쏟은 장면은 명장면에서 밀려나게 한다.
          if (!replay) l.hits.push({ at: h.at, points: -100 });
        }
        haptics.current?.fire(h.grade === "perfect" ? "combo" : safe ? "success" : "fail");
        // S파가 닿는 순간 잠깐 멈췄다가 흔든다.
        l.hold = calm ? 0 : safe ? 0.06 : 0.12;
        l.shake = Math.min(1, (safe ? 0.35 : 0.7) + (h.event.mmi - 3) * 0.1);
      });
      if (replay && l.best) {
        for (const tap of l.best.taps) {
          if (tap.at <= before || tap.at > l.t) continue;
          seen(advanceShift(l.shift, tap.at));
          if (closeLid(l.shift, tap.cup, tap.at)) { l.cups[tap.cup].shutAt = tap.at; l.fx.push({ i: tap.cup, kind: "lid" }); sfx.current?.lid(0.2, 0); }
        }
      }
      if (l.shift.ventUntil.some((v) => v >= before && v < l.t)) refresh();
      const news = advanceShift(l.shift, l.t);
      seen(news);
      if (news.length) refresh();
      if (replay ? l.t >= (l.best?.to ?? 0) : l.t >= l.round.endSec) {
        if (!replay) endStage();
        else { l.phase = "end"; l.recorder?.stop(); refresh(); }
      }
    };

    const draw = (clock: number, dt: number) => {
      if (!ctx) return;
      const l = live.current as Live;
      const { shift } = l;
      // 영상은 보는 사람이 알아보게 고리를 모두 보여 준다.
      const round: CatchRound = l.phase === "replay" ? { ...l.round, view: "rings" } : l.round;
      const w = view.width, h = view.height;
      const s = Math.max(1, Math.min(w / 420, h / 430));
      const live_ = l.phase === "play" || l.phase === "replay";
      const since = (q: number) => l.t - round.quakes[q].startSec;
      const lastS = round.quakes.map((_, q) => Math.max(...round.events.filter((e) => e.quake === q).map((e) => e.sSec)));
      // 나고 있거나 막 지나간 지진만 그린다. 가장 새 지진은 빛나는 고리로, 나머지는 선으로.
      const active = live_ ? round.quakes.map((_, q) => q).filter((q) => since(q) >= 0 && l.t < lastS[q] + 0.6) : [];
      const main = active[active.length - 1];
      let vp: ViewportTransform;
      ctx.fillStyle = "#07101f";
      ctx.fillRect(0, 0, w, h);
      if (renderer) {
        // S파 고리와 진도 색은 답을 알려 주므로 보여도 되는 판에서만 켠다.
        const q = round.quakes[main ?? 0];
        const s1 = main !== undefined && sRingAlpha(round, main, since(main)) > 0.5;
        vp = renderer.render({
          epicenter: main !== undefined ? q.epicenter : { lat: 20, lon: 110 },
          magnitude: q.magnitude, depthKm: q.depthKm,
          elapsedSec: main !== undefined ? since(main) * CATCH_SPEED : 0, clockSec: clock,
          showHeatmap: s1, showP: round.view !== "listen", showS: s1,
        });
        ctx.drawImage(gl, 0, 0, w, h);
      } else {
        vp = computeViewportTransform(w, h, GAME_BOUNDS, { top: 8 * s, bottom: 96 * s });
      }
      const ring = (x: number, y: number, km: number, color: string, width: number) => {
        if (km <= 0.5) return;
        ctx.beginPath();
        ctx.arc(x, y, km / vp.kmPerPx, 0, Math.PI * 2);
        ctx.strokeStyle = color;
        ctx.lineWidth = width * s;
        ctx.stroke();
      };
      const text = (str: string, x: number, y: number, px: number, color: string, weight = 700) => {
        ctx.font = `${weight} ${Math.round(px * s)}px Pretendard, Inter, system-ui, sans-serif`;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.lineWidth = 4 * s;
        ctx.lineJoin = "round";
        ctx.strokeStyle = "rgba(7,16,31,0.9)";
        ctx.strokeText(str, x, y);
        ctx.fillStyle = color;
        ctx.fillText(str, x, y);
      };
      // 글자는 컵과 김을 다 그린 뒤에 얹는다.
      const over: (() => void)[] = [];
      const said: { x: number; y: number; half: number }[] = [];
      active.forEach((qi) => {
        const q = round.quakes[qi];
        const e = geoToCanvas(q.epicenter, vp);
        const quakeSec = since(qi) * CATCH_SPEED;
        if (qi !== main || !renderer) {
          if (round.view !== "listen") ring(e.x, e.y, surfaceWaveRadiusKm(quakeSec, q.depthKm, P_WAVE_SPEED_KM_S), "#38d9f5", 3);
          ctx.globalAlpha = sRingAlpha(round, qi, since(qi));
          if (ctx.globalAlpha > 0.01) ring(e.x, e.y, surfaceWaveRadiusKm(quakeSec, q.depthKm, S_WAVE_SPEED_KM_S), "#f26430", 6);
          ctx.globalAlpha = 1;
        }
        else if (sRingAlpha(round, qi, since(qi)) > 0.5) ring(e.x, e.y, surfaceWaveRadiusKm(quakeSec, q.depthKm, S_WAVE_SPEED_KM_S), "#ff5a1f", 6);
        const grow = calm ? 1 : 1 + Math.max(0, 0.5 - since(qi)) * 3;
        const r = 9 * s * grow;
        ctx.save();
        ctx.translate(e.x, e.y);
        ctx.rotate(Math.PI / 4);
        ctx.fillStyle = "#ff3b30";
        ctx.fillRect(-r / 1.4, -r / 1.4, r * 1.4, r * 1.4);
        ctx.strokeStyle = "#fff";
        ctx.lineWidth = 1.6 * s;
        ctx.strokeRect(-r / 1.4, -r / 1.4, r * 1.4, r * 1.4);
        ctx.restore();
      });
      if (l.phase !== "intro" && l.phase !== "end") {
        const cupSize = Math.min((CUP_PX - (round.cups.length - 1) * 8) * s, h * 0.24);
        round.cups.forEach((city, i) => {
          const look = l.cups[i];
          const at = geoToCanvas(city, vp);
          const p = { x: Math.max(cupSize * 0.55, Math.min(w - cupSize * 0.55, at.x)), y: Math.max(cupSize * 0.95, at.y) };
          const art = artFor(l, i);
          const lid = shift.lids[i];
          const sinceHit = l.t - look.hitAt, sinceShut = l.t - look.shutAt, sincePop = l.t - look.popAt;
          const next = round.events.find((e) => e.cup === i && e.sSec > l.t);
          // 버티는 동안 점점 심하게 떨린다.
          const held = lid === null ? 0 : (l.t - lid) / round.holdSec;
          const wob = calm ? 0 : art === "wobble" ? Math.sin(clock * 55 + i) * 2.6 * s : lid !== null ? Math.sin(clock * 70) * held * held * 3 * s : 0;
          const lift = !calm && sinceHit < 1 && look.grade !== "spill" ? Math.max(0, Math.sin(sinceHit * 14)) * 9 * s * (1 - sinceHit) : 0;
          const squash = calm || sinceShut > 0.45 || sinceShut < 0 ? 0 : Math.cos(sinceShut * 22) * 0.24 * (1 - sinceShut / 0.45);
          const cw = cupSize * (1 + squash), ch = cupSize * (1 - squash);
          const mid = p.y - cupSize * 0.08;
          // 첫 지진에서는 덮을 때를 금색 고리로 알려 준다.
          const cue = round.stage === 0 && next && next.quake === 0 && lid === null && next.sSec - l.t < GREAT_SEC;
          if (cue && live_) ring(p.x, mid, cupSize * 0.62 * vp.kmPerPx, "#f4b942", 6);
          if (lid !== null) {
            // 뚜껑이 버틸 수 있는 시간
            ctx.beginPath();
            ctx.arc(p.x, mid, cupSize * 0.6, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * Math.max(0, 1 - held));
            ctx.strokeStyle = held > 0.65 ? "#ff9d7a" : "#f4b942";
            ctx.lineWidth = 6 * s;
            ctx.lineCap = "round";
            ctx.stroke();
          }
          if (!calm && lid === null && Math.random() < dt * (sincePop < 0.8 ? 26 : 5)) burst.emit(WISP, p.x + (Math.random() - 0.5) * cupSize * 0.4, p.y - cupSize * 0.4, ["rgba(241,245,249,0.35)"], { scale: s });
          const im = imgs[art];
          if (im.complete && im.naturalWidth) {
            ctx.save();
            if (sincePop >= 0 && sincePop < 0.8 && lid === null) ctx.filter = "saturate(0.35)";
            ctx.drawImage(im, p.x - cw / 2 + wob, p.y + cupSize * 0.4 - ch - lift, cw, ch);
            ctx.restore();
          } else { ctx.beginPath(); ctx.arc(p.x + wob, p.y, 12 * s, 0, Math.PI * 2); ctx.fillStyle = lid !== null ? "#f4b942" : "#f1f5f9"; ctx.fill(); }
          over.push(() => text(city.name[locale], p.x, p.y + cupSize * 0.52, 15, "#f1f5f9"));
          l.fx = l.fx.filter((f) => {
            if (f.i !== i) return true;
            if (calm) return false;
            const top = p.y - cupSize * 0.3;
            if (f.kind === "spill") burst.emit(BROTH, p.x + cupSize * 0.2, top, ["#e2562a", "#f08a3c", "#c43d1c"], { scale: s });
            else burst.emit(STEAM, p.x, top, ["rgba(241,245,249,0.5)"], { scale: s });
            if (f.kind === "perfect") burst.emit(SPARKLE, p.x, top, ["#f4b942", "#fff3cf", "#7ff0c0"], { scale: s });
            return false;
          });
          if (look.grade === "perfect" && sinceHit < 0.55 && !calm) {
            const k = sinceHit / 0.55;
            ring(p.x, mid, (cupSize * 0.5 + k * 80 * s) * vp.kmPerPx, `rgba(244,185,66,${1 - k})`, 6 * (1 - k) + 1);
          }
          const say = (str: string, px: number, color: string) => {
            ctx.font = `700 ${Math.round(px * s)}px Pretendard, Inter, system-ui, sans-serif`;
            const half = ctx.measureText(str).width / 2 + 6 * s;
            const x = Math.max(half, Math.min(w - half, p.x));
            let y = Math.max(16 * s, p.y - cupSize * 0.72);
            // 다른 컵의 말과 겹치면 한 줄씩 비킨다.
            while (said.some((o) => Math.abs(o.x - x) < o.half + half && Math.abs(o.y - y) < 24 * s)) y += 24 * s;
            said.push({ x, y, half });
            over.push(() => text(str, x, y, px, color));
          };
          if (sinceHit < FLASH_SEC && look.grade) {
            const e = [...round.events].reverse().find((x) => x.cup === i && x.sSec <= look.hitAt + 1e-6);
            say(look.grade === "spill" || !e ? look.line : `${look.line} (${c.lead_((e.sSec - look.shutAt).toFixed(2))})`, 16, look.grade === "spill" ? "#ff9d7a" : look.grade === "perfect" ? "#f4b942" : "#7ff0c0");
          } else if (sincePop < FLASH_SEC) say(look.line, 16, "#ff9d7a");
          else if (cue && live_) say(c.now, 24, "#f4b942");
          else if (l.rattleCup === i && l.t - l.rattleAt < 0.6 && lid === null) say(c.rattle, round.view === "listen" ? 30 : 22, "#7fe6f7");
        });
      }
      if (l.phase === "replay") text(c.speed(CATCH_SPEED), w / 2, h - 16 * s, 13, "#cbd5e1", 500);
      burst.step(dt * 1000);
      burst.forEach((q, k) => {
        ctx.globalAlpha = Math.max(0, 1 - k);
        ctx.beginPath();
        ctx.arc(q.x, q.y, q.size * (q.gravity < 0 ? 0.6 + k : 1 - k * 0.5), 0, Math.PI * 2);
        ctx.fillStyle = q.color;
        ctx.fill();
      });
      ctx.globalAlpha = 1;
      over.forEach((f) => f());
      if (l.phase === "replay") {
        text(c.title, w > h ? w * 0.16 : w / 2, 24 * s, 24, "#f1f5f9");
        text("game.oiyo.net", w / 2, h - 36 * s, 15, "#7fe6f7", 600);
      }
      const amp = calm ? 0 : l.shake * 7;
      box.style.transform = amp > 0.1 ? `translate(${(Math.random() - 0.5) * amp}px, ${(Math.random() - 0.5) * amp}px)` : "";
    };

    let raf = 0;
    let last = performance.now();
    const loop = (now: number) => {
      const dt = Math.min(0.1, Math.max(0, (now - last) / 1000));
      last = now;
      if (!document.hidden) { step(dt); draw(now / 1000, dt); }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => { cancelAnimationFrame(raf); ro.disconnect(); renderer?.dispose(); box.style.transform = ""; };
  }, [c, locale, beginStage, endStage, refresh]);

  const l = live.current;
  const { run, round, phase } = l;
  const busy = phase === "ready" || phase === "play";
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.repeat || (e.target as HTMLElement | null)?.closest?.("input,select,textarea")) return;
      const cur = live.current as Live;
      if (cur.phase === "intro" || cur.phase === "end") return;
      if (e.key === " " && (e.target as HTMLElement | null)?.closest?.("button")) return;
      const n = Number(e.key);
      if (n >= 1 && n <= cur.cups.length) { e.preventDefault(); tapCup(n - 1); }
      else if (e.key === " ") {
        // 준비 중에도 화면이 내려가지 않게 막는다. 컵이 여럿이면 어느 컵인지 번호로 고른다.
        e.preventDefault();
        if (cur.cups.length === 1) tapCup(0);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [tapCup]);

  const tapMap = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const view = viewRef.current;
    if (!view) return;
    const r = view.getBoundingClientRect();
    const k = view.width / r.width;
    const vp = computeViewportTransform(view.width, view.height, GAME_BOUNDS, overlayInsets(view.width, view.height, false));
    const near = round.cups.map((city, i) => { const p = geoToCanvas(city, vp); return { i, d: Math.hypot(p.x / k - (e.clientX - r.left), p.y / k - (e.clientY - r.top)) }; }).sort((a, b) => a.d - b.d)[0];
    if (near && near.d < 70) tapCup(near.i);
  };
  // 연습에서 얻은 점수는 도전장에 싣지 않는다.
  const shareUrl = () => buildChallengeUrl({ baseUrl: window.location.origin, locale, slug: SLUG, seed: l.seed, ...(l.practice ? {} : { score: run.score }) });
  const saveCard = async () => {
    const art = new Image();
    art.src = `/games/quake-catch/${l.won ? "open" : "spill"}.webp`;
    const loaded = await art.decode().then(() => true, () => false);
    const canvas = drawNoodleCard({
      title: c.title,
      line: l.practice ? c.practice : l.won ? c.won : `${c.stageLabel} ${run.stage + 1}/${CATCH_STAGE_COUNT}`,
      rank: l.practice ? "" : c.ranks[catchRank(run)], score: num(run.score),
      stats: [`${c.perfects} ${run.perfects}`, `${c.bestCombo} ${run.bestCombo}`],
      call: c.cardCall, url: shareUrl(), art: loaded ? art : null, font: getComputedStyle(document.body).fontFamily,
    });
    setCardDone((await copyOrDownloadShareCard(canvas, "noodles.png")) === "copied" ? c.cardCopied : c.cardDone);
  };
  const saveVideo = () => {
    if (!l.best || recording) return;
    l.round = l.best.round;
    l.cups = freshCups(l.round);
    l.shift = startShift(l.round);
    l.t = Math.max(0, l.best.from);
    for (const tap of l.best.taps) if (tap.at <= l.t) { advanceShift(l.shift, tap.at); closeLid(l.shift, tap.cup, tap.at); }
    advanceShift(l.shift, l.t);
    l.hold = 0.6;
    l.phase = "replay";
    setRecording(true);
    // 끝 화면에서 지도로 돌아가 캔버스 크기가 굳은 뒤에 찍는다. 찍는 중에 크기가 바뀌면 영상이 깨진다.
    window.setTimeout(record, 300);
  };
  const record = () => {
    const view = viewRef.current;
    if (!view) return;
    const type = VIDEO_TYPES.find((t) => MediaRecorder.isTypeSupported(t));
    const stream = view.captureStream(30);
    const rec = new MediaRecorder(stream, { ...(type ? { mimeType: type } : {}), videoBitsPerSecond: 6_000_000 });
    const parts: Blob[] = [];
    rec.ondataavailable = (e) => { if (e.data.size) parts.push(e.data); };
    rec.onstop = () => {
      stream.getTracks().forEach((t) => t.stop());
      const url = URL.createObjectURL(new Blob(parts, { type: rec.mimeType }));
      const a = document.createElement("a");
      a.href = url;
      a.download = `noodles.${rec.mimeType.includes("mp4") ? "mp4" : "webm"}`;
      a.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 10_000);
      (live.current as Live).recorder = null;
      setRecording(false);
    };
    (live.current as Live).recorder = rec;
    rec.start(500);
  };
  const toggleSound = () => { const m = !muted; setMuted(m); sfx.current?.setMuted(m); store.set(MUTE_KEY, m ? "1" : null); };

  const overlap = round.quakes.some((q, i) => i > 0 && q.startSec < Math.max(...round.events.filter((e) => e.quake === i - 1).map((e) => e.pSec)));
  const hint = round.view === "rings" && overlap ? c.twin : c.views[round.view];
  const invited = shared.current !== null;
  /** 친구와 같은 판을 했을 때만 점수를 견준다. */
  const sameRun = rival !== null && !l.practice && l.seed === shared.current;
  const primary = "inline-flex min-h-12 items-center justify-center gap-2 rounded-lg bg-primary px-5 text-base font-semibold text-primary-foreground";
  const second = "inline-flex min-h-11 items-center justify-center gap-2 rounded-lg border border-quake-dim/40 px-3 text-sm font-medium text-quake-ink";

  return (
    <section ref={sectionRef} className="mx-auto w-full max-w-3xl scroll-mt-16 space-y-3 px-4" aria-label={c.title} data-juice="off">
      <div className="flex min-h-11 items-center gap-4 text-sm tabular-nums max-sm:gap-2">
        <span className="font-semibold whitespace-nowrap">{c.stageLabel} {Math.min(run.stage + 1, CATCH_STAGE_COUNT)}/{CATCH_STAGE_COUNT}</span>
        <span className="flex items-center gap-1" role="img" aria-label={`${c.lives} ${run.lives}`}>
          {Array.from({ length: CATCH_LIVES }, (_, i) => <Soup key={i} aria-hidden="true" className={`h-5 w-5 ${i < run.lives ? "text-quake-s" : "text-muted-foreground/40"}`} />)}
        </span>
        <span className="ml-auto text-lg font-bold" aria-live="off">{num(run.score)}</span>
        {run.combo > 1 && <span className="font-semibold whitespace-nowrap text-primary">{c.combo} {run.combo}</span>}
        <button type="button" onClick={toggleSound} aria-label={muted ? c.sound : c.mute} className="inline-flex h-11 w-11 items-center justify-center rounded-lg">
          {muted ? <VolumeX className="h-5 w-5" aria-hidden="true" /> : <Volume2 className="h-5 w-5" aria-hidden="true" />}
        </button>
      </div>

      <div className="space-y-3 short:flex short:gap-2 short:space-y-0">
      <div ref={stageRef} className={`relative w-full overflow-hidden rounded-2xl bg-quake-void text-quake-ink short:min-w-0 short:flex-1 ${phase === "end" || phase === "intro" ? "" : "quake-noodle-stage"}`}>
        <canvas ref={glRef} aria-hidden="true" className="absolute inset-0 h-full w-full" />
        <canvas ref={viewRef} onPointerDown={tapMap} role="img" aria-label={c.mapLabel} className="absolute inset-0 h-full w-full" />

        {busy && (
          <p className="pointer-events-none absolute inset-x-3 bottom-3 rounded-lg bg-quake-panel/90 px-3 py-2 text-center text-sm font-medium break-keep short:bottom-1 short:py-1 short:text-xs" aria-live="polite">
            {hint}<span className="block text-xs font-normal text-quake-dim">{c.speed(CATCH_SPEED)}</span>
          </p>
        )}

        {phase === "judged" && (
          <div className="pointer-events-none absolute inset-x-3 bottom-3 rounded-lg bg-quake-panel/95 px-3 py-2 text-center" aria-live="assertive">
            <p className="text-lg font-bold">{l.points > 0 ? c.stageClear : c.stageMiss} <span className="tabular-nums text-quake-warn">+{num(l.points)}</span></p>
            {l.won && <p className="text-sm">{c.lifeBack}</p>}
          </div>
        )}

        {phase === "intro" && (
          <div className="relative flex min-h-80 flex-col items-center justify-center gap-3 bg-quake-void/75 p-5 sm:min-h-96 short:min-h-60 short:gap-1.5 short:p-2 text-center">
            {artOk && <img src="/games/quake-catch/open.webp" alt="" width={136} height={136} className="h-24 w-24 object-contain short:hidden" onError={() => setArtOk(false)} />}
            <h2 className="text-3xl font-bold short:text-xl">{c.title}</h2>
            <p className="max-w-sm text-base leading-relaxed break-keep max-sm:text-sm short:max-w-2xl short:text-sm">{c.lead}</p>
            {rival !== null && <p className="font-semibold text-quake-warn">{c.challenge(num(rival))}</p>}
            <button type="button" onClick={() => start(saved && !invited ? saved : {})} className={primary}><Play className="h-5 w-5" aria-hidden="true" />{saved && !invited ? c.continueAt(saved.run.stage + 1) : c.start}</button>
            <div className="flex flex-wrap justify-center gap-2">
              {saved && <button type="button" onClick={() => start(invited ? saved : {})} className={second}><RotateCcw className="h-4 w-4" aria-hidden="true" />{invited ? c.continueAt(saved.run.stage + 1) : c.fromStart}</button>}
              {!invited && <button type="button" onClick={() => start({ seed: DAILY_BASE + dayIndex() })} className={second}><CalendarDays className="h-4 w-4" aria-hidden="true" />{c.daily}</button>}
            </div>
                      </div>
        )}

        {phase === "end" && (
          <div className="relative bg-quake-void"><div className="flex flex-col items-center gap-2 p-4 text-center">
            {artOk && <img src={`/games/quake-catch/${l.won ? "lid" : "spill"}.webp`} alt="" width={88} height={88} className="h-22 w-22 object-contain short:hidden" />}
            <p className={`text-base font-semibold break-keep ${l.won ? "text-quake-ink" : "text-quake-s"}`}>{!l.won ? c.lost : l.practice ? c.practiceDone : c.won}</p>
            {!l.practice && <p className="text-2xl font-bold text-quake-warn">{catchRank(run)} · {c.ranks[catchRank(run)]}</p>}
            <p className="text-4xl font-bold tabular-nums">{num(run.score)}</p>
            <p className="text-sm text-quake-dim tabular-nums">
              {l.practice ? `${c.practice} · ` : `${newBest ? c.newBest : `${c.best} ${num(best)}`} · `}{c.perfects} {run.perfects} · {c.bestCombo} {run.bestCombo}
            </p>
            {sameRun && <p className="text-sm font-semibold">{run.score >= rival ? c.beat(num(run.score - rival)) : c.behind(num(rival - run.score))}</p>}
            <p className="mt-1 max-w-md text-sm leading-relaxed text-quake-ink break-keep">{c.learn}</p>
            <div className="mt-1 flex flex-wrap justify-center gap-2">
              <button type="button" onClick={() => start(l.how.run ? {} : l.how)} className={primary}><RotateCcw className="h-5 w-5" aria-hidden="true" />{c.again}</button>
              {l.practice && <button type="button" onClick={() => start()} className={second}><Play className="h-4 w-4" aria-hidden="true" />{c.fromStart}</button>}
              <button type="button" onClick={() => void shareText(c.shareText(num(run.score), shareUrl()))} className={second}><Link2 className="h-4 w-4" aria-hidden="true" />{copied ? c.copied : c.share}</button>
              <button type="button" onClick={() => void saveCard()} className={second}><ImageDown className="h-4 w-4" aria-hidden="true" />{cardDone || c.card}</button>
              {l.best && typeof MediaRecorder !== "undefined" && <button type="button" onClick={saveVideo} className={second}><Clapperboard className="h-4 w-4" aria-hidden="true" />{c.video}</button>}
            </div>
          </div></div>
        )}
        {recording && <p className="pointer-events-none absolute top-3 left-3 rounded-lg bg-quake-panel/90 px-3 py-1.5 text-xs">{c.videoBusy}</p>}
      </div>

      {(busy || phase === "judged") && (
        <div className="flex gap-2 short:w-44 short:flex-col">
          {round.cups.map((city, i) => {
            const shut = l.shift.lids[i] !== null;
            const vent = !shut && l.t < l.shift.ventUntil[i];
            return (
              <button
                key={`${run.stage}-${city.id}`}
                type="button"
                aria-label={c.close(city.name[locale])}
                aria-disabled={shut || vent || phase !== "play"}
                onPointerDown={(e) => { e.preventDefault(); tapCup(i); }}
                onClick={(e) => { if (e.detail === 0) tapCup(i); }}
                className={`flex min-h-20 min-w-0 flex-1 touch-manipulation select-none flex-col items-center justify-center gap-1 rounded-xl px-2 py-3 text-lg font-bold break-keep short:min-h-0 short:py-1 short:text-sm ${shut || vent ? "bg-quake-panel text-quake-ink" : "bg-quake-warn text-quake-void active:translate-y-0.5"}`}
              >
                {round.cups.length > 1 ? city.name[locale] : c.close(city.name[locale])}
                <span className={`text-xs font-medium ${shut || vent ? "" : "pointer-coarse:opacity-0"}`}>{shut ? c.holding : vent ? c.venting : `${i + 1}`}</span>
              </button>
            );
          })}
        </div>
      )}

      </div>

      {(phase === "intro" || phase === "end") && (
        <div className="text-sm">
          <button type="button" aria-expanded={picking} onClick={() => setPicking((v) => !v)} className="inline-flex min-h-11 items-center gap-1 font-medium">
            {c.pickStage}<ChevronDown aria-hidden="true" className={`h-4 w-4 ${picking ? "rotate-180" : ""}`} />
          </button>
          {picking && <StageBar count={CATCH_STAGE_COUNT} current={run.stage} cleared={cleared} locale={locale} onSelect={(i) => start({ practice: i })} />}
        </div>
      )}
      <p className="text-sm leading-relaxed text-muted-foreground">
        {c.safety}{" "}
        <a href={OFFICIAL_LINKS.safeKorea} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center font-medium text-primary underline underline-offset-4">{c.safetyLink}</a>
      </p>
    </section>
  );
}
