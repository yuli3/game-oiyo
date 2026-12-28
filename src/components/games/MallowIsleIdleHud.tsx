import { BookOpen, CircleDollarSign, Clock, Droplets, Hammer, Heart, Lightbulb, Mail, Map as MapIcon, PawPrint, Sailboat, ScrollText, Wind, X, ChevronLeft, ChevronRight, Gift, Sparkle } from "lucide-react";
import { type CSSProperties, type ReactNode, useCallback, useEffect, useRef, useState } from "react";
import {
  FINDS_PER_ISLAND,
  FRIEND_BONUS,
  HEART_STEPS,
  ISLANDS,
  ISLAND_NEIGHBOURS,
  LEVEL_MAX,
  NEIGHBOURS,
  QUEST_COUNT,
  STORE_HOURS,
  TRIP_HOURS,
  canDeliver,
  coinsPerSecond,
  cycleSeconds,
  findRarity,
  friendStep,
  goodPrice,
  harvestPieces,
  islandFactor,
  islandFinds,
  keptGoods,
  letterKeys,
  lettersOf,
  levelsCost,
  lighthouseLit,
  neighbourIsland,
  nextMilestone,
  openCost,
  questAt,
  questProgress,
  questReady,
  sellable,
  setComplete,
  shortNumber,
  storeCost,
  storeHours,
  totalFinds,
  tripFinds,
  windIsland,
  type FoundThing,
  type IdleSave,
  type NeighbourId,
  type QuestReward,
  type TripHours,
} from "../../lib/games/mallow-isle-idle";
import { useIsleIcon, type IsleIconKey } from "../../lib/games/mallow-isle-icons";
import type { IdleText } from "../../lib/games/mallow-isle-text";
import type { Welcome } from "./useMallowIdle";

/** The paper panels of the idle game. Everything sits on one layer: rows are parted by lines, not by cards. */

const PAPER = "border border-white/60 bg-(--mi-cream)/90 text-(--mi-ink) shadow-lg";
/** Panels and cards that must be read: the same paper, not see-through. */
const SHEET = "border border-white/60 bg-(--mi-cream) text-(--mi-ink) shadow-lg";
const GO = "border border-(--mi-sage-edge) bg-(--mi-sage) text-(--mi-ink) transition hover:brightness-105 active:scale-95 disabled:border-transparent disabled:bg-(--mi-track)/60 disabled:text-(--mi-moss) disabled:active:scale-100";

export type PanelId = "map" | "board" | "book" | "friends" | "store";
/** A card in the middle that waits for the player. */
export type IsleCard =
  | { kind: "light"; reward: QuestReward; island: number }
  | { kind: "boat"; found: FoundThing[]; island: number };

export interface IdleActions {
  grow: (spot: number, count: number) => void;
  water: (spot: number) => void;
  sell: () => void;
  growStore: () => void;
  deliver: (slot: number) => void;
  skip: (slot: number) => void;
  finishQuest: () => void;
  sendBoat: (island: number, hours: TripHours) => void;
  welcomeBoat: () => void;
  readLetters: (who: NeighbourId) => void;
  travel: (island: number) => void;
}

export function IsleIcon({ icon, className = "", hidden = false }: { icon: IsleIconKey; className?: string; hidden?: boolean }) {
  const src = useIsleIcon(icon);
  return src
    ? <img src={src} alt="" draggable={false} className={`object-contain ${hidden ? "opacity-20 brightness-0" : ""} ${className}`} />
    : <span className={`block rounded-full bg-(--mi-track)/50 ${className}`} aria-hidden="true" />;
}

function Bar({ value, className = "" }: { value: number; className?: string }) {
  return (
    <span className={`block h-1.5 overflow-hidden rounded-full bg-(--mi-track) ${className}`} style={{ "--fill": `${Math.max(0, Math.min(1, value)) * 100}%` } as CSSProperties}>
      <span className="block h-full w-(--fill) rounded-full bg-(--mi-rose) transition-all duration-500" />
    </span>
  );
}

function Coins({ value, locale, className = "" }: { value: number; locale: string; className?: string }) {
  return (
    <span className={`inline-flex items-center gap-1 tabular-nums ${className}`}>
      <CircleDollarSign className="size-4 shrink-0 text-(--mi-gold)" strokeWidth={2.6} aria-hidden="true" />
      {shortNumber(value, locale)}
    </span>
  );
}

/** Time left as hours and minutes, at least one minute. */
const left = (ms: number, text: IdleText): string => {
  const minutes = Math.max(1, Math.ceil(ms / 60_000));
  return text.ui.time(Math.floor(minutes / 60), minutes % 60);
};

