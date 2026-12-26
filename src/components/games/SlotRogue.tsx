import { useState, useCallback } from 'react';
import { useRunRecord } from "../../lib/games/use-run-record";
import { useCardTiltPro, MobileHapticsPro } from '../../lib/games/engine-suite-unified';
import { useAudioContext } from '../../lib/games/use-audio-context';
import { playProceduralSfx } from '../../lib/games/audio-mixer';
import { useArcadePortal } from '../../lib/games/arcade-portal';
import { getSpriteUrl, SLOT_ROGUE_SPRITES } from '../../lib/games/sprites';
import { celebrate } from '../../lib/games/celebration';
import { createShareCardCanvas, copyShareCardToClipboard, downloadShareCard } from '../../lib/games/share-card';
import { Share2, Check, Maximize2, Minimize2 } from 'lucide-react';
import {
  loadArcadePassProgress,
  reportMissionProgress,
  saveArcadePassProgress,
} from '../../lib/games/arcade-pass';
import {
  createSlotRogueState,
  draftSymbol,
  injectSynergyComboPreset,
  rerollDraftChoices,
  spinSlotGrid,
  SYMBOL_CATALOG,
  type SlotRogueState,
  type SymbolKey,
} from '../../lib/games/slot-rogue';

import UnityEditionLabel from "../ui/game/UnityEditionLabel";
import { pickText } from "../../lib/games/pick-text";
import { localName } from "../../lib/games/local-name";
interface Props {
  locale: string;
}

const SYMBOL_ICONS: Record<SymbolKey, string> = {
  coin: '🪙',
  cat: '🐱',
  milk: '🥛',
  miner: '⛏️',
  ore: '🪨',
  gem: '💎',
  flower: '🌻',
  sun: '☀️',
  thief: '🦹',
  safe: '🔐',
  king: '🤴',
  crown: '👑',
};

function getSlotSymbolSprite(symKey: SymbolKey | null): string | null {
  if (!symKey) return null;
  if (symKey === 'coin') return SLOT_ROGUE_SPRITES.coin;
  if (symKey === 'gem') return SLOT_ROGUE_SPRITES.gem;
  if (symKey === 'crown' || symKey === 'king') return SLOT_ROGUE_SPRITES.crown;
  return null;
}

function TiltDraftChoiceButton({
  symKey,
  isKo,
  locale,
  onSelect,
}: {
  symKey: SymbolKey;
  isKo: boolean;
  locale: string;
  onSelect: () => void;
}) {
  const spec = SYMBOL_CATALOG[symKey];
  const { transformCss, onPointerMove, onPointerLeave, triggerPop } = useCardTiltPro();
  const sprite = getSlotSymbolSprite(symKey);

  return (
    <button
      type="button"
      style={{ '--card-tilt': transformCss } as React.CSSProperties}
      onPointerMove={onPointerMove}
      onPointerLeave={onPointerLeave}
      onClick={() => {
        triggerPop(0.15);
        MobileHapticsPro.light();
        onSelect();
      }}
      className="flex w-full items-center gap-3 rounded-xl border border-border bg-background p-3 text-left transition hover:border-primary hover:bg-accent will-change-transform transform-(--card-tilt)"
    >
      <div className="size-9 shrink-0 flex items-center justify-center">
        {sprite ? (
          <img
            src={sprite}
            alt={spec.nameKo}
            className="size-full object-contain filter drop-shadow-xs select-none pointer-events-none"
            draggable={false}
          />
        ) : (
          <span className="text-3xl" aria-hidden="true">
            {SYMBOL_ICONS[symKey]}
          </span>
        )}
      </div>
      <div className="flex-1">
        <div className="flex items-center justify-between">
          <span className="text-sm font-bold text-foreground">
            {localName(locale, spec.nameKo, spec.nameEn)}
          </span>
          <span className="rounded bg-secondary px-2 py-0.5 text-xs font-semibold text-primary">
            {pickText(locale, { ko: `기본 +$${spec.baseCoins}`, en: `Base +$${spec.baseCoins}`, ja: `基本 +$${spec.baseCoins}`, zh: `基础 +$${spec.baseCoins}`, fr: `Base +${spec.baseCoins} $`, es: `Base +${spec.baseCoins} $` })}
          </span>
        </div>
        <p className="mt-1 text-xs text-muted-foreground">
          {localName(locale, spec.descKo, spec.descEn)}
        </p>
      </div>
    </button>
  );
}

