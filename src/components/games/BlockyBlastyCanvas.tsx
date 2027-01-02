import { useEffect, useRef, useState } from "react";
import { ArrowLeft, ArrowRight, ArrowUp, ArrowDown } from "lucide-react";
import { BBJ_COPY } from "../../lib/games/blocky-blasty-journey-copy";
import type { Locale } from "../../lib/i18n";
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
  locale = "ko",
}: {
  state: BBState;
  active: boolean;
  onMove: (move: BBMove) => BBPlaced | null;
  label: string;
  loading: string;
  error: string;
  retry: string;
  locale?: Locale;
}) {
  const host = useRef<HTMLDivElement>(null),
    view = useRef<BBView | null>(null);
  const [aim, setAim] = useState("");
  const controls = BBJ_COPY[locale];
  const onAim = (slot: number, x: number, y: number) => {
    const next =
      slot < 0
        ? ""
        : `${controls.select} ${slot + 1} · ${controls.aim} ${x + 1} / ${y + 1}`;
    setAim((previous) => (previous === next ? previous : next));
  };
  const latest = useRef({ state, active, onMove, onAim });
  latest.current = { state, active, onMove, onAim };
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
      {active && status === "ready" && (
        <details className="mt-2 border-t border-border pt-2" data-bb-controls>
          <summary className="min-h-11 cursor-pointer text-sm">
            {controls.input}
          </summary>
          <div className="flex flex-wrap justify-center gap-2 py-2">
            {["1", "2", "3"].map((key) => (
              <button
                key={key}
                type="button"
                disabled={!state.hand[Number(key) - 1]}
                className="min-h-11 min-w-11 rounded border border-border px-3"
                onClick={() => view.current?.press(key)}
              >
                {controls.select} {key}
              </button>
            ))}
          </div>
          <div className="flex flex-wrap justify-center gap-2">
            {(
              [
                ["ArrowLeft", controls.left, ArrowLeft],
                ["ArrowUp", controls.up, ArrowUp],
                ["ArrowDown", controls.down, ArrowDown],
                ["ArrowRight", controls.right, ArrowRight],
              ] as const
            ).map(([key, label, Icon]) => (
              <button
                key={key}
                type="button"
                aria-label={label}
                className="flex min-h-11 min-w-11 items-center justify-center rounded border border-border"
                onClick={() => view.current?.press(key)}
              >
                <Icon className="size-5" />
              </button>
            ))}
            <button
              type="button"
              className="min-h-11 rounded border border-border px-3 font-bold"
              onClick={() => view.current?.press("Enter")}
            >
              {controls.place}
            </button>
          </div>
          <p className="min-h-6 text-center text-xs" role="status">
            {aim}
          </p>
        </details>
      )}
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
