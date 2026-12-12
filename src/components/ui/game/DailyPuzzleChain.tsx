import React, { useCallback, useEffect, useState } from "react";
import { ArrowRight, Check, Sparkles } from "lucide-react";
import type { Locale } from "../../../lib/i18n";
import { getTodayDateStr, isDailyPuzzleCompleted } from "../../../lib/games/daily-calendar";
import { DAILY_PUZZLE_CHAIN, pickNextDailyPuzzle } from "../../../lib/games/daily-chain";

interface Props {
  currentSlug: string;
  locale: Locale;
}

const COPY: Record<
  Locale,
  {
    heading: string;
    progress: (done: number, total: number) => string;
    nextCta: (label: string) => string;
    allDone: string;
    navLabel: string;
    doneLabel: string;
  }
> = {
  ko: {
    heading: "오늘의 데일리 퍼즐 5종",
    progress: (done, total) => `${done}/${total} 완료`,
    nextCta: (label) => `다음 퍼즐: ${label}`,
    allDone: "오늘의 퍼즐 5종을 모두 완료했습니다!",
    navLabel: "오늘의 데일리 퍼즐 이동",
    doneLabel: "(완료)",
  },
  en: {
    heading: "Today's Daily Puzzles",
    progress: (done, total) => `${done}/${total} cleared`,
    nextCta: (label) => `Next daily: ${label}`,
    allDone: "All 5 daily puzzles cleared today!",
    navLabel: "Daily puzzle navigation",
    doneLabel: "(cleared)",
  },
  ja: {
    heading: "今日のデイリーパズル",
    progress: (done, total) => `${done}/${total} クリア`,
    nextCta: (label) => `次のパズル: ${label}`,
    allDone: "今日の5問をすべてクリアしました！",
    navLabel: "今日のデイリーパズル一覧",
    doneLabel: "（クリア済み）",
  },
  zh: {
    heading: "今日每日谜题",
    progress: (done, total) => `已完成 ${done}/${total}`,
    nextCta: (label) => `下一个谜题：${label}`,
    allDone: "今日 5 道每日谜题全部通关！",
    navLabel: "今日每日谜题导航",
    doneLabel: "（已完成）",
  },
  fr: {
    heading: "Puzzles du jour",
    progress: (done, total) => `${done}/${total} terminés`,
    nextCta: (label) => `Suivant : ${label}`,
    allDone: "Les 5 puzzles du jour sont terminés !",
    navLabel: "Navigation des puzzles du jour",
    doneLabel: "(terminé)",
  },
  es: {
    heading: "Puzles diarios de hoy",
    progress: (done, total) => `${done}/${total} resueltos`,
    nextCta: (label) => `Siguiente: ${label}`,
    allDone: "¡Completaste los 5 puzles de hoy!",
    navLabel: "Navegación de puzles diarios",
    doneLabel: "(resuelto)",
  },
};

export function DailyPuzzleChain({ currentSlug, locale }: Props) {
  const t = COPY[locale] ?? COPY.en;
  const [completed, setCompleted] = useState<Set<string>>(() => new Set());

  const refresh = useCallback(() => {
    const today = getTodayDateStr();
    const done = new Set<string>();
    for (const item of DAILY_PUZZLE_CHAIN) {
      if (isDailyPuzzleCompleted(item.calendarSlug, today)) {
        done.add(item.slug);
      }
    }
    setCompleted(done);
  }, []);

  useEffect(() => {
    refresh();
    const onClear = () => refresh();
    window.addEventListener("oiyo:daily-clear", onClear);
    window.addEventListener("storage", onClear);
    return () => {
      window.removeEventListener("oiyo:daily-clear", onClear);
      window.removeEventListener("storage", onClear);
    };
  }, [refresh]);

  const nextPuzzle = pickNextDailyPuzzle(currentSlug, completed);
  const allCleared = completed.size === DAILY_PUZZLE_CHAIN.length;

  return (
    <section
      aria-labelledby="daily-puzzle-chain-heading"
      className="not-prose mx-auto mt-6 max-w-3xl rounded-2xl border border-border bg-card p-4 shadow-sm"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Sparkles className="size-4 text-primary" aria-hidden="true" />
          <h2 id="daily-puzzle-chain-heading" className="text-sm font-black text-foreground">{t.heading}</h2>
          <span className="rounded-full bg-muted px-2.5 py-0.5 text-xs font-bold text-muted-foreground">
            {t.progress(completed.size, DAILY_PUZZLE_CHAIN.length)}
          </span>
        </div>

        {nextPuzzle && (
          <a
            href={`/${locale}/${nextPuzzle.slug}/`}
            className="inline-flex min-h-11 items-center gap-1.5 rounded-xl bg-primary px-4 py-2 text-xs font-bold text-primary-foreground transition-colors hover:bg-primary/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
          >
            <span>{t.nextCta(nextPuzzle.label[locale] ?? nextPuzzle.label.en)}</span>
            <ArrowRight className="size-3.5" aria-hidden="true" />
          </a>
        )}
      </div>

      {allCleared && (
        <p className="mt-2 text-xs font-bold text-primary">{t.allDone}</p>
      )}

      <nav className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-5" aria-label={t.navLabel}>
        {DAILY_PUZZLE_CHAIN.map((item) => {
          const isCurrent = item.slug === currentSlug;
          const isDone = completed.has(item.slug);
          const itemClass = isCurrent
            ? "flex min-h-11 items-center justify-center gap-1.5 rounded-xl border-2 border-primary bg-primary/10 px-3 py-2 text-center text-xs font-black text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
            : isDone
              ? "flex min-h-11 items-center justify-center gap-1.5 rounded-xl border border-border bg-muted px-3 py-2 text-center text-xs font-semibold text-foreground transition-colors hover:border-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
              : "flex min-h-11 items-center justify-center gap-1.5 rounded-xl border border-border bg-background px-3 py-2 text-center text-xs font-semibold text-muted-foreground transition-colors hover:border-primary hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary";

          return (
            <a
              key={item.slug}
              href={`/${locale}/${item.slug}/`}
              aria-current={isCurrent ? "page" : undefined}
              className={itemClass}
            >
              {isDone && (
                <>
                  <Check className="size-3.5 shrink-0 text-primary" aria-hidden="true" />
                  <span className="sr-only">{t.doneLabel}</span>
                </>
              )}
              <span className="truncate">{item.label[locale] ?? item.label.en}</span>
            </a>
          );
        })}
      </nav>
    </section>
  );
}

export default DailyPuzzleChain;
