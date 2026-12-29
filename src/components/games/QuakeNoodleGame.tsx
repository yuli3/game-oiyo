import { useCallback, useEffect, useRef, useState } from "react";
import { ChevronDown, Clapperboard, ImageDown, Link2, Play, RotateCcw, Soup, Volume2, VolumeX } from "lucide-react";
import StageBar from "./StageBar";
import type { Locale } from "../../lib/i18n";
import {
  CATCH_LIVES, CATCH_SPEED, CATCH_STAGE_COUNT, applyCup, catchRank, finishRound, isSafe, makeCatchRound,
  startRun, visibleWaves, type CatchGrade, type CatchRound, type CatchRun,
} from "../../lib/games/quake-catch";
import { CATCH_COPY } from "../../lib/games/quake-catch-copy";
import { createQuakeCatchSfx, type QuakeCatchSfx } from "../../lib/games/quake-wave-sim-sfx";
import { QuakeWaveWebGlRenderer } from "../../lib/games/quake-wave-renderer";
import { OFFICIAL_LINKS, P_WAVE_SPEED_KM_S, S_WAVE_SPEED_KM_S, surfaceWaveRadiusKm } from "../../lib/games/quake-wave";
import { KOREA_BOUNDS, computeViewportTransform, geoToCanvas, type ViewportTransform } from "../../lib/games/korea-map-data";
import { createHaptics, readHapticsEnabled, type Haptics } from "../../lib/games/haptics";
import { buildChallengeUrl, parseChallengeUrl } from "../../lib/games/seed-challenge";
import { copyOrDownloadShareCard } from "../../lib/games/share-card";
import { drawNoodleCard } from "../../lib/games/quake-catch-card";
import { createBurstField, type BurstPreset } from "../../lib/games/juice";
import { useClipboardShare } from "../../lib/games/use-clipboard-share";
import { loadClearedStages, markStageCleared, nextOpenStage } from "../../lib/games/stage-progress";
import { getBest, recordAchievementEvent, recordBest } from "../../lib/games/records";
import { coachSeenKey } from "./FirstPlayCoach";
import { celebrate } from "../../lib/games/celebration";

const SLUG = "quake-wave-sim";
const ART = ["open", "lid", "wobble", "spill"] as const;
type Art = (typeof ART)[number];
type Phase = "intro" | "ready" | "play" | "judged" | "end" | "replay";
/** 육지와 제주가 화면을 채우는 범위. */
const GAME_BOUNDS = { ...KOREA_BOUNDS, minLon: 125.7, maxLon: 130.1, minLat: 33.35, maxLat: 38.45 };
const CUP_PX = 56;
const READY_SEC = 1.6;
const TAIL_SEC = 1.1;
/** 잘 지켰으면 이만큼 뒤에 다음 단계가 저절로 이어진다. */
const AUTO_NEXT_SEC = 1.7;
const STEAM: BurstPreset = { shapes: ["star"], count: 16, speed: [60, 170], gravity: -130, drag: 0.5, lifeMs: [500, 950], size: [7, 15], spin: 1, angle: -Math.PI / 2, spread: Math.PI * 1.1, rings: 0 };
const SPARKLE: BurstPreset = { shapes: ["spark"], count: 34, speed: [180, 430], gravity: 160, drag: 0.4, lifeMs: [420, 850], size: [3, 7], spin: 3, angle: -Math.PI / 2, spread: Math.PI * 2, rings: 0 };
const BROTH: BurstPreset = { shapes: ["coin"], count: 40, speed: [170, 480], gravity: 950, drag: 0.4, lifeMs: [600, 1100], size: [4, 11], spin: 2, angle: -Math.PI / 2, spread: Math.PI * 1.1, rings: 0 };
const VIDEO_TYPES = ["video/mp4;codecs=avc1", "video/webm;codecs=vp9", "video/webm;codecs=vp8", "video/webm"];

interface CupState { tapSec: number | null; grade: CatchGrade | null; pDone: boolean; sDone: boolean; line: string; shutAt: number }
interface Moment { round: CatchRound; taps: (number | null)[]; points: number }
interface Live {
  phase: Phase; round: CatchRound; run: CatchRun; cups: CupState[]; t: number; hold: number; shake: number;
  points: number; auto: number; fx: { i: number; kind: "lid" | "perfect" | "spill" }[]; best: Moment | null; seed: number; practice: boolean; recorder: MediaRecorder | null;
}

