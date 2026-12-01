import { useEffect, useMemo, useState } from "react";
import { Building2, CandlestickChart, Crown, Flame, PieChart, Sparkles, Trophy } from "lucide-react";
import { Button } from "../ui/button";
import { Badge } from "../ui/badge";
import { normalizeGameLocale } from "../../lib/games/game-text";
import { LS_SLUG } from "../../lib/games/long-short";
import { playerTag } from "../../lib/games/long-short-board";
import { LS_COPY, type LsLocale } from "../../lib/games/long-short-text";
import { NAME_KEY, PID_KEY, fill, palette, pct, store } from "../../lib/games/long-short-ui";
import { MO_SLUG } from "../../lib/games/market-oracle";
import { EF_COPY } from "../../lib/games/etf-forge-text";
import { parseFirm, rankOf } from "../../lib/games/fund-tycoon";
import { FT_COPY } from "../../lib/games/fund-tycoon-text";
import { LOUNGE_ASSETS, LOUNGE_SLUG, loungePoints, nextVisit, tierOf, type LoungeState, type Visit } from "../../lib/games/market-lounge";
import { LG_COPY, type LoungeGame } from "../../lib/games/market-lounge-text";
import { getRecord } from "../../lib/games/records";
import { kstDay } from "../../lib/games/long-short";

const VISIT_KEY = "oiyo:market-lounge:visit";
const ETF_STARS_KEY = "oiyo:etf-forge:stars";
const FIRM_KEY = "oiyo:fund-tycoon:save";

type Member = { name: string; tag: string | null; etfStars: number; firmRank: number; streak: number; arena: { w: number; l: number }; oracle: { w: number; l: number } };

function readMember(): Member {
  const now = Date.now();
  const pid = store(PID_KEY);
  let etfStars = 0;
  try {
    const raw = JSON.parse(store(ETF_STARS_KEY) ?? "[]") as unknown;
    if (Array.isArray(raw)) etfStars = raw.reduce((sum: number, s) => sum + (Number.isInteger(s) ? Math.max(0, Math.min(3, s as number)) : 0), 0);
  } catch {
    etfStars = 0;
  }
  const firm = parseFirm(store(FIRM_KEY), now);
  let previous: Visit | null = null;
  try {
    previous = JSON.parse(store(VISIT_KEY) ?? "null") as Visit | null;
  } catch {
    previous = null;
  }
  const visit = nextVisit(previous, kstDay(new Date(now)));
  store(VISIT_KEY, JSON.stringify(visit));
  const arena = getRecord(LS_SLUG);
  const oracle = getRecord(MO_SLUG);
  return {
    name: store(NAME_KEY) ?? "",
    tag: pid && /^[a-f0-9]{16}$/.test(pid) ? playerTag(pid) : null,
    etfStars,
    firmRank: firm ? rankOf(firm.run) : 0,
    streak: visit.streak,
    arena: { w: arena.w, l: arena.l },
    oracle: { w: oracle.w, l: oracle.l },
  };
}

const ROUTES: Record<LoungeGame, string> = { arena: "long-short-arena", oracle: "market-oracle", etf: "etf-forge", firm: "fund-tycoon" };