/** What the request asks for, in words. */
function needText(save: IdleSave, text: IdleText, locale: string): string {
  const { need } = questAt(save.quest);
  if (need.type === "level") return text.ui.needLevel(text.goods[need.spot], need.n);
  if (need.type === "orders") return text.ui.needOrders(need.n);
  if (need.type === "finds") return text.ui.needFinds(need.n);
  return text.ui.needLight(shortNumber(need.coins, locale));
}

// ─── The sheet every panel opens in ─────────────────────────────────────────────────────────────────────────────────

function Sheet({ title, onClose, closeLabel, children, note }: { title: string; onClose: () => void; closeLabel: string; children: ReactNode; note?: ReactNode }) {
  const close = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    const before = document.activeElement as HTMLElement | null;
    close.current?.focus({ preventScroll: true });
    return () => before?.focus?.({ preventScroll: true });
  }, []);
  return (
    <section
      role="dialog"
      aria-label={title}
      data-isle-panel
      onKeyDown={(event) => { event.stopPropagation(); if (event.key === "Escape") onClose(); }}
      className={`absolute inset-x-0 bottom-0 z-50 flex max-h-9/10 flex-col rounded-t-3xl motion-safe:animate-in motion-safe:slide-in-from-bottom-8 motion-safe:fade-in sm:inset-y-4 sm:right-4 sm:left-auto sm:max-h-none sm:w-104 sm:rounded-3xl ${SHEET}`}
    >
      <header className="flex items-center gap-3 px-5 pt-3 pb-2">
        <div className="min-w-0 flex-1">
          <h3 className="font-sans text-lg font-black">{title}</h3>
          {note && <div className="text-xs font-semibold text-(--mi-moss)">{note}</div>}
        </div>
        <button ref={close} type="button" onClick={onClose} aria-label={closeLabel} className="-mr-2 grid size-11 shrink-0 place-items-center rounded-full hover:bg-(--mi-track)/60">
          <X className="size-5" />
        </button>
      </header>
      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 pb-5 touch-pan-y">{children}</div>
    </section>
  );
}

// ─── Panels ─────────────────────────────────────────────────────────────────────────────────────────────────────────

interface PanelProps { save: IdleSave; text: IdleText; locale: string; island: number; comfort: number; actions: IdleActions }

function MapPanel({ save, text, island, actions }: PanelProps) {
  const [aim, setAim] = useState(island);
  const wind = windIsland(save.day, save.islands);
  const back = Boolean(save.trip) && save.trip!.endsAt <= save.lastSeen;
  return (
    <>
      <div className="border-b border-(--mi-track) pb-3">
        <p className="flex items-center gap-2 text-sm font-black"><Sailboat className="size-5 text-(--mi-rose)" aria-hidden="true" />{text.ui.boat}</p>
        {save.islands < 2 ? <p className="mt-1 text-sm text-(--mi-moss)">{text.ui.boatLater}</p>
          : save.trip ? (
            back
              ? <button type="button" onClick={actions.welcomeBoat} className={`mt-2 min-h-11 w-full rounded-xl px-4 text-sm font-black ${GO} mallow-ready`}>{text.ui.boatBack} · {text.ui.receive}</button>
              : <p className="mt-1 flex items-center gap-1.5 text-sm text-(--mi-moss)"><Clock className="size-4" aria-hidden="true" />{text.ui.sailing(text.islands[save.trip.island].name)} · {left(save.trip.endsAt - save.lastSeen, text)}</p>
          ) : (
            <>
              <p className="mt-1 text-sm text-(--mi-moss)">{text.ui.boatHelp} · <b className="text-(--mi-ink)">{text.islands[aim].name}</b></p>
              <div className="mt-2 grid grid-cols-3 gap-2">
                {TRIP_HOURS.map((hours) => (
                  <button key={hours} type="button" onClick={() => actions.sendBoat(aim, hours)} className={`min-h-12 rounded-xl px-2 text-sm font-black ${GO}`}>
                    {text.ui.hours(hours)}<span className="block text-xs font-bold text-(--mi-moss)">{text.ui.findsCount(tripFinds(hours))}</span>
                  </button>
                ))}
              </div>
            </>
          )}
      </div>
      <ul>
        {ISLANDS.map((id, i) => {
          const open = i < save.islands;
          return (
            <li key={id} className="flex items-center gap-3 border-b border-(--mi-track) py-2.5 last:border-0">
              <button type="button" disabled={!open} onClick={() => setAim(i)} aria-pressed={save.islands > 1 && !save.trip ? aim === i : undefined} aria-label={text.islands[i].name}
                className={`relative h-14 w-22 shrink-0 overflow-hidden rounded-xl border-2 ${open && aim === i && save.islands > 1 && !save.trip ? "border-(--mi-rose)" : "border-transparent"}`}>
                <img src={`/games/mallow-isle/${id}.webp`} alt="" loading="lazy" width="320" height="204" className={`size-full object-cover ${open ? "" : "opacity-60 blur-xs grayscale"}`} />
              </button>
              <div className="min-w-0 flex-1">
                <p className="flex items-center gap-1.5 text-sm font-black">
                  {text.islands[i].name}
                  {open && <Lightbulb className={`size-4 ${lighthouseLit(save, i) ? "fill-(--mi-gold) text-(--mi-gold)" : "text-(--mi-moss)/50"}`} role="img" aria-label={lighthouseLit(save, i) ? text.ui.lit : text.ui.dark} />}
                </p>
                <p className="text-xs leading-snug text-(--mi-moss)">{open ? text.islands[i].about : text.ui.fog}</p>
                {open && wind === i && <p className="mt-0.5 flex items-center gap-1 text-xs font-bold text-(--mi-rose-ink)"><Wind className="shrink-0 size-3.5" aria-hidden="true" />{text.ui.wind}</p>}
                {open && <p className="mt-0.5 text-xs font-bold text-(--mi-moss)">{text.ui.book} {islandFinds(save, i)}/{FINDS_PER_ISLAND}</p>}
              </div>
              {open && (i === island
                ? <span className="shrink-0 text-xs font-bold text-(--mi-moss)">{text.ui.here}</span>
                : <button type="button" onClick={() => actions.travel(i)} className={`min-h-11 shrink-0 rounded-xl px-4 text-sm font-black ${GO}`}>{text.ui.visit}</button>)}
            </li>
          );
        })}
      </ul>
    </>
  );
}

