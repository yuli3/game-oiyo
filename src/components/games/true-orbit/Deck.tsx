/** Between two missions of the voyage: how far it has come, what is left, and what to fly next. */
import type { CSSProperties } from "react";
import { Compass, Crosshair, Fuel, LifeBuoy, Rocket, Share2, Shuffle, Star, Users } from "lucide-react";
import type { Copy } from "./copy";
import { fill } from "./copy";
import type { formats } from "./format";
import type { Mission } from "./missions";
import type { BodyId } from "./core";
import { CAMP, lastCamp, parts, PERKS, STAGES, starsIn, type Perk, type Run } from "./run";
import type { VoyageCopy } from "./voyage-copy";
import { briefOf, nameOf, nearOf, worldOf } from "./words";

const SIGN: Record<Perk, typeof Rocket> = { hull: Rocket, crew: Users, tank: Fuel, guide: Crosshair, maps: Compass };
const main = "inline-flex min-h-12 items-center justify-center gap-2 rounded-lg bg-orbit-amber px-5 text-base font-black text-orbit-void transition-transform active:scale-95 disabled:opacity-40";
const side = "inline-flex min-h-11 items-center justify-center gap-2 rounded-lg border border-orbit-line bg-orbit-panel/85 px-3 text-sm font-bold text-orbit-ink transition-transform active:scale-95 disabled:opacity-40";
const choice = "flex min-h-14 w-full flex-col gap-1.5 rounded-xl border border-orbit-line bg-orbit-panel/90 p-3 text-left transition-colors hover:border-orbit-amber active:bg-orbit-line";

export interface DeckProps {
  run: Run;
  /** The two missions on offer; null while they are being made. */
  cards: Mission[] | null;
  note: string | null;
  c: Copy;
  v: VoyageCopy;
  f: ReturnType<typeof formats>;
  onPick(m: Mission): void;
  onRedraw(): void;
  onFit(p: Perk): void;
  onShare(): void;
  shared: boolean;
  onAgain(): void;
  onFresh(): void;
}

/** The picture of worlds, eight to a row. */
const FACES: BodyId[] = ["callisto", "earth", "europa", "ganymede", "io", "jupiter", "mars", "mercury", "moon", "neptune", "pluto", "saturn", "titan", "triton", "uranus", "venus"];
function Face({ body }: { body: BodyId }) {
  const i = FACES.indexOf(body);
  return i < 0 ? null : <span className="true-orbit-face size-14 sm:size-20 shrink-0" style={{ "--col": i % 8, "--row": Math.floor(i / 8) } as CSSProperties} aria-hidden="true" />;
}

/** Thirty stops in a row; a tall one is a station. */
function Route({ stage, stars, label }: { stage: number; stars: number[]; label: string }) {
  return (
    <ol className="true-orbit-route flex items-end gap-0.5 sm:gap-1" role="img" aria-label={label}>
      {Array.from({ length: STAGES }, (_, i) => (
        <li key={i} data-camp={(i + 1) % CAMP === 0} data-at={i + 1 < stage ? "done" : i + 1 === stage ? "here" : "ahead"} data-stars={stars[i] ?? 0} />
      ))}
    </ol>
  );
}

