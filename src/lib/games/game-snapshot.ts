// Shared "keep my progress" for React games that lost everything on refresh (2026-12-02, critique fix 4; the 7-skill
// census found 150 units with no save). A game picks what to keep (a small plain snapshot, not its live engine),
// restores it after mounting with useSnapshotRestore() (games render on the server, so the first render must match the
// server's), and calls useSnapshotSaver() to write it: at most every
// `everyMs` while the state changes, and once more when the page is hidden or closed. A version bump or a snapshot
// that fails the game's check is ignored, so an old save can never break a newer build.
import { useEffect, useRef } from "react";
import { clearGameSave, loadGameSave, saveGameSave } from "./game-save";

interface Envelope<S> { v: number; at: number; data: S }

const key = (gameId: string) => `${gameId}:snapshot`;

export function loadSnapshot<S>(gameId: string, version: number, isValid: (data: unknown) => data is S): S | null {
  const saved = loadGameSave<Envelope<unknown> | null>(key(gameId), null);
  if (!saved || typeof saved !== "object" || saved.v !== version) return null;
  return isValid(saved.data) ? saved.data : null;
}

export function writeSnapshot<S>(gameId: string, version: number, data: S | null): void {
  if (data === null) clearGameSave(key(gameId));
  else saveGameSave<Envelope<S>>(key(gameId), { v: version, at: Date.now(), data });
}

export function clearSnapshot(gameId: string): void {
  clearGameSave(key(gameId));
}

/** Writes snapshot(state) while `state` changes (throttled) and when the page goes away. null clears the save. */
export function useSnapshotSaver<T, S>(gameId: string, version: number, state: T, snapshot: (state: T) => S | null, everyMs = 2000): void {
  const latest = useRef({ state, snapshot });
  latest.current = { state, snapshot };
  const lastWrite = useRef(0);
  const timer = useRef<number | null>(null);
  const mounted = useRef(false);
  const flush = useRef(() => {
    timer.current = null;
    lastWrite.current = Date.now();
    writeSnapshot(gameId, version, latest.current.snapshot(latest.current.state));
  });

  useEffect(() => {
    // the first render is the fresh game, before any restore: writing it would wipe the save
    if (!mounted.current) { mounted.current = true; return; }
    const wait = everyMs - (Date.now() - lastWrite.current);
    if (wait <= 0) flush.current();
    else if (timer.current === null) timer.current = window.setTimeout(() => flush.current(), wait);
  }, [state, everyMs]);

  useEffect(() => {
    const onHide = () => { if (document.visibilityState === "hidden" && mounted.current && lastWrite.current > 0) flush.current(); };
    const onLeave = () => { if (lastWrite.current > 0 || timer.current !== null) flush.current(); };
    document.addEventListener("visibilitychange", onHide);
    window.addEventListener("pagehide", onLeave);
    return () => {
      document.removeEventListener("visibilitychange", onHide);
      window.removeEventListener("pagehide", onLeave);
      if (timer.current !== null) { window.clearTimeout(timer.current); flush.current(); }
    };
  }, []);
}

/** Applies a saved snapshot once, right after the game mounts. */
export function useSnapshotRestore<S>(gameId: string, version: number, isValid: (data: unknown) => data is S, apply: (saved: S) => void): void {
  const applyRef = useRef(apply);
  applyRef.current = apply;
  useEffect(() => {
    const saved = loadSnapshot(gameId, version, isValid);
    if (saved) applyRef.current(saved);
    // once per mount by design
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
}