function BoardPanel({ save, text, locale, actions }: PanelProps) {
  return (
    <ul>
      {save.board.map(({ order }, slot) => (
        <li key={slot} className="flex min-h-24 items-center gap-3 border-b border-(--mi-track) py-3 last:border-0">
          {order ? (
            <>
              <div className="w-14 shrink-0 text-center">
                <IsleIcon icon={`who:${order.who}`} className="mx-auto size-12" />
                <p className="text-xs font-black">{text.neighbours[order.who].name}</p>
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap gap-x-3 gap-y-1">
                  {order.wants.map(({ good, n }) => {
                    const enough = save.goods[good] >= n;
                    return (
                      <span key={good} className="inline-flex items-center gap-1 text-xs font-bold tabular-nums" title={text.goods[good]}>
                        <IsleIcon icon={`good:${good}`} className="size-7" />
                        <span className="sr-only">{text.goods[good]}</span>
                        <span className={enough ? "text-(--mi-ink)" : "text-(--mi-rose-ink)"}>{shortNumber(Math.min(save.goods[good], n), locale)}/{shortNumber(n, locale)}</span>
                      </span>
                    );
                  })}
                </div>
                <p className="mt-1 flex flex-wrap items-center gap-x-3 text-sm font-black">
                  <Coins value={order.coins} locale={locale} />
                  {order.gift && <span className="inline-flex items-center gap-1 text-xs text-(--mi-rose-ink)"><Gift className="size-4" aria-hidden="true" />{text.ui.gift}</span>}
                </p>
              </div>
              <div className="flex shrink-0 flex-col items-stretch">
                <button type="button" disabled={!canDeliver(save, slot)} onClick={() => actions.deliver(slot)} className={`min-h-11 rounded-xl px-3 text-sm font-black ${GO}`}>{text.ui.deliver}</button>
                <button type="button" onClick={() => actions.skip(slot)} className="min-h-11 px-2 text-xs font-bold text-(--mi-moss) hover:underline">{text.ui.skip}</button>
              </div>
            </>
          ) : <p className="w-full text-center text-sm text-(--mi-moss)">{text.ui.writing}</p>}
        </li>
      ))}
    </ul>
  );
}

