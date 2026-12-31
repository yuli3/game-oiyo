import { useEffect, useRef, useState } from "react";
import type { BBMove, BBState, BBPlaced } from "../../lib/games/blocky-blasty";
import type { BBView } from "../../lib/games/blocky-blasty-view";

export default function BlockyBlastyCanvas({
  state,
  active,
  onMove,
  label,
  loading,
  error,
  retry,
}: {
  state: BBState;
  active: boolean;
  onMove: (move: BBMove) => BBPlaced | null;
  label: string;
  loading: string;
  error: string;
  retry: string;
}) {
  const host = useRef<HTMLDivElement>(null),
    view = useRef<BBView | null>(null);
  const latest = useRef({ state, active, onMove });
  latest.current = { state, active, onMove };
  const [status, setStatus] = useState<"loading" | "ready" | "error">(
      "loading",
    ),
    [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let cancelled = false;
    void import("../../lib/games/blocky-blasty-view")
      .then(async ({ mountBB }) => {
        if (cancelled || !host.current) return;
        const v = await mountBB(host.current, () => latest.current);
        if (cancelled) {
          v.destroy();
          return;
        }
        view.current = v;
        setStatus("ready");
      })
      .catch(() => {
        if (!cancelled) setStatus("error");
      });
    return () => {
      cancelled = true;
      view.current?.destroy();
      view.current = null;
    };
  }, [attempt]);
  useEffect(() => {
    view.current?.update();
  }, [state, active]);
  useEffect(() => {
    if (active) host.current?.focus({ preventScroll: true });
  }, [active]);
  return (
    <div className="relative w-full" data-bb-canvas-host>
      <div
        ref={host}
        role="application"
        aria-label={label}
        tabIndex={0}
        data-bb-canvas
        className="w-full touch-none outline-none focus-visible:ring-2 focus-visible:ring-primary"
      />
      {status === "loading" && (
        <p
          className="absolute inset-x-0 top-1/3 text-center text-sm text-muted-foreground"
          role="status"
        >
          {loading}
        </p>
      )}
      {status === "error" && (
        <div className="absolute inset-x-0 top-1/3 text-center">
          <p role="alert">{error}</p>
          <button
            type="button"
            className="min-h-11 px-4 underline"
            onClick={() => {
              setStatus("loading");
              setAttempt((x) => x + 1);
            }}
          >
            {retry}
          </button>
        </div>
      )}
    </div>
  );
}
