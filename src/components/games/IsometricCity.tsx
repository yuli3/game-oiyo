import { Maximize2, Minimize2 } from "lucide-react";
import { useEffect } from "react";
import type { Locale } from "../../lib/i18n";
import { useArcadePortal } from "../../lib/games/arcade-portal";
import IsometricCityScene from "./IsometricCityScene";

/**
 * Isometric City v2 entry shell.
 *
 * Opens straight into the custom WebGL2 PBR city (zero Three.js bundle, ~15ms mount)
 * so mobile players immediately see Stage 1 and the first-minute onboarding guide
 * without scrolling past a tall briefing wall.
 */
export default function IsometricCity({ locale }: { locale: Locale }) {
  const { isImmersive, containerRef, togglePortal, labels: portalLabels } = useArcadePortal({
    locale: locale || "ko",
  });

  useEffect(() => {
    const handleKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if ((e.key === "f" || e.key === "F") && !e.ctrlKey && !e.metaKey && !e.altKey) {
        e.preventDefault();
        togglePortal();
      }
    };
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [togglePortal]);

  return (
    <div
      ref={containerRef}
      data-game-surface
      className={
        isImmersive
          ? "arcade-shell fixed inset-0 z-50 flex h-dvh w-screen flex-col overflow-y-auto overscroll-none bg-background p-2 select-none"
          : "relative scroll-mt-20 select-none"
      }
    >
      <div className="absolute right-3 top-2 z-40">
        <button
          type="button"
          onClick={togglePortal}
          title={isImmersive ? portalLabels.exit : portalLabels.enter}
          aria-label={isImmersive ? portalLabels.exit : portalLabels.enter}
          className="grid min-h-11 min-w-11 place-items-center rounded-xl border border-city-line bg-city-paper text-city-ink transition-transform duration-75 hover:bg-city-panel active:scale-95"
        >
          {isImmersive ? <Minimize2 className="size-4" aria-hidden="true" /> : <Maximize2 className="size-4" aria-hidden="true" />}
        </button>
      </div>
      <IsometricCityScene locale={locale} />
    </div>
  );
}