function BookPanel({ save, text, island }: PanelProps) {
  const [page, setPage] = useState(island);
  const open = page < save.islands;
  const keepsake = page * FINDS_PER_ISLAND + 6;
  return (
    <>
      <div className="flex items-center justify-between border-b border-(--mi-track) pb-2">
        <button type="button" disabled={page === 0} onClick={() => setPage(page - 1)} aria-label={text.islands[Math.max(0, page - 1)].name} className="grid size-11 place-items-center rounded-full hover:bg-(--mi-track)/60 disabled:opacity-30"><ChevronLeft className="size-5" /></button>
        <p className="text-center text-sm font-black">{text.islands[page].name}<span className="block text-xs font-bold text-(--mi-moss)">{islandFinds(save, page)}/{FINDS_PER_ISLAND}</span></p>
        <button type="button" disabled={page === ISLANDS.length - 1} onClick={() => setPage(page + 1)} aria-label={text.islands[Math.min(7, page + 1)].name} className="grid size-11 place-items-center rounded-full hover:bg-(--mi-track)/60 disabled:opacity-30"><ChevronRight className="size-5" /></button>
      </div>
      <ul className="grid grid-cols-3 gap-x-2 gap-y-4 pt-4">
        {text.finds[page].map((name, i) => {
          const find = page * FINDS_PER_ISLAND + i;
          const have = save.finds[find] > 0;
          return (
            <li key={find} className={`text-center ${i === 6 ? "col-span-3" : ""}`}>
              <IsleIcon icon={`find:${find}`} hidden={!have} className="mx-auto size-18" />
              <p className="mt-1 text-xs leading-tight font-black">{have ? name : text.ui.unknown}</p>
              <p className="text-xs text-(--mi-moss)">{text.ui.rarity[findRarity(find)]}{have && save.finds[find] > 1 ? ` · ${save.finds[find]}` : ""}</p>
            </li>
          );
        })}
      </ul>
      {save.finds[keepsake] > 0 && <p className="mt-3 text-center font-serif text-base text-(--mi-ink) italic">“{text.notes[page]}”</p>}
      <p className="mt-4 border-t border-(--mi-track) pt-3 text-center text-xs font-bold text-(--mi-moss)">{!open ? text.ui.fog : setComplete(save, page) ? text.ui.setDone : text.ui.setHelp}</p>
    </>
  );
}

function FriendsPanel({ save, text, actions }: PanelProps) {
  const [reading, setReading] = useState<NeighbourId | null>(null);
  return (
    <ul>
      {NEIGHBOURS.map((who) => {
        const met = neighbourIsland(who) < save.islands;
        const step = friendStep(save.hearts[who]);
        const next = HEART_STEPS[step];
        const letters = lettersOf(save, who);
        const unread = letterKeys(save).some((key) => key.startsWith(`${who}:`) && !save.letters.includes(key));
        return (
          <li key={who} className="border-b border-(--mi-track) py-3 last:border-0">
            <div className="flex items-center gap-3">
              <IsleIcon icon={`who:${who}`} hidden={!met} className="size-14 shrink-0" />
              <div className="min-w-0 flex-1">
                <p className="text-sm font-black">{met ? text.neighbours[who].name : "?"}</p>
                <p className="text-xs text-(--mi-moss)">{met ? text.neighbours[who].about : text.ui.stranger}</p>
                {met && (
                  <>
                    <p className="mt-1 flex items-center gap-0.5" role="img" aria-label={`${step}/${HEART_STEPS.length}`}>
                      {HEART_STEPS.map((_, i) => <Heart key={i} className={`size-4 ${i < step ? "fill-(--mi-rose) text-(--mi-rose)" : "text-(--mi-moss)/40"}`} aria-hidden="true" />)}
                    </p>
                    <p className="mt-0.5 text-xs font-bold text-(--mi-moss)">
                      {step > 0 && <>{text.ui.friendBonus(Math.round((step * FRIEND_BONUS * 100) / ISLAND_NEIGHBOURS[neighbourIsland(who)].length))} · </>}
                      {next ? text.ui.friendNext(next - save.hearts[who]) : text.ui.friendMost}
                    </p>
                  </>
                )}
              </div>
              {met && letters > 0 && (
                <button type="button" aria-expanded={reading === who} onClick={() => { setReading(reading === who ? null : who); if (unread) actions.readLetters(who); }}
                  className={`inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-xl px-3 text-sm font-black ${GO} ${unread ? "mallow-ready" : ""}`}>
                  <Mail className="size-4" aria-hidden="true" />{text.ui.letter}
                </button>
              )}
            </div>
            {reading === who && text.neighbours[who].letters.slice(0, letters).map((letter) => (
              <p key={letter} className="mt-3 border-l-2 border-(--mi-blush) pl-3 font-serif text-base leading-relaxed">{letter}</p>
            ))}
          </li>
        );
      })}
    </ul>
  );
}

