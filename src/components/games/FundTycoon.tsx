import { useCallback, useEffect, useRef, useState } from "react";
import { Building2, Newspaper, RotateCcw, TrendingDown, TrendingUp, Minus } from "lucide-react";
import { Button } from "../ui/button";
import { Badge } from "../ui/badge";
import { normalizeGameLocale } from "../../lib/games/game-text";
import type { LsLocale } from "../../lib/games/long-short-text";
import { fill, palette, store } from "../../lib/games/long-short-ui";
import {
  DESKS, FT_SLUG, MILESTONES, PRESTIGE_RANK, RANK_COUNT, RANK_THRESHOLDS, REP_BONUS,
  advance, affordable, awayTerms, baseIncome, buyDesk, buyUpgrade, claimNews, click, clickValue, deskCost, deskIncome, deskUnlocked,
  incomePerSec, newFirm, newsActive, newsSeconds, nextUpgrades, parseFirm, rankOf, regimeAt, relist, repGain,
  type FirmState, type UpgradeSpec,
} from "../../lib/games/fund-tycoon";
import { FT_COPY, ftMoney } from "../../lib/games/fund-tycoon-text";
import { recordResult } from "../../lib/games/records";

const SAVE_KEY = "oiyo:fund-tycoon:save";
const TICK_MS = 250;
const SAVE_EVERY_MS = 5000;

