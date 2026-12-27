import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Maximize2, Minimize2, Pause, Play, RotateCcw, Shuffle, Trophy, Volume2, VolumeX } from "lucide-react";
import StageBar from "./StageBar";
import StageCount from "./StageCount";
import { Button } from "../ui/button";
import { Badge } from "../ui/badge";
import { useArcadePortal } from "../../lib/games/arcade-portal";
import { RETRO_8BIT_CUES, createCuePlayer, readMutedPref, writeMutedPref, type CoreCue, type CuePlayer } from "../../lib/games/game-audio";
import { createHaptics, readHapticsEnabled, type Haptics } from "../../lib/games/haptics";
import { useRunRecord } from "../../lib/games/use-run-record";
import { finaleLabel, loadClearedStages, markStageCleared, nextOpenStage } from "../../lib/games/stage-progress";
import { normalizeGameLocale } from "../../lib/games/game-text";
import {
  ASSETS, ASSET_IDS, FRACTIONS, HISTORY, LS_SLUG, LS_STAGES, STAGE_COUNT, TICKS,
  act, advance, blockReason, buildMarket, LS_VARIANTS, stageScenario, dailyScenario, equity, eventsAt, kstDay, movingAverage, newRun, newSeed, optionAsk, optionBid,
  packOpen, priceAt, randomScenario, returnBp, starsFor, visiblePatterns, type AssetId, type Market, type Run,
} from "../../lib/games/long-short";
import { checkNickname, kstWeek, type PublicEntry } from "../../lib/games/long-short-board";
import { LS_COPY, LS_PRO, type LsLocale } from "../../lib/games/long-short-text";
import type { Locale } from "../../lib/i18n";
import { pickVariant } from "../../lib/games/stage-variety";

const MUTE_KEY = "oiyo:long-short:muted";
const PID_KEY = "oiyo:long-short:pid";
const NAME_KEY = "oiyo:long-short:name";
const dailyBestKey = (day: string) => `oiyo:long-short:daily:${day}`;
const weekBestKey = (week: string) => `oiyo:long-short:free:${week}`;
const SPEEDS = [1, 2, 4] as const;
const BASE_MS = 1100;
const CW = 360;
const CH = 270;
const VISIBLE = 44;

function fill(text: string, ...args: Array<string | number>): string {
  return text.replace(/\{(\d+)\}/g, (_, i) => String(args[Number(i)] ?? ""));
}

function store(key: string, value?: string): string | null {
  try {
    if (value === undefined) return window.localStorage.getItem(key);
    window.localStorage.setItem(key, value);
  } catch {
    // storage blocked: the game still plays, it just won't remember
  }
  return value ?? null;
}

function playerId(): string {
  const saved = store(PID_KEY);
  if (saved && /^[a-f0-9]{16}$/.test(saved)) return saved;
  const bytes = new Uint8Array(8);
  crypto.getRandomValues(bytes);
  const pid = Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
  store(PID_KEY, pid);
  return pid;
}

/** Korean screens show a rise in red and a fall in blue, as Korean brokers do. */
function palette(locale: LsLocale) {
  const korean = locale === "ko";
  return {
    up: korean ? "#e03131" : "#2f9e44",
    down: korean ? "#1c7ed6" : "#e03131",
    upText: korean ? "text-destructive" : "text-success",
    downText: korean ? "text-info" : "text-destructive",
  };
}

function money(locale: LsLocale, v: number, compact = false): string {
  const tag = locale === "zh" ? "zh-CN" : locale;
  if (compact && Math.abs(v) >= 1_000_000) {
    return new Intl.NumberFormat(tag, { style: "currency", currency: "KRW", notation: "compact", maximumSignificantDigits: 4 }).format(v);
  }
  return new Intl.NumberFormat(tag, { style: "currency", currency: "KRW", maximumFractionDigits: 0 }).format(v);
}

function pct(bp: number): string {
  const v = bp / 100;
  return `${v > 0 ? "+" : ""}${v.toFixed(2)}%`;
}

type Mode = "free" | "daily" | "stage";
type Phase = "ready" | "live" | "paused" | "done";
type Note = { t: number; text: string; kind: "news" | "alert" };

