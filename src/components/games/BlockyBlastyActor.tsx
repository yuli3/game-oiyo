import { useEffect, useRef, useState } from "react";

/** Original four-frame reactions; decorative, so rule/score announcements stay in the game. */
export default function BlockyBlastyActor({
  moves = 0,
  lines = 0,
  failures = 0,
  paused = false,
  portrait = false,
}: {
  moves?: number;
  lines?: number;
  failures?: number;
  paused?: boolean;
  portrait?: boolean;
}) {
  const previous = useRef({ moves, lines, failures });
  const [reaction, setReaction] = useState(0);
  const [mood, setMood] = useState<"idle" | "clear" | "fail">("idle");
  useEffect(() => {
    const last = previous.current;
    previous.current = { moves, lines, failures };
    const next = paused
      ? "idle"
      : failures > last.failures
        ? "fail"
        : lines > last.lines && moves > last.moves
          ? "clear"
          : "idle";
    setMood(next);
    if (next === "idle") return;
    // 2027-01-03 independent review: equal consecutive moods still restart all four frames.
    setReaction((value) => value + 1);
    const timer = setTimeout(() => setMood("idle"), 1200);
    return () => clearTimeout(timer);
  }, [moves, lines, failures, paused]);
  return (
    <span
      key={reaction}
      aria-hidden="true"
      data-reaction={reaction}
      data-bb-actor
      data-mood={mood}
      data-paused={paused}
      data-portrait={portrait}
    />
  );
}
