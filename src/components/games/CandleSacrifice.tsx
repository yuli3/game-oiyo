import { useState, useRef } from 'react';
import { useOutcomeRecord } from "../../lib/games/use-run-record";
import {
  useCardTiltPro,
  MobileHapticsPro,
  useGameJuicePro,
  getSharedAudioContext,
} from '../../lib/games/engine-suite-unified';
import { CANDLE_SACRIFICE_SPRITES } from '../../lib/games/sprites';
import { celebrate } from '../../lib/games/celebration';
import {
  loadArcadePassProgress,
  reportMissionProgress,
  saveArcadePassProgress,
} from '../../lib/games/arcade-pass';
import {
  applyWinningFormationPreset,
  clickPlayerLane,
  createCandleSacrificeState,
  drawFromDeck,
  ringCombatBell,
  SCALE_WIN_THRESHOLD,
  selectHandCard,
  type BeastCard,
  type CandleSacrificeState,
} from '../../lib/games/candle-sacrifice';
import { pickText } from "../../lib/games/pick-text";
import { localName } from "../../lib/games/local-name";

interface Props {
  locale: string;
}

const playCabinAudio = (kind: 'card' | 'sacrifice' | 'bell' | 'victory' | 'defeat') => {
  const ctx = getSharedAudioContext();
  if (!ctx) return;
  try {
    const t = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.connect(gain).connect(ctx.destination);
    if (kind === 'card') {
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(440, t);
      osc.frequency.exponentialRampToValueAtTime(660, t + 0.08);
      gain.gain.setValueAtTime(0.08, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.08);
    } else if (kind === 'sacrifice') {
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(160, t);
      osc.frequency.exponentialRampToValueAtTime(80, t + 0.12);
      gain.gain.setValueAtTime(0.12, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.12);
    } else if (kind === 'bell') {
      osc.type = 'sine';
      osc.frequency.setValueAtTime(880, t);
      osc.frequency.exponentialRampToValueAtTime(440, t + 0.4);
      gain.gain.setValueAtTime(0.18, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.4);
    } else if (kind === 'victory') {
      osc.type = 'sine';
      osc.frequency.setValueAtTime(523.25, t);
      osc.frequency.setValueAtTime(659.25, t + 0.1);
      osc.frequency.setValueAtTime(783.99, t + 0.2);
      gain.gain.setValueAtTime(0.15, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.35);
    } else {
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(110, t);
      gain.gain.setValueAtTime(0.15, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.25);
    }
    osc.start(t);
    osc.stop(t + (kind === 'bell' ? 0.42 : 0.36));
  } catch {}
};

function TiltPlayerLaneButton({
  children,
  onClick,
  className,
}: {
  children: React.ReactNode;
  onClick: () => void;
  className?: string;
}) {
  const { transformCss, onPointerMove, onPointerLeave, triggerPop } = useCardTiltPro();
  return (
    <button
      type="button"
      style={{ '--card-tilt': transformCss } as React.CSSProperties}
      onPointerMove={onPointerMove}
      onPointerLeave={onPointerLeave}
      onClick={() => {
        triggerPop(0.12);
        onClick();
      }}
      className={`${className ?? ''} will-change-transform transform-(--card-tilt)`}
    >
      {children}
    </button>
  );
}

function TiltBellButton({
  children,
  onClick,
  disabled,
  className,
}: {
  children: React.ReactNode;
  onClick: () => void;
  disabled?: boolean;
  className?: string;
}) {
  const { transformCss, onPointerMove, onPointerLeave, triggerPop } = useCardTiltPro();
  return (
    <button
      type="button"
      disabled={disabled}
      style={{ '--card-tilt': transformCss } as React.CSSProperties}
      onPointerMove={onPointerMove}
      onPointerLeave={onPointerLeave}
      onClick={() => {
        triggerPop(0.15);
        onClick();
      }}
      className={`${className ?? ''} will-change-transform transform-(--card-tilt)`}
    >
      {children}
    </button>
  );
}

