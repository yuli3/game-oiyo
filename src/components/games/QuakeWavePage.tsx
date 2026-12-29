import { Suspense, lazy, useEffect, useState } from "react";
import type { Locale } from "../../lib/i18n";
import { CATCH_COPY } from "../../lib/games/quake-catch-copy";
import QuakeNoodleGame from "./QuakeNoodleGame";

const QuakeWaveSim = lazy(() => import("./QuakeWaveSim"));
/** 예전 실험 화면 주소는 그대로 실험 화면으로 연다. */
const LAB_PARAMS = ["preset", "city", "cinema", "t"];

export default function QuakeWavePage({ locale }: { locale: Locale }) {
  const c = CATCH_COPY[locale] ?? CATCH_COPY.en;
  const [mode, setMode] = useState<"game" | "lab">("game");
  useEffect(() => {
    const q = new URLSearchParams(window.location.search);
    if (LAB_PARAMS.some((k) => q.has(k))) setMode("lab");
  }, []);
  return (
    <div className="space-y-4">
      <div className="mx-auto flex max-w-3xl gap-2 px-4" role="group" aria-label={c.tabs}>
        {(["game", "lab"] as const).map((m) => (
          <button
            key={m}
            type="button"
            aria-pressed={mode === m}
            onClick={() => setMode(m)}
            className={`min-h-11 flex-1 rounded-lg px-4 text-sm font-semibold ${mode === m ? "bg-primary text-primary-foreground" : "bg-secondary text-secondary-foreground"}`}
          >
            {m === "game" ? c.tabGame : c.tabLab}
          </button>
        ))}
      </div>
      {mode === "game" ? <QuakeNoodleGame locale={locale} /> : <Suspense fallback={<div className="aspect-video" />}><QuakeWaveSim locale={locale} /></Suspense>}
    </div>
  );
}