export default function FundTycoon({ locale: pageLocale }: { locale?: string }) {
  const locale = normalizeGameLocale(pageLocale) as LsLocale;
  const c = FT_COPY[locale] ?? FT_COPY.en;
  const pal = palette(locale);
  const m = (v: number) => ftMoney(locale, v);

  const firm = useRef<FirmState | null>(null);
  const savedAt = useRef(0);
  const [, setFrame] = useState(0);
  const [ready, setReady] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const [pop, setPop] = useState<{ id: number; text: string } | null>(null);
  const [confirm, setConfirm] = useState<null | "relist" | "reset">(null);

  const save = useCallback(() => {
    if (firm.current) store(SAVE_KEY, JSON.stringify(firm.current));
    savedAt.current = Date.now();
  }, []);
  const redraw = useCallback(() => setFrame((n) => n + 1), []);

  const duration = useCallback((seconds: number) => {
    const h = Math.floor(seconds / 3600);
    const min = Math.floor((seconds % 3600) / 60);
    if (h > 0) return min > 0 ? `${fill(c.hour, h)} ${fill(c.min, min)}` : fill(c.hour, h);
    return fill(c.min, Math.max(1, min));
  }, [c.hour, c.min]);

  // load, pay for the time away, then run the clock
  useEffect(() => {
    const now = Date.now();
    const seed = Math.floor(Math.random() * 0xffffffff);
    const state = parseFirm(store(SAVE_KEY), now) ?? newFirm(now, seed);
    firm.current = state;
    const before = rankOf(state.run);
    const result = advance(state, now);
    if (result.away && result.away.earned > 0) {
      setNote(`${fill(c.away, duration(result.away.seconds), ftMoney(locale, result.away.earned))}${result.away.capped ? ` ${c.awayCap}` : ""}`);
    }
    for (let r = before; r < rankOf(state.run); r++) recordResult(FT_SLUG, "w");
    setReady(true);

    const id = window.setInterval(() => {
      const s = firm.current;
      if (!s) return;
      const t = Date.now();
      const was = rankOf(s.run);
      advance(s, t);
      for (let r = was; r < rankOf(s.run); r++) recordResult(FT_SLUG, "w");
      if (t - savedAt.current > SAVE_EVERY_MS) save();
      redraw();
    }, TICK_MS);
    const onHide = () => save();
    document.addEventListener("visibilitychange", onHide);
    window.addEventListener("pagehide", onHide);
    return () => {
      window.clearInterval(id);
      document.removeEventListener("visibilitychange", onHide);
      window.removeEventListener("pagehide", onHide);
      save();
    };
  }, [c.away, c.awayCap, duration, locale, redraw, save]);

  useEffect(() => {
    if (!pop) return;
    const id = window.setTimeout(() => setPop(null), 700);
    return () => window.clearTimeout(id);
  }, [pop]);

  const s = firm.current;
  if (!ready || !s) {
    return (
      <div data-game={FT_SLUG} className="mx-auto w-full max-w-xl space-y-2">
        <p className="rounded-lg border border-border p-4 text-sm text-muted-foreground" role="status">…</p>
        <p className="rounded-md border border-border p-2 text-xs text-muted-foreground">{c.disclaimer}</p>
      </div>
    );
  }

  const now = Date.now();
  const regime = regimeAt(s, now);
  const rank = rankOf(s.run);
  const nextAt = rank < RANK_COUNT ? RANK_THRESHOLDS[rank] : null;
  const prevAt = RANK_THRESHOLDS[rank - 1];
  const income = incomePerSec(s, regime.id);
  const flash = newsActive(s, now);
  const gain = repGain(s);
  const upgrades = nextUpgrades(s);
  const RegimeIcon = regime.id === "bull" ? TrendingUp : regime.id === "bear" ? TrendingDown : Minus;
  const regimeTone = regime.id === "bull" ? pal.upText : regime.id === "bear" ? pal.downText : "text-muted-foreground";

  const act = (fn: (state: FirmState, t: number) => void) => {
    const t = Date.now();
    advance(s, t);
    fn(s, t);
    setConfirm(null);
    redraw();
  };

  const upgradeText = (u: UpgradeSpec) => {
    const copy = c.upgrades[u.kind];
    const desc = u.kind === "away" ? fill(copy.desc, Math.round(u.value * 100), u.hours ?? awayTerms(s).hours)
      : u.kind === "news" ? fill(copy.desc, u.value)
      : fill(copy.desc, Math.round(u.value * 100));
    return { name: fill(copy.name, u.tier), desc };
  };

  return (
    <div data-game={FT_SLUG} className="mx-auto w-full max-w-xl space-y-3">
      <section className="space-y-2 rounded-lg border border-primary/40 p-2" aria-label={c.earned}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="flex min-w-0 items-center gap-1 text-sm font-semibold">
            <Building2 className="size-4 shrink-0" />
            <span className="truncate">{fill(c.rank, rank, c.ranks[rank - 1])}</span>
          </p>
          {s.rep > 0 ? <Badge variant="outline">{fill(c.rep, s.rep, Math.round(s.rep * REP_BONUS * 100))}</Badge> : null}
        </div>
        <progress className="block h-2 w-full" value={nextAt === null ? 1 : s.run - prevAt} max={nextAt === null ? 1 : nextAt - prevAt} aria-label={fill(c.rank, rank, c.ranks[rank - 1])} />
        <p className="text-xs text-muted-foreground">{nextAt === null ? c.rankMax : fill(c.nextRank, m(Math.max(0, nextAt - s.run)))}</p>

        <div className="text-center">
          <p className="text-xs text-muted-foreground">{c.earned}</p>
          <p className="text-3xl font-bold tabular-nums" aria-live="off">{m(s.cash)}</p>
          <p className="text-sm text-muted-foreground">{fill(c.perSec, m(income))}</p>
        </div>

        <p className={`flex items-center justify-center gap-1 text-sm ${regimeTone}`} role="status">
          <RegimeIcon className="size-4" />
          <span>{c.market}: {c.regimes[regime.id]}</span>
          <span className="text-xs text-muted-foreground">· {fill(c.marketLeft, Math.max(1, Math.ceil((regime.endsAt - now) / 1000)))}</span>
        </p>

        <div className="relative">
          <Button
            className="h-20 w-full"
            onClick={() => act((state, t) => {
              const got = click(state, t);
              setPop({ id: t, text: `+${m(got)}` });
            })}
          >
            <span className="text-xl font-bold">{c.tap}</span>
            <span className="text-sm">+{m(clickValue(s, regime.id))}</span>
          </Button>
          {pop ? <span key={pop.id} className="pointer-events-none absolute -top-2 right-3 animate-bounce text-sm font-bold text-success">{pop.text}</span> : null}
        </div>

        {flash ? (
          <Button
            variant="secondary"
            className="min-h-12 w-full"
            onClick={() => act((state, t) => {
              const got = claimNews(state, t);
              if (got > 0) setNote(fill(c.newsGain, m(got)));
            })}
          >
            <Newspaper className="size-4" />
            <span>{c.news} (+{m(Math.max(10, newsSeconds(s) * baseIncome(s)))})</span>
          </Button>
        ) : null}
        {note ? <p className="text-center text-sm text-success" role="status">{note}</p> : null}
      </section>

      <section className="space-y-2 rounded-lg border border-border p-2" aria-label={c.deskTitle}>
        <p className="font-semibold">{c.deskTitle}</p>
        <ul className="space-y-1">
          {DESKS.map((desk, i) => {
            if (!deskUnlocked(s, i)) return null;
            const owned = s.desks[i];
            const can = affordable(s, i);
            const nextMile = MILESTONES.find((x) => x > owned);
            return (
              <li key={desk.key} className="rounded-md bg-muted p-1.5">
                <div className="flex items-center justify-between gap-2">
                  <p className="min-w-0 truncate text-sm font-medium">{c.desks[i]}</p>
                  <Badge variant="outline">{fill(c.owned, owned)}</Badge>
                </div>
                <p className="text-xs text-muted-foreground">
                  {fill(c.each, m(owned > 0 ? deskIncome(s, i) : desk.income))} · {nextMile ? fill(c.mile, nextMile) : c.mileMax}
                </p>
                <div className="mt-1 grid grid-cols-2 gap-2">
                  <Button variant={can >= 1 ? "default" : "outline"} className="min-h-11" disabled={can < 1} onClick={() => act((state) => void buyDesk(state, i, 1))}>
                    <span>{fill(c.buy1, m(deskCost(i, owned, 1)))}</span>
                  </Button>
                  <Button variant="outline" className="min-h-11" disabled={can < 10} onClick={() => act((state) => void buyDesk(state, i, 10))}>
                    <span>{fill(c.buy10, m(deskCost(i, owned, 10)))}</span>
                  </Button>
                </div>
              </li>
            );
          })}
        </ul>
      </section>

      <section className="space-y-2 rounded-lg border border-border p-2" aria-label={c.upTitle}>
        <p className="font-semibold">{c.upTitle}</p>
        {upgrades.length === 0 ? <p className="text-xs text-muted-foreground">{c.upDone}</p> : null}
        <ul className="space-y-1">
          {upgrades.map((u) => {
            const text = upgradeText(u);
            return (
              <li key={u.id} className="flex items-center gap-2 rounded-md bg-muted p-1.5">
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-medium">{text.name}</p>
                  <p className="text-xs text-muted-foreground">{text.desc}</p>
                </div>
                <Button variant={s.cash >= u.cost ? "default" : "outline"} className="min-h-11" disabled={s.cash < u.cost} onClick={() => act((state) => void buyUpgrade(state, u.id))}>
                  <span>{fill(c.buy, m(u.cost))}</span>
                </Button>
              </li>
            );
          })}
        </ul>
      </section>

      <section className="space-y-2 rounded-lg border border-border p-2" aria-label={c.relistTitle}>
        <p className="font-semibold">{c.relistTitle}</p>
        {rank < PRESTIGE_RANK ? (
          <p className="text-xs text-muted-foreground">{c.relistLocked}</p>
        ) : (
          <>
            <p className="text-xs text-muted-foreground">{fill(c.relistDesc, gain)}</p>
            <Button
              variant={confirm === "relist" ? "destructive" : "secondary"}
              className="min-h-11 w-full"
              disabled={gain <= 0}
              onClick={() => {
                if (confirm !== "relist") {
                  setConfirm("relist");
                  return;
                }
                act((state, t) => {
                  relist(state, t);
                  setNote(null);
                  save();
                });
              }}
            >
              <span>{confirm === "relist" ? c.confirm : fill(c.relistBtn, gain)}</span>
            </Button>
          </>
        )}
        <p className="text-xs text-muted-foreground">{fill(c.stats, m(s.lifetime), s.clicks.toLocaleString("en-US"), s.relists)}</p>
        <Button
          variant={confirm === "reset" ? "destructive" : "ghost"}
          size="sm"
          onClick={() => {
            if (confirm !== "reset") {
              setConfirm("reset");
              return;
            }
            const t = Date.now();
            firm.current = newFirm(t, Math.floor(Math.random() * 0xffffffff));
            setConfirm(null);
            setNote(null);
            save();
            redraw();
          }}
        >
          <RotateCcw className="size-4" />
          <span>{confirm === "reset" ? c.confirm : c.reset}</span>
        </Button>
      </section>

      <p className="text-xs text-muted-foreground">{c.help}</p>
      <p className="flex flex-wrap gap-x-4 gap-y-1 text-sm">
        <a className="underline" href={`/${pageLocale ?? locale}/etf-forge/`}>{c.etf}</a>
        <a className="underline" href={`/${pageLocale ?? locale}/long-short-arena/`}>{c.play}</a>
      </p>
      <p className="rounded-md border border-border p-2 text-xs text-muted-foreground">{c.disclaimer}</p>
    </div>
  );
}