function renderCostBadge(card: BeastCard, isKo: boolean, locale: string) {
  if (card.bloodCost > 0) {
    return (
      <span className="rounded bg-destructive/15 px-1.5 py-0.5 text-xs font-bold text-destructive">
        🩸×{card.bloodCost}
      </span>
    );
  }
  if (card.boneCost > 0) {
    return (
      <span className="rounded bg-secondary px-1.5 py-0.5 text-xs font-bold text-secondary-foreground">
        🦴×{card.boneCost}
      </span>
    );
  }
  return (
    <span className="rounded bg-primary/15 px-1.5 py-0.5 text-xs font-bold text-primary">
      {pickText(locale, { ko: '무료', en: 'FREE', ja: "無料", zh: "免费", fr: "GRATUIT", es: "GRATIS" })}
    </span>
  );
}

function TiltHandCardButton({
  card,
  isSelected,
  isKo,
  locale,
  onSelect,
}: {
  card: BeastCard;
  isSelected: boolean;
  isKo: boolean;
  locale: string;
  onSelect: () => void;
}) {
  const { transformCss, onPointerMove, onPointerLeave, triggerPop } = useCardTiltPro();

  return (
    <button
      type="button"
      style={{ '--card-tilt': transformCss } as React.CSSProperties}
      onPointerMove={onPointerMove}
      onPointerLeave={onPointerLeave}
      onClick={() => {
        triggerPop(0.2);
        onSelect();
      }}
      className={`flex w-full items-center gap-3 rounded-xl border p-2.5 text-left transition-all duration-150 will-change-transform transform-(--card-tilt) ${
        isSelected
          ? 'border-primary bg-primary/15 shadow-sm'
          : 'border-border bg-background hover:bg-accent'
      }`}
    >
      <span className="text-2xl">{card.icon}</span>
      <div className="flex-1">
        <div className="flex items-center justify-between">
          <span className="text-xs font-bold text-foreground">
            {localName(locale, card.nameKo, card.nameEn)} (⚔️{card.attack}/❤️{card.hp})
          </span>
          {renderCostBadge(card, isKo, locale)}
        </div>
        <p className="mt-0.5 text-xs text-muted-foreground">
          {localName(locale, card.sigilDescKo, card.sigilDescEn)}
        </p>
      </div>
    </button>
  );
}

