import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { PLAY_START_EVENT, sendPlayEvent } from "@/lib/games/play-telemetry";

/**
 * First-play coach (2026-11-21).
 *
 * The studio audit found an in-game tutorial in only 4 of 192 games. Most games
 * already have a short "how to play" line in game-guides.ts, but it sits below
 * the board where a first-time player never looks. This card shows that line
 * once, on top of the board, the first time a player starts the game.
 *
 * It listens for the play-start event that useArcadePortal sends, and for the
 * first press inside the game area (shown once that press has ended), so it
 * covers games without touching each one.
 * The card never blocks input: only its OK button takes pointer events, so a tap on a game control under the
 * card still reaches the control.
 */

const SEEN_PREFIX = "oiyo:first-play-coach:";
const AUTO_HIDE_MS = 9000;

export function coachSeenKey(slug: string): string {
  return `${SEEN_PREFIX}${slug}`;
}

function hasSeen(slug: string): boolean {
  try {
    return window.localStorage.getItem(coachSeenKey(slug)) === "1";
  } catch {
    return false;
  }
}

function markSeen(slug: string): void {
  try {
    window.localStorage.setItem(coachSeenKey(slug), "1");
  } catch {
    // Private mode: the card may show again next visit, which is acceptable.
  }
}

const IGNORED_PRESS = "[data-game-guide], header, nav, footer, a, [data-first-play-coach]";
/** How long to wait for the click after a press ends; a press whose click was cancelled never sends one. */
const CLICK_WAIT_MS = 500;

type Defer = (run: () => void, ms: number) => () => void;

const timeoutDefer: Defer = (run, ms) => {
  const id = window.setTimeout(run, ms);
  return () => window.clearTimeout(id);
};

/**
 * Calls `onPress` once, after the first finished tap or click inside the game area (not on the guide, header or
 * links), then stops listening. It waits for that tap's click to be delivered first: showing the card on
 * pointerdown put it over a start button on phones, so the click landed on the card and the first tap did
 * nothing. A cancelled press (a scroll or pan) does not count, and only the primary pointer is followed.
 */
export function watchFirstPress(root: EventTarget, onPress: () => void, defer: Defer = timeoutDefer): () => void {
  const capture = { capture: true };
  let pointerId: number | null = null;
  let cancelWait: (() => void) | null = null;
  let done = false;

  const fire = () => {
    if (done) return;
    stop();
    onPress();
  };
  const onClick = () => {
    root.removeEventListener("click", onClick, capture);
    cancelWait?.();
    // The click is being delivered now; show the card on the next turn, after it reached its target.
    cancelWait = defer(fire, 0);
  };
  const onUp = (event: Event) => {
    if ((event as PointerEvent).pointerId !== pointerId) return;
    pointerId = null;
    root.addEventListener("click", onClick, capture);
    cancelWait = defer(() => {
      root.removeEventListener("click", onClick, capture);
      fire();
    }, CLICK_WAIT_MS);
  };
  const onCancel = (event: Event) => {
    if ((event as PointerEvent).pointerId === pointerId) pointerId = null;
  };
  const onDown = (event: Event) => {
    const press = event as PointerEvent;
    if (pointerId !== null || cancelWait || press.isPrimary === false || (press.button ?? 0) !== 0) return;
    const target = event.target as Element | null;
    if (!target || typeof target.closest !== "function" || !target.closest("main")) return;
    if (target.closest(IGNORED_PRESS)) return;
    pointerId = press.pointerId;
  };
  function stop() {
    done = true;
    cancelWait?.();
    cancelWait = null;
    root.removeEventListener("pointerdown", onDown, capture);
    root.removeEventListener("pointerup", onUp, capture);
    root.removeEventListener("pointercancel", onCancel, capture);
    root.removeEventListener("click", onClick, capture);
  }
  root.addEventListener("pointerdown", onDown, capture);
  root.addEventListener("pointerup", onUp, capture);
  root.addEventListener("pointercancel", onCancel, capture);
  return stop;
}

interface Props {
  slug: string;
  title: string;
  how: string;
  okLabel: string;
  /** Open at the top of the screen, for games whose controls run along the bottom. */
  atTop?: boolean;
}

export default function FirstPlayCoach({ slug, title, how, okLabel, atTop = false }: Props) {
  const [visible, setVisible] = useState(false);
  const [host, setHost] = useState<Element | null>(null);
  // Guards against repeat shows when storage is blocked and markSeen cannot stick.
  const shownRef = useRef(false);

  useEffect(() => {
    if (!how || hasSeen(slug)) return;
    const onStart = () => {
      if (shownRef.current || hasSeen(slug)) return;
      shownRef.current = true;
      markSeen(slug);
      // Inside real fullscreen only the fullscreen element is painted.
      setHost(document.fullscreenElement ?? document.body);
      setVisible(true);
      sendPlayEvent("game_coach_shown", { game_id: slug });
    };
    window.addEventListener(PLAY_START_EVENT, onStart);
    const stopWatching = watchFirstPress(document, onStart);
    return () => {
      window.removeEventListener(PLAY_START_EVENT, onStart);
      stopWatching();
    };
  }, [slug, how]);

  useEffect(() => {
    if (!visible) return;
    const timer = window.setTimeout(() => setVisible(false), AUTO_HIDE_MS);
    const onFullscreen = () => setHost(document.fullscreenElement ?? document.body);
    document.addEventListener("fullscreenchange", onFullscreen);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener("fullscreenchange", onFullscreen);
    };
  }, [visible]);

  if (!visible || !host) return null;

  return createPortal(
    <div className={`pointer-events-none fixed inset-x-0 z-50 flex justify-center px-4 ${atTop ? "top-20" : "bottom-4"}`} data-first-play-coach>
      <div
        role="status"
        aria-live="polite"
        className="pointer-events-none flex w-full max-w-md items-start gap-3 rounded-2xl border border-border bg-card/95 p-4 text-card-foreground shadow-2xl backdrop-blur-md"
      >
        <span aria-hidden="true" className="text-xl leading-none">
          💡
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-sm font-bold">{title}</p>
          <p className="mt-1 line-clamp-4 text-sm leading-relaxed text-muted-foreground">{how}</p>
        </div>
        <button
          type="button"
          onClick={() => {
            setVisible(false);
            sendPlayEvent("game_coach_dismiss", { game_id: slug });
          }}
          className="pointer-events-auto min-h-11 shrink-0 rounded-xl bg-primary px-4 text-sm font-bold text-primary-foreground"
        >
          {okLabel}
        </button>
      </div>
    </div>,
    host,
  );
}
