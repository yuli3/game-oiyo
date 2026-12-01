import { useCallback, useEffect, useRef, useState } from "react";
import { CalendarClock, Play, Trophy } from "lucide-react";
import { Button } from "../ui/button";
import { Badge } from "../ui/badge";
import { normalizeGameLocale } from "../../lib/games/game-text";
import { ASSETS, ASSET_IDS, HISTORY, TICKS, type AssetId } from "../../lib/games/long-short";
import { checkNickname } from "../../lib/games/long-short-board";
import { LS_COPY, type LsLocale } from "../../lib/games/long-short-text";
import { NAME_KEY, drawCandles, fill, money, palette, pct, playerId, store } from "../../lib/games/long-short-ui";
import { MO_SLUG, type OracleState } from "../../lib/games/market-oracle";
import { MO_COPY } from "../../lib/games/market-oracle-text";
import { recordResult } from "../../lib/games/records";

const GUESS_RANGE = 1500; // the slider covers ±15%
const SEEN_KEY = "oiyo:market-oracle:seen";

function msToKstMidnight(now: number): number {
  const kst = now + 9 * 3600_000;
  return 24 * 3600_000 - (kst % (24 * 3600_000));
}

function clock(ms: number): string {
  const s = Math.max(0, Math.floor(ms / 1000));
  const two = (n: number) => String(n).padStart(2, "0");
  return `${two(Math.floor(s / 3600))}:${two(Math.floor((s % 3600) / 60))}:${two(s % 60)}`;
}