export default function MarketLounge({ locale: pageLocale }: { locale?: string }) {
  const locale = normalizeGameLocale(pageLocale) as LsLocale;
  const c = LG_COPY[locale] ?? LG_COPY.en;
  const assetNames = (LS_COPY[locale] ?? LS_COPY.en).assets;
  const etfCopy = EF_COPY[locale] ?? EF_COPY.en;
  const firmCopy = FT_COPY[locale] ?? FT_COPY.en;
  const pal = palette(locale);
  const tone = (v: number) => (v > 0 ? pal.upText : v < 0 ? pal.downText : "text-muted-foreground");
  const base = `/${pageLocale ?? locale}`;

  const [member, setMember] = useState<Member | null>(null);
  const [data, setData] = useState<LoungeState | null>(null);
  const [down, setDown] = useState(false);

  useEffect(() => {
    setMember(readMember());
    let alive = true;
    (async () => {
      try {
        const res = await fetch("/api/market-lounge");
        if (!res.ok) throw new Error(String(res.status));
        const body = (await res.json()) as LoungeState;
        if (!body.ok) throw new Error("unbound");
        if (alive) setData(body);
      } catch {
        if (alive) setDown(true);
      }
    })();
    return () => {
      alive = false;
    };
  }, []);

  const score = useMemo(() => (member ? loungePoints(member) : null), [member]);
  const tier = score ? tierOf(score.total) : null;
  const isMe = (name: string, tag: string) => !!member && !!member.tag && member.tag === tag && member.name === name;

  const icons: Record<LoungeGame, typeof Trophy> = { arena: CandlestickChart, oracle: Sparkles, etf: PieChart, firm: Building2 };
  const row = (key: string, rank: number, name: string, tag: string, main: string, value: string, valueTone: string) => (
    <li key={key} className={`flex items-center gap-2 rounded px-1 py-0.5 text-sm ${isMe(name, tag) ? "bg-accent" : "odd:bg-muted"}`}>
      <span className="w-5 text-right font-mono text-xs text-muted-foreground">{rank}</span>
      <span className="min-w-0 flex-1 truncate">
        {main}
        <span className="text-xs text-muted-foreground"> {name}#{tag}{isMe(name, tag) ? ` · ${c.me}` : ""}</span>
      </span>
      <span className={`font-mono text-xs ${valueTone}`}>{value}</span>
    </li>
  );
  const board = (title: string, rows: React.ReactNode[]) => (
    <div className="space-y-0.5">
      <p className="text-xs font-semibold text-muted-foreground">{title}</p>
      {rows.length ? <ol className="space-y-0.5">{rows}</ol> : <p className="text-xs text-muted-foreground">{c.empty}</p>}
    </div>
  );
  const table = (game: LoungeGame, body: React.ReactNode) => {
    const Icon = icons[game];
    return (
      <section key={game} className="space-y-2 rounded-lg border border-border p-2" aria-label={c.games[game].name}>
        <div className="flex items-center justify-between gap-2">
          <div className="min-w-0">
            <p className="flex items-center gap-1 font-semibold">
              <Icon className="size-4 shrink-0" />
              <span className="truncate">{c.games[game].name}</span>
            </p>
            <p className="truncate text-xs text-muted-foreground">{c.games[game].blurb}</p>
          </div>
          <Button asChild className="min-h-11">
            <a href={`${base}/${ROUTES[game]}/`}>{c.enter}</a>
          </Button>
        </div>
        {body}
      </section>
    );
  };

  return (
    <div data-game={LOUNGE_SLUG} className="mx-auto w-full max-w-xl space-y-3">
      <section className="space-y-2 rounded-lg border border-primary/40 p-3" aria-label={c.card}>
        <div className="flex items-center justify-between gap-2">
          <p className="flex items-center gap-1 text-sm font-semibold">
            <Crown className="size-4" />
            <span>{c.card}</span>
          </p>
          {member ? (
            <Badge variant="outline">
              <Flame className="size-3" />
              {fill(c.streak, member.streak)}
            </Badge>
          ) : null}
        </div>
        {member && score && tier ? (
          <>
            <p className="text-2xl font-bold">{fill(c.tier, tier.tier, c.tiers[tier.tier - 1])}</p>
            <p className="text-sm">
              {member.name ? (
                <span className="font-medium">{member.name}{member.tag ? <span className="text-muted-foreground">#{member.tag}</span> : null}</span>
              ) : (
                <span className="text-muted-foreground">{c.guest}</span>
              )}
            </p>
            <progress className="block h-2 w-full" value={tier.progress} max={1} aria-label={fill(c.points, score.total)} />
            <p className="text-sm">
              {fill(c.points, score.total.toLocaleString("en-US"))}
              <span className="text-muted-foreground"> · {tier.next === null ? c.maxTier : fill(c.toNext, (tier.next - score.total).toLocaleString("en-US"))}</span>
            </p>
            <ul className="grid grid-cols-2 gap-1 text-xs text-muted-foreground">
              <li>{fill(c.part, c.games.arena.name, score.parts.arena)}</li>
              <li>{fill(c.part, c.games.oracle.name, score.parts.oracle)}</li>
              <li>{fill(c.part, c.games.etf.name, score.parts.etf)}</li>
              <li>{fill(c.part, c.games.firm.name, score.parts.firm)}</li>
              <li>{fill(c.part, c.streakPart, score.parts.streak)}</li>
            </ul>
          </>
        ) : (
          <p className="text-sm text-muted-foreground" role="status">…</p>
        )}
        <p className="text-xs text-muted-foreground">{c.howPoints}</p>
      </section>

      <p className="flex items-center gap-1 font-semibold">
        <Trophy className="size-4" />
        <span>{c.tables}</span>
        {data ? <Badge variant="outline">{data.today}</Badge> : null}
      </p>
      {down ? <p className="rounded-md border border-border p-2 text-sm text-muted-foreground" role="status">{c.off}</p> : null}

      {table("arena", data ? (
        <>
          {board(c.arenaDaily, data.arena.daily.map((e, i) => row(`d-${e.name}-${e.tag}`, i + 1, e.name, e.tag, "", pct(e.bp), tone(e.bp))))}
          {board(c.arenaWeekly, data.arena.weekly.map((e, i) => row(`w-${e.name}-${e.tag}`, i + 1, e.name, e.tag, "", pct(e.bp), tone(e.bp))))}
        </>
      ) : null)}

      {table("oracle", data ? (
        <>
          <div className="rounded-md bg-muted p-2 text-xs">
            <p className="font-semibold">{c.crowdTitle}</p>
            {data.oracle.result.bettors === 0 ? <p className="text-muted-foreground">{c.crowdNone}</p> : null}
            {data.oracle.result.bettors > 0 ? LOUNGE_ASSETS.map((id, i) => (
              <p key={id}>
                {fill(c.crowdLine, assetNames[id].name, Math.round((data.oracle.result.crowdUp[i] / data.oracle.result.bettors) * 100), "")}
                <span className={tone(data.oracle.result.moveBp[i])}>{pct(data.oracle.result.moveBp[i])}</span>
              </p>
            )) : null}
            {data.oracle.result.bettors > 0 ? <p className="text-muted-foreground">{fill(c.bettors, data.oracle.result.bettors)}</p> : null}
          </div>
          {board(c.oracleSeason, data.oracle.entries.map((e, i) => row(`o-${e.name}-${e.tag}`, i + 1, e.name, e.tag, "", fill(c.pts, e.points), "")))}
        </>
      ) : null)}

      {table("etf", (
        <>
          {data ? <p className="text-xs">{fill(c.regime, etfCopy.regimes[data.etf.regime].name)}</p> : null}
          {member ? <p className="text-xs text-muted-foreground">{fill(c.etfMine, member.etfStars)}</p> : null}
          {data ? board(c.etfWeek, data.etf.entries.map((e, i) => row(`e-${e.name}-${e.tag}`, i + 1, e.name, e.tag, e.etf, pct(e.bp), tone(e.bp)))) : null}
        </>
      ))}

      {table("firm", member ? (
        <p className="text-sm">{member.firmRank > 0 ? fill(c.firmMine, member.firmRank, firmCopy.ranks[member.firmRank - 1]) : <span className="text-muted-foreground">{c.firmNone}</span>}</p>
      ) : null)}

      <p className="rounded-md border border-border p-2 text-xs text-muted-foreground">{c.disclaimer}</p>
    </div>
  );
}