function StorePanel({ save, text, locale, actions }: PanelProps) {
  const cost = storeCost(save);
  const kept = keptGoods(save);
  const items = save.goods.flatMap((n, good) => (n > 0 ? [{ good, n }] : []));
  const value = sellable(save);
  return (
    <>
      <div className="flex items-center gap-3 border-b border-(--mi-track) pb-3">
        <p className="min-w-0 flex-1 text-sm">{text.ui.storeHolds(storeHours(save))}</p>
        {cost === null
          ? <span className="max-w-32 text-xs font-bold text-(--mi-moss)">{text.ui.storeMost}</span>
          : <button type="button" disabled={save.coins < cost} onClick={actions.growStore} className={`min-h-12 shrink-0 rounded-xl px-3 text-sm font-black ${GO}`}>{text.ui.storeGrow(STORE_HOURS[save.store + 1])}<Coins value={cost} locale={locale} className="flex justify-center text-xs" /></button>}
      </div>
      {items.length === 0 ? <p className="py-8 text-center text-sm text-(--mi-moss)">{text.ui.storeEmpty}</p> : (
        <ul className="grid grid-cols-2 gap-x-4">
          {items.map(({ good, n }) => (
            <li key={good} className="flex items-center gap-2 border-b border-(--mi-track) py-2">
              <IsleIcon icon={`good:${good}`} className="size-10 shrink-0" />
              <div className="min-w-0">
                <p className="truncate text-xs font-bold">{text.goods[good]}</p>
                <p className="flex items-center gap-2 text-sm font-black tabular-nums">{shortNumber(n, locale)}{kept[good] > 0 && <ScrollText className="size-3.5 text-(--mi-rose)" aria-hidden="true" />}</p>
                <Coins value={goodPrice(good)} locale={locale} className="text-xs text-(--mi-moss)" />
              </div>
            </li>
          ))}
        </ul>
      )}
      <p className="pt-3 text-xs text-(--mi-moss)">{text.ui.kept}</p>
      <button type="button" disabled={value <= 0} onClick={actions.sell} className={`mt-2 flex min-h-12 w-full items-center justify-center gap-2 rounded-xl px-4 text-sm font-black ${GO}`}>{text.ui.sell} <Coins value={value} locale={locale} /></button>
    </>
  );
}

// ─── Cards in the middle ────────────────────────────────────────────────────────────────────────────────────────────

function Middle({ label, children, name }: { label: string; children: ReactNode; name: string }) {
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => { box.current?.focus({ preventScroll: true }); }, []);
  return (
    <div className="absolute inset-0 z-60 grid place-items-center overflow-y-auto bg-(--mi-ink)/35 p-4" data-isle-card={name}>
      <div ref={box} tabIndex={-1} role="dialog" aria-modal="true" aria-label={label} onKeyDown={(event) => event.stopPropagation()}
        className={`w-full max-w-sm rounded-3xl p-5 text-center outline-none motion-safe:animate-in motion-safe:zoom-in-95 motion-safe:fade-in ${SHEET}`}>
        {children}
      </div>
    </div>
  );
}

export function PrologueCard({ text, onBegin }: { text: IdleText; onBegin: () => void }) {
  return (
    <Middle label={text.islands[0].name} name="prologue">
      <IsleIcon icon="who:rabbit" className="mx-auto size-24" />
      {text.prologue.map((line) => <p key={line} className="mt-3 text-base leading-relaxed font-semibold text-pretty">{line}</p>)}
      <button type="button" onClick={onBegin} className={`mt-5 min-h-12 w-full rounded-xl px-5 text-base font-black ${GO}`}>{text.ui.begin}</button>
    </Middle>
  );
}

export function WelcomeCard({ welcome, save, text, locale, onClose }: { welcome: Welcome; save: IdleSave; text: IdleText; locale: string; onClose: () => void }) {
  const { away, present } = welcome;
  const minutes = away ? Math.max(1, Math.round(away.ms / 60_000)) : 0;
  const best = away ? away.goods.flatMap((n, good) => (n ? [{ good, n, worth: n * goodPrice(good) }] : [])).sort((a, b) => b.worth - a.worth).slice(0, 6) : [];
  return (
    <Middle label={away ? text.ui.away : text.ui.present} name="welcome">
      <h3 className="font-sans text-xl font-black">{away ? text.ui.away : text.ui.present}</h3>
      {away && (
        <>
          <p className="mt-1 text-sm text-(--mi-moss)">{away.counted < away.ms ? text.ui.awayFull(storeHours(save)) : text.ui.awayFor(text.ui.time(Math.floor(minutes / 60), minutes % 60))}</p>
          <ul className="mt-4 grid grid-cols-3 gap-3">
            {best.map(({ good, n }) => (
              <li key={good}><IsleIcon icon={`good:${good}`} className="mx-auto size-14" /><p className="text-sm font-black tabular-nums">+{shortNumber(n, locale)}</p><p className="text-xs text-(--mi-moss)">{text.goods[good]}</p></li>
            ))}
          </ul>
        </>
      )}
      {present > 0 && (
        <p className={`flex items-center justify-center gap-2 text-sm font-black ${away ? "mt-4 border-t border-(--mi-track) pt-3" : "mt-4"}`}>
          <Gift className="size-5 text-(--mi-rose)" aria-hidden="true" />{away && text.ui.present} <Coins value={present} locale={locale} />
        </p>
      )}
      <button type="button" onClick={onClose} className={`mt-5 min-h-12 w-full rounded-xl px-5 text-base font-black ${GO}`}>{text.ui.receive}</button>
    </Middle>
  );
}

