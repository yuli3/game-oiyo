import React, { useEffect, useRef, useState, useCallback } from 'react';
import { useOutcomeRecord } from "../../lib/games/use-run-record";
import { Volume2, VolumeX, Maximize2, Minimize2, Share2, Check } from 'lucide-react';
import { GameContainer } from '@/components/ui/game/GamePrimitives';
import { useArcadePortal } from '@/lib/games/arcade-portal';
import { createNumberGuessingGame, guessNumber, suggestedGuess, type NumberGuessingDifficulty, type NumberGuessingState } from '@/lib/games/number-guessing';
import { clearNumberGuessingSave, loadNumberGuessingSave, storeNumberGuessingSave } from '@/lib/games/number-guessing-save';
import { celebrate } from '@/lib/games/celebration';
import { createShareCardCanvas, copyShareCardToClipboard, downloadShareCard } from '@/lib/games/share-card';
import { useCardTiltPro, MobileHapticsPro } from '@/lib/games/engine-suite-unified';
import { getSpriteUrl, NUMBER_GUESSING_UI_SPRITES } from '@/lib/games/sprites';
import NumberLineDial from './NumberLineDial';
import { shareCardLabel } from '../../lib/games/share-labels';

function TiltGuessButton({
  children,
  onClick,
  className = "",
  disabled = false,
  type = "button",
  "aria-label": ariaLabel,
  title,
}: {
  children: React.ReactNode;
  onClick?: () => void;
  className?: string;
  disabled?: boolean;
  type?: "button" | "submit" | "reset";
  "aria-label"?: string;
  title?: string;
}) {
  const { transformCss, onPointerMove, onPointerLeave, triggerPop } = useCardTiltPro();
  return (
    <button
      type={type}
      disabled={disabled}
      aria-label={ariaLabel}
      title={title}
      onPointerMove={onPointerMove}
      onPointerLeave={onPointerLeave}
      onClick={() => {
        triggerPop(0.12);
        MobileHapticsPro.light();
        onClick?.();
      }}
      className={`touch-manipulation select-none transition-all duration-150 transform-(--card-tilt) will-change-transform ${className}`}
      style={{ "--card-tilt": transformCss } as React.CSSProperties}
    >
      {children}
    </button>
  );
}

type Best = { attempts: number; elapsedMs: number };
const formatTime = (ms: number) => `${Math.floor(ms / 60000)}:${String(Math.floor(ms / 1000) % 60).padStart(2, '0')}`;