export default function LongShortArena({ locale: pageLocale }: { locale?: string }) {
  const locale = normalizeGameLocale(pageLocale) as LsLocale;
  const c = LS_COPY[locale] ?? LS_COPY.en;
  const pro = LS_PRO[locale] ?? LS_PRO.en;
  const pal = palette(locale);
  const { isImmersive, containerRef, togglePortal } = useArcadePortal({ locale: locale as Locale });

  const [mode, setMode] = useState<Mode>("free");
  const [seed, setSeed] = useState(0);
  // stage-variety: which checked chart a stage play gets; re-dealt on every new try
  const [deal, setDeal] = useState(0);
  const [challenge, setChallenge] = useState<string | null>(null);
  const [week, setWeek] = useState(() => kstWeek());
  const [stage, setStage] = useState(0);
  const [cleared, setCleared] = useState<number[]>([]);
  const [day, setDay] = useState(() => kstDay());
  const [phase, setPhase] = useState<Phase>("ready");
  const [speed, setSpeed] = useState<(typeof SPEEDS)[number]>(1);
  const [asset, setAsset] = useState<AssetId>("chip");
  const [fracIdx, setFracIdx] = useState(1);
  const [levIdx, setLevIdx] = useState(0);
  const [notes, setNotes] = useState<Note[]>([]);
  const [flash, setFlash] = useState<Note | null>(null);
  const [, setVersion] = useState(0);
  const [muted, setMuted] = useState(false);
  const [board, setBoard] = useState<PublicEntry[] | null>(null);
  const [boardDown, setBoardDown] = useState(false);
  const [nick, setNick] = useState("");
  const [submit, setSubmit] = useState<{ state: "idle" | "sending" | "done" | "error"; text?: string }>({ state: "idle" });
  const [best, setBest] = useState<number | null>(null);

  const runRef = useRef<Run | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const cues = useRef<CuePlayer<CoreCue> | null>(null);
  const haptics = useRef<Haptics | null>(null);
  const rerender = useCallback(() => setVersion((v) => v + 1), []);

  // keyed so that picking a stage while on the daily market doesn't throw the open run away
  const marketKey = mode === "daily" ? `daily:${day}` : mode === "free" ? `free:${seed}` : `stage:${stage}:${deal}`;
  const market: Market = useMemo(() => {
    const [kind, value, ...rest] = marketKey.split(":");
    if (kind === "daily") return buildMarket(dailyScenario(value));
    if (kind === "free") return buildMarket(randomScenario(Number(value)));
    return buildMarket(stageScenario(Number(value), Number(rest[0]) || 0));
  }, [marketKey]);
  const run = runRef.current;
  const finished = phase === "done" && !!run;
  const finalBp = run ? returnBp(run) : 0;
  const spec = LS_STAGES[stage];

  useRunRecord(LS_SLUG, finished, run ? Math.round(equity(run) / 10_000) : 0, "score", mode === "daily" ? `daily-${day}` : mode === "free" ? "free" : `stage-${stage + 1}`);

  const sfx = useCallback((cue: CoreCue) => {
    cues.current?.play(cue);
    const h: Record<CoreCue, Parameters<Haptics["fire"]>[0]> = { tap: "tap", place: "place", success: "success", fail: "fail", combo: "combo", win: "win", lose: "fail" };
    haptics.current?.fire(h[cue]);
  }, []);

  const pushNote = useCallback((note: Note) => {
    setNotes((n) => [note, ...n].slice(0, 6));
    setFlash(note);
  }, []);

  const reset = useCallback(() => {
    runRef.current = newRun(market);
    setPhase("ready");
    setNotes([]);
    setFlash(null);
    setSubmit({ state: "idle" });
    for (const e of eventsAt(market, 0)) {
      const name = e.asset === "all" ? "" : (LS_COPY[locale] ?? LS_COPY.en).assets[e.asset].name;
      setNotes((n) => [{ t: 0, text: fill((LS_COPY[locale] ?? LS_COPY.en).events[e.kind], name), kind: "news" as const }, ...n]);
    }
    rerender();
  }, [market, locale, rerender]);

  useEffect(() => reset(), [reset]);
  useEffect(() => setDeal(pickVariant(LS_VARIANTS[stage])), [stage]);

  useEffect(() => {
    const done = loadClearedStages(LS_SLUG, STAGE_COUNT);
    setCleared(done);
    setStage(nextOpenStage(done, STAGE_COUNT));
    const mu = readMutedPref(MUTE_KEY);
    setMuted(mu);
    cues.current = createCuePlayer({ cues: RETRO_8BIT_CUES, muted: mu });
    haptics.current = createHaptics({ enabled: readHapticsEnabled() });
    setNick(store(NAME_KEY) ?? "");
    setSeed(newSeed());
    return () => cues.current?.close();
  }, []);

  const bestKey = mode === "daily" ? dailyBestKey(day) : mode === "free" ? weekBestKey(week) : null;
  useEffect(() => {
    if (!bestKey) return;
    const raw = store(bestKey);
    setBest(raw !== null && Number.isFinite(Number(raw)) ? Number(raw) : null);
  }, [bestKey]);

  const loadBoard = useCallback(async () => {
    if (mode === "stage") return;
    try {
      const res = await fetch(mode === "free" ? `/api/market-board?mode=free&week=${week}` : `/api/market-board?day=${day}`);
      if (!res.ok) throw new Error(String(res.status));
      const body = (await res.json()) as { entries?: PublicEntry[] };
      setBoard(Array.isArray(body.entries) ? body.entries : []);
      setBoardDown(false);
    } catch {
      setBoardDown(true);
    }
  }, [day, week, mode]);

  useEffect(() => {
    setBoard(null);
    void loadBoard();
  }, [loadBoard]);

  // the clock: one candle per tick while live
  useEffect(() => {
    if (phase !== "live") return;
    const id = window.setInterval(() => {
      const r = runRef.current;
      if (!r || r.over) return;
      const liqBefore = r.log.length;
      advance(r);
      const cc = LS_COPY[locale] ?? LS_COPY.en;
      for (const entry of r.log.slice(liqBefore)) {
        if (entry.kind === "liquidated") {
          pushNote({ t: r.t, text: fill(cc.liquidated, cc.assets[entry.asset].name), kind: "alert" });
          sfx("fail");
        }
      }
      for (const e of eventsAt(r.market, r.t)) {
        const name = e.asset === "all" ? "" : cc.assets[e.asset].name;
        pushNote({ t: r.t, text: fill(cc.events[e.kind], name), kind: "news" });
        sfx("combo");
      }
      if (r.over) {
        setPhase("done");
        const bp = returnBp(r);
        if (mode === "stage") {
          if (starsFor(bp, LS_STAGES[stage].goalBp) >= 1) {
            setCleared(markStageCleared(LS_SLUG, stage, STAGE_COUNT));
            sfx("win");
          } else sfx("lose");
        } else {
          const key = mode === "free" ? weekBestKey(week) : dailyBestKey(day);
          const prev = store(key);
          if (prev === null || bp > Number(prev)) {
            store(key, String(bp));
            setBest(bp);
          }
          sfx(bp > 0 ? "win" : "lose");
        }
      }
      rerender();
    }, BASE_MS / speed);
    return () => window.clearInterval(id);
  }, [phase, speed, locale, mode, stage, day, week, pushNote, rerender, sfx]);

  useEffect(() => {
    if (!flash) return;
    const id = window.setTimeout(() => setFlash(null), 2600);
    return () => window.clearTimeout(id);
  }, [flash]);

  // the chart
  useEffect(() => {
    const canvas = canvasRef.current;
    const r = runRef.current;
    if (!canvas || !r) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    if (canvas.width !== CW * dpr) {
      canvas.width = CW * dpr;
      canvas.height = CH * dpr;
    }
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const dark = document.documentElement.classList.contains("dark");
    ctx.fillStyle = dark ? "#101418" : "#fbfcfd";
    ctx.fillRect(0, 0, CW, CH);

    const all = r.market.candles[asset];
    const end = HISTORY - 1 + r.t;
    const start = Math.max(0, end - VISIBLE + 1);
    const shown = all.slice(start, end + 1);
    const pos = r.positions[asset];
    let lo = Math.min(...shown.map((k) => k.l));
    let hi = Math.max(...shown.map((k) => k.h));
    if (pos) {
      lo = Math.min(lo, pos.entry);
      hi = Math.max(hi, pos.entry);
      if (pos.liq > lo - (hi - lo) * 0.5 && pos.liq < hi + (hi - lo) * 0.5) {
        lo = Math.min(lo, pos.liq);
        hi = Math.max(hi, pos.liq);
      }
    }
    const pad = (hi - lo) * 0.08 || hi * 0.01;
    lo -= pad;
    hi += pad;
    const left = 6;
    const right = CW - 58;
    const top = 8;
    const bottom = CH - 62; // price panel; volume sits below it
    const volTop = CH - 54;
    const volBottom = CH - 16;
    const y = (v: number) => bottom - ((v - lo) / (hi - lo)) * (bottom - top);
    const step = (right - left) / VISIBLE;

    // grid and price scale
    ctx.strokeStyle = dark ? "#2a3138" : "#e9ecef";
    ctx.fillStyle = dark ? "#8b949e" : "#868e96";
    ctx.font = "10px system-ui, sans-serif";
    ctx.lineWidth = 1;
    for (let i = 0; i <= 4; i++) {
      const v = lo + ((hi - lo) * i) / 4;
      const yy = Math.round(y(v)) + 0.5;
      ctx.beginPath();
      ctx.moveTo(left, yy);
      ctx.lineTo(right, yy);
      ctx.stroke();
      ctx.fillText(money(locale, v, true), right + 4, yy + 3);
    }
    // where the market opened for the player
    const openIdx = HISTORY - 1 - start;
    if (openIdx >= 0 && openIdx < shown.length) {
      const xx = left + openIdx * step + step / 2;
      ctx.setLineDash([2, 3]);
      ctx.beginPath();
      ctx.moveTo(xx, top);
      ctx.lineTo(xx, bottom);
      ctx.stroke();
      ctx.setLineDash([]);
    }
    // event markers
    for (const e of r.market.scenario.events) {
      if (e.t > r.t || (e.asset !== asset && e.asset !== "all")) continue;
      const idx = HISTORY - 1 + e.t - start;
      if (idx < 0 || idx >= shown.length) continue;
      ctx.fillStyle = "#f59f00";
      ctx.beginPath();
      ctx.arc(left + idx * step + step / 2, CH - 7, 3, 0, Math.PI * 2);
      ctx.fill();
    }
    // volume bars, scaled to the visible window
    const vMax = Math.max(1, ...shown.map((k) => k.v));
    ctx.globalAlpha = 0.55;
    shown.forEach((k, i) => {
      const h = (k.v / vMax) * (volBottom - volTop);
      ctx.fillStyle = k.c >= k.o ? pal.up : pal.down;
      ctx.fillRect(left + i * step + step * 0.18, volBottom - h, step * 0.64, h);
    });
    ctx.globalAlpha = 1;
    ctx.fillStyle = dark ? "#8b949e" : "#868e96";
    ctx.fillText(pro.volume, right + 4, volTop + 9);
    // candles
    shown.forEach((k, i) => {
      const x = left + i * step;
      const color = k.c >= k.o ? pal.up : pal.down;
      ctx.strokeStyle = color;
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.moveTo(Math.round(x + step / 2) + 0.5, y(k.h));
      ctx.lineTo(Math.round(x + step / 2) + 0.5, y(k.l));
      ctx.stroke();
      const bodyTop = y(Math.max(k.o, k.c));
      const bodyH = Math.max(1, Math.abs(y(k.o) - y(k.c)));
      ctx.fillRect(x + step * 0.18, bodyTop, step * 0.64, bodyH);
    });
    // 5 and 20 candle moving averages
    const mas: Array<[number, string]> = [[5, "#f08c00"], [20, "#7048e8"]];
    for (const [n, color] of mas) {
      const ma = movingAverage(all.slice(0, end + 1), n).slice(start);
      ctx.strokeStyle = color;
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      let pen = false;
      ma.forEach((v, i) => {
        if (v === null || v < lo || v > hi) {
          pen = false;
          return;
        }
        const xx = left + i * step + step / 2;
        if (pen) ctx.lineTo(xx, y(v));
        else ctx.moveTo(xx, y(v));
        pen = true;
      });
      ctx.stroke();
      ctx.lineWidth = 1;
    }
    ctx.font = "9px system-ui, sans-serif";
    ctx.fillStyle = "#f08c00";
    ctx.fillText("MA5", left + 2, top + 8);
    ctx.fillStyle = "#7048e8";
    ctx.fillText("MA20", left + 26, top + 8);
    ctx.font = "10px system-ui, sans-serif";
    const line = (v: number, color: string, label: string, dash: number[]) => {
      if (v < lo || v > hi) return;
      const yy = Math.round(y(v)) + 0.5;
      ctx.strokeStyle = color;
      ctx.setLineDash(dash);
      ctx.beginPath();
      ctx.moveTo(left, yy);
      ctx.lineTo(right, yy);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = color;
      ctx.fillRect(right + 1, yy - 7, CW - right - 1, 14);
      ctx.fillStyle = "#fff";
      ctx.fillText(label, right + 4, yy + 3);
    };
    if (pos) {
      line(pos.entry, "#7048e8", money(locale, pos.entry, true), [4, 3]);
      line(pos.liq, "#f76707", "LIQ", [1, 2]);
    }
    const last = shown[shown.length - 1];
    line(last.c, last.c >= last.o ? pal.up : pal.down, money(locale, last.c, true), []);
  });

  const toggleMute = () => {
    const nx = !muted;
    setMuted(nx);
    cues.current?.setMuted(nx);
    writeMutedPref(MUTE_KEY, nx);
  };

  const doAct = (op: "long" | "short" | "close" | "call" | "put" | "sell", target: AssetId, arg: number) => {
    const r = runRef.current;
    if (!r) return;
    if (act(r, op, target, arg)) {
      sfx(op === "close" || op === "sell" ? "success" : "place");
      rerender();
    }
  };

  const startOrPause = () => {
    if (phase === "ready" || phase === "paused") {
      setPhase("live");
      sfx("tap");
    } else if (phase === "live") setPhase("paused");
  };

  const switchMode = (m: Mode) => {
    setMode(m);
    setDay(kstDay());
    setWeek(kstWeek());
  };

  /** Free mode deals a new chart; the other modes replay theirs. */
  const again = () => {
    if (mode === "free") {
      setChallenge(null);
      setSeed(newSeed());
    } else if (mode === "stage") {
      const next = pickVariant(LS_VARIANTS[stage]);
      if (next === deal) reset();
      else setDeal(next);
    } else reset();
  };

  const tryChart = (e: PublicEntry) => {
    if (e.seed === undefined) return;
    setMode("free");
    setWeek(kstWeek());
    setChallenge(e.name);
    setSeed(e.seed);
    containerRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  const sendScore = async () => {
    const r = runRef.current;
    if (!r || !r.over) return;
    const checked = checkNickname(nick);
    if (!checked.ok) {
      setSubmit({ state: "error", text: c.badName });
      return;
    }
    store(NAME_KEY, checked.name);
    setSubmit({ state: "sending" });
    try {
      const res = await fetch("/api/market-board", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(mode === "free"
          ? { mode: "free", week, seed, name: checked.name, pid: playerId(), actions: r.actions }
          : { day, name: checked.name, pid: playerId(), actions: r.actions }),
      });
      const body = (await res.json().catch(() => ({}))) as { error?: string; rank?: number | null; entries?: PublicEntry[] };
      if (!res.ok) {
        setSubmit({ state: "error", text: body.error === "bad_name" ? c.badName : body.error === "budget_exhausted" ? c.busy : c.boardOff });
        return;
      }
      if (Array.isArray(body.entries)) setBoard(body.entries);
      setSubmit({ state: "done", text: body.rank ? fill(c.submitted, body.rank) : c.notTop });
      if (body.rank) sfx("win");
    } catch {
      setSubmit({ state: "error", text: c.boardOff });
    }
  };

  if (!run) return null;
  const eq = equity(run);
  const bpNow = returnBp(run);
  const price = priceAt(run.market, asset, run.t);
  const open = priceAt(run.market, asset, 0);
  const move = Math.round((price / open - 1) * 10000);
  const pos = run.positions[asset];
  const levels = ASSETS[asset].levels;
  const openArg = packOpen(fracIdx, Math.min(levIdx, levels.length - 1));
  const longWhy = blockReason(run, "long", asset, openArg);
  const callWhy = blockReason(run, "call", asset, fracIdx);
  const callAsk = run.t < TICKS ? optionAsk(run, asset, "call") : null;
  const putAsk = run.t < TICKS ? optionAsk(run, asset, "put") : null;
  const whyText = (w: ReturnType<typeof blockReason>) => (w === "busy" ? c.why.busy : w === "cash" ? c.why.cash : w === "late" ? c.why.late : w === "full" ? c.why.full : null);
  const tone = (v: number) => (v > 0 ? pal.upText : v < 0 ? pal.downText : "text-muted-foreground");
  const stars = mode === "stage" ? starsFor(finalBp, spec.goalBp) : 0;
  const revealed = finished ? visiblePatterns(run.market.scenario) : [];
  const boardTitle = mode === "free" ? pro.boardFree : pro.boardDaily;

  return (
    <div
      ref={containerRef}
      data-game={LS_SLUG}
      className={isImmersive ? "arcade-shell fixed inset-0 z-50 flex h-dvh w-screen flex-col gap-2 overflow-y-auto overscroll-none bg-background p-3" : "mx-auto w-full max-w-xl space-y-2"}
    >
      <div className="grid grid-cols-3 gap-1 rounded-lg border border-border p-1" role="tablist">
        {(["free", "daily", "stage"] as const).map((m) => (
          <Button key={m} role="tab" aria-selected={mode === m} variant={mode === m ? "default" : "ghost"} className="h-auto min-h-11" onClick={() => switchMode(m)}>
            {m === "free" ? <Shuffle className="size-4" /> : m === "daily" ? <Trophy className="size-4" /> : null}
            <span className="whitespace-normal text-xs leading-tight sm:text-sm">{m === "free" ? pro.modeFree : m === "daily" ? c.modeDaily : c.modeStage}</span>
          </Button>
        ))}
      </div>

      <div className="flex min-h-16 flex-wrap content-start items-center gap-1.5">
        <Badge variant="secondary">{mode === "daily" ? fill(c.day, day) : mode === "free" ? `${pro.modeFree} #${seed.toString(36).toUpperCase()}` : `${stage + 1}. ${c.stageNames[stage]}`}</Badge>
        <Badge variant="outline">{fill(c.candle, run.t, TICKS)}</Badge>
        <Badge variant="outline">
          <span>{c.equity} {money(locale, eq)}</span>
        </Badge>
        <Badge variant="outline"><span className={tone(bpNow)}>{pct(bpNow)}</span></Badge>
        {mode === "stage" ? <Badge variant="outline">{fill(c.goal, pct(spec.goalBp))}</Badge> : null}
        {mode !== "stage" && best !== null ? <Badge variant="outline">{fill(mode === "free" ? pro.myBestWeek : c.myBest, pct(best))}</Badge> : null}
        <div className="ml-auto flex shrink-0 gap-1">
          <Button variant="ghost" size="icon" className="size-11" onClick={again} aria-label={mode === "free" ? pro.newChart : c.again}>
            {mode === "free" ? <Shuffle className="size-5" /> : <RotateCcw className="size-5" />}
          </Button>
          <Button variant="ghost" size="icon" className="size-11" onClick={toggleMute} aria-label={muted ? c.unmute : c.mute}>
            {muted ? <VolumeX className="size-5" /> : <Volume2 className="size-5" />}
          </Button>
          <Button variant="ghost" size="icon" className="size-11" onClick={togglePortal} aria-label={isImmersive ? c.exitFull : c.full}>
            {isImmersive ? <Minimize2 className="size-5" /> : <Maximize2 className="size-5" />}
          </Button>
        </div>
      </div>

      {mode === "stage" ? <p className="text-sm text-muted-foreground">{c.stageHints[stage]}</p> : null}
      {mode === "free" && challenge ? <p className="text-sm text-muted-foreground">{fill(pro.challengeOn, challenge)}</p> : null}

      <div className="grid grid-cols-3 gap-1" role="tablist">
        {ASSET_IDS.map((id) => {
          const p = priceAt(run.market, id, run.t);
          const m = Math.round((p / priceAt(run.market, id, 0) - 1) * 10000);
          const held = !!run.positions[id] || run.options.some((o) => o.asset === id);
          return (
            <Button key={id} role="tab" aria-selected={asset === id} variant={asset === id ? "secondary" : "outline"} className="h-auto min-h-14" onClick={() => setAsset(id)}>
              <span className="flex w-full flex-col items-start py-1 text-left">
                <span className="text-xs font-semibold">{c.assets[id].name}{held ? " •" : ""}</span>
                <span className="text-xs text-muted-foreground">{ASSETS[id].ticker}</span>
                <span className={`text-xs ${tone(m)}`}>{pct(m)}</span>
              </span>
            </Button>
          );
        })}
      </div>

      <div className="relative">
        <canvas ref={canvasRef} className="block h-auto w-full rounded-xl border border-border" aria-label={`${c.assets[asset].name} ${money(locale, price)} ${pct(move)}`} />
        {flash ? (
          <div className="pointer-events-none absolute inset-x-3 top-2 text-center" aria-live="polite">
            <span className={`inline-block rounded-lg px-3 py-1 text-sm font-bold shadow ${flash.kind === "alert" ? "bg-destructive text-destructive-foreground" : "bg-warning text-foreground"}`}>
              {flash.kind === "news" ? `${c.news} · ` : ""}{flash.text}
            </span>
          </div>
        ) : null}
        {finished ? (
          <div className="absolute inset-x-3 top-6 space-y-2 rounded-lg border border-primary/40 bg-background/95 p-3 text-center" role="status">
            <p className="text-lg font-bold">{c.done}</p>
            <p className="text-sm">{fill(c.final, money(locale, eq))}</p>
            <p className={`text-2xl font-bold ${tone(finalBp)}`}>{pct(finalBp)}</p>
            {mode === "stage" ? (
              <>
                <p className="text-sm">{stars >= 1 ? c.cleared : c.failed} · {fill(c.goal, pct(spec.goalBp))}</p>
                <p className="text-2xl tracking-widest text-warning" aria-label={`${stars}/3`}>{"★".repeat(stars)}{"☆".repeat(3 - stars)}</p>
              </>
            ) : null}
            <div className="grid grid-cols-2 gap-2">
              <Button variant="outline" className="min-h-12" onClick={again}>
                {mode === "free" ? <Shuffle className="size-4" /> : <RotateCcw className="size-4" />}
                <span>{mode === "free" ? pro.newChart : c.again}</span>
              </Button>
              {mode === "stage" ? (
                <Button className="min-h-12" disabled={stars < 1} onClick={() => setStage(stage >= STAGE_COUNT - 1 ? 0 : stage + 1)}>
                  <span>{stage >= STAGE_COUNT - 1 ? finaleLabel(locale) : c.next}</span>
                </Button>
              ) : (
                <Button className="min-h-12" onClick={() => document.getElementById("ls-board")?.scrollIntoView({ behavior: "smooth" })}>
                  <Trophy className="size-4" />
                  <span>{boardTitle}</span>
                </Button>
              )}
            </div>
          </div>
        ) : null}
      </div>

      <div className="flex items-center gap-2">
        <Button className="min-h-12 flex-1" variant={phase === "live" ? "outline" : "default"} disabled={phase === "done"} onClick={startOrPause}>
          {phase === "live" ? <Pause className="size-4" /> : <Play className="size-4" />}
          <span>{phase === "ready" ? c.start : phase === "live" ? c.pause : phase === "done" ? c.done : c.resume}</span>
        </Button>
        <div className="flex gap-1" role="group" aria-label={c.speed}>
          {SPEEDS.map((s) => (
            <Button key={s} variant={speed === s ? "secondary" : "ghost"} className="min-h-12 min-w-11" onClick={() => setSpeed(s)} aria-pressed={speed === s}>
              <span>{s}x</span>
            </Button>
          ))}
        </div>
      </div>

      <section className="space-y-2 rounded-lg border border-border p-2" aria-label={c.assets[asset].name}>
        <div className="flex items-baseline justify-between gap-2">
          <p className="font-semibold">{c.assets[asset].name} <span className="text-xs text-muted-foreground">{c.assets[asset].kind}</span></p>
          <p className={`font-mono text-sm ${tone(move)}`}>{money(locale, price)}</p>
        </div>
        <p className="text-xs text-muted-foreground">{c.cash} {money(locale, run.cash)}</p>

        <div className="space-y-1">
          <p className="text-xs text-muted-foreground">{c.size}</p>
          <div className="grid grid-cols-3 gap-1">
            {FRACTIONS.map((f, i) => (
              <Button key={f} variant={fracIdx === i ? "secondary" : "outline"} className="min-h-11" aria-pressed={fracIdx === i} onClick={() => setFracIdx(i)}>
                <span>{Math.round(f * 100)}%</span>
              </Button>
            ))}
          </div>
          <p className="text-xs text-muted-foreground">{c.lev}</p>
          <div className="grid grid-cols-3 gap-1">
            {levels.map((lv, i) => (
              <Button key={lv} variant={Math.min(levIdx, levels.length - 1) === i ? "secondary" : "outline"} className="min-h-11" aria-pressed={levIdx === i} onClick={() => setLevIdx(i)}>
                <span>{lv}x</span>
              </Button>
            ))}
          </div>
        </div>

        {pos ? (
          <div className="space-y-1 rounded-md bg-muted p-2 text-sm">
            <p className="font-semibold">{c.position}: {pos.side === 1 ? "LONG" : "SHORT"} {pos.lev}x</p>
            <p className="text-xs">{fill(c.entry, money(locale, pos.entry))} · {fill(c.liq, money(locale, pos.liq))}</p>
            <p className={`text-xs ${tone(pos.side * (price - pos.entry))}`}>{fill(c.pnl, money(locale, pos.side * pos.qty * (price - pos.entry)))}</p>
            <Button variant="outline" className="min-h-11 w-full" disabled={phase === "done"} onClick={() => doAct("close", asset, 0)}>
              <span>{c.close}</span>
            </Button>
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-2">
            <Button className="min-h-12" disabled={longWhy !== null} onClick={() => doAct("long", asset, openArg)}>
              <span>{c.long}</span>
            </Button>
            <Button variant="secondary" className="min-h-12" disabled={longWhy !== null} onClick={() => doAct("short", asset, openArg)}>
              <span>{c.short}</span>
            </Button>
          </div>
        )}
        {!pos && whyText(longWhy) ? <p className="text-xs text-muted-foreground">{whyText(longWhy)}</p> : null}

        <div className="grid grid-cols-2 gap-2">
          <Button variant="outline" className="h-auto min-h-12" disabled={callWhy !== null} onClick={() => doAct("call", asset, fracIdx)}>
            <span className="flex flex-col items-center py-1">
              <span>{c.call}</span>
              {callAsk ? <span className="text-xs text-muted-foreground">{fill(c.strike, money(locale, callAsk.strike, true))}</span> : null}
            </span>
          </Button>
          <Button variant="outline" className="h-auto min-h-12" disabled={callWhy !== null} onClick={() => doAct("put", asset, fracIdx)}>
            <span className="flex flex-col items-center py-1">
              <span>{c.put}</span>
              {putAsk ? <span className="text-xs text-muted-foreground">{fill(c.strike, money(locale, putAsk.strike, true))}</span> : null}
            </span>
          </Button>
        </div>
        {whyText(callWhy) && !whyText(longWhy) ? <p className="text-xs text-muted-foreground">{whyText(callWhy)}</p> : null}
        {callAsk ? <p className="text-xs text-muted-foreground">{fill(c.premium, money(locale, callAsk.unit))} (CALL) · {fill(c.premium, money(locale, putAsk?.unit ?? 0))} (PUT)</p> : null}

        {run.options.length > 0 ? (
          <div className="space-y-1">
            <p className="text-xs font-semibold">{c.options}</p>
            {run.options.map((o) => {
              const bid = optionBid(run, o);
              return (
                <div key={o.id} className="flex items-center justify-between gap-2 rounded-md bg-muted px-2 py-1 text-xs">
                  <span>{ASSETS[o.asset].ticker} {o.type.toUpperCase()} {money(locale, o.strike, true)}</span>
                  <span className={tone(bid - o.cost)}>{money(locale, bid)}</span>
                  <Button variant="ghost" className="min-h-11" disabled={phase === "done"} onClick={() => doAct("sell", o.asset, o.id)}>
                    <span>{c.sell}</span>
                  </Button>
                </div>
              );
            })}
          </div>
        ) : null}
      </section>

      <section className="space-y-1 rounded-lg border border-border p-2" aria-label={c.news} aria-live="polite">
        <p className="text-xs font-semibold">{c.news}</p>
        {notes.length === 0 ? <p className="text-xs text-muted-foreground">{c.noNews}</p> : null}
        {notes.map((n, i) => (
          <p key={`${n.t}-${i}`} className={`text-xs ${n.kind === "alert" ? "text-destructive" : ""}`}>
            <span className="text-muted-foreground">D+{n.t}</span> {n.text}
          </p>
        ))}
      </section>

      {finished && revealed.length > 0 ? (
        <section className="space-y-1 rounded-lg border border-border p-2" aria-label={pro.patternsTitle}>
          <p className="text-xs font-semibold">{pro.patternsTitle}</p>
          {revealed.map((p) => (
            <p key={`${p.asset}-${p.from}`} className="text-xs">
              <span className="text-muted-foreground">{ASSETS[p.asset].ticker}</span> {pro.patternNames[p.kind]}{" "}
              <span className="text-muted-foreground">D{p.from >= 0 ? "+" : ""}{p.from}~D+{p.to}</span>
            </p>
          ))}
        </section>
      ) : null}

      {mode !== "stage" ? (
        <section id="ls-board" className="space-y-2 rounded-lg border border-border p-2" aria-label={boardTitle}>
          <div className="flex items-center justify-between gap-2">
            <p className="font-semibold">{boardTitle}</p>
            <Badge variant="outline">{mode === "free" ? fill(pro.week, week) : day}</Badge>
          </div>
          {finished ? (
            <div className="space-y-1">
              <label className="block text-xs text-muted-foreground" htmlFor="ls-nick">{c.nick}</label>
              <div className="flex gap-2">
                <input
                  id="ls-nick"
                  value={nick}
                  maxLength={12}
                  autoComplete="nickname"
                  onChange={(e) => setNick(e.target.value)}
                  className="min-h-11 flex-1 rounded-md border border-input bg-background px-3 text-base"
                />
                <Button className="min-h-11" disabled={submit.state === "sending" || submit.state === "done"} onClick={() => void sendScore()}>
                  <span>{c.submit}</span>
                </Button>
              </div>
              {submit.text ? <p className={`text-xs ${submit.state === "error" ? "text-destructive" : "text-success"}`} role="status">{submit.text}</p> : null}
            </div>
          ) : null}
          {boardDown ? <p className="text-xs text-muted-foreground">{c.boardOff}</p> : null}
          {board && board.length === 0 && !boardDown ? <p className="text-xs text-muted-foreground">{c.boardEmpty}</p> : null}
          {board && board.length > 0 ? (
            <ol className="space-y-0.5">
              {board.map((e, i) => (
                <li key={`${e.name}-${e.tag}`} className="flex items-center justify-between gap-2 rounded px-1 text-sm odd:bg-muted">
                  <span className="w-7 text-right font-mono text-xs text-muted-foreground">{i + 1}</span>
                  <span className="flex-1 truncate">{e.name}<span className="text-xs text-muted-foreground">#{e.tag}</span></span>
                  {e.n !== undefined ? <span className="hidden text-xs text-muted-foreground sm:inline">{fill(pro.trades, e.n)}</span> : null}
                  <span className={`font-mono ${tone(e.bp)}`}>{pct(e.bp)}</span>
                  {mode === "free" && e.seed !== undefined ? (
                    <Button variant="ghost" className="min-h-11" onClick={() => tryChart(e)} aria-label={`${pro.challenge}: ${e.name}`}>
                      <span className="text-xs">{pro.challenge}</span>
                    </Button>
                  ) : null}
                </li>
              ))}
            </ol>
          ) : null}
        </section>
      ) : (
        <details className="rounded-lg border border-border p-2" open>
          <summary className="min-h-11 cursor-pointer py-2 text-sm font-medium">{c.stages}<StageCount count={STAGE_COUNT} current={stage} cleared={cleared} /></summary>
          <div className="pt-2">
            <StageBar count={STAGE_COUNT} current={stage} cleared={cleared} locale={locale} onSelect={(i) => setStage(i)} />
          </div>
        </details>
      )}

      {mode === "free" ? <p className="text-xs text-muted-foreground">{pro.freeHelp}</p> : null}
      <p className="text-xs text-muted-foreground">{c.help}</p>
      <p className="rounded-md border border-border p-2 text-xs text-muted-foreground">{c.disclaimer}</p>
    </div>
  );
}
