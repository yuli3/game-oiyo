import { useState } from "react";
import type { Locale } from "../../lib/i18n";
import { useArcadePortal } from "../../lib/games/arcade-portal";
import { createHaptics, readHapticsEnabled } from "../../lib/games/haptics";
import { JUICE } from "../../lib/games/juice";
const play: Record<Locale, string> = {
  ko: "행성 만들기",
  en: "Create a planet",
  ja: "惑星を作る",
  zh: "创造星球",
  fr: "Créer une planète",
  es: "Crear un planeta",
};
export default function Terra({
  locale,
  intro,
  mission,
}: {
  locale: Locale;
  intro: string;
  mission: string;
}) {
  const { containerRef, isImmersive, enterPortal, exitPortal, labels } =
    useArcadePortal({ locale });
  const [started, start] = useState(false);
  function launch() {
    createHaptics({ enabled: readHapticsEnabled() }).fire("tap");
    start(true);
    void enterPortal();
  }
  return (
    <div
      ref={containerRef}
      className={
        isImmersive
          ? "fixed inset-0 z-50 flex h-dvh flex-col bg-sonar-abyss"
          : "relative isolate overflow-hidden rounded-3xl bg-sonar-abyss text-sonar-mist"
      }
    >
      {!started ? (
        <>
          <img
            src="/assets/sprites/terra/keyart.webp"
            width="1200"
            height="630"
            className="absolute inset-0 -z-10 size-full object-cover object-center opacity-80 max-sm:h-72 sm:translate-x-1/5"
            alt=""
          />
          <div className="max-w-md px-6 pb-10 pt-64 sm:bg-gradient-to-r sm:from-sonar-abyss sm:py-24 sm:pl-12">
            <p className="text-xs tracking-widest text-sonar-mist">
              OIYO　/　0.3.2
            </p>
            <h2 className="my-4 font-serif text-6xl tracking-widest">TERRA</h2>
            <p className="text-lg leading-relaxed">{intro}</p>
            <button
              type="button"
              onClick={launch}
              style={{ "--terra-release": JUICE.releaseMs + "ms" } as React.CSSProperties}
              className="my-6 min-h-12 rounded-full bg-sonar-mist px-8 font-bold text-sonar-abyss transition-transform duration-(--terra-release) hover:scale-105 active:scale-95 motion-reduce:transition-none"
            >
              {play[locale]}　→
            </button>
            <p className="text-sm leading-relaxed text-snake-dew">{mission}</p>
          </div>
        </>
      ) : (
        <>
          <button
            className="min-h-11 w-full bg-sonar-abyss px-4 text-right text-sm text-sonar-mist"
            onClick={() =>
              isImmersive ? void exitPortal() : void enterPortal()
            }
          >
            {isImmersive ? labels.exit : labels.enter}
          </button>
          <iframe
            title="TERRA"
            className={
              isImmersive ? "min-h-0 w-full flex-1" : "h-dvh w-full"
            }
            src={`/assets/sprites/terra/play.html?lang=${locale}`}
          />
        </>
      )}
    </div>
  );
}