const COPY = {
  ko: { title: '숫자 맞히기', subtitle: '가능한 범위를 좁혀 숨은 숫자를 찾으세요', easy: '쉬움 · 1–50 · 무제한', normal: '보통 · 1–100 · 10번', hard: '어려움 · 1–1000 · 7번', choose: '난이도를 선택하세요', range: '가능한 범위', tries: (n: number) => `남은 기회 ${n}번`, unlimited: '무제한 기회', placeholder: (n: number) => `1–${n} 숫자`, guess: '추리하기', higher: '더 높은 숫자', lower: '더 낮은 숫자', hot: '매우 가까워요', warm: '가까워지고 있어요', cold: '아직 멀어요', history: '추리 기록', pause: '일시정지', resume: '계속하기', sound: '소리', restored: '이전 게임을 일시정지 상태로 복원했어요', helper: '중간값 보기', helperUsed: '중간값 도움 사용 · PB 제외', won: '정답이에요!', lost: (n: number) => `정답은 ${n}이었습니다`, again: '같은 난이도 다시', level: '난이도 선택', attempts: '시도', time: '시간', efficiency: '탐색 효율', next: (n: number) => `다음 목표 ${n}번`, best: '개인 최고', share: '결과 복사', invalid: '범위 안의 새로운 정수를 입력하세요' },
  en: { title: 'Number Guessing', subtitle: 'Narrow the range and find the hidden number', easy: 'Easy · 1–50 · unlimited', normal: 'Normal · 1–100 · 10 tries', hard: 'Hard · 1–1000 · 7 tries', choose: 'Choose difficulty', range: 'Possible range', tries: (n: number) => `${n} tries left`, unlimited: 'Unlimited tries', placeholder: (n: number) => `Number 1–${n}`, guess: 'Guess', higher: 'Go higher', lower: 'Go lower', hot: 'Very close', warm: 'Getting close', cold: 'Still far', history: 'Guess history', pause: 'Pause', resume: 'Resume', sound: 'Sound', restored: 'Previous game restored and paused', helper: 'Show midpoint', helperUsed: 'Midpoint used · PB excluded', won: 'Correct!', lost: (n: number) => `The answer was ${n}`, again: 'Play same level', level: 'Choose level', attempts: 'Attempts', time: 'Time', efficiency: 'Search efficiency', next: (n: number) => `Next target ${n}`, best: 'Personal best', share: 'Copy result', invalid: 'Enter a new whole number inside the range' },
  ja: { title: '数当てゲーム', subtitle: '範囲を絞って隠れた数字を見つけよう', easy: 'かんたん · 1–50 · 無制限', normal: 'ふつう · 1–100 · 10回', hard: 'むずかしい · 1–1000 · 7回', choose: '難易度を選んでください', range: '可能な範囲', tries: (n: number) => `残り${n}回`, unlimited: '回数無制限', placeholder: (n: number) => `1–${n}の数字`, guess: '予想する', higher: 'もっと大きい', lower: 'もっと小さい', hot: 'とても近い', warm: '近づいています', cold: 'まだ遠い', history: '予想履歴', pause: '一時停止', resume: '再開', sound: 'サウンド', restored: '前のゲームを一時停止で復元しました', helper: '中間値を見る', helperUsed: '中間値を使用 · PB対象外', won: '正解！', lost: (n: number) => `正解は${n}でした`, again: '同じ難易度でもう一度', level: '難易度を選ぶ', attempts: '回数', time: '時間', efficiency: '探索効率', next: (n: number) => `次の目標 ${n}回`, best: '自己ベスト', share: '結果をコピー', invalid: '範囲内の新しい整数を入力してください' },
  zh: { title: '猜数字', subtitle: '缩小范围，找出隐藏数字', easy: '简单 · 1–50 · 无限', normal: '普通 · 1–100 · 10次', hard: '困难 · 1–1000 · 7次', choose: '请选择难度', range: '可能范围', tries: (n: number) => `剩余${n}次`, unlimited: '无限次数', placeholder: (n: number) => `输入1–${n}`, guess: '猜一猜', higher: '再大一些', lower: '再小一些', hot: '非常接近', warm: '越来越近', cold: '还很远', history: '猜测记录', pause: '暂停', resume: '继续', sound: '声音', restored: '已恢复并暂停上一局', helper: '显示中间值', helperUsed: '使用了中间值 · 不计PB', won: '答对了！', lost: (n: number) => `答案是${n}`, again: '同难度再玩', level: '选择难度', attempts: '次数', time: '时间', efficiency: '搜索效率', next: (n: number) => `下个目标 ${n}次`, best: '个人最佳', share: '复制结果', invalid: '请输入范围内未猜过的整数' },
  fr: { title: 'Devine le nombre', subtitle: 'Réduisez la plage et trouvez le nombre caché', easy: 'Facile · 1–50 · illimité', normal: 'Normal · 1–100 · 10 essais', hard: 'Difficile · 1–1000 · 7 essais', choose: 'Choisissez la difficulté', range: 'Plage possible', tries: (n: number) => `${n} essais restants`, unlimited: 'Essais illimités', placeholder: (n: number) => `Nombre 1–${n}`, guess: 'Deviner', higher: 'Plus haut', lower: 'Plus bas', hot: 'Très proche', warm: 'Vous approchez', cold: 'Encore loin', history: 'Historique', pause: 'Pause', resume: 'Reprendre', sound: 'Son', restored: 'Partie restaurée en pause', helper: 'Voir le milieu', helperUsed: 'Milieu utilisé · PB exclu', won: 'Correct !', lost: (n: number) => `La réponse était ${n}`, again: 'Rejouer ce niveau', level: 'Choisir le niveau', attempts: 'Essais', time: 'Temps', efficiency: 'Efficacité', next: (n: number) => `Prochain objectif ${n}`, best: 'Record personnel', share: 'Copier le résultat', invalid: 'Entrez un nouvel entier dans la plage' },
  es: { title: 'Adivina el número', subtitle: 'Reduce el rango y encuentra el número oculto', easy: 'Fácil · 1–50 · ilimitado', normal: 'Normal · 1–100 · 10 intentos', hard: 'Difícil · 1–1000 · 7 intentos', choose: 'Elige la dificultad', range: 'Rango posible', tries: (n: number) => `${n} intentos restantes`, unlimited: 'Intentos ilimitados', placeholder: (n: number) => `Número 1–${n}`, guess: 'Probar', higher: 'Más alto', lower: 'Más bajo', hot: 'Muy cerca', warm: 'Te acercas', cold: 'Aún lejos', history: 'Historial', pause: 'Pausa', resume: 'Continuar', sound: 'Sonido', restored: 'Partida restaurada y pausada', helper: 'Ver punto medio', helperUsed: 'Punto medio usado · PB excluido', won: '¡Correcto!', lost: (n: number) => `La respuesta era ${n}`, again: 'Repetir nivel', level: 'Elegir nivel', attempts: 'Intentos', time: 'Tiempo', efficiency: 'Eficiencia', next: (n: number) => `Siguiente meta ${n}`, best: 'Mejor marca', share: 'Copiar resultado', invalid: 'Introduce un entero nuevo dentro del rango' },
};