const freshSeed = () => (crypto.getRandomValues(new Uint32Array(1))[0] % 0x7fffffff) + 1;
const freshCups = (round: CatchRound): CupState[] => round.cups.map(() => ({ tapSec: null, grade: null, pDone: false, sDone: false, line: "", shutAt: -9 }));
const pick = <T,>(xs: readonly T[]): T => xs[Math.floor(Math.random() * xs.length)];
const artFor = (cup: CupState | undefined, playing: boolean): Art => {
  if (!cup) return "open";
  if (cup.sDone) return cup.grade && cup.grade !== "spill" ? "lid" : "spill";
  if (cup.tapSec !== null) return "lid";
  return cup.pDone && playing ? "wobble" : "open";
};

export default function QuakeNoodleGame({ locale }: { locale: Locale }) {
  const c = CATCH_COPY[locale] ?? CATCH_COPY.en;
  const num = useCallback((n: number) => Math.round(n).toLocaleString(locale), [locale]);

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
  const [note, setNote] = useState("");
  const [cardDone, setCardDone] = useState(false);
  const [picking, setPicking] = useState(false);
  const [recording, setRecording] = useState(false);
  const [artOk, setArtOk] = useState(true);
  const { copied, shareText } = useClipboardShare();
  const shared = useRef<number | null>(null);

  if (!live.current) {
    const round = makeCatchRound(7, 0);
    live.current = { phase: "intro", round, run: startRun(), cups: freshCups(round), t: 0, hold: 0, shake: 0, points: 0, auto: 0, fx: [], best: null, seed: 7, practice: false, recorder: null };
  }

  useEffect(() => {
    sfx.current = createQuakeCatchSfx();
    // 시작 화면이 방법을 알려 준다. 첫 안내 카드는 뚜껑 단추를 가리므로 띄우지 않는다.
    try { window.localStorage.setItem(coachSeenKey(SLUG), "1"); } catch { /* 저장이 막힌 창 */ }
    haptics.current = createHaptics({ enabled: readHapticsEnabled() });
    setCleared(loadClearedStages(SLUG, CATCH_STAGE_COUNT));
    setBest(getBest(SLUG)?.value ?? 0);
    const link = parseChallengeUrl(window.location.search);
    if (link.isChallenge) {
      shared.current = link.seed;
      setRival(link.challengerScore ?? null);
    }
    return () => sfx.current?.close();
  }, []);

  const beginRound = useCallback((run: CatchRun) => {
    const l = live.current as Live;
    l.run = run;
    l.round = makeCatchRound(l.seed, run.stage, run.attempt);
    l.cups = freshCups(l.round);
    l.t = -READY_SEC;
    l.hold = 0;
    l.points = 0;
    l.phase = "ready";
    setNote("");
    sfx.current?.setAmbience(true, run.stage / (CATCH_STAGE_COUNT - 1));
    refresh();
  }, [refresh]);

  const start = useCallback((stage: number) => {
    const l = live.current as Live;
    l.seed = shared.current ?? freshSeed();
    l.practice = stage > 0;
    l.best = null;
    setNewBest(false);
    setCardDone(false);
    sfx.current?.pick();
    recordAchievementEvent(SLUG, "played");
    beginRound(startRun(stage));
  }, [beginRound]);

  const settleCup = useCallback((i: number, tapSec: number | null) => {
    const l = live.current as Live;
    const cup = l.cups[i];
    const target = l.round.cups[i];
    if (cup.grade) return;
    const lead = tapSec === null ? 0 : target.sSec - tapSec;
    const res = applyCup(l.run, lead, l.round.windowSec);
    if (l.phase !== "replay") {
      l.run = res.run;
      l.points += res.points;
    }
    cup.tapSec = tapSec;
    cup.grade = res.grade;
    cup.shutAt = tapSec ?? -9;
    if (tapSec !== null) l.fx.push({ i, kind: res.grade === "perfect" ? "perfect" : "lid" });
    const said = new Set(l.cups.map((x) => x.line));
    cup.line = pick(c.grades[res.grade].filter((x) => !said.has(x)));
    if (isSafe(res.grade)) sfx.current?.lid(res.grade === "perfect" ? 1 : res.grade === "great" ? 0.6 : 0.2, res.run.combo);
    else if (res.grade === "early") sfx.current?.soggy();
    haptics.current?.fire(res.grade === "perfect" ? "combo" : isSafe(res.grade) ? "success" : "fail");
    refresh();
  }, [c, refresh]);

  const tapCup = useCallback((i: number) => {
    const l = live.current as Live;
    if (l.phase !== "play" || !l.cups[i] || l.cups[i].grade || l.t <= 0) return;
    settleCup(i, l.t);
  }, [settleCup]);

  const endRound = useCallback(() => {
    const l = live.current as Live;
    const grades = l.cups.map((x) => x.grade ?? "spill");
    const ok = grades.every(isSafe);
    if (ok && (!l.best || l.points > l.best.points)) l.best = { round: l.round, taps: l.cups.map((x) => x.tapSec), points: l.points };
    if (ok) setCleared(markStageCleared(SLUG, l.run.stage, CATCH_STAGE_COUNT));
    const next = finishRound(l.run, grades);
    l.run = next;
    if (next.outcome === "playing") {
      l.phase = "judged";
      l.auto = ok ? AUTO_NEXT_SEC : 0;
      if (ok) sfx.current?.clear();
    } else {
      l.phase = "end";
      sfx.current?.setAmbience(false);
      sfx.current?.finish(next.outcome === "won");
      if (next.outcome === "won") {
        recordAchievementEvent(SLUG, "cleared");
        celebrate(stageRef.current, { preset: "sparks" });
      }
      if (!l.practice && next.score > 0) {
        setNewBest(next.score > (getBest(SLUG)?.value ?? 0));
        setBest(recordBest(SLUG, next.score, "score").value);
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
      if (l.phase !== "ready" && l.phase !== "play" && l.phase !== "replay" && l.phase !== "judged") return;
      if (l.hold > 0) { l.hold -= dt; return; }
      l.t += dt;
      if (l.phase === "judged" && l.auto > 0) {
        l.auto -= dt;
        if (l.auto <= 0) { beginRound(l.run); return; }
      }
      if (l.phase === "ready" && l.t >= 0) {
        l.phase = "play";
        sfx.current?.rupture();
        l.shake = 0.35;
        refresh();
      }
      if (l.phase !== "play" && l.phase !== "replay") return;
      const taps = l.phase === "replay" ? l.best?.taps : null;
      l.cups.forEach((cup, i) => {
        const target = l.round.cups[i];
        const planned = taps?.[i];
        if (planned != null && !cup.grade && l.t >= planned) settleCup(i, planned);
        if (!cup.pDone && l.t >= target.pSec) {
          cup.pDone = true;
          sfx.current?.pArrive();
          setNote(c.pHit(target.city.name[locale]));
          refresh();
        }
        if (!cup.sDone && l.t >= target.sSec) {
          cup.sDone = true;
          if (!cup.grade) settleCup(i, null);
          if (cup.grade === "spill") { sfx.current?.spill(); l.fx.push({ i, kind: "spill" }); }
          else sfx.current?.sSafe(Math.min(1, (target.mmi - 2) / 5));
          // S파가 닿는 순간 잠깐 멈췄다가 흔든다.
          l.hold = calm ? 0 : 0.09;
          l.shake = Math.min(1, 0.45 + (target.mmi - 3) * 0.12);
          refresh();
        }
      });
      if (l.t >= l.round.cups[l.round.cups.length - 1].sSec + TAIL_SEC) {
        if (l.phase === "play") endRound();
        else { l.phase = "end"; l.recorder?.stop(); refresh(); }
      }
    };

    const draw = (clock: number, dt: number) => {
      if (!ctx) return;
      const l = live.current as Live;
      const { round } = l;
      const w = view.width, h = view.height;
      const s = Math.max(1, Math.min(w / 420, h / 430));
      const shown = l.t > 0 && l.phase !== "intro" && l.phase !== "ready";
      const reveal = l.cups.every((x) => x.sDone);
      const vis = visibleWaves(round, l.t);
      const quakeSec = Math.max(0, l.t) * CATCH_SPEED;
      let vp: ViewportTransform;
      ctx.fillStyle = "#07101f";
      ctx.fillRect(0, 0, w, h);
      if (renderer) {
        // S파 고리와 진도 색은 답을 알려 주므로 보여도 되는 판에서만 켠다.
        vp = renderer.render({
          epicenter: shown ? round.quakes[0].epicenter : { lat: 20, lon: 110 },
          magnitude: round.quakes[0].magnitude, depthKm: round.quakes[0].depthKm,
          elapsedSec: shown ? quakeSec : 0, clockSec: clock,
          showHeatmap: vis.s || reveal, showP: vis.p || reveal, showS: vis.s || reveal,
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
      if (shown) {
        round.quakes.forEach((q, qi) => {
          const e = geoToCanvas(q.epicenter, vp);
          if (qi > 0 || !renderer) {
            if (vis.p || reveal) ring(e.x, e.y, surfaceWaveRadiusKm(quakeSec, q.depthKm, P_WAVE_SPEED_KM_S), "#38d9f5", 3);
            if (vis.s || reveal) ring(e.x, e.y, surfaceWaveRadiusKm(quakeSec, q.depthKm, S_WAVE_SPEED_KM_S), "#f26430", 5);
          }
          const r = 8 * s;
          ctx.save();
          ctx.translate(e.x, e.y);
          ctx.rotate(Math.PI / 4);
          ctx.fillStyle = "#ff3b30";
          ctx.fillRect(-r / 1.4, -r / 1.4, r * 1.4, r * 1.4);
          ctx.strokeStyle = "#fff";
          ctx.lineWidth = 1.6 * s;
          ctx.strokeRect(-r / 1.4, -r / 1.4, r * 1.4, r * 1.4);
          ctx.restore();
          // 규모와 깊이는 컵과 겹치지 않는 자리에만 적는다.
          const cupsAt = round.cups.map((x) => geoToCanvas(x.city, vp));
          const spot = [[0, 22], [0, -22], [72, 0], [-72, 0], [0, 40], [0, -40]].map(([dx, dy]) => ({ x: e.x + dx * s, y: e.y + dy * s }))
            .find((o) => o.x > 62 * s && o.x < w - 62 * s && o.y > 10 * s && cupsAt.every((k) => Math.abs(k.x - o.x) > 102 * s || o.y < k.y - 62 * s || o.y > k.y + 44 * s));
          if (spot) text(`M ${q.magnitude.toFixed(1)} · ${c.depth} ${q.depthKm} km`, spot.x, spot.y, 11, "#ffd9d6", 600);
        });
      }
      if (l.phase !== "intro") {
        round.cups.forEach((target, i) => {
          const cup = l.cups[i];
          const p = geoToCanvas(target.city, vp);
          const since = l.t - target.pSec;
          const wob = !calm && cup.pDone && !cup.sDone ? Math.sin(clock * 55 + i) * 1.6 * s : 0;
          const size = CUP_PX * s;
          const lift = !calm && cup.sDone && cup.grade !== "spill" ? Math.max(0, Math.sin((l.t - target.sSec) * 14)) * 7 * s * Math.max(0, 1 - (l.t - target.sSec)) : 0;
          if (since > 0 && since < 0.7) ring(p.x, p.y, since * 60 * s * vp.kmPerPx, `rgba(56,217,245,${1 - since / 0.7})`, 3);
          const im = imgs[artFor(cup, true)];
          // 뚜껑을 덮는 순간 납작해졌다가 튀어 오른다.
          const since2 = l.t - cup.shutAt;
          const squash = calm || since2 > 0.45 ? 0 : Math.cos(since2 * 22) * 0.24 * (1 - since2 / 0.45);
          const cw = size * (1 + squash), ch = size * (1 - squash);
          if (im.complete && im.naturalWidth) ctx.drawImage(im, p.x - cw / 2 + wob, p.y + size * 0.38 - ch - lift, cw, ch);
          else { ctx.beginPath(); ctx.arc(p.x + wob, p.y, 9 * s, 0, Math.PI * 2); ctx.fillStyle = cup.tapSec !== null ? "#f4b942" : "#f1f5f9"; ctx.fill(); }
          const label = shown ? `${target.city.name[locale]} ${Math.round(target.distanceKm)} km` : target.city.name[locale];
          text(label, p.x, p.y + size * 0.52, 12.5, "#f1f5f9");
          l.fx = l.fx.filter((f) => {
            if (f.i !== i) return true;
            if (calm) return false;
            const top = p.y - size * 0.3;
            if (f.kind === "spill") burst.emit(BROTH, p.x + size * 0.2, top, ["#e2562a", "#f08a3c", "#c43d1c"], { scale: s });
            else burst.emit(STEAM, p.x, top, ["rgba(241,245,249,0.5)"], { scale: s });
            if (f.kind === "perfect") burst.emit(SPARKLE, p.x, top, ["#f4b942", "#fff3cf", "#7ff0c0"], { scale: s });
            return false;
          });
          if (cup.grade === "perfect" && since2 < 0.55 && !calm) {
            const k = since2 / 0.55;
            ring(p.x, p.y - size * 0.1, (size * 0.5 + k * 70 * s) * vp.kmPerPx, `rgba(244,185,66,${1 - k})`, 5 * (1 - k) + 1);
          }
          if (cup.sDone && cup.grade) {
            const lead = cup.tapSec === null ? c.late : c.lead_((target.sSec - cup.tapSec).toFixed(2));
            text(lead, p.x, p.y - size * 0.78, 14, isSafe(cup.grade) ? "#7ff0c0" : "#ff9d7a");
          }
        });
      }
      burst.step(dt * 1000);
      burst.forEach((q, k) => {
        ctx.globalAlpha = Math.max(0, 1 - k);
        ctx.beginPath();
        ctx.arc(q.x, q.y, q.size * (q.gravity < 0 ? 0.6 + k : 1 - k * 0.5), 0, Math.PI * 2);
        ctx.fillStyle = q.color;
        ctx.fill();
      });
      ctx.globalAlpha = 1;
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
  }, [c, locale, beginRound, endRound, refresh, settleCup]);

  const l = live.current;
  const { run, round, phase } = l;
  const busy = phase === "ready" || phase === "play";
  const lost = phase === "judged" && run.attempt > 0;
  const goNext = useCallback(() => {
    const cur = live.current as Live;
    if (cur.phase !== "judged") return;
    sfx.current?.pick();
    beginRound(cur.run);
  }, [beginRound]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.repeat || (e.target as HTMLElement | null)?.closest?.("input,select,textarea")) return;
      const cur = live.current as Live;
      if (cur.phase === "play") {
        const n = Number(e.key);
        const firstOpen = cur.cups.findIndex((x) => !x.grade);
        if (n >= 1 && n <= cur.cups.length) { e.preventDefault(); tapCup(n - 1); }
        else if (e.key === " " && firstOpen >= 0) { e.preventDefault(); tapCup(firstOpen); }
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [tapCup]);

  const shareUrl = () => buildChallengeUrl({ baseUrl: window.location.origin, locale, slug: SLUG, seed: l.seed, score: run.score });
  const saveCard = async () => {
    const art = new Image();
    art.src = `/games/quake-catch/${run.outcome === "won" ? "open" : "spill"}.webp`;
    const loaded = await art.decode().then(() => true, () => false);
    const canvas = drawNoodleCard({
      title: c.title,
      line: l.practice ? c.practice : run.outcome === "won" ? c.won : `${c.stageLabel} ${run.stage + 1}/${CATCH_STAGE_COUNT}`,
      rank: l.practice ? "" : c.ranks[catchRank(run)], score: num(run.score),
      stats: [`${c.perfects} ${run.perfects}`, `${c.bestCombo} ${run.bestCombo}`],
      call: c.cardCall, url: shareUrl(), art: loaded ? art : null, font: getComputedStyle(document.body).fontFamily,
    });
    await copyOrDownloadShareCard(canvas, "noodles.png");
    setCardDone(true);
  };
  const saveVideo = () => {
    const view = viewRef.current;
    if (!view || !l.best || recording) return;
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
    l.round = l.best.round;
    l.cups = freshCups(l.round);
    l.t = -0.6;
    l.recorder = rec;
    l.phase = "replay";
    rec.start(500);
    setRecording(true);
  };
  const toggleSound = () => { const m = !muted; setMuted(m); sfx.current?.setMuted(m); };

  const resume = nextOpenStage(cleared, CATCH_STAGE_COUNT);
  const hint = round.quakes.length > 1 ? `${c.twin} ${round.view === "rings" ? "" : c.views[round.view]}` : c.views[round.view];
  const primary = "inline-flex min-h-12 items-center justify-center gap-2 rounded-lg bg-primary px-5 text-base font-semibold text-primary-foreground";
  const second = "inline-flex min-h-11 items-center justify-center gap-2 rounded-lg border border-quake-dim/40 px-3 text-sm font-medium text-quake-ink";

  return (
    <section className="mx-auto w-full max-w-3xl space-y-3 px-4" aria-label={c.title}>
      <div className="flex min-h-11 items-center gap-4 text-sm tabular-nums">
        <span className="font-semibold">{c.stageLabel} {Math.min(run.stage + 1, CATCH_STAGE_COUNT)}/{CATCH_STAGE_COUNT}</span>
        <span className="flex items-center gap-1" role="img" aria-label={`${c.lives} ${run.lives}`}>
          {Array.from({ length: CATCH_LIVES }, (_, i) => <Soup key={i} aria-hidden="true" className={`h-5 w-5 ${i < run.lives ? "text-quake-s" : "text-muted-foreground/40"}`} />)}
        </span>
        <span className="ml-auto text-lg font-bold" aria-live="off">{num(run.score)}</span>
        {run.combo > 1 && <span className="font-semibold text-primary">{c.combo} {run.combo}</span>}
        <button type="button" onClick={toggleSound} aria-label={muted ? c.sound : c.mute} className="inline-flex h-11 w-11 items-center justify-center rounded-lg">
          {muted ? <VolumeX className="h-5 w-5" aria-hidden="true" /> : <Volume2 className="h-5 w-5" aria-hidden="true" />}
        </button>
      </div>

      <div className="space-y-3 short:flex short:gap-2 short:space-y-0">
      <div ref={stageRef} className="relative aspect-4/5 w-full short:aspect-auto short:h-60 short:min-w-0 short:flex-1 overflow-hidden rounded-2xl bg-quake-void text-quake-ink sm:aspect-video short:sm:aspect-auto">
        <canvas ref={glRef} aria-hidden="true" className="absolute inset-0 h-full w-full" />
        <canvas ref={viewRef} role="img" aria-label={c.mapLabel} className="absolute inset-0 h-full w-full" />

        {busy && (
          <p className="pointer-events-none absolute inset-x-3 bottom-3 rounded-lg bg-quake-panel/90 px-3 py-2 text-center text-sm font-medium" aria-live="polite">
            {phase === "ready" ? hint : note || hint}
          </p>
        )}

        {phase === "judged" && (
          <div className="absolute inset-x-0 bottom-0 space-y-3 bg-quake-panel/95 p-4 text-center short:space-y-1 short:p-2" aria-live="assertive">
            <p className="text-lg font-bold">{l.cups.find((x) => x.grade && !isSafe(x.grade))?.line ?? l.cups[l.cups.length - 1].line}</p>
            <p className="text-sm text-quake-dim">{lost ? c.roundFail(run.lives) : `${c.roundOk} +${num(l.points)}`}</p>
            <button type="button" autoFocus onClick={goNext} className={primary}>{lost ? c.retry : c.next}</button>
          </div>
        )}

        {phase === "intro" && (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-quake-void/60 p-5 short:gap-1.5 short:p-2 text-center">
            {artOk && <img src="/games/quake-catch/open.webp" alt="" width={136} height={136} className="h-32 w-32 object-contain short:hidden" onError={() => setArtOk(false)} />}
            <h2 className="text-3xl font-bold short:text-xl">{c.title}</h2>
            <p className="max-w-sm text-base leading-relaxed break-keep short:max-w-2xl short:text-sm">{c.lead}</p>
            {rival !== null && <p className="font-semibold text-quake-warn">{c.challenge(num(rival))}</p>}
            <button type="button" onClick={() => start(0)} className={primary}><Play className="h-5 w-5" aria-hidden="true" />{c.start}</button>
            {resume > 0 && cleared.length > 0 && <button type="button" onClick={() => start(resume)} className={second}>{c.continueAt(resume + 1)}</button>}
          </div>
        )}

        {phase === "end" && (
          <div className="absolute inset-0 overflow-y-auto bg-quake-void/90"><div className="flex min-h-full flex-col items-center justify-center gap-2 p-4 text-center">
            <p className="text-sm font-medium text-quake-dim">{l.practice ? c.practice : run.outcome === "won" ? c.won : c.lost}</p>
            {!l.practice && <p className="text-2xl font-bold text-quake-warn">{catchRank(run)} · {c.ranks[catchRank(run)]}</p>}
            <p className="text-4xl font-bold tabular-nums">{num(run.score)}</p>
            <p className="text-sm text-quake-dim tabular-nums">
              {l.practice ? "" : `${newBest ? c.newBest : `${c.best} ${num(best)}`} · `}{c.perfects} {run.perfects} · {c.bestCombo} {run.bestCombo}
            </p>
            {rival !== null && !l.practice && <p className="text-sm font-semibold">{run.score >= rival ? c.beat(num(run.score - rival)) : c.behind(num(rival - run.score))}</p>}
            <div className="mt-1 flex flex-wrap justify-center gap-2">
              <button type="button" onClick={() => start(0)} className={primary}><RotateCcw className="h-5 w-5" aria-hidden="true" />{c.again}</button>
              <button type="button" onClick={() => void shareText(c.shareText(num(run.score), shareUrl()))} className={second}><Link2 className="h-4 w-4" aria-hidden="true" />{copied ? c.copied : c.share}</button>
              <button type="button" onClick={() => void saveCard()} className={second}><ImageDown className="h-4 w-4" aria-hidden="true" />{cardDone ? c.cardDone : c.card}</button>
              {l.best && typeof MediaRecorder !== "undefined" && <button type="button" onClick={saveVideo} className={second}><Clapperboard className="h-4 w-4" aria-hidden="true" />{c.video}</button>}
            </div>
            <p className="mt-1 max-w-md text-xs leading-relaxed text-quake-dim">{c.learn}</p>
          </div></div>
        )}
        {recording && <p className="pointer-events-none absolute top-3 left-3 rounded-lg bg-quake-panel/90 px-3 py-1.5 text-xs">{c.videoBusy}</p>}
      </div>

      {(busy || phase === "judged") && (
        <div className="flex gap-2 short:w-44 short:flex-col">
          {round.cups.map((target, i) => {
            const cup = l.cups[i];
            const art = artFor(cup, phase === "play");
            return (
              <button
                key={`${run.stage}-${run.attempt}-${target.city.id}`}
                type="button"
                disabled={phase !== "play" || cup.grade !== null}
                onPointerDown={(e) => { e.preventDefault(); tapCup(i); }}
                onClick={() => tapCup(i)}
                className="flex min-h-24 min-w-0 flex-1 short:min-h-0 touch-manipulation select-none flex-col items-center justify-center rounded-xl bg-quake-panel p-2 text-quake-ink active:scale-95 disabled:active:scale-100"
              >
                {artOk ? <img src={`/games/quake-catch/${art}.webp`} alt="" width={72} height={72} draggable={false} className="h-18 w-18 object-contain short:h-9 short:w-9" /> : <Soup className={`h-9 w-9 ${cup.tapSec !== null ? "text-quake-warn" : ""}`} aria-hidden="true" />}
                <span className="text-sm font-semibold break-keep">{phase === "ready" ? c.ready : cup.grade ? cup.line : c.close(target.city.name[locale])}</span>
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
          {picking && <StageBar count={CATCH_STAGE_COUNT} current={run.stage} cleared={cleared} locale={locale} onSelect={start} />}
        </div>
      )}
      <p className="text-sm leading-relaxed text-muted-foreground">
        {c.safety}{" "}
        <a href={OFFICIAL_LINKS.safeKorea} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center font-medium text-primary underline underline-offset-4">{c.safetyLink}</a>
      </p>
    </section>
  );
}