export default function CandleSacrifice({ locale }: Props) {
  const isKo = locale === 'ko';
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [state, setState] = useState<CandleSacrificeState>(() =>
    createCandleSacrificeState()
  );
  const { shakeCssVars, addTrauma, triggerHitStop } = useGameJuicePro();
  const [bloodPops, setBloodPops] = useState<Array<{ id: number; lane: number; text: string }>>([]);
  useOutcomeRecord("candle-sacrifice", state.status === 'victory' ? "w" : state.status === 'defeat' ? "l" : null);

  const recordArcadePass = (won: number) => {
    try {
      const dateKey = new Date().toISOString().slice(0, 10);
      const current = loadArcadePassProgress(dateKey);
      const updated = reportMissionProgress(current, 'candle-sacrifice', won);
      saveArcadePassProgress(updated);
    } catch {
      // Safe fallback in SSR/test
    }
  };

  const handleRingBell = () => {
    playCabinAudio('bell');
    MobileHapticsPro.heavy();
    const prevScale = state.scaleBalance;
    const prevCandles = state.candlesRemaining;
    const next = ringCombatBell(state);
    const deltaScale = next.scaleBalance - prevScale;

    if (Math.abs(deltaScale) > 0) {
      addTrauma(Math.min(0.8, 0.35 + Math.abs(deltaScale) * 0.08));
    }
    if (next.candlesRemaining < prevCandles) {
      addTrauma(0.75);
      triggerHitStop(110);
    }

    setState(next);
    if (next.status === 'victory') {
      playCabinAudio('victory');
      MobileHapticsPro.success();
      recordArcadePass(1);
      if (containerRef.current) {
        celebrate(containerRef.current, { preset: 'stardust' });
      }
    } else if (next.status === 'defeat') {
      playCabinAudio('defeat');
      MobileHapticsPro.warning();
    }
  };

  const handleLaneClick = (idx: number) => {
    const next = clickPlayerLane(state, idx);
    if (next.sacrificedLanes.length > state.sacrificedLanes.length) {
      playCabinAudio('sacrifice');
      MobileHapticsPro.heavy();
      addTrauma(0.28);
      const newPop = { id: Date.now() + Math.random(), lane: idx, text: pickText(locale, { ko: '🩸 희생! +1 피', en: '🩸 Sacrificed! +1 Blood', ja: "🩸 いけにえ！+1 血", zh: "🩸 已献祭！+1 血", fr: "🩸 Sacrifié ! +1 sang", es: "🩸 ¡Sacrificado! +1 sangre" }) };
      setBloodPops((prev) => [...prev, newPop]);
      setTimeout(() => {
        setBloodPops((prev) => prev.filter((p) => p.id !== newPop.id));
      }, 1200);
    } else {
      playCabinAudio('card');
      MobileHapticsPro.light();
    }
    setState(next);
  };

  const handleDraw = (deckType: 'squirrel' | 'main') => {
    playCabinAudio('card');
    MobileHapticsPro.click();
    setState(drawFromDeck(state, deckType));
  };

  const selectedCard = state.hand.find((c) => c.id === state.selectedHandCardId);

  return (
    <div
      ref={containerRef}
      style={{
        '--shake-x': shakeCssVars['--shake-x'] ?? '0px',
        '--shake-y': shakeCssVars['--shake-y'] ?? '0px',
        '--shake-rot': shakeCssVars['--shake-rot'] ?? '0deg',
      } as React.CSSProperties}
      className="mx-auto max-w-5xl p-4 text-foreground transform translate-x-(--shake-x) translate-y-(--shake-y) rotate-(--shake-rot)"
    >
      {/* Top Cabin HUD: Balance Scale, Candles, Bones, Preset */}
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-border bg-card p-4 text-card-foreground shadow-sm">
        <div className="flex flex-wrap items-center gap-3">
          <div
            style={{
              '--scale-tilt': `${Math.max(-15, Math.min(15, state.scaleBalance * 2.8))}deg`,
            } as React.CSSProperties}
            className="flex items-center gap-2.5 rounded-xl border border-border bg-secondary px-3.5 py-2 text-secondary-foreground transition-transform duration-300 transform rotate-(--scale-tilt)"
          >
            <img src={CANDLE_SACRIFICE_SPRITES.scale} alt="" className="size-8 object-contain" />
            <div>
              <div className="text-xs text-muted-foreground">
                {pickText(locale, { ko: '⚖️ 이빨 천칭 (-5 패배 ~ +5 승리)', en: '⚖️ Teeth Scale (-5 to +5)', ja: "⚖️ 歯の天秤（-5〜+5）", zh: "⚖️ 牙齿天平（-5 到 +5）", fr: "⚖️ Balance des dents (−5 à +5)", es: "⚖️ Balanza de dientes (−5 a +5)" })}
              </div>
              <div className="text-xl font-extrabold text-primary">
                {state.scaleBalance > 0
                  ? `+${state.scaleBalance}`
                  : state.scaleBalance}{' '}
                / +{SCALE_WIN_THRESHOLD}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2.5 rounded-xl border border-border bg-secondary px-3.5 py-2 text-secondary-foreground">
            <img src={CANDLE_SACRIFICE_SPRITES.candle} alt="" className="size-8 object-contain" />
            <div>
              <div className="text-xs text-muted-foreground">
                {pickText(locale, { ko: '생명 촛불 / 뼈 토큰', en: 'Life Candles / Bone Tokens', ja: "命のろうそく / 骨トークン", zh: "生命蜡烛 / 骨头代币", fr: "Bougies de vie / jetons d’os", es: "Velas de vida / fichas de hueso" })}
              </div>
              <div className="text-lg font-bold text-foreground">
                {'🕯️'.repeat(state.candlesRemaining)}{' '}
                <span className="ml-2 text-primary">🦴 {state.bones}</span>
              </div>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setState(applyWinningFormationPreset(state))}
            className="rounded-xl border border-border bg-secondary px-3 py-2 text-xs font-semibold text-secondary-foreground hover:bg-accent"
          >
            {pickText(locale, { ko: '⚡ 필승 야수 진형 장착', en: '⚡ Load Lethal Beast Formation', ja: "⚡ 強い獣の陣形を読み込む", zh: "⚡ 载入致命兽阵", fr: "⚡ Charger une formation de bêtes mortelles", es: "⚡ Cargar formación de bestias letales" })}
          </button>
          <button
            type="button"
            onClick={() => setState(createCandleSacrificeState())}
            className="rounded-xl border border-border bg-background px-3 py-2 text-xs font-semibold hover:bg-accent"
          >
            {pickText(locale, { ko: '새 결투', en: 'New Duel', ja: "新しい対決", zh: "新的对决", fr: "Nouveau duel", es: "Nuevo duelo" })}
          </button>
        </div>
      </div>

      {/* Victory / Defeat Banner */}
      {state.status === 'victory' && (
        <div className="mb-4 flex flex-col items-center gap-2 rounded-2xl border border-primary bg-primary/10 p-4 text-center">
          <img src={CANDLE_SACRIFICE_SPRITES.trophy} alt="" className="size-14 object-contain animate-bounce drop-shadow-md" />
          <h3 className="text-lg font-extrabold text-primary">
            {pickText(locale, { ko: '🏆 천칭이 +5까지 기울었습니다! 오두막 그림자 지배자 격파!', en: '🏆 The Scale Tipped to +5! Cabin Shadow Master Defeated!', ja: "🏆 天秤が+5に傾いた！小屋の影の主に勝った！", zh: "🏆 天平倾向 +5！击败了小屋暗影之主！", fr: "🏆 La balance penche à +5 ! Le maître de l’ombre est vaincu !", es: "🏆 ¡La balanza llega a +5! ¡Derrotaste al amo de las sombras!" })}
          </h3>
        </div>
      )}

      {state.status === 'defeat' && (
        <div className="mb-4 rounded-2xl border border-destructive bg-destructive/10 p-4 text-center">
          <h3 className="text-lg font-extrabold text-destructive">
            {pickText(locale, { ko: '🕯️ 두 개의 촛불이 모두 꺼졌습니다. 다시 도전하세요!', en: '🕯️ Both Candles Extinguished! Try Again!', ja: "🕯️ ろうそくが両方消えた！もう一度！", zh: "🕯️ 两支蜡烛都熄灭了！再试一次！", fr: "🕯️ Les deux bougies sont éteintes ! Réessayez !", es: "🕯️ ¡Se apagaron las dos velas! ¡Inténtalo otra vez!" })}
          </h3>
        </div>
      )}

      <div className="grid gap-4 lg:grid-cols-12">
        {/* 4-Lane Opposing Board (3 Rows x 4 Columns) */}
        <div className="lg:col-span-8 flex flex-col gap-3 rounded-2xl border border-border bg-card p-4 shadow-sm">
          {/* Enemy Queue Row */}
          <div>
            <div className="mb-1 text-xs font-bold uppercase tracking-wider text-muted-foreground">
              {pickText(locale, { ko: '👁️ 적 예고 열 (다음 턴 전진)', en: '👁️ Enemy Queue (Advances Next Turn)', ja: "👁️ 敵の待機列（次のターンに前進）", zh: "👁️ 敌方队列（下回合前进）", fr: "👁️ File ennemie (avance au prochain tour)", es: "👁️ Cola enemiga (avanza el próximo turno)" })}
            </div>
            <div className="grid grid-cols-4 gap-2.5">
              {state.enemyQueue.map((card, idx) => (
                <div
                  key={`eq-${idx}`}
                  className="flex min-h-20 flex-col items-center justify-center rounded-xl border border-dashed border-border bg-background/60 p-2 text-center"
                >
                  {card ? (
                    <>
                      <span className="text-2xl">{card.icon}</span>
                      <span className="mt-1 text-xs font-bold text-foreground">
                        {localName(locale, card.nameKo, card.nameEn)}
                      </span>
                      <span className="text-xs text-muted-foreground">
                        ⚔️{card.attack} · ❤️{card.hp}
                      </span>
                    </>
                  ) : (
                    <span className="text-xs text-muted-foreground">
                      {pickText(locale, { ko: '대기 없음', en: 'Empty', ja: "空", zh: "空", fr: "Vide", es: "Vacío" })}
                    </span>
                  )}
                </div>
              ))}
            </div>
          </div>

          {/* Enemy Active Row */}
          <div>
            <div className="mb-1 text-xs font-bold uppercase tracking-wider text-destructive">
              {pickText(locale, { ko: '🐺 적 전선 열 (현재 교전 중)', en: '🐺 Enemy Combat Row', ja: "🐺 敵の戦闘列", zh: "🐺 敌方战斗排", fr: "🐺 Rangée ennemie", es: "🐺 Fila enemiga" })}
            </div>
            <div className="grid grid-cols-4 gap-2.5">
              {state.enemyRow.map((card, idx) => (
                <div
                  key={`er-${idx}`}
                  className="flex min-h-24 flex-col items-center justify-center rounded-xl border border-border bg-secondary/60 p-2.5 text-center"
                >
                  {card ? (
                    <>
                      <span className="text-3xl">{card.icon}</span>
                      <span className="mt-1 text-xs font-bold text-foreground">
                        {localName(locale, card.nameKo, card.nameEn)}
                      </span>
                      <span className="mt-0.5 rounded bg-background px-2 py-0.5 text-xs font-extrabold text-destructive">
                        ⚔️{card.attack} / ❤️{card.hp}
                      </span>
                    </>
                  ) : (
                    <span className="text-xs text-muted-foreground">
                      {pickText(locale, { ko: '빈 전선', en: 'Open Lane', ja: "空きレーン", zh: "空位", fr: "Voie libre", es: "Carril libre" })}
                    </span>
                  )}
                </div>
              ))}
            </div>
          </div>

          {/* Player Active Row (Interactive for Placement & Blood Sacrifice) */}
          <div>
            <div className="mb-1 flex items-center justify-between">
              <span className="text-xs font-bold uppercase tracking-wider text-primary">
                {pickText(locale, { ko: '🕯️ 아군 전선 열 (클릭하여 소환 또는 피의 공양)', en: '🕯️ Player Row (Click to Summon or Sacrifice Blood)', ja: "🕯️ 自分の列（クリックで召喚・いけにえ）", zh: "🕯️ 我方排（点击召唤或献祭）", fr: "🕯️ Votre rangée (cliquez pour invoquer ou sacrifier)", es: "🕯️ Tu fila (haz clic para invocar o sacrificar)" })}
              </span>
              {selectedCard && selectedCard.bloodCost > 0 && (
                <span className="text-xs font-bold text-destructive">
                  {pickText(locale, { ko: `🩸 제물 선택: ${state.sacrificedLanes.length} / ${selectedCard.bloodCost}`, en: `🩸 Sacrifices: ${state.sacrificedLanes.length} / ${selectedCard.bloodCost}`, ja: `🩸 いけにえ: ${state.sacrificedLanes.length} / ${selectedCard.bloodCost}`, zh: `🩸 献祭：${state.sacrificedLanes.length} / ${selectedCard.bloodCost}`, fr: `🩸 Sacrifices : ${state.sacrificedLanes.length} / ${selectedCard.bloodCost}`, es: `🩸 Sacrificios: ${state.sacrificedLanes.length} / ${selectedCard.bloodCost}` })}
                </span>
              )}
            </div>

            <div className="grid grid-cols-4 gap-2.5">
              {state.playerRow.map((card, idx) => {
                const isSacrificed = state.sacrificedLanes.includes(idx);
                return (
                  <TiltPlayerLaneButton
                    key={`pr-${idx}`}
                    onClick={() => handleLaneClick(idx)}
                    className={`relative flex min-h-28 flex-col items-center justify-center rounded-xl border p-2.5 text-center transition ${
                      isSacrificed
                        ? 'border-destructive bg-destructive/20'
                        : card
                          ? 'border-primary bg-primary/10 hover:bg-primary/20'
                          : 'border-border bg-background hover:border-primary hover:bg-accent'
                    }`}
                  >
                    {bloodPops
                      .filter((p) => p.lane === idx)
                      .map((pop) => (
                        <span
                          key={pop.id}
                          className="absolute -top-3 left-1/2 -translate-x-1/2 text-xs font-black text-destructive drop-shadow-md z-20 animate-fade-up whitespace-nowrap"
                        >
                          {pop.text}
                        </span>
                      ))}
                    {card ? (
                      <>
                        <span className="text-3xl">{card.icon}</span>
                        <span className="mt-1 text-xs font-bold text-foreground">
                          {localName(locale, card.nameKo, card.nameEn)}
                        </span>
                        <span className="mt-0.5 rounded bg-card px-2 py-0.5 text-xs font-extrabold text-primary">
                          ⚔️{card.attack} / ❤️{card.hp}
                        </span>
                        {isSacrificed && (
                          <span className="mt-1 text-xs font-bold text-destructive">
                            {pickText(locale, { ko: '🩸 제물 지정됨', en: '🩸 Marked', ja: "🩸 選択済み", zh: "🩸 已标记", fr: "🩸 Marqué", es: "🩸 Marcado" })}
                          </span>
                        )}
                      </>
                    ) : (
                      <span className="text-xs font-semibold text-muted-foreground">
                        {pickText(locale, { ko: `+ ${idx + 1}번 레인 배치`, en: `+ Place Lane ${idx + 1}`, ja: `+ レーン ${idx + 1} に置く`, zh: `+ 放到第 ${idx + 1} 道`, fr: `+ Poser voie ${idx + 1}`, es: `+ Colocar carril ${idx + 1}` })}
                      </span>
                    )}
                  </TiltPlayerLaneButton>
                );
              })}
            </div>
          </div>

          {/* Combat Bell & Dual Deck Draw Bar */}
          <div className="mt-2 flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-border">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => handleDraw('squirrel')}
                disabled={state.squirrelsLeft <= 0}
                className="game-btn px-3 py-2 text-xs"
              >
                🐿️ {pickText(locale, { ko: `다람쥐 뽑기 (${state.squirrelsLeft})`, en: `Draw Squirrel (${state.squirrelsLeft})`, ja: `リスを引く（${state.squirrelsLeft}）`, zh: `抽松鼠（${state.squirrelsLeft}）`, fr: `Piocher un écureuil (${state.squirrelsLeft})`, es: `Robar ardilla (${state.squirrelsLeft})` })}
              </button>
              <button
                type="button"
                onClick={() => handleDraw('main')}
                disabled={state.mainDeck.length <= 0}
                className="game-btn px-3 py-2 text-xs"
              >
                🐺 {pickText(locale, { ko: `야수 덱 뽑기 (${state.mainDeck.length})`, en: `Draw Beast (${state.mainDeck.length})`, ja: `獣を引く（${state.mainDeck.length}）`, zh: `抽野兽（${state.mainDeck.length}）`, fr: `Piocher une bête (${state.mainDeck.length})`, es: `Robar bestia (${state.mainDeck.length})` })}
              </button>
            </div>

            <TiltBellButton
              onClick={handleRingBell}
              disabled={state.status !== 'player-turn'}
              className="game-btn game-btn-live px-5 py-2.5 text-sm"
            >
              🔔 {pickText(locale, { ko: '전투 종 울리기 (END TURN)', en: 'RING COMBAT BELL (STRIKE)', ja: "戦闘の鐘を鳴らす（攻撃）", zh: "敲响战斗铃（攻击）", fr: "SONNER LA CLOCHE (ATTAQUE)", es: "TOCAR LA CAMPANA (ATAQUE)" })}
            </TiltBellButton>
          </div>
        </div>

        {/* Right Column: Player Hand & Combat Log */}
        <div className="lg:col-span-4 flex flex-col gap-4">
          <div className="rounded-2xl border border-border bg-card p-4 shadow-sm">
            <h3 className="mb-2 text-sm font-bold text-foreground">
              {pickText(locale, { ko: `✋ 보유 손패 (${state.hand.length}장)`, en: `✋ Your Hand (${state.hand.length})`, ja: `✋ 手札（${state.hand.length}）`, zh: `✋ 手牌（${state.hand.length}）`, fr: `✋ Votre main (${state.hand.length})`, es: `✋ Tu mano (${state.hand.length})` })}
            </h3>
            <div className="space-y-2">
              {state.hand.map((card) => (
                <TiltHandCardButton
                  key={card.id}
                  card={card}
                  isSelected={card.id === state.selectedHandCardId}
                  isKo={isKo}
                  locale={locale}
                  onSelect={() => setState(selectHandCard(state, card.id))}
                />
              ))}
            </div>
          </div>

          <div className="rounded-2xl border border-border bg-card p-4 shadow-sm">
            <h3 className="mb-2 text-xs font-bold uppercase tracking-wider text-muted-foreground">
              {pickText(locale, { ko: '📜 오두막 결투 기록', en: '📜 Cabin Combat Log', ja: "📜 小屋の戦闘記録", zh: "📜 小屋战斗日志", fr: "📜 Journal de combat", es: "📜 Registro de combate" })}
            </h3>
            <ul className="space-y-1.5 text-xs text-muted-foreground">
              {(locale === "ko" ? state.combatLogKo : state.combatLogEn).map((line, i) => (
                <li key={i} className="leading-relaxed">
                  {line}
                </li>
              ))}
            </ul>
          </div>
        </div>
      </div>
    </div>
  );
}