const NumberGuessingGame: React.FC<{ locale?: string }> = ({ locale = 'ko' }) => {
  const t = COPY[locale as keyof typeof COPY] ?? COPY.en;
  const { isImmersive, containerRef, togglePortal, labels: portalLabels } = useArcadePortal({ locale: (locale as any) || 'ko' });
  const [state, setState] = useState<NumberGuessingState | null>(null);
  useOutcomeRecord("number-guessing", state?.status === "won" ? "w" : state?.status === "lost" ? "l" : null);
  const [input, setInput] = useState(''); const [elapsedMs, setElapsedMs] = useState(0); const [paused, setPaused] = useState(false); const [restored, setRestored] = useState(false); const [assisted, setAssisted] = useState(false);
  const [muted, setMuted] = useState(() => {
    if (typeof window === 'undefined') return false;
    try {
      return localStorage.getItem('number_guessing_sound_muted') === 'true';
    } catch {
      return false;
    }
  });

  useEffect(() => {
    try {
      localStorage.setItem('number_guessing_sound_muted', String(muted));
    } catch {
      // SSR-safe fallback
    }
  }, [muted]);

  const [error, setError] = useState(''); const [best, setBest] = useState<Best | null>(null);
  const elapsedBase = useRef(0); const startedAt = useRef<number | null>(null); const audio = useRef<AudioContext | null>(null);
  const tone = (frequency: number, duration = .08) => { if (muted || typeof window === 'undefined') return; const context = audio.current ?? new AudioContext(); audio.current = context; const oscillator = context.createOscillator(); const gain = context.createGain(); oscillator.frequency.value = frequency; gain.gain.setValueAtTime(.035, context.currentTime); gain.gain.exponentialRampToValueAtTime(.001, context.currentTime + duration); oscillator.connect(gain).connect(context.destination); oscillator.start(); oscillator.stop(context.currentTime + duration); };
  const loadBest = (difficulty: NumberGuessingDifficulty) => { try { setBest(JSON.parse(localStorage.getItem(`oiyo:number-guessing-best:${difficulty}`) ?? 'null')); } catch { setBest(null); } };
  const startGame = (difficulty: NumberGuessingDifficulty) => { const seed = (crypto.getRandomValues?.(new Uint32Array(1))[0] ?? Date.now()) >>> 0; clearNumberGuessingSave(); setState(createNumberGuessingGame(seed, difficulty)); setInput(''); setElapsedMs(0); elapsedBase.current = 0; startedAt.current = Date.now(); setPaused(false); setRestored(false); setAssisted(false); setError(''); loadBest(difficulty); };

  useEffect(() => { const saved = loadNumberGuessingSave(); if (saved) { setState(saved.state); setElapsedMs(saved.elapsedMs); elapsedBase.current = saved.elapsedMs; setAssisted(saved.assisted); setPaused(true); setRestored(true); loadBest(saved.state.difficulty); } return () => { void audio.current?.close(); }; }, []);
  useEffect(() => { if (!state || state.status !== 'playing' || paused || startedAt.current === null) return; const id = setInterval(() => setElapsedMs(elapsedBase.current + Date.now() - (startedAt.current ?? Date.now())), 250); return () => clearInterval(id); }, [state?.status, paused]);
  useEffect(() => { if (!state) return; if (state.status === 'playing') storeNumberGuessingSave(state, elapsedMs, assisted); else { clearNumberGuessingSave(); if (state.status === 'won' && !assisted) { const result = { attempts: state.attempts.length, elapsedMs }; const key = `oiyo:number-guessing-best:${state.difficulty}`; try { const previous: Best | null = JSON.parse(localStorage.getItem(key) ?? 'null'); if (!previous || result.attempts < previous.attempts || result.attempts === previous.attempts && result.elapsedMs < previous.elapsedMs) { localStorage.setItem(key, JSON.stringify(result)); setBest(result); } } catch { /* best effort */ } } } }, [state, assisted]);
  useEffect(() => { const onVisibility = () => { if (document.hidden && state?.status === 'playing' && !paused) pause(); }; document.addEventListener('visibilitychange', onVisibility); return () => document.removeEventListener('visibilitychange', onVisibility); });
  const pause = () => { if (!state || state.status !== 'playing') return; if (paused) { startedAt.current = Date.now(); setPaused(false); } else { elapsedBase.current = elapsedMs; startedAt.current = null; setPaused(true); storeNumberGuessingSave(state, elapsedMs, assisted); } };
  const [shareCardCopied, setShareCardCopied] = useState(false);
  const submit = () => {
    if (!state || paused || state.status !== 'playing') return;
    const value = Number(input);
    const next = guessNumber(state, value);
    if (next === state) {
      setError(t.invalid);
      tone(160);
      MobileHapticsPro.heavy();
      return;
    }
    setError('');
    setInput('');
    setRestored(false);
    setState(next);
    const attempt = next.attempts.at(-1)!;
    tone(attempt.direction === 'exact' ? 880 : attempt.temperature === 'hot' ? 660 : attempt.temperature === 'warm' ? 440 : 240, attempt.direction === 'exact' ? .22 : .08);
    if (attempt.direction === 'exact') {
      MobileHapticsPro.success();
      if (containerRef.current) {
        celebrate(containerRef.current, { preset: "sparks" });
      }
    } else {
      MobileHapticsPro.medium();
    }
  };
  const showHelper = () => { if (!state) return; setInput(String(suggestedGuess(state))); setAssisted(true); setError(''); };
  const share = async () => { if (!state) return; try { await navigator.clipboard.writeText(`OIYO Number Guessing ${state.difficulty} · ${state.attempts.length} guesses · ${formatTime(elapsedMs)}${assisted ? ' · assisted' : ''}`); } catch { /* best effort */ } };
  const triesLeft = state?.maxTries === null ? null : state ? state.maxTries! - state.attempts.length : null;
  const ideal = state ? Math.ceil(Math.log2(state.max)) : 0; const efficiency = state?.attempts.length ? Math.round(ideal / state.attempts.length * 100) : 100;

  const handleShareCard = useCallback(async () => {
    if (!state) return;
    const canvas = createShareCardCanvas({
      title: "Number Guessing",
      subtitle: `${t[state.difficulty]} (1–${state.max})`,
      score: state.status === 'won' ? `${state.attempts.length} Guesses` : "Game Over",
      slug: "number-guessing",
      customStats: [
        { label: "Search Efficiency", value: `${efficiency}%` },
        { label: "Elapsed Time", value: formatTime(elapsedMs) },
        { label: "Secret Number", value: `${state.secret}` },
        ...(best ? [{ label: "Best", value: `${best.attempts} tries (${formatTime(best.elapsedMs)})` }] : []),
      ],
    });
    const ok = await copyShareCardToClipboard(canvas);
    if (ok) {
      setShareCardCopied(true);
      setTimeout(() => setShareCardCopied(false), 2000);
    } else {
      downloadShareCard(canvas, `number-guessing-${state.difficulty}.png`);
    }
  }, [state, efficiency, elapsedMs, best, t]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (e.key === 'f' || e.key === 'F') {
        e.preventDefault();
        void togglePortal();
      } else if (e.key === 'm' || e.key === 'M') {
        e.preventDefault();
        setMuted((v) => !v);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [togglePortal]);

  return (
    <div
      ref={containerRef}
      className={`relative w-full transition-all duration-300 ${
        isImmersive ? 'fixed inset-0 z-50 flex flex-col items-center justify-center bg-background overflow-y-auto p-4' : ''
      }`}
    >
      <div className="w-full max-w-lg mx-auto mb-2 flex items-center justify-end gap-2 px-1">
        <button
          type="button"
          onClick={() => setMuted((v) => !v)}
          className="flex min-h-11 items-center gap-1.5 rounded-lg border border-border bg-background px-3 py-1.5 text-xs font-bold text-foreground shadow-sm hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
          aria-label={muted ? portalLabels.unmute : portalLabels.mute}
          title={muted ? portalLabels.unmute : portalLabels.mute}
        >
          {muted ? <VolumeX className="h-4 w-4 text-muted-foreground" /> : <Volume2 className="h-4 w-4 text-primary" />}
          <span className="sr-only">{muted ? portalLabels.unmute : portalLabels.mute}</span>
        </button>
        <button
          type="button"
          onClick={togglePortal}
          className="flex min-h-11 items-center gap-1.5 rounded-lg border border-border bg-background px-3 py-1.5 text-xs font-bold text-foreground shadow-sm hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
          aria-label={isImmersive ? portalLabels.exit : portalLabels.enter}
          title={isImmersive ? portalLabels.exit : portalLabels.enter}
        >
          {isImmersive ? <Minimize2 className="h-4 w-4 text-primary" /> : <Maximize2 className="h-4 w-4" />}
          <span className="sr-only">{isImmersive ? portalLabels.exit : portalLabels.enter}</span>
        </button>
      </div>

      <GameContainer title={t.title} subtitle={t.subtitle} onReset={state ? () => startGame(state.difficulty) : undefined}>
        {!state ? (
          <div>
            <div className="mb-4 flex justify-center items-center gap-3">
              <img src={NUMBER_GUESSING_UI_SPRITES.baseball} alt="Baseball" className="w-14 h-14 object-contain drop-shadow-md" />
              <img src={NUMBER_GUESSING_UI_SPRITES.glove} alt="Glove" className="w-14 h-14 object-contain drop-shadow-md" />
              <img src={NUMBER_GUESSING_UI_SPRITES.scoreboard} alt="Scoreboard" className="w-14 h-14 object-contain drop-shadow-md" />
            </div>
            <p className="mb-4 text-xs font-bold uppercase tracking-widest text-muted-foreground">{t.choose}</p>
            <div className="flex flex-col gap-3">
              {(['easy', 'normal', 'hard'] as NumberGuessingDifficulty[]).map((difficulty) => (
                <TiltGuessButton
                  key={difficulty}
                  onClick={() => startGame(difficulty)}
                  className="min-h-11 w-full rounded-2xl border-2 border-border bg-muted px-4 py-3 text-left text-sm font-bold hover:border-primary hover:bg-accent text-foreground"
                >
                  {t[difficulty]}
                </TiltGuessButton>
              ))}
            </div>
          </div>
        ) : (
          <>
            <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
              <div role="status" aria-live="polite">
                <p className="text-xs font-bold text-muted-foreground">{restored ? t.restored : t[state.difficulty]}</p>
                <p className="text-lg font-black text-primary">{t.range}: {state.lowerBound}–{state.upperBound}</p>
              </div>
              <div className="flex gap-2">
                <TiltGuessButton
                  onClick={pause}
                  className="min-h-11 rounded-xl border border-border bg-background px-3 text-sm font-bold text-foreground"
                  aria-label={paused ? t.resume : t.pause}
                >
                  {paused ? '▶' : 'Ⅱ'} <span className="sr-only">{paused ? t.resume : t.pause}</span>
                </TiltGuessButton>
                <TiltGuessButton
                  onClick={() => setMuted((value) => !value)}
                  className="min-h-11 rounded-xl border border-border bg-background px-3 text-foreground"
                  aria-label={t.sound}
                >
                  {muted ? '🔇' : '🔊'} <span className="sr-only">{t.sound}</span>
                </TiltGuessButton>
              </div>
            </div>
            <div className="mb-4 flex justify-between text-sm font-bold text-muted-foreground">
              <span>{triesLeft === null ? t.unlimited : t.tries(triesLeft)}</span>
              <span>{t.time} {formatTime(elapsedMs)}</span>
            </div>
            {state.status === 'playing' && (
              <>
                <NumberLineDial
                  state={state}
                  value={input && Number.isFinite(Number(input)) ? Number(input) : null}
                  disabled={paused}
                  label={t.placeholder(state.max)}
                  onChange={(n) => { setInput(String(n)); setError(''); }}
                />
                <form
                  className="mb-3 flex flex-col gap-2 sm:flex-row"
                  onSubmit={(event) => {
                    event.preventDefault();
                    submit();
                  }}
                >
                  <input
                    inputMode="numeric"
                    pattern="[0-9]*"
                    min={1}
                    max={state.max}
                    value={input}
                    onChange={(event) => setInput(event.target.value)}
                    disabled={paused}
                    aria-describedby="number-error"
                    placeholder={t.placeholder(state.max)}
                    aria-label={t.placeholder(state.max)}
                    className="min-h-11 min-w-0 flex-1 rounded-2xl border-2 border-border bg-background px-4 font-bold focus:border-primary focus:outline-none text-foreground"
                  />
                  <TiltGuessButton
                    type="submit"
                    disabled={paused || !input}
                    className="min-h-11 rounded-2xl bg-primary px-6 font-black text-primary-foreground disabled:opacity-50"
                  >
                    {t.guess}
                  </TiltGuessButton>
                </form>
                <div className="mb-5 flex flex-wrap items-center gap-2">
                  <TiltGuessButton
                    onClick={showHelper}
                    disabled={paused}
                    className="min-h-11 rounded-xl border border-border bg-background px-4 text-sm font-bold text-foreground"
                  >
                    {t.helper}
                  </TiltGuessButton>
                  {assisted && <span className="text-xs font-bold text-muted-foreground">{t.helperUsed}</span>}
                  <span id="number-error" role="alert" className="text-xs font-bold text-destructive">{error}</span>
                </div>
              </>
            )}
            {state.status !== 'playing' && (
              <div
                className={`mb-5 rounded-2xl border-2 p-5 text-center ${
                  state.status === 'won'
                    ? 'border-primary/50 bg-primary/10 text-foreground'
                    : 'border-destructive/40 bg-destructive/10 text-destructive'
                }`}
                role="status"
                aria-live="assertive"
              >
                {state.status === 'won' && (
                  <div className="mb-3 flex items-center justify-center">
                    <img
                      src={NUMBER_GUESSING_UI_SPRITES.trophy}
                      alt="Victory Trophy"
                      width={64}
                      height={64}
                      className="size-16 object-contain drop-shadow-md animate-bounce"
                    />
                  </div>
                )}
                <p className="text-xl font-black">{state.status === 'won' ? t.won : t.lost(state.secret)}</p>
                <p className="mt-2 text-sm font-bold">
                  {t.attempts} {state.attempts.length} · {t.time} {formatTime(elapsedMs)} · {t.efficiency} {efficiency}%
                </p>
                {assisted && <p className="mt-1 text-xs font-bold text-muted-foreground">{t.helperUsed}</p>}
                {best && <p className="mt-1 text-xs">{t.best} · {best.attempts} · {formatTime(best.elapsedMs)}</p>}
                <p className="mt-1 text-xs font-bold text-muted-foreground">{t.next(Math.max(1, state.attempts.length - 1))}</p>
                <div className="mt-4 flex flex-wrap justify-center gap-2">
                  <TiltGuessButton
                    onClick={() => startGame(state.difficulty)}
                    className="min-h-11 rounded-xl bg-primary px-4 text-sm font-black text-primary-foreground"
                  >
                    {t.again}
                  </TiltGuessButton>
                  <TiltGuessButton
                    onClick={handleShareCard}
                    className="flex min-h-11 items-center gap-1.5 rounded-xl border border-primary/50 bg-primary/20 px-4 text-sm font-bold text-primary shadow-xs hover:bg-primary/30"
                    title={shareCardLabel(locale, shareCardCopied)}
                  >
                    {shareCardCopied ? <Check className="h-4 w-4" /> : <Share2 className="h-4 w-4" />}
                    <span>{shareCardLabel(locale, shareCardCopied)}</span>
                  </TiltGuessButton>
                  <TiltGuessButton
                    onClick={() => setState(null)}
                    className="min-h-11 rounded-xl border border-border bg-background px-4 text-sm font-bold text-foreground"
                  >
                    {t.level}
                  </TiltGuessButton>
                  <TiltGuessButton
                    onClick={share}
                    className="min-h-11 rounded-xl border border-border bg-background px-4 text-sm font-bold text-foreground"
                  >
                    {t.share}
                  </TiltGuessButton>
                </div>
              </div>
            )}
            {state.attempts.length > 0 && (
              <div>
                <p className="mb-2 text-xs font-bold uppercase tracking-widest text-muted-foreground">{t.history}</p>
                <ol className="max-h-64 space-y-2 overflow-y-auto" aria-label={t.history}>
                  {[...state.attempts].reverse().map((attempt, index) => (
                    <li
                      key={attempt.guess}
                      className="flex min-h-11 items-center justify-between rounded-xl border border-border bg-muted/50 px-4 text-sm font-bold text-foreground"
                    >
                      <span>#{state.attempts.length - index} · {attempt.guess}</span>
                      <span>
                        {attempt.direction === 'higher' ? '↑ ' + t.higher : attempt.direction === 'lower' ? '↓ ' + t.lower : '✓ ' + t.won}
                        {attempt.temperature === 'exact' ? '' : ' · ' + t[attempt.temperature]}
                      </span>
                    </li>
                  ))}
                </ol>
              </div>
            )}
          </>
        )}
      </GameContainer>
    </div>
  );
};

export default NumberGuessingGame;