export default function SlotRogue({ locale }: Props) {
  const isKo = locale === 'ko';
  const { isImmersive, containerRef, togglePortal } = useArcadePortal({ locale: (locale as any) || "ko" });
  const [state, setState] = useState<SlotRogueState>(() => createSlotRogueState());
  useRunRecord("slot-rogue", state.status === 'victory' || state.status === 'evicted', state.coins);
  const [shareCardCopied, setShareCardCopied] = useState(false);
  const getAudioContext = useAudioContext();
  const playSfx = useCallback((cue: "spin" | "coin" | "gem" | "win" | "fail" | "place" | "tap") => {
    playProceduralSfx(getAudioContext(), cue);
  }, [getAudioContext]);

  const recordArcadePass = (rentCyclesCleared: number) => {
    try {
      const dateKey = new Date().toISOString().slice(0, 10);
      const current = loadArcadePassProgress(dateKey);
      const updated = reportMissionProgress(current, 'slot-rogue', rentCyclesCleared);
      saveArcadePassProgress(updated);
    } catch {
      // Safe fallback in SSR/test
    }
  };

  const handleSpin = () => {
    MobileHapticsPro.impact();
    playSfx('spin');
    const next = spinSlotGrid(state);
    setState(next);
    if (next.status === 'victory') {
      MobileHapticsPro.success();
      playSfx('win');
      celebrate(containerRef.current, { preset: 'stardust' });
    } else if (next.status === 'evicted') {
      MobileHapticsPro.error();
      playSfx('fail');
    } else if (next.synergyEvents.length > 0) {
      playSfx('gem');
    } else if (next.lastSpinPayout > 0) {
      playSfx('coin');
    }
    if (next.rentCycle > state.rentCycle) {
      recordArcadePass(next.rentCycle);
    }
  };

  const handleDraft = (symbol: SymbolKey | 'skip') => {
    MobileHapticsPro.light();
    playSfx(symbol === 'skip' ? 'tap' : 'place');
    setState(draftSymbol(state, symbol));
  };

  const handleReroll = () => {
    MobileHapticsPro.medium();
    playSfx('tap');
    setState(rerollDraftChoices(state));
  };

  const handleInjectCombo = () => {
    MobileHapticsPro.selection();
    playSfx('gem');
    setState(injectSynergyComboPreset(state));
  };

  const handleReset = () => {
    MobileHapticsPro.selection();
    setState(createSlotRogueState());
  };

  const handleShareCard = useCallback(async () => {
    MobileHapticsPro.selection();
    const canvas = createShareCardCanvas({
      title: "Slot Rogue",
      score: `$${state.coins}`,
      customStats: [
        { label: "Coins", value: `$${state.coins}` },
        { label: "Rent Cycle", value: `#${state.rentCycle + 1}/${state.rentTargets.length}` },
        { label: "Deck", value: `${state.inventory.length} syms` },
      ],
      slug: "slot-rogue",
    });
    const ok = await copyShareCardToClipboard(canvas);
    if (ok) {
      setShareCardCopied(true);
      setTimeout(() => setShareCardCopied(false), 2000);
    } else {
      downloadShareCard(canvas, `slot-rogue-coins${state.coins}.png`);
    }
  }, [state.coins, state.rentCycle, state.rentTargets.length, state.inventory.length]);

  const currentRentTarget =
    state.rentTargets[state.rentCycle] ??
    state.rentTargets[state.rentTargets.length - 1];

  return (
    <div
      ref={containerRef}
      className={
        isImmersive
          ? "fixed inset-0 z-50 flex h-dvh w-screen flex-col items-center overflow-y-auto bg-background p-4 sm:p-6"
          : "mx-auto max-w-5xl p-4 text-foreground"
      }
    >
      {/* Top Rent & Coin HUD */}
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-border bg-card p-4 text-card-foreground shadow-sm">
        <div className="flex flex-wrap items-center gap-3">
          <div className="rounded-xl border border-border bg-secondary px-3.5 py-2 text-secondary-foreground">
            <div className="text-xs text-muted-foreground flex items-center gap-1">
              <img src={getSpriteUrl("coin", 64)} alt="Coins" className="size-3.5 inline-block" />
              <span>{pickText(locale, { ko: '보유 코인 (이번 스핀 수익)', en: 'Coins (Last Spin)', ja: "コイン（前回のスピン）", zh: "金币（上次旋转）", fr: "Pièces (dernier tour)", es: "Monedas (última tirada)" })}</span>
            </div>
            <div className="text-xl font-bold text-primary">
              ${state.coins}{' '}
              <span className="text-sm font-semibold text-foreground">
                (+${state.lastSpinPayout})
              </span>
            </div>
          </div>

          <div className="rounded-xl border border-border bg-secondary px-3.5 py-2 text-secondary-foreground">
            <div className="text-xs text-muted-foreground">
              {pickText(locale, { ko: `임대료 납부 #${state.rentCycle + 1} / ${state.rentTargets.length}`, en: `Rent Cycle #${state.rentCycle + 1} / ${state.rentTargets.length}`, ja: `家賃 ${state.rentCycle + 1}回目 / ${state.rentTargets.length}`, zh: `第 ${state.rentCycle + 1} / ${state.rentTargets.length} 期房租`, fr: `Loyer n° ${state.rentCycle + 1} / ${state.rentTargets.length}`, es: `Alquiler n.º ${state.rentCycle + 1} / ${state.rentTargets.length}` })}
            </div>
            <div className="text-xl font-bold text-destructive">
              ${currentRentTarget}{' '}
              <span className="text-xs font-normal text-muted-foreground">
                ({pickText(locale, { ko: `남은 스핀 ${state.spinsLeftInCycle}회`, en: `${state.spinsLeftInCycle} spins left`, ja: `残り ${state.spinsLeftInCycle} 回`, zh: `还剩 ${state.spinsLeftInCycle} 次`, fr: `${state.spinsLeftInCycle} tours restants`, es: `Quedan ${state.spinsLeftInCycle} tiradas` })})
              </span>
            </div>
          </div>

          <div className="rounded-xl border border-border bg-background px-3.5 py-2">
            <div className="text-xs text-muted-foreground">
              {pickText(locale, { ko: '덱 심볼 / 리롤 토큰', en: 'Deck Symbols / Rerolls', ja: "デッキのシンボル / 振り直し", zh: "牌组符号 / 重抽", fr: "Symboles du deck / relances", es: "Símbolos del mazo / rerolls" })}
            </div>
            <div className="text-lg font-bold text-foreground">
              {state.inventory.length} {pickText(locale, { ko: '개', en: 'syms', ja: "個", zh: "个", fr: "symb.", es: "símb." })} · 🎲 {state.rerollTokens}
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <a
            href="/prototypes/slot-rogue-unity/index.html"
            className="flex items-center gap-1.5 rounded-xl border border-primary/50 bg-primary/15 px-3 py-2 text-xs font-black text-primary hover:bg-primary/25 transition-colors whitespace-nowrap"
          >
            <UnityEditionLabel />
          </a>
          <button
            type="button"
            onClick={handleShareCard}
            className="flex items-center gap-1.5 rounded-xl border border-border bg-secondary px-3 py-2 text-xs font-semibold text-secondary-foreground hover:bg-accent"
          >
            {shareCardCopied ? <Check className="size-3.5 text-primary" /> : <Share2 className="size-3.5" />}
            <span>{shareCardCopied ? (pickText(locale, { ko: '복사됨!', en: 'Copied!', ja: "コピーしました！", zh: "已复制！", fr: "Copié !", es: "¡Copiado!" })) : (pickText(locale, { ko: '기록 공유', en: 'Share', ja: "シェア", zh: "分享", fr: "Partager", es: "Compartir" }))}</span>
          </button>
          <button
            type="button"
            onClick={togglePortal}
            className="flex items-center gap-1.5 rounded-xl border border-border bg-secondary px-3 py-2 text-xs font-semibold text-secondary-foreground hover:bg-accent"
          >
            {isImmersive ? <Minimize2 className="size-3.5" /> : <Maximize2 className="size-3.5" />}
            <span>{isImmersive ? 'Exit Focus' : 'Focus'}</span>
          </button>
          <button
            type="button"
            onClick={handleInjectCombo}
            className="rounded-xl border border-border bg-secondary px-3 py-2 text-xs font-semibold text-secondary-foreground hover:bg-accent"
          >
            {pickText(locale, { ko: '⚡ 시너지 콤보 세트', en: '⚡ Combo Deck', ja: "⚡ コンボデッキ", zh: "⚡ 连击牌组", fr: "⚡ Deck combo", es: "⚡ Mazo combo" })}
          </button>
          <button
            type="button"
            onClick={handleReset}
            className="rounded-xl border border-border bg-background px-3 py-2 text-xs font-semibold text-foreground hover:bg-accent"
          >
            {pickText(locale, { ko: '새 게임', en: 'New Run', ja: "新しいラン", zh: "新一轮", fr: "Nouvelle partie", es: "Nueva partida" })}
          </button>
        </div>
      </div>

      <div className="grid gap-4 lg:grid-cols-12">
        {/* 5x4 Slot Machine Grid */}
        <div className="lg:col-span-7 rounded-2xl border border-border bg-card p-4 text-card-foreground shadow-sm">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-sm font-bold uppercase tracking-wider text-primary">
              {pickText(locale, { ko: '5×4 시너지 릴 보드', en: '5×4 Synergy Reel Matrix', ja: "5×4 シナジーリール", zh: "5×4 协同转轴", fr: "Rouleaux à synergies 5×4", es: "Rodillos de sinergia 5×4" })}
            </h2>
            <span className="text-xs text-muted-foreground">
              {pickText(locale, { ko: `누적 스핀: ${state.totalSpins}회`, en: `Total Spins: ${state.totalSpins}`, ja: `総スピン数: ${state.totalSpins}`, zh: `总旋转次数：${state.totalSpins}`, fr: `Tours au total : ${state.totalSpins}`, es: `Tiradas totales: ${state.totalSpins}` })}
            </span>
          </div>

          <div className="grid grid-cols-5 gap-2.5 rounded-xl border border-border bg-background p-3">
            {state.grid.flatMap((row) =>
              row.map((cell) => {
                const spec = cell.symbol ? SYMBOL_CATALOG[cell.symbol] : null;
                const sprite = getSlotSymbolSprite(cell.symbol);
                return (
                  <div
                    key={`${cell.row}-${cell.col}`}
                    className={`relative flex min-h-24 flex-col items-center justify-center rounded-xl border p-2.5 transition-all ${
                      cell.synergyTriggered
                        ? 'border-primary bg-primary/10 shadow-sm'
                        : cell.consumedThisSpin
                          ? 'border-destructive bg-destructive/10'
                          : 'border-border bg-card'
                    }`}
                  >
                    <div className="size-8 flex items-center justify-center">
                      {sprite ? (
                        <img
                          src={sprite}
                          alt={spec?.nameKo || ''}
                          className="size-full object-contain filter drop-shadow-xs select-none pointer-events-none"
                          draggable={false}
                        />
                      ) : (
                        <span className="text-3xl leading-none" aria-hidden="true">
                          {cell.symbol ? SYMBOL_ICONS[cell.symbol] : '·'}
                        </span>
                      )}
                    </div>
                    <div className="mt-1.5 max-w-full truncate text-center text-xs font-semibold text-foreground">
                      {spec ? (localName(locale, spec.nameKo, spec.nameEn)) : pickText(locale, { ko: '빈 칸', en: 'Empty', ja: "空", zh: "空", fr: "Vide", es: "Vacío" })}
                    </div>
                    {cell.lastPayout > 0 && (
                      <span
                        className={`mt-1 rounded-full px-2 py-0.5 text-xs font-bold ${
                          cell.synergyTriggered
                            ? 'bg-primary text-primary-foreground'
                            : 'bg-secondary text-secondary-foreground'
                        }`}
                      >
                        +${cell.lastPayout}
                      </span>
                    )}
                    {cell.consumedThisSpin && (
                      <span className="absolute right-1 top-1 rounded bg-destructive px-1 text-xs font-bold text-destructive-foreground">
                        {pickText(locale, { ko: '소비됨', en: 'USED', ja: "使用済み", zh: "已用", fr: "UTILISÉ", es: "USADO" })}
                      </span>
                    )}
                  </div>
                );
              })
            )}
          </div>

          {/* Primary Spin Lever CTA */}
          <div className="mt-4 flex items-center justify-between gap-3">
            <button
              type="button"
              onClick={handleSpin}
              disabled={state.status === 'victory' || state.status === 'evicted'}
              className="flex-1 rounded-xl bg-primary py-3.5 text-base font-extrabold text-primary-foreground shadow-sm hover:opacity-90 disabled:opacity-40"
            >
              {pickText(locale, { ko: '🎰 레버 당기기 (SPIN REELS)', en: '🎰 PULL SLOT LEVER (SPIN)', ja: "🎰 レバーを引く（スピン）", zh: "🎰 拉动拉杆（旋转）", fr: "🎰 TIRER LE LEVIER", es: "🎰 TIRAR DE LA PALANCA" })}
            </button>
          </div>

          {/* Synergy Feed */}
          {state.synergyEvents.length > 0 && (
            <div className="mt-3 rounded-xl border border-border bg-secondary p-3 text-secondary-foreground">
              <div className="mb-1 text-xs font-bold text-primary">
                {pickText(locale, { ko: '발동한 인접 시너지 로그', en: 'Triggered Adjacency Synergies', ja: "発動した隣接シナジー", zh: "触发的相邻协同", fr: "Synergies de voisinage déclenchées", es: "Sinergias de adyacencia activadas" })}
              </div>
              <ul className="space-y-1 text-xs">
                {state.synergyEvents.map((ev, idx) => {
                  const src = SYMBOL_CATALOG[ev.sourceSymbol];
                  const tgt = SYMBOL_CATALOG[ev.targetSymbol];
                  return (
                    <li key={idx}>
                      ✨ {SYMBOL_ICONS[ev.sourceSymbol]} {localName(locale, src.nameKo, src.nameEn)} ×{' '}
                      {SYMBOL_ICONS[ev.targetSymbol]} {localName(locale, tgt.nameKo, tgt.nameEn)} →{' '}
                      <strong className="text-primary">+${ev.bonusCoins}</strong>
                      {ev.destroyedTarget
                        ? pickText(locale, { ko: ' (대상 심볼 소비·제거)', en: ' (Target consumed)', ja: "（対象を消費）", zh: "（目标已消耗）", fr: " (cible consommée)", es: " (objetivo consumido)" })
                        : ''}
                      {ev.SpawnedSymbol
                        ? pickText(locale, { ko: ' + 💎 사파이어 보석 생성!', en: ' + 💎 Sapphire Gem spawned!', ja: " + 💎 サファイアが出た！", zh: " + 💎 生成了蓝宝石！", fr: " + 💎 Un saphir apparaît !", es: " + 💎 ¡Aparece un zafiro!" })
                        : ''}
                    </li>
                  );
                })}
              </ul>
            </div>
          )}
        </div>

        {/* Right Column: Post-Spin Symbol Draft & Deck Inspector */}
        <div className="lg:col-span-5 flex flex-col gap-4">
          {/* Status Banner for Victory / Evicted */}
          {state.status === 'victory' && (
            <div className="flex flex-col items-center rounded-2xl border border-primary bg-primary/10 p-4 text-center">
              <img
                src={SLOT_ROGUE_SPRITES.trophy}
                alt="Victory"
                className="size-16 animate-bounce drop-shadow-xl mb-1 select-none pointer-events-none"
              />
              <h3 className="text-lg font-extrabold text-primary">
                {pickText(locale, { ko: '🏆 4차 임대료 완납! 악덕 집주인 격파!', en: '🏆 All 4 Rent Cycles Paid! Landlord Defeated!', ja: "🏆 家賃を4回とも払った！大家に勝った！", zh: "🏆 4 期房租全部付清！击败了房东！", fr: "🏆 Les 4 loyers sont payés ! Le propriétaire est vaincu !", es: "🏆 ¡Pagados los 4 alquileres! ¡Casero derrotado!" })}
              </h3>
              <p className="mt-1 text-xs text-muted-foreground">
                {pickText(locale, { ko: `최종 보유 코인 $${state.coins}로 모든 집세를 정복했습니다.`, en: `Cleared all rent milestones with $${state.coins} in the bank.`, ja: `手元に $${state.coins} 残して家賃の目標をすべて達成。`, zh: `账上还剩 $${state.coins}，完成全部房租目标。`, fr: `Tous les loyers sont payés, avec ${state.coins} $ en banque.`, es: `Todos los alquileres pagados, con ${state.coins} $ en el banco.` })}
              </p>
            </div>
          )}

          {state.status === 'evicted' && (
            <div className="rounded-2xl border border-destructive bg-destructive/10 p-4 text-center">
              <h3 className="text-lg font-extrabold text-destructive">
                {pickText(locale, { ko: '💸 임대료 부족으로 퇴거당했습니다', en: '💸 Evicted! Short on Rent', ja: "💸 追い出された！家賃が足りない", zh: "💸 被赶出去了！房租不够", fr: "💸 Expulsé ! Loyer insuffisant", es: "💸 ¡Desahuciado! No llegas al alquiler" })}
              </h3>
              <p className="mt-1 text-xs text-muted-foreground">
                {pickText(locale, { ko: '시너지 콤보 세트를 장착하거나 파괴형 심볼(고양이+우유, 괴도+금고)을 조합해 보세요.', en: 'Try combining destructive multipliers like Cat+Milk or Thief+Safe.', ja: "ネコ+ミルク、泥棒+金庫のような消費型の倍率を組み合わせてみよう。", zh: "试试猫+牛奶、小偷+保险箱这类消耗型倍率组合。", fr: "Essayez les multiplicateurs destructeurs comme Chat + Lait ou Voleur + Coffre.", es: "Prueba multiplicadores destructivos como Gato + Leche o Ladrón + Caja fuerte." })}
              </p>
            </div>
          )}

          {/* 3-Choice Draft Panel */}
          <div className="rounded-2xl border border-border bg-card p-4 text-card-foreground shadow-sm">
            <div className="mb-2 flex items-center justify-between">
              <h3 className="text-sm font-bold text-foreground">
                {pickText(locale, { ko: '🃏 스핀 후 심볼 드래프트 (3택 1)', en: '🃏 Post-Spin Symbol Draft (Pick 1)', ja: "🃏 スピン後のシンボル選択（1つ選ぶ）", zh: "🃏 旋转后选符号（选 1 个）", fr: "🃏 Choix de symbole après le tour (1 au choix)", es: "🃏 Elige un símbolo tras la tirada (1)" })}
              </h3>
              <button
                type="button"
                onClick={handleReroll}
                disabled={state.rerollTokens <= 0}
                className="rounded-lg border border-border bg-secondary px-2.5 py-1 text-xs font-semibold text-secondary-foreground hover:bg-accent disabled:opacity-40"
              >
                🎲 {pickText(locale, { ko: `리롤 (${state.rerollTokens})`, en: `Reroll (${state.rerollTokens})`, ja: `振り直し（${state.rerollTokens}）`, zh: `重抽（${state.rerollTokens}）`, fr: `Relancer (${state.rerollTokens})`, es: `Reroll (${state.rerollTokens})` })}
              </button>
            </div>

            <div className="space-y-2.5">
              {state.draftChoices.map((symKey) => (
                <TiltDraftChoiceButton
                  key={symKey}
                  symKey={symKey}
                  isKo={isKo}
                  locale={locale}
                  onSelect={() => handleDraft(symKey)}
                />
              ))}

              <button
                type="button"
                onClick={() => handleDraft('skip')}
                className="w-full rounded-xl border border-border bg-secondary py-2 text-xs font-semibold text-secondary-foreground hover:bg-accent"
              >
                {pickText(locale, { ko: '⏭️ 심볼 추가 건너뛰기 (덱 압축 유지)', en: '⏭️ Skip Draft (Keep Deck Lean)', ja: "⏭️ 選ばない（デッキを軽く保つ）", zh: "⏭️ 跳过（保持牌组精简）", fr: "⏭️ Passer (garder un deck léger)", es: "⏭️ Saltar (mazo ligero)" })}
              </button>
            </div>
          </div>

          {/* Current Inventory Bag */}
          <div className="rounded-2xl border border-border bg-card p-4 text-card-foreground shadow-sm">
            <h3 className="mb-2 text-xs font-bold uppercase tracking-wider text-muted-foreground">
              {pickText(locale, { ko: `보유 덱 심볼 목록 (${state.inventory.length}개)`, en: `Current Deck Inventory (${state.inventory.length})`, ja: `今のデッキ（${state.inventory.length}）`, zh: `当前牌组（${state.inventory.length}）`, fr: `Deck actuel (${state.inventory.length})`, es: `Mazo actual (${state.inventory.length})` })}
            </h3>
            <div className="flex flex-wrap gap-1.5">
              {state.inventory.map((sym, i) => {
                const spec = SYMBOL_CATALOG[sym];
                return (
                  <span
                    key={`${sym}-${i}`}
                    className="rounded-lg border border-border bg-background px-2.5 py-1 text-xs font-medium text-foreground"
                  >
                    {SYMBOL_ICONS[sym]} {localName(locale, spec.nameKo, spec.nameEn)} (+${spec.baseCoins})
                  </span>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