export function EventCard({ card, text, locale, onClose, onTravel }: { card: IsleCard; text: IdleText; locale: string; onClose: () => void; onTravel: (island: number) => void }) {
  if (card.kind === "boat") {
    return (
      <Middle label={text.ui.boatBack} name="boat">
        <h3 className="font-sans text-xl font-black">{text.ui.boatBack}</h3>
        <ul className="mt-4 grid grid-cols-2 gap-3">
          {card.found.map((thing, i) => (
            <li key={i}>
              <IsleIcon icon={`find:${thing.find}`} className="mx-auto size-16" />
              <p className="text-xs font-black">{text.finds[card.island][thing.find % FINDS_PER_ISLAND]}</p>
              <p className="flex items-center justify-center gap-1 text-xs text-(--mi-moss)">{thing.isNew && <b className="text-(--mi-rose-ink)">{text.ui.foundNew}</b>}<Coins value={thing.coins} locale={locale} /></p>
            </li>
          ))}
        </ul>
        <button type="button" onClick={onClose} className={`mt-5 min-h-12 w-full rounded-xl px-5 text-base font-black ${GO}`}>{text.ui.receive}</button>
      </Middle>
    );
  }
  const { reward, island } = card;
  return (
    <Middle label={text.ui.lit} name="light">
      <Lightbulb className="mx-auto size-9 fill-(--mi-gold) text-(--mi-gold)" aria-hidden="true" />
      <h3 className="font-sans mt-1 text-xl font-black">{reward.finished ? text.ending[0] : text.ui.lit}</h3>
      {reward.keepsake !== null && (
        <>
          <IsleIcon icon={`find:${reward.keepsake}`} className="mx-auto mt-3 size-28" />
          <p className="text-sm font-black">{text.finds[island][6]}</p>
          <p className="mt-2 font-serif text-base leading-relaxed text-pretty italic">“{text.notes[island]}”</p>
        </>
      )}
      <p className="mt-4 border-t border-(--mi-track) pt-3 text-sm font-bold text-(--mi-moss)">{reward.finished ? text.ending[1] : reward.opened !== null ? text.ui.islandOpen(text.islands[reward.opened].name) : ""}</p>
      {reward.opened !== null && <button type="button" onClick={() => onTravel(reward.opened!)} className={`mt-4 min-h-12 w-full rounded-xl px-5 text-base font-black ${GO}`}>{text.ui.go}</button>}
      <button type="button" onClick={onClose} className="mt-1 min-h-11 w-full text-sm font-bold text-(--mi-moss) hover:underline">{text.ui.close}</button>
    </Middle>
  );
}

// ─── The HUD ────────────────────────────────────────────────────────────────────────────────────────────────────────

function SpotCell({ save, spot, text, locale, many, comfort, actions }: { save: IdleSave; spot: number; text: IdleText; locale: string; many: number; comfort: number; actions: IdleActions }) {
  const level = save.levels[spot];
  const count = Math.max(1, Math.min(many, LEVEL_MAX - level));
  const full = level >= LEVEL_MAX;
  const cost = level ? levelsCost(spot, level, count) : openCost(spot);
  const can = save.coins >= cost && !full;
  const wet = save.wateredUntil[spot] > save.lastSeen;
  const next = nextMilestone(level);
  const pieces = level ? Math.round(harvestPieces(spot, level) * islandFactor(save, Math.floor(spot / 3), comfort)) : 0;
  const name = text.goods[spot];
  return (
    <div className="min-w-0 px-1.5 py-2 sm:px-3" data-isle-spot={spot}>
      <div className="flex items-center gap-1 sm:gap-2">
        <button type="button" disabled={!level} onClick={() => actions.water(spot)} aria-label={`${name}: ${wet ? text.ui.watered : text.ui.water}`} title={wet ? text.ui.watered : text.ui.water}
          className="relative grid size-11 shrink-0 sm:size-12 place-items-center rounded-full transition hover:bg-(--mi-track)/60 active:scale-95">
          <IsleIcon icon={`good:${spot}`} hidden={!level} className="size-10 sm:size-11" />
          {level > 0 && <Droplets className={`absolute -right-0.5 bottom-0 size-5 rounded-full p-0.5 ${wet ? "bg-(--mi-water) text-white" : "bg-(--mi-cream) text-(--mi-water)"}`} strokeWidth={2.6} aria-hidden="true" />}
        </button>
        <div className="min-w-0 flex-1 text-left">
          <p className="truncate text-xs font-bold">{name}</p>
          <p className="text-sm leading-tight font-black whitespace-nowrap tabular-nums">{level ? `${text.ui.level} ${level}` : ""}</p>
          {level > 0 && <p className="hidden truncate text-xs text-(--mi-moss) sm:block">{text.ui.perHarvest(shortNumber(pieces, locale), cycleSeconds(spot))}</p>}
        </div>
      </div>
      {next !== null && level > 0 && <span title={text.ui.doubleAt(next)}><Bar value={level / next} className="mx-1 mt-1" /></span>}
      <button type="button" disabled={!can} onClick={() => actions.grow(spot, count)} aria-label={`${name} ${level ? `${text.ui.level} +${count}` : text.ui.open} ${shortNumber(cost, locale)}`}
        className={`mt-1.5 flex min-h-11 w-full items-center justify-center gap-1 rounded-xl px-1 text-sm font-black ${GO}`}>
        {full ? text.ui.most : <>{level ? <span className="text-xs">+{count}</span> : <span className="text-xs">{text.ui.open}</span>}<Coins value={cost} locale={locale} /></>}
      </button>
    </div>
  );
}

