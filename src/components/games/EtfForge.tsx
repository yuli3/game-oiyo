import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { CalendarClock, Lock, Play, Star, Trophy, Zap } from "lucide-react";
import { Button } from "../ui/button";
import { Badge } from "../ui/badge";
import { normalizeGameLocale } from "../../lib/games/game-text";
import { checkNickname } from "../../lib/games/long-short-board";
import type { LsLocale } from "../../lib/games/long-short-text";
import { NAME_KEY, fill, palette, pct, playerId, store } from "../../lib/games/long-short-ui";
import {
  ASSET_COUNT, EQUAL_INDEX, ETF_ASSET_IDS, ETF_MISSIONS, ETF_SLUG, ETF_SPECS, MISSION_DAYS, WEIGHT_MAX, WEIGHT_STEP,
  backtest, missionResult, missionSeries, weightIssue,
  type ForgeState, type MissionResult, type Weights,
} from "../../lib/games/etf-forge";
import { EF_COPY } from "../../lib/games/etf-forge-text";
import { recordResult } from "../../lib/games/records";

const STARS_KEY = "oiyo:etf-forge:stars";
const DRAFT_KEY = "oiyo:etf-forge:draft";
const ETF_NAME_KEY = "oiyo:etf-forge:name";
const INDEX_LINE = "#868e96";
/** The site's primary colour, so the ETF line matches its legend swatch in both themes. */
function myLine(): string {
  try {
    return getComputedStyle(document.documentElement).getPropertyValue("--primary").trim() || "#2f9e44";
  } catch {
    return "#2f9e44";
  }
}
const EMPTY: Weights = new Array(ASSET_COUNT).fill(0);

function msToKstMidnight(now: number): number {
  const kst = now + 9 * 3600_000;
  return 24 * 3600_000 - (kst % (24 * 3600_000));
}

function clock(ms: number): string {
  const s = Math.max(0, Math.floor(ms / 1000));
  const two = (n: number) => String(n).padStart(2, "0");
  return `${two(Math.floor(s / 3600))}:${two(Math.floor((s % 3600) / 60))}:${two(s % 60)}`;
}

