import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { advance, chooseSpots, dailyPresent, loadIdle, storeIdle, IDLE_SAVE_KEY, type AwayReport, type IdleSave } from "../../lib/games/mallow-isle-idle";
import { loadMallowIsle } from "../../lib/games/mallow-isle";
import { freshVariant } from "../../lib/games/stage-variety";

/** What the return card shows: what was gathered, and today's present. */
export interface Welcome { away: AwayReport | null; present: number }

export interface MallowIdle {
  save: IdleSave;
  /** The newest state, for the draw loop and for actions fired between renders. */
  latest: React.RefObject<IdleSave>;
  /** Runs an action on the newest state. The action returns the next save, or null when it is not possible. */
  act: <T extends { save: IdleSave }>(action: (save: IdleSave, now: number, comfort: number) => T | null) => T | null;
  first: boolean;
  welcome: Welcome | null;
  closeWelcome: () => void;
}

const TICK = 500;
const STORE_EVERY = 5_000;

/** The running idle save: moves on twice a second while the page is visible, and catches up after a break. */
export function useMallowIdle(comfort: number): MallowIdle {
  const start = useMemo(() => {
    let first = true;
    try { first = window.localStorage.getItem(IDLE_SAVE_KEY) === null; } catch { /* storage blocked */ }
    const now = Date.now();
    const loaded = loadIdle(now, freshVariant());
    if (!loaded.spots) loaded.spots = chooseSpots(loadMallowIsle().decorations);
    const moved = advance(loaded, now, comfort);
    const present = dailyPresent(moved.save, now, comfort);
    const away = moved.away && moved.away.value > 0 ? moved.away : null;
    const coins = present?.coins ?? 0;
    return { first, save: present?.save ?? moved.save, welcome: away || coins ? { away, present: coins } : null };
    // Only the state at the moment of opening matters here.
  }, []);
  const latest = useRef<IdleSave>(start.save);
  const comfortRef = useRef(comfort);
  comfortRef.current = comfort;
  const [save, setSave] = useState(start.save);
  const [welcome, setWelcome] = useState<Welcome | null>(start.welcome);

  const step = useCallback(() => {
    const now = Date.now();
    const { save: next, away } = advance(latest.current, now, comfortRef.current);
    const present = dailyPresent(next, now, comfortRef.current);
    latest.current = present?.save ?? next;
    setSave(latest.current);
    if ((away && away.value > 0) || present?.coins) setWelcome({ away: away && away.value > 0 ? away : null, present: present?.coins ?? 0 });
  }, []);

  useEffect(() => {
    storeIdle(latest.current);
    const tick = window.setInterval(() => { if (!document.hidden) step(); }, TICK);
    const keep = window.setInterval(() => { if (!document.hidden) storeIdle(latest.current); }, STORE_EVERY);
    // Leaving stops the clock at this moment; coming back counts the break as time away.
    const leave = () => { if (document.hidden) storeIdle(latest.current); else step(); };
    const flush = () => storeIdle(latest.current);
    document.addEventListener("visibilitychange", leave);
    window.addEventListener("pagehide", flush);
    return () => {
      window.clearInterval(tick);
      window.clearInterval(keep);
      document.removeEventListener("visibilitychange", leave);
      window.removeEventListener("pagehide", flush);
      flush();
    };
  }, [step]);

  const act = useCallback<MallowIdle["act"]>((action) => {
    const now = Date.now();
    const result = action(advance(latest.current, now, comfortRef.current).save, now, comfortRef.current);
    if (!result) return null;
    latest.current = result.save;
    setSave(result.save);
    storeIdle(result.save);
    return result;
  }, []);
  const closeWelcome = useCallback(() => setWelcome(null), []);

  return { save, latest, act, first: start.first, welcome, closeWelcome };
}