export function Deck({ run, cards, note, c, v, f, onPick, onRedraw, onFit, onShare, shared, onAgain, onFresh }: DeckProps) {
  const { stage } = run;
  const ended = stage > STAGES;
  const over = !ended && run.craft === 0;
  const left = [
    { sign: Rocket, name: v.craft, n: run.craft },
    { sign: LifeBuoy, name: v.helps, n: run.helps },
  ];
  return (
    <div className="true-orbit-deck absolute inset-0 flex flex-col gap-4 overflow-y-auto overscroll-contain bg-orbit-void/80 p-3 pt-16 touch-pan-y sm:p-6 sm:pt-16">
      <div className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-4">
        <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-2">
          <div>
            <p className="true-orbit-word text-sm font-semibold text-orbit-dim">{v.title}</p>
            <p role="heading" aria-level={2} className="text-4xl font-black leading-tight tabular-nums sm:text-5xl sm:leading-tight">{fill(v.stage, { n: Math.min(stage, STAGES) })}</p>
          </div>
          {ended ? null : (
            <dl className="flex gap-4">
              {left.map(({ sign: Sign, name, n }) => (
                <div key={name} className={n ? "" : "text-orbit-rose"}>
                  <dt className="text-xs font-semibold text-orbit-dim">{name}</dt>
                  <dd className="flex items-center gap-1.5 text-xl font-black tabular-nums"><Sign className="size-4" aria-hidden="true" />{n}</dd>
                </div>
              ))}
            </dl>
          )}
        </div>
        <Route stage={stage} stars={run.stars} label={`${Math.min(stage, STAGES)}/${STAGES}`} />
        <p className="true-orbit-word flex min-h-5 items-center gap-1.5 text-sm font-semibold text-orbit-dim" role="status">
          {note ?? (starsIn(run) ? <><Star className="size-4 fill-current text-orbit-gold" aria-hidden="true" />{fill(v.stars, { n: starsIn(run) })}</> : v.lead)}
        </p>

        {ended ? (
          <div className="flex flex-col items-start gap-3">
            <p className="text-3xl font-black text-orbit-gold sm:text-4xl">{v.all}</p>
            <p className="flex items-center gap-2 text-5xl font-black tabular-nums"><Star className="size-10 fill-current text-orbit-gold" aria-hidden="true" />{starsIn(run)}<span className="text-2xl text-orbit-dim">/ {STAGES * 3}</span></p>
            <p className="true-orbit-word max-w-md text-base font-medium leading-relaxed">{fill(v.allSays, { n: starsIn(run) })}</p>
            <ul className="flex flex-wrap gap-x-4 gap-y-1 text-sm font-semibold text-orbit-dim">
              {PERKS.filter((p) => run.perks[p]).map((p) => {
                const Sign = SIGN[p];
                return <li key={p} className="flex items-center gap-1.5"><Sign className="size-4 text-orbit-teal" aria-hidden="true" />{v.perk[p][0]} <span className="tabular-nums text-orbit-ink">×{run.perks[p]}</span></li>;
              })}
            </ul>
            <div className="flex flex-wrap gap-2">
              <button type="button" className={main} onClick={onFresh}><Rocket className="size-5" aria-hidden="true" /><span>{v.fresh}</span></button>
              <button type="button" className={side} onClick={onShare}><Share2 className="size-4" aria-hidden="true" /><span>{shared ? c.shared : c.share}</span></button>
            </div>
          </div>
        ) : over ? (
          <div className="flex flex-col items-start gap-3">
            <p className="text-2xl font-black text-orbit-rose">{v.over}</p>
            <p className="max-w-md text-base font-medium leading-relaxed">{fill(v.overSays, { n: stage, m: lastCamp(stage) })}</p>
            <button type="button" className={main} onClick={onAgain}><Rocket className="size-5" aria-hidden="true" /><span>{fill(v.again, { n: lastCamp(stage) })}</span></button>
            {stage > CAMP ? <button type="button" className={side} onClick={onFresh}>{v.fresh}</button> : null}
          </div>
        ) : run.camp ? (
          <div className="flex flex-col gap-3">
            <div>
              <p className="text-2xl font-black text-orbit-teal">{v.camp}</p>
              <p className="text-base font-medium">{v.campSays}</p>
            </div>
            <div className="grid gap-2 sm:grid-cols-3">
              {parts(run).map((p) => {
                const Sign = SIGN[p];
                return (
                  <button key={p} type="button" data-part={p} className={choice} onClick={() => onFit(p)}>
                    <span className="flex items-center gap-2 text-lg font-black"><Sign className="size-5 text-orbit-teal" aria-hidden="true" />{v.perk[p][0]}</span>
                    <span className="text-sm font-medium leading-snug text-orbit-dim">{v.perk[p][1]}</span>
                  </button>
                );
              })}
            </div>
          </div>
        ) : cards ? (
          <div className="flex flex-col gap-3">
            <div className="flex items-center justify-between gap-3">
              <p className="text-lg font-black leading-tight">{v.pick}</p>
              <button type="button" className={`${side} shrink-0`} disabled={!run.rolls} onClick={onRedraw}><Shuffle className="size-4" aria-hidden="true" /><span>{v.redraw}</span><span className="tabular-nums text-orbit-dim">{run.rolls}</span></button>
            </div>
            <div className="grid gap-2 sm:grid-cols-2">
              {cards.map((m, i) => (
                <button key={i} type="button" data-offer={m.voyage?.family} className={choice} onClick={() => onPick(m)}>
                  <span className="flex items-center gap-3">
                    <Face body={worldOf(m)} />
                    <span className="flex min-w-0 flex-col gap-1">
                      <span className="text-xl font-black leading-tight">{nameOf(c, v, m)}</span>
                      <span className="text-xs font-semibold text-orbit-dim">{f.day(m.date)}{m.voyage?.near ? <><br />{nearOf(v, f, m)}</> : null}</span>
                    </span>
                  </span>
                  <span className="text-sm font-medium leading-snug">{briefOf(c, v, m)}</span>
                  {m.voyage?.twists.length ? (
                    <span className="true-orbit-twists mt-1 flex flex-col gap-1 text-sm leading-snug">
                      {m.voyage.twists.map((t) => <span key={t}><b className="text-orbit-amber">{v.twist[t][0]}</b> <span className="font-medium text-orbit-dim">{v.twist[t][1]}</span></span>)}
                    </span>
                  ) : null}
                </button>
              ))}
            </div>
            <p className="text-sm font-medium text-orbit-dim">{v.rule}</p>
          </div>
        ) : <p className="flex items-center gap-2 py-10 text-base font-bold" role="status"><Compass className="size-5 animate-spin text-orbit-amber motion-reduce:animate-none" aria-hidden="true" />{v.drawing}</p>}
      </div>
    </div>
  );
}