function readJson<T>(key: string, fallback: T): T {
  try {
    const raw = store(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

/** Value curves (starting at 1) on a canvas; `slots` keeps the x scale fixed while a run plays out. */
function drawCurves(canvas: HTMLCanvasElement, curves: Array<{ values: number[]; color: string; width: number }>, slots: number): void {
  const W = 360;
  const H = 170;
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  canvas.width = W * dpr;
  canvas.height = H * dpr;
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, W, H);
  const all = curves.flatMap((c) => c.values).concat(1);
  const lo = Math.min(...all);
  const hi = Math.max(...all);
  const pad = Math.max(0.01, (hi - lo) * 0.12);
  const left = 6;
  const right = W - 52;
  const top = 8;
  const bottom = H - 8;
  const x = (i: number) => left + (i / Math.max(1, slots)) * (right - left);
  const y = (v: number) => bottom - ((v - (lo - pad)) / (hi - lo + pad * 2)) * (bottom - top);
  ctx.strokeStyle = "rgba(134,142,150,0.5)";
  ctx.setLineDash([4, 4]);
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(left, y(1));
  ctx.lineTo(right, y(1));
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.font = "11px sans-serif";
  ctx.fillStyle = "#868e96";
  ctx.fillText("0%", right + 4, y(1) + 4);
  for (const curve of curves) {
    if (curve.values.length < 2) continue;
    ctx.strokeStyle = curve.color;
    ctx.lineWidth = curve.width;
    ctx.lineJoin = "round";
    ctx.beginPath();
    curve.values.forEach((v, i) => (i === 0 ? ctx.moveTo(x(i), y(v)) : ctx.lineTo(x(i), y(v))));
    ctx.stroke();
    const last = curve.values[curve.values.length - 1];
    ctx.fillStyle = curve.color;
    ctx.fillText(pct(Math.round((last - 1) * 10000)), right + 4, Math.max(12, Math.min(H - 4, y(last) + 4)));
  }
}

export default function EtfForge({ locale: pageLocale }: { locale?: string }) {
  const locale = normalizeGameLocale(pageLocale) as LsLocale;
  const c = EF_COPY[locale] ?? EF_COPY.en;
  const pal = palette(locale);
  const tone = (v: number) => (v > 0 ? pal.upText : v < 0 ? pal.downText : "text-muted-foreground");

  const [mode, setMode] = useState<"mission" | "league">("mission");
  const [weights, setWeights] = useState<Weights>(EMPTY);
  const [stars, setStars] = useState<number[]>(() => new Array(ETF_MISSIONS.length).fill(0));
  const [stage, setStage] = useState(1);
  const [run, setRun] = useState<{ day: number; result: MissionResult; index: number[] } | null>(null);

  const [data, setData] = useState<ForgeState | null>(null);
  const [down, setDown] = useState(false);
  const [etfName, setEtfName] = useState("");
  const [nick, setNick] = useState("");
  const [note, setNote] = useState<{ kind: "ok" | "error"; text: string } | null>(null);
  const [sending, setSending] = useState(false);
  const [left, setLeft] = useState<number | null>(null);

  const chart = useRef<HTMLCanvasElement | null>(null);

  const load = useCallback(async () => {
    try {
      const res = await fetch(`/api/etf-forge?pid=${playerId()}`);
      if (!res.ok) throw new Error(String(res.status));
      const body = (await res.json()) as ForgeState;
      if (!body.ok) throw new Error("unbound");
      setData(body);
      setDown(false);
      if (body.mine?.etf) setEtfName((v) => v || body.mine!.etf);
    } catch {
      setDown(true);
    }
  }, []);

  useEffect(() => {
    const saved = readJson<number[]>(STARS_KEY, []);
    if (Array.isArray(saved)) {
      const next = ETF_MISSIONS.map((_, i) => (Number.isInteger(saved[i]) ? Math.max(0, Math.min(3, saved[i])) : 0));
      setStars(next);
      const firstOpen = next.findIndex((s) => s === 0);
      setStage(firstOpen < 0 ? ETF_MISSIONS.length : firstOpen + 1);
    }
    const draft = readJson<number[]>(DRAFT_KEY, []);
    if (Array.isArray(draft) && draft.length === ASSET_COUNT && draft.every((w) => Number.isInteger(w) && w >= 0 && w <= WEIGHT_MAX && w % WEIGHT_STEP === 0)) setWeights(draft);
    setNick(store(NAME_KEY) ?? "");
    setEtfName(store(ETF_NAME_KEY) ?? "");
  }, []);

  useEffect(() => {
    if (mode === "league" && !data && !down) void load();
  }, [mode, data, down, load]);

  // countdown to the next revealed day; reload when the day turns
  useEffect(() => {
    if (mode !== "league") return;
    const tick = () => {
      const ms = msToKstMidnight(Date.now());
      setLeft(ms);
      if (ms > 24 * 3600_000 - 1500) void load();
    };
    tick();
    const id = window.setInterval(tick, 1000);
    return () => window.clearInterval(id);
  }, [mode, load]);

  const mission = ETF_MISSIONS[stage - 1];
  const total = weights.reduce((a, b) => a + b, 0);
  const issue = weightIssue(weights);
  const running = run !== null && run.day < MISSION_DAYS;
  const done = run !== null && run.day >= MISSION_DAYS;

  const leagueSeries = useMemo(() => (data ? data.history.map((h) => h.r) : []), [data]);
  const preview = useMemo(() => (mode === "league" && !issue && leagueSeries.length ? backtest(weights, leagueSeries) : null), [mode, issue, weights, leagueSeries]);
  const previewIndex = useMemo(() => (leagueSeries.length ? backtest(EQUAL_INDEX, leagueSeries) : null), [leagueSeries]);

  /** Each asset's own compounded return over the series on screen (league: last 30 days; mission: after the run). */
  const assetBp = useMemo(() => {
    const series = mode === "league" ? leagueSeries : done ? missionSeries(mission) : [];
    if (!series.length) return null;
    return ETF_ASSET_IDS.map((_, i) => Math.round((series.reduce((v, day) => v * (1 + day[i] / 10000), 1) - 1) * 10000));
  }, [mode, leagueSeries, done, mission]);

  // the mission run plays out one day at a time
  useEffect(() => {
    if (!run || run.day >= MISSION_DAYS) return;
    const id = window.setTimeout(() => setRun((r) => (r ? { ...r, day: r.day + 1 } : r)), 90);
    return () => window.clearTimeout(id);
  }, [run]);

  // a finished run is scored once
  const scored = useRef<MissionResult | null>(null);
  useEffect(() => {
    if (!run || run.day < MISSION_DAYS || scored.current === run.result) return;
    scored.current = run.result;
    recordResult(ETF_SLUG, run.result.pass ? "w" : "l");
    if (run.result.stars > stars[stage - 1]) {
      const next = stars.map((s, i) => (i === stage - 1 ? run.result.stars : s));
      setStars(next);
      store(STARS_KEY, JSON.stringify(next));
    }
  }, [run, stars, stage]);

  useEffect(() => {
    if (!chart.current) return;
    if (mode === "mission") {
      if (!run) {
        drawCurves(chart.current, [], MISSION_DAYS);
        return;
      }
      drawCurves(chart.current, [
        { values: run.index.slice(0, run.day + 1), color: INDEX_LINE, width: 1.5 },
        { values: run.result.curve.slice(0, run.day + 1), color: myLine(), width: 2.5 },
      ], MISSION_DAYS);
    } else if (previewIndex) {
      drawCurves(chart.current, [
        { values: previewIndex.curve, color: INDEX_LINE, width: 1.5 },
        ...(preview ? [{ values: preview.curve, color: myLine(), width: 2.5 }] : []),
      ], leagueSeries.length);
    }
  }, [mode, run, preview, previewIndex, leagueSeries.length]);

  const setWeight = (i: number, delta: number) => {
    if (running) return;
    setWeights((w) => {
      const room = 100 - w.reduce((a, b) => a + b, 0);
      const next = Math.max(0, Math.min(WEIGHT_MAX, w[i] + (delta > 0 ? Math.min(delta, room) : delta)));
      if (next === w[i]) return w;
      const out = w.map((v, k) => (k === i ? next : v));
      store(DRAFT_KEY, JSON.stringify(out));
      return out;
    });
    if (done) setRun(null);
    setNote(null);
  };

  const startRun = () => {
    if (issue) return;
    const result = missionResult(mission, weights);
    setRun({ day: 0, result, index: backtest(EQUAL_INDEX, missionSeries(mission)).curve });
  };

  const pickStage = (n: number) => {
    setStage(n);
    setRun(null);
  };

  const submit = async () => {
    if (!data || issue) return;
    const named = checkNickname(nick);
    if (!named.ok) {
      setNote({ kind: "error", text: c.badName });
      return;
    }
    const fund = checkNickname(etfName);
    if (!fund.ok) {
      setNote({ kind: "error", text: c.badEtf });
      return;
    }
    store(NAME_KEY, named.name);
    store(ETF_NAME_KEY, fund.name);
    setSending(true);
    try {
      const res = await fetch("/api/etf-forge", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ day: data.next.day, pid: playerId(), name: named.name, etf: fund.name, weights }),
      });
      const body = (await res.json().catch(() => ({}))) as { ok?: boolean; error?: string };
      if (!res.ok || !body.ok) {
        const text = body.error === "bad_name" ? c.badName : body.error === "bad_etf" ? c.badEtf : body.error === "already_set" ? c.already : body.error === "closed" ? c.closed : body.error === "bad_weights" ? c.issueSum : c.off;
        setNote({ kind: "error", text });
        if (body.error === "already_set") void load();
        return;
      }
      setNote({ kind: "ok", text: c.listed });
      void load();
    } catch {
      setNote({ kind: "error", text: c.off });
    } finally {
      setSending(false);
    }
  };

  const issueText = issue === "sum" ? c.issueSum : issue === "few" ? c.issueFew : issue === "many" ? c.issueMany : null;
  const hot = mode === "league" && data ? data.next.hot : [];
  const allClear = stars.every((s) => s > 0);

  const builder = (
    <section className="space-y-2 rounded-lg border border-border p-2" aria-label={c.build}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="font-semibold">{c.build}</p>
        <div className="flex items-center gap-2">
          <Badge variant={total === 100 ? "default" : "outline"}>{fill(c.total, total)}</Badge>
          <Button variant="outline" size="sm" disabled={running || total === 0} onClick={() => { setWeights(EMPTY); store(DRAFT_KEY, JSON.stringify(EMPTY)); setRun(null); }}>
            <span>{c.clear}</span>
          </Button>
        </div>
      </div>
      <p className="text-xs text-muted-foreground">{c.rule}</p>
      <ul className="space-y-1">
        {ETF_ASSET_IDS.map((id, i) => (
          <li key={id} className="rounded-md bg-muted p-1.5">
            <div className="flex items-center gap-2">
              <div className="min-w-0 flex-1">
                <p className="flex items-center gap-1 text-sm font-medium">
                  <span className="truncate">{c.assets[id].name}</span>
                  {hot.includes(i) ? <Zap className="size-3.5 shrink-0 text-warning" aria-label="!" /> : null}
                </p>
                <p className="truncate text-xs text-muted-foreground">
                  {ETF_SPECS[id].ticker} · {c.assets[id].kind}
                  {assetBp ? <span className={tone(assetBp[i])}> · {pct(assetBp[i])}</span> : null}
                </p>
              </div>
              <Button variant="outline" className="min-h-11 min-w-11" disabled={running || weights[i] === 0} onClick={() => setWeight(i, -WEIGHT_STEP)} aria-label={`${c.assets[id].name} -${WEIGHT_STEP}%`}>
                <span>−</span>
              </Button>
              <span className="w-10 text-center font-mono text-sm font-semibold" aria-live="polite">{weights[i]}%</span>
              <Button variant="outline" className="min-h-11 min-w-11" disabled={running || weights[i] >= WEIGHT_MAX || total >= 100} onClick={() => setWeight(i, WEIGHT_STEP)} aria-label={`${c.assets[id].name} +${WEIGHT_STEP}%`}>
                <span>+</span>
              </Button>
            </div>
            <progress className="mt-1 block h-1.5 w-full" value={weights[i]} max={WEIGHT_MAX} aria-hidden="true" />
          </li>
        ))}
      </ul>
      {issueText ? <p className="text-xs text-muted-foreground" role="status">{issueText}</p> : null}
    </section>
  );

  const legend = (
    <p className="flex items-center gap-3 text-xs text-muted-foreground">
      <span className="flex items-center gap-1"><span className="inline-block h-0.5 w-4 rounded bg-primary" />{c.myEtf}</span>
      <span className="flex items-center gap-1"><span className="inline-block h-0.5 w-4 rounded bg-muted-foreground" />{c.indexLabel}</span>
    </p>
  );

  return (
    <div data-game={ETF_SLUG} className="mx-auto w-full max-w-xl space-y-3">
      <div className="grid grid-cols-2 gap-2" role="tablist">
        <Button role="tab" aria-selected={mode === "mission"} variant={mode === "mission" ? "default" : "outline"} className="min-h-11" onClick={() => setMode("mission")}>
          <Star className="size-4" />
          <span>{c.tabMission}</span>
        </Button>
        <Button role="tab" aria-selected={mode === "league"} variant={mode === "league" ? "default" : "outline"} className="min-h-11" onClick={() => { setMode("league"); setRun(null); }}>
          <Trophy className="size-4" />
          <span>{c.tabLeague}</span>
        </Button>
      </div>

      {mode === "mission" ? (
        <>
          <section className="space-y-2 rounded-lg border border-primary/40 p-2" aria-label={c.tabMission}>
            <div className="grid grid-cols-5 gap-1">
              {ETF_MISSIONS.map((m) => {
                const open = m.stage === 1 || stars[m.stage - 2] > 0;
                return (
                  <Button key={m.stage} variant={stage === m.stage ? "default" : "outline"} className="h-auto min-h-12" disabled={!open || running} aria-pressed={stage === m.stage} aria-label={`${fill(c.stage, m.stage)}${open ? "" : ` · ${c.locked}`}`} onClick={() => pickStage(m.stage)}>
                    <span className="flex flex-col items-center py-1">
                      <span className="text-sm font-semibold">{m.stage}</span>
                      <span className="text-xs">{open ? "★".repeat(stars[m.stage - 1]) + "☆".repeat(3 - stars[m.stage - 1]) : <Lock className="size-3" />}</span>
                    </span>
                  </Button>
                );
              })}
            </div>
            <div className="rounded-md bg-muted p-2">
              <p className="text-sm font-semibold">{fill(c.stage, mission.stage)} · {c.missions[mission.key].title}</p>
              <p className="text-sm">{c.missions[mission.key].brief}</p>
              <p className="mt-1 text-xs font-medium">
                {fill(c.goal, pct(mission.stars[0]))}
                {mission.mddCapBp !== undefined ? ` · ${fill(c.cap, pct(mission.mddCapBp).replace("+", ""))}` : ""}
              </p>
              <p className="text-xs text-muted-foreground">★★ {pct(mission.stars[1])} · ★★★ {pct(mission.stars[2])}</p>
            </div>
            {allClear ? <p className="text-sm text-success" role="status">{c.allClear}</p> : null}
          </section>

          {builder}

          <section className="space-y-2 rounded-lg border border-border p-2">
            <canvas ref={chart} className="block h-auto w-full rounded-xl border border-border" aria-label={c.myEtf} />
            {legend}
            {run ? (
              <div className="space-y-1" role="status">
                {running ? <p className="text-sm">{fill(c.running, run.day)}</p> : null}
                {done ? (
                  <>
                    <p className={`text-lg font-bold ${run.result.pass ? "text-success" : "text-destructive"}`}>
                      {run.result.pass ? `${c.resPass} ${"★".repeat(run.result.stars)}` : c.resFail}
                    </p>
                    <p className="text-sm">
                      <span className={tone(run.result.bp)}>{fill(c.ret, pct(run.result.bp))}</span>
                      {" · "}{fill(c.mdd, pct(run.result.mddBp).replace("+", ""))}
                      {" · "}{c.indexLabel} {pct(run.result.indexBp)}
                    </p>
                    <p className="text-xs text-muted-foreground">{fill(c.vol, pct(run.result.volBp).replace("+", ""))}</p>
                  </>
                ) : null}
              </div>
            ) : null}
            {done ? (
              <div className="grid grid-cols-2 gap-2">
                <Button variant="outline" className="min-h-11" onClick={() => setRun(null)}>
                  <span>{c.again}</span>
                </Button>
                <Button className="min-h-11" disabled={!run.result.pass && stars[stage - 1] === 0 || stage >= ETF_MISSIONS.length} onClick={() => pickStage(stage + 1)}>
                  <span>{c.nextStage}</span>
                </Button>
              </div>
            ) : (
              <Button className="min-h-12 w-full" disabled={!!issue || running} onClick={startRun}>
                <Play className="size-4" />
                <span>{c.run}</span>
              </Button>
            )}
          </section>
        </>
      ) : !data ? (
        <p className="rounded-lg border border-border p-4 text-sm text-muted-foreground" role="status">{down ? c.off : "…"}</p>
      ) : (
        <>
          <section className="space-y-2 rounded-lg border border-primary/40 p-2" aria-label={c.briefing}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="font-semibold">{c.briefing}</p>
              <Badge variant="outline">{data.next.day}</Badge>
            </div>
            {left !== null ? (
              <p className="flex items-center gap-1 text-sm">
                <CalendarClock className="size-4" />
                <span>{fill(c.countdown, clock(left))}</span>
              </p>
            ) : null}
            <div className="rounded-md bg-muted p-2 text-sm">
              <p className="font-semibold">{data.next.regime === data.regime ? c.thisWeek : c.fromTomorrow}: {c.regimes[data.next.regime].name}</p>
              <p>{c.regimes[data.next.regime].brief}</p>
            </div>
            <div className="rounded-md bg-muted p-2 text-xs">
              <p className="flex items-center gap-1 font-semibold">
                <Zap className="size-3.5 text-warning" />
                <span>{data.next.hot.length ? fill(c.hot, data.next.hot.map((i) => c.assets[ETF_ASSET_IDS[i]].name).join(", ")) : c.hotNone}</span>
              </p>
              {data.next.hot.length ? <p className="text-muted-foreground">{c.hotHint}</p> : null}
            </div>
            {data.mine ? (
              <div className="rounded-md border border-border p-2 text-sm">
                <p className="font-semibold">{fill(c.mine, data.mine.etf)}</p>
                {data.mine.live > 0 ? (
                  <p className={tone(data.mine.bp)}>{fill(c.mineLive, pct(data.mine.bp), data.mine.rank, data.mine.live)}</p>
                ) : (
                  <p className="text-muted-foreground">{c.mineWait}</p>
                )}
                {data.mine.weights ? (
                  <p className="text-xs text-muted-foreground">
                    {data.mine.weights.map((w, i) => (w > 0 ? `${c.assets[ETF_ASSET_IDS[i]].name} ${w}%` : null)).filter(Boolean).join(" · ")}
                  </p>
                ) : null}
                {data.next.mine ? <p className="text-xs text-success">{c.queued}</p> : null}
                {data.mine.weights ? (
                  <Button variant="outline" size="sm" onClick={() => { setWeights(data.next.mine ?? data.mine!.weights!); setNote(null); }}>
                    <span>{c.loadMine}</span>
                  </Button>
                ) : null}
              </div>
            ) : null}
          </section>

          {builder}

          <section className="space-y-2 rounded-lg border border-border p-2" aria-label={c.past}>
            <p className="text-xs font-semibold">{c.past}</p>
            <canvas ref={chart} className="block h-auto w-full rounded-xl border border-border" aria-label={c.past} />
            {legend}
            {preview ? (
              <p className="text-sm">
                <span className={tone(preview.bp)}>{fill(c.ret, pct(preview.bp))}</span>
                {" · "}{fill(c.mdd, pct(preview.mddBp).replace("+", ""))}
                {" · "}{fill(c.vol, pct(preview.volBp).replace("+", ""))}
              </p>
            ) : null}
            {data.next.mine ? (
              <p className="text-sm text-success" role="status">{note?.kind === "ok" ? note.text : c.already}</p>
            ) : data.next.open ? (
              <div className="space-y-1">
                <label className="block text-xs text-muted-foreground" htmlFor="ef-etf">{c.etfName}</label>
                <input id="ef-etf" value={etfName} maxLength={12} autoComplete="off" onChange={(e) => setEtfName(e.target.value)} className="min-h-11 w-full rounded-md border border-input bg-background px-3 text-base" />
                <label className="block text-xs text-muted-foreground" htmlFor="ef-nick">{c.nick}</label>
                <input id="ef-nick" value={nick} maxLength={12} autoComplete="nickname" onChange={(e) => setNick(e.target.value)} className="min-h-11 w-full rounded-md border border-input bg-background px-3 text-base" />
                <Button className="min-h-12 w-full" disabled={sending || !!issue} onClick={() => void submit()}>
                  <span>{data.mine ? c.rebalance : c.list}</span>
                </Button>
                {note ? <p className={`text-xs ${note.kind === "error" ? "text-destructive" : "text-success"}`} role="status">{note.text}</p> : null}
                {data.mine ? <p className="text-xs text-muted-foreground">{c.cost}</p> : null}
              </div>
            ) : (
              <p className="text-sm text-muted-foreground" role="status">{c.closed}</p>
            )}
          </section>

          <section className="space-y-2 rounded-lg border border-border p-2" aria-label={c.board}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="flex items-center gap-1 font-semibold">
                <Trophy className="size-4" />
                <span>{c.board}</span>
              </p>
              <Badge variant="outline">{data.week}</Badge>
            </div>
            <p className="text-xs text-muted-foreground">{c.thisWeek}: {c.regimes[data.regime].name}</p>
            {data.board.length === 0 ? <p className="text-xs text-muted-foreground">{c.boardEmpty}</p> : null}
            {data.board.length > 0 ? (
              <ol className="space-y-0.5">
                {data.board.map((e, i) => (
                  <li key={`${e.name}-${e.tag}`} className="flex items-center justify-between gap-2 rounded px-1 py-0.5 text-sm odd:bg-muted">
                    <span className="w-7 text-right font-mono text-xs text-muted-foreground">{i + 1}</span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-medium">{e.etf}</span>
                      <span className="block truncate text-xs text-muted-foreground">
                        {e.name}#{e.tag} · {e.top.map((k) => c.assets[ETF_ASSET_IDS[k]].name).join(" · ")}
                      </span>
                    </span>
                    <span className="text-xs text-muted-foreground">{fill(c.days, e.live)}</span>
                    <span className={`w-16 text-right font-mono ${tone(e.bp)}`}>{pct(e.bp)}</span>
                  </li>
                ))}
              </ol>
            ) : null}
          </section>
        </>
      )}

      <p className="text-xs text-muted-foreground">{c.help}</p>
      <p className="flex flex-wrap gap-x-4 gap-y-1 text-sm">
        <a className="underline" href={`/${pageLocale ?? locale}/market-oracle/`}>{c.oracle}</a>
        <a className="underline" href={`/${pageLocale ?? locale}/long-short-arena/`}>{c.play}</a>
      </p>
      <p className="rounded-md border border-border p-2 text-xs text-muted-foreground">{c.disclaimer}</p>
    </div>
  );
}