const NAV = [
  { id: "map", icon: MapIcon }, { id: "board", icon: ScrollText }, { id: "book", icon: BookOpen }, { id: "friends", icon: PawPrint },
] as const;

export default function MallowIsleIdleHud({ save, text, locale, island, comfort, panel, onPanel, actions, onDecorate, tools }: {
  save: IdleSave; text: IdleText; locale: string; island: number; comfort: number;
  panel: PanelId | null; onPanel: (panel: PanelId | null) => void;
  actions: IdleActions; onDecorate: () => void; tools: ReactNode;
}) {
  const [many, setMany] = useState(1);
  const value = sellable(save);
  const perMinute = coinsPerSecond(save, comfort) * 60;
  const questing = save.quest < QUEST_COUNT;
  const quest = questing ? questAt(save.quest) : null;
  const progress = questing ? questProgress(save) : null;
  const ready = questReady(save);
  const badge = {
    map: Boolean(save.trip) && save.trip!.endsAt <= save.lastSeen,
    board: save.board.some((_, slot) => canDeliver(save, slot)),
    book: false,
    friends: letterKeys(save).some((key) => !save.letters.includes(key)),
  };
  const close = useCallback(() => onPanel(null), [onPanel]);
  const press = () => {
    if (!quest) return;
    if (ready) actions.finishQuest();
    else if (quest.island !== island && quest.need.type !== "orders") actions.travel(quest.island);
    else if (quest.need.type === "orders") onPanel("board");
    else if (quest.need.type === "finds") onPanel("book");
  };
  const panelProps = { save, text, locale, island, comfort, actions };
  return (
    <>
      <header className="pointer-events-none absolute inset-x-0 top-0 z-20 flex items-start justify-between gap-2 p-2 sm:p-4">
        <div className={`pointer-events-auto flex items-stretch overflow-hidden rounded-2xl backdrop-blur-md ${PAPER}`}>
          <button type="button" onClick={() => onPanel("store")} aria-label={`${text.ui.store}: ${text.ui.coins} ${shortNumber(save.coins, locale)}`} className="min-h-12 px-3 py-1.5 text-left hover:bg-white/50">
            <Coins value={save.coins} locale={locale} className="text-lg leading-tight font-black" />
            <span className="block text-xs font-bold text-(--mi-moss)">{text.ui.perMinute(shortNumber(perMinute, locale))}</span>
          </button>
          <button type="button" disabled={value <= 0} onClick={actions.sell} data-isle-sell className={`min-h-12 rounded-none border-y-0 border-r-0 px-3 text-sm font-black ${GO}`}>
            {text.ui.sell}
            <span className="block text-xs font-bold tabular-nums">+{shortNumber(value, locale)}</span>
          </button>
        </div>
        <div className="pointer-events-auto flex items-center gap-1.5">{tools}</div>
      </header>

      {quest && progress && (
        <button type="button" onClick={press} data-isle-quest={save.quest} className={`absolute inset-x-2 top-17 z-20 mx-auto flex max-w-md items-center gap-2 rounded-2xl px-2.5 py-2 text-left backdrop-blur-md transition active:scale-98 sm:top-4 ${PAPER} ${ready ? "mallow-ready" : ""}`}>
          <IsleIcon icon={`who:${quest.who}`} className="size-12 shrink-0" />
          <span className="min-w-0 flex-1">
            <span className="block text-sm leading-snug font-bold text-pretty">{text.story[quest.island][quest.step]}</span>
            <span className="mt-1 flex items-center gap-2 text-xs font-black text-(--mi-rose-ink)">
              <span className="shrink-0">{needText(save, text, locale)}</span>
              <Bar value={progress.now / progress.goal} className="min-w-8 flex-1" />
              {quest.need.type !== "light" && <span className="shrink-0 tabular-nums">{progress.now}/{progress.goal}</span>}
            </span>
          </span>
          {ready && <span className="shrink-0 rounded-xl border border-(--mi-sage-edge) bg-(--mi-sage) px-3 py-2.5 text-sm font-black">{quest.need.type === "light" ? text.ui.light : text.ui.receive}</span>}
          {!ready && quest.island !== island && <span className="shrink-0 text-xs font-black text-(--mi-moss)">{text.islands[quest.island].name}</span>}
        </button>
      )}

      <div className="pointer-events-none absolute inset-x-0 bottom-0 z-30 mx-auto max-w-2xl sm:bottom-4 sm:px-4">
        <div className="mb-1.5 flex items-end justify-between px-2 sm:px-0">
          <p className="rounded-full bg-(--mi-ink)/45 px-3 py-1 text-xs font-black text-white backdrop-blur-xs">{text.islands[island].name}</p>
          <button type="button" onClick={() => setMany(many === 1 ? 10 : many === 10 ? 25 : 1)} aria-label={`${text.ui.level} +${many}`} className={`pointer-events-auto min-h-11 min-w-14 rounded-full px-3 text-sm font-black backdrop-blur-md ${PAPER}`}>×{many}</button>
        </div>
        <div className={`pointer-events-auto rounded-t-3xl backdrop-blur-lg sm:rounded-3xl ${PAPER}`}>
          <div className="grid grid-cols-3 divide-x divide-(--mi-track)">
            {[0, 1, 2].map((i) => <SpotCell key={island * 3 + i} save={save} spot={island * 3 + i} text={text} locale={locale} many={many} comfort={comfort} actions={actions} />)}
          </div>
          <nav className="grid grid-cols-5 border-t border-(--mi-track)">
            {NAV.map(({ id, icon: Icon }) => (
              <button key={id} type="button" onClick={() => onPanel(id)} data-isle-nav={id} className="relative flex min-h-13 min-w-0 flex-col items-center justify-center gap-0.5 px-1 text-xs font-bold transition hover:bg-white/60 active:scale-95">
                <Icon className="size-5" strokeWidth={2.2} aria-hidden="true" />
                <span className="max-w-full truncate">{text.ui[id]}</span>
                {badge[id] && <span className="absolute top-1.5 left-1/2 ml-2 size-2.5 rounded-full bg-(--mi-rose)" aria-hidden="true" />}
              </button>
            ))}
            <button type="button" onClick={onDecorate} data-isle-nav="decorate" className="flex min-h-13 min-w-0 flex-col items-center justify-center gap-0.5 px-1 text-xs font-bold transition hover:bg-white/60 active:scale-95">
              <Hammer className="size-5" strokeWidth={2.2} aria-hidden="true" />
              <span className="max-w-full truncate">{text.ui.decorate}</span>
            </button>
          </nav>
        </div>
      </div>

      {panel && <button type="button" tabIndex={-1} aria-hidden="true" onClick={close} className="absolute inset-0 z-45 bg-(--mi-ink)/20 sm:bg-transparent" />}
      {panel === "map" && <Sheet title={text.ui.map} closeLabel={text.ui.close} onClose={close}><MapPanel {...panelProps} /></Sheet>}
      {panel === "board" && <Sheet title={text.ui.board} note={text.ui.boardHelp} closeLabel={text.ui.close} onClose={close}><BoardPanel {...panelProps} /></Sheet>}
      {panel === "book" && <Sheet title={text.ui.book} note={`${totalFinds(save)}/${ISLANDS.length * FINDS_PER_ISLAND}`} closeLabel={text.ui.close} onClose={close}><BookPanel {...panelProps} /></Sheet>}
      {panel === "friends" && <Sheet title={text.ui.friends} closeLabel={text.ui.close} onClose={close}><FriendsPanel {...panelProps} /></Sheet>}
      {panel === "store" && <Sheet title={text.ui.store} closeLabel={text.ui.close} onClose={close}><StorePanel {...panelProps} /></Sheet>}
    </>
  );
}

/** A short line about something just picked up. */
export interface IsleToast { id: number; icon: IsleIconKey | null; title: string; body?: string; coins?: number }
export function ToastLine({ toast, locale }: { toast: IsleToast; locale: string }) {
  return (
    <div role="status" key={toast.id} data-isle-toast className={`pointer-events-none absolute top-42 left-1/2 z-40 flex w-max max-w-9/10 -translate-x-1/2 items-center gap-2.5 rounded-2xl px-3 py-2 backdrop-blur-md motion-safe:animate-in motion-safe:zoom-in-90 motion-safe:fade-in sm:top-28 ${PAPER}`}>
      {toast.icon ? <IsleIcon icon={toast.icon} className="size-14 shrink-0" /> : <Sparkle className="size-5 shrink-0 fill-(--mi-gold) text-(--mi-gold)" aria-hidden="true" />}
      <span className="min-w-0 text-sm font-black">{toast.title}{toast.body && <span className="block text-xs font-bold text-(--mi-moss)">{toast.body}</span>}</span>
      {toast.coins ? <span className="inline-flex shrink-0 items-center gap-1 text-sm font-black">+<Coins value={toast.coins} locale={locale} /></span> : null}
    </div>
  );
}