export default function MarketOracle({ locale: pageLocale }: { locale?: string }) {
  const locale = normalizeGameLocale(pageLocale) as LsLocale;
  const c = MO_COPY[locale] ?? MO_COPY.en;
  const names = (LS_COPY[locale] ?? LS_COPY.en).assets;
  const pal = palette(locale);

  const [data, setData] = useState<OracleState | null>(null);
  const [down, setDown] = useState(false);
  const [picks, setPicks] = useState<Array<0 | 1 | null>>([null, null, null]);
  const [guess, setGuess] = useState(0);
  const [nick, setNick] = useState("");
  const [note, setNote] = useState<{ kind: "ok" | "error"; text: string } | null>(null);
  const [sending, setSending] = useState(false);
  const [resultAsset, setResultAsset] = useState<AssetId>("chip");
  const [nextAsset, setNextAsset] = useState<AssetId>("chip");
  const [shown, setShown] = useState(TICKS);
  const [left, setLeft] = useState<number | null>(null);

  const resultCanvas = useRef<HTMLCanvasElement | null>(null);
  const nextCanvas = useRef<HTMLCanvasElement | null>(null);

  const load = useCallback(async () => {
    try {
      const res = await fetch(`/api/market-oracle?pid=${playerId()}`);
      if (!res.ok) throw new Error(String(res.status));
      const body = (await res.json()) as OracleState;
      if (!body.ok) throw new Error("unbound");
      setData(body);
      setDown(false);
      if (body.next.mine) {
        setPicks(body.next.mine.picks);
        setGuess(body.next.mine.guess);
      }
      // a scored day counts once toward the player's records (win = more calls right than wrong)
      if (body.result.score && store(SEEN_KEY) !== body.result.day) {
        store(SEEN_KEY, body.result.day);
        recordResult(MO_SLUG, body.result.score.hits >= 2 ? "w" : "l");
        setShown(0);
      }
    } catch {
      setDown(true);
    }
  }, []);

  useEffect(() => {
    setNick(store(NAME_KEY) ?? "");
    void load();
  }, [load]);

  // countdown to the reveal; reload when the day turns
  useEffect(() => {
    const tick = () => {
      const ms = msToKstMidnight(Date.now());
      setLeft(ms);
      if (ms > 24 * 3600_000 - 1500) void load();
    };
    tick();
    const id = window.setInterval(tick, 1000);
    return () => window.clearInterval(id);
  }, [load]);

  // the reveal: candles of today's session appear one by one
  useEffect(() => {
    if (shown >= TICKS) return;
    const id = window.setTimeout(() => setShown((n) => Math.min(TICKS, n + 1)), 70);
    return () => window.clearTimeout(id);
  }, [shown]);

  useEffect(() => {
    if (!data || !resultCanvas.current) return;
    const all = data.result.candles[resultAsset];
    const mine = data.result.mine;
    const base = all[HISTORY - 1].c;
    drawCandles(resultCanvas.current, all.slice(0, HISTORY + shown), {
      locale, slots: HISTORY + TICKS, openIndex: HISTORY - 1,
      marks: mine && resultAsset === "chip" ? [{ value: base * (1 + mine.guess / 10000), color: "#7048e8", label: c.myPick }] : [],
    });
  }, [data, resultAsset, shown, locale, c.myPick]);

  useEffect(() => {
    if (!data || !nextCanvas.current) return;
    const base = data.next.preview.last.chip;
    drawCandles(nextCanvas.current, data.next.preview.history[nextAsset], {
      locale, height: 170, slots: HISTORY + 10, openIndex: HISTORY - 1,
      marks: nextAsset === "chip" ? [{ value: base * (1 + guess / 10000), color: "#7048e8", label: pct(guess) }] : [],
    });
  }, [data, nextAsset, guess, locale]);

  const submit = async () => {
    if (!data) return;
    if (picks.some((p) => p === null)) {
      setNote({ kind: "error", text: c.pickAll });
      return;
    }
    const checked = checkNickname(nick);
    if (!checked.ok) {
      setNote({ kind: "error", text: c.badName });
      return;
    }
    store(NAME_KEY, checked.name);
    setSending(true);
    try {
      const res = await fetch("/api/market-oracle", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ day: data.next.day, pid: playerId(), name: checked.name, picks, guess }),
      });
      const body = (await res.json().catch(() => ({}))) as { error?: string; crowd?: OracleState["next"]["crowd"]; mine?: OracleState["next"]["mine"] };
      if (!res.ok || !body.mine || !body.crowd) {
        if (body.error === "already_bet") void load();
        setNote({ kind: "error", text: body.error === "bad_name" ? c.badName : body.error === "closed" ? c.closed : body.error === "already_bet" ? c.locked : c.off });
        return;
      }
      setData({ ...data, next: { ...data.next, crowd: body.crowd, mine: body.mine } });
      setNote({ kind: "ok", text: c.submitted });
    } catch {
      setNote({ kind: "error", text: c.off });
    } finally {
      setSending(false);
    }
  };

  const tone = (v: number) => (v > 0 ? pal.upText : v < 0 ? pal.downText : "text-muted-foreground");
  const tabs = (value: AssetId, onPick: (id: AssetId) => void, moves?: number[]) => (
    <div className="grid grid-cols-3 gap-1" role="tablist">
      {ASSET_IDS.map((id, i) => (
        <Button key={id} role="tab" aria-selected={value === id} variant={value === id ? "secondary" : "outline"} className="h-auto min-h-12" onClick={() => onPick(id)}>
          <span className="flex w-full flex-col items-start py-1 text-left">
            <span className="text-xs font-semibold">{names[id].name}</span>
            <span className="text-xs text-muted-foreground">{ASSETS[id].ticker}</span>
            {moves ? <span className={`text-xs ${tone(moves[i])}`}>{pct(moves[i])}</span> : null}
          </span>
        </Button>
      ))}
    </div>
  );

  if (!data) {
    return (
      <div data-game={MO_SLUG} className="mx-auto w-full max-w-xl space-y-2">
        <p className="rounded-lg border border-border p-4 text-sm text-muted-foreground" role="status">{down ? c.off : "…"}</p>
        <p className="rounded-md border border-border p-2 text-xs text-muted-foreground">{c.disclaimer}</p>
      </div>
    );
  }

  const { result, next, season } = data;
  const mineNext = next.mine;
  const locked = !!mineNext;
  const revealed = shown >= TICKS;
  const share = (n: number, total: number) => (total > 0 ? Math.round((n / total) * 100) : 0);
  const base = next.preview.last.chip;
  const resultBase = result.candles.chip[HISTORY - 1].c;

  return (
    <div data-game={MO_SLUG} className="mx-auto w-full max-w-xl space-y-3">
      <section className="space-y-2 rounded-lg border border-border p-2" aria-label={c.resultTitle}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="font-semibold">{c.resultTitle}</p>
          <Badge variant="outline">{result.day}</Badge>
        </div>
        {tabs(resultAsset, setResultAsset, revealed ? result.outcome.moveBp : undefined)}
        <canvas ref={resultCanvas} className="block h-auto w-full rounded-xl border border-border" aria-label={`${names[resultAsset].name} ${revealed ? pct(result.outcome.moveBp[ASSET_IDS.indexOf(resultAsset)]) : ""}`} />
        <Button variant="outline" className="min-h-11 w-full" onClick={() => setShown(0)}>
          <Play className="size-4" />
          <span>{c.replay}</span>
        </Button>
        {revealed ? (
          <div className="space-y-1" role="status">
            {ASSET_IDS.map((id, i) => {
              const up = result.outcome.up[i];
              const mine = result.mine ? (result.mine.picks[i] === 1) === up : null;
              return (
                <div key={id} className="flex items-center justify-between gap-2 rounded-md bg-muted px-2 py-1 text-sm">
                  <span className="flex-1 truncate">{names[id].name}</span>
                  <span className={tone(result.outcome.moveBp[i])}>{up ? c.closedUp : c.closedDown} {pct(result.outcome.moveBp[i])}</span>
                  {mine !== null ? <span className={mine ? "text-success" : "text-muted-foreground"}>{mine ? `✓ ${c.hit}` : `✗ ${c.miss}`}</span> : null}
                </div>
              );
            })}
            {result.mine && result.score ? (
              <>
                <p className="text-xs">
                  {fill(c.guessResult, money(locale, resultBase * (1 + result.mine.guess / 10000)), money(locale, result.outcome.close[0]), pct(result.score.guessErr).replace("+", ""))}
                </p>
                {result.score.nearest && result.score.guessPoints > 0 ? <p className="text-xs text-success">{c.nearest}</p> : null}
                <p className="text-lg font-bold">{fill(c.myScore, result.score.points)}</p>
              </>
            ) : (
              <p className="text-xs text-muted-foreground">{c.noBet}</p>
            )}
            <p className="text-xs text-muted-foreground">{fill(c.crowd, result.crowd.bettors)}</p>
          </div>
        ) : null}
      </section>

      <section className="space-y-2 rounded-lg border border-primary/40 p-2" aria-label={c.nextTitle}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="font-semibold">{c.nextTitle}</p>
          <Badge variant="outline">{next.day}</Badge>
        </div>
        {left !== null ? (
          <p className="flex items-center gap-1 text-sm">
            <CalendarClock className="size-4" />
            <span>{fill(c.countdown, clock(left))}</span>
          </p>
        ) : null}
        <p className="text-xs font-semibold">{c.premarket}</p>
        {tabs(nextAsset, setNextAsset)}
        <canvas ref={nextCanvas} className="block h-auto w-full rounded-xl border border-border" aria-label={`${c.premarket} ${names[nextAsset].name}`} />
        <div className="rounded-md bg-muted p-2 text-xs">
          <p className="font-semibold">{c.calendar}</p>
          {next.preview.notices.length === 0 ? <p className="text-muted-foreground">{c.noNotice}</p> : null}
          {next.preview.notices.map((n, i) => (
            <p key={`${n.kind}-${n.asset}-${i}`}>{n.kind === "rate" || n.asset === "all" ? c.noticeRate : fill(c.noticeEarnings, names[n.asset].name)}</p>
          ))}
        </div>

        {ASSET_IDS.map((id, i) => (
          <div key={id} className="space-y-1">
            <p className="text-sm font-medium">{fill(c.question, names[id].name)}</p>
            <div className="grid grid-cols-2 gap-2">
              <Button variant={picks[i] === 1 ? "default" : "outline"} className="min-h-12" aria-pressed={picks[i] === 1} disabled={locked || !next.open} onClick={() => setPicks((p) => p.map((v, k) => (k === i ? 1 : v)))}>
                <span>{c.yes}</span>
              </Button>
              <Button variant={picks[i] === 0 ? "secondary" : "outline"} className="min-h-12" aria-pressed={picks[i] === 0} disabled={locked || !next.open} onClick={() => setPicks((p) => p.map((v, k) => (k === i ? 0 : v)))}>
                <span>{c.no}</span>
              </Button>
            </div>
            {locked && next.crowd.bettors > 0 ? (
              <p className="text-xs text-muted-foreground">{fill(c.crowd, next.crowd.bettors)} · {fill(c.crowdUp, share(next.crowd.up[i], next.crowd.bettors))}</p>
            ) : null}
          </div>
        ))}

        <div className="space-y-1">
          <p className="text-sm font-medium">{fill(c.guessTitle, names.chip.name)}</p>
          <p className="text-xs text-muted-foreground">{fill(c.guessHint, money(locale, base))}</p>
          <div className="flex items-center gap-2">
            <Button variant="outline" className="min-h-11 min-w-11" disabled={locked || !next.open} onClick={() => setGuess((g) => Math.max(-GUESS_RANGE, g - 10))} aria-label="-0.1%">
              <span>−</span>
            </Button>
            <input
              type="range"
              min={-GUESS_RANGE}
              max={GUESS_RANGE}
              step={10}
              value={guess}
              disabled={locked || !next.open}
              onChange={(e) => setGuess(Number(e.target.value))}
              className="h-11 flex-1"
              aria-label={fill(c.guessTitle, names.chip.name)}
            />
            <Button variant="outline" className="min-h-11 min-w-11" disabled={locked || !next.open} onClick={() => setGuess((g) => Math.min(GUESS_RANGE, g + 10))} aria-label="+0.1%">
              <span>+</span>
            </Button>
          </div>
          <p className={`text-sm font-semibold ${tone(guess)}`}>{fill(c.guessValue, money(locale, Math.round(base * (1 + guess / 10000))), pct(guess))}</p>
        </div>

        {locked ? (
          <p className="text-sm text-success" role="status">{note?.kind === "ok" ? note.text : c.locked}</p>
        ) : next.open ? (
          <div className="space-y-1">
            <label className="block text-xs text-muted-foreground" htmlFor="mo-nick">{c.nick}</label>
            <div className="flex gap-2">
              <input
                id="mo-nick"
                value={nick}
                maxLength={12}
                autoComplete="nickname"
                onChange={(e) => setNick(e.target.value)}
                className="min-h-11 flex-1 rounded-md border border-input bg-background px-3 text-base"
              />
              <Button className="min-h-11" disabled={sending} onClick={() => void submit()}>
                <span>{c.submit}</span>
              </Button>
            </div>
            {note ? <p className={`text-xs ${note.kind === "error" ? "text-destructive" : "text-success"}`} role="status">{note.text}</p> : null}
            <p className="text-xs text-muted-foreground">{c.locked}</p>
          </div>
        ) : (
          <p className="text-sm text-muted-foreground" role="status">{c.closed}</p>
        )}
      </section>

      <section className="space-y-2 rounded-lg border border-border p-2" aria-label={c.seasonTitle}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="flex items-center gap-1 font-semibold">
            <Trophy className="size-4" />
            <span>{c.seasonTitle}</span>
          </p>
          <Badge variant="outline">{fill(c.week, season.week)}</Badge>
        </div>
        {season.mine ? <p className="text-sm font-medium">{fill(c.myRank, season.mine.rank, season.mine.points)}</p> : null}
        {season.entries.length === 0 ? <p className="text-xs text-muted-foreground">{c.empty}</p> : null}
        {season.entries.length > 0 ? (
          <ol className="space-y-0.5">
            {season.entries.map((e, i) => (
              <li key={`${e.name}-${e.tag}`} className="flex items-center justify-between gap-2 rounded px-1 text-sm odd:bg-muted">
                <span className="w-7 text-right font-mono text-xs text-muted-foreground">{i + 1}</span>
                <span className="flex-1 truncate">{e.name}<span className="text-xs text-muted-foreground">#{e.tag}</span></span>
                <span className="text-xs text-muted-foreground">{fill(c.hitRate, share(e.hits, e.calls))} · {fill(c.days, e.days)}</span>
                <span className="font-mono">{fill(c.points, e.points)}</span>
              </li>
            ))}
          </ol>
        ) : null}
      </section>

      <p className="text-xs text-muted-foreground">{c.help}</p>
      <p className="text-sm">
        <a className="underline" href={`/${pageLocale ?? locale}/long-short-arena/`}>{c.play}</a>
      </p>
      <p className="rounded-md border border-border p-2 text-xs text-muted-foreground">{c.disclaimer}</p>
    </div>
  );
}
