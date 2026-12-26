interface Props {
  count: number;
  current: number;
  cleared: readonly number[];
}

/**
 * Always-visible "3 / 30 · ✓5" next to a folded stage list, so a player sees how many
 * stages the game has without opening it (세운 2026-12-26: games looked like only a few stages).
 */
export default function StageCount({ count, current, cleared }: Props) {
  return (
    <span className="ml-2 text-xs font-bold text-muted-foreground tabular-nums" data-stage-count>
      {Math.min(count, current + 1)} / {count}
      {cleared.length ? ` · ✓${cleared.length}` : ""}
    </span>
  );
}
