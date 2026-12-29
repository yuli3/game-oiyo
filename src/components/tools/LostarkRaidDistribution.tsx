import { useRef, useState } from "react";
import type { Locale } from "../../lib/i18n";
import { distributionAnalyticsPayload, type DistributionAnalyticsEvent } from "../../lib/lostark/distribution-analytics";
import { formatDistributionShare } from "../../lib/lostark/distribution-share";
import { Item, ItemActions, ItemContent, ItemDescription, ItemGroup, ItemMedia, ItemTitle } from "../ui/item";
import {
  generateDistribution,
  inferDistributionSettings,
  checkParties,
  parsePlayerLines,
  calculateSupporterInfo,
  cleanChar,
  isMainChar,
  isDealerChar,
  generateRoomCode,
  getGameCount,
  type RaidType,
  type PartySize,
} from "../../lib/lostark/distribution";

interface UiLabels {
  raidSettings: string;
  method13: string;
  method11: string;
  partySize: string;
  partyInput: string;
  party: string;
  placeholder: string;
  clear: string;
  analyze: string;
  result: string;
  player: string;
  game: string;
  copyAll: string;
  copied: string;
  reqSup: string;
  curSup: string;
  roomBtn: string;
  room: string;
  pw: string;
  partyCount: string;
  needMore: string;
  badLine: string;
  errCount: string;
  errInvalid: string;
  nextTitle: string;
  busTool: string;
  busToolDescription: string;
  auctionTool: string;
  auctionToolDescription: string;
  shareHeader: string;
  shareRoom: string;
  adjusted: string;
}

const fillText = (template: string, values: Record<string, string | number>) =>
  template.replace(/\{(\w+)\}/g, (match, key: string) => (key in values ? String(values[key]) : match));

const L: Record<string, UiLabels> = {
  en: {
    partyCount: "{n}/4 players", needMore: "Add {n} more player(s) to party {p}.", badLine: "Party {p}, line {l}: “{v}” needs exactly {games} letters, D or S only.",
    raidSettings: "Raid settings", method13: "1 Main / 3 Alt", method11: "1 Main / 1 Alt", partySize: "Party size",
    partyInput: "Party input", party: "Party", placeholder: "Enter characters (e.g. DDDS)", clear: "Clear",
    analyze: "Distribute", result: "Result", player: "Player", game: "Game", copyAll: "Copy all", copied: "Copied!",
    reqSup: "Recommended supporters", curSup: "Current supporters", roomBtn: "Generate room / password", room: "Room", pw: "Password",
    errCount: "Player count mismatch — expected {expected}, got {actual}.", errInvalid: "Check line(s) {lines}: each line needs exactly {games} letters, D or S only.",
    nextTitle: "Continue with a Lost Ark tool", busTool: "Raid bus fee calculator", busToolDescription: "Calculate the optimal auction and trade price.",
    auctionTool: "Lost Ark auction calculator", auctionToolDescription: "Compare party auction break-even prices.",
    shareHeader: "Lost Ark {method} split · {games} games", shareRoom: "Room {room} · Password {pw}",
    adjusted: "Your input fits {method} · {size} players, so the settings were switched to match.",
  },
  ko: {
    partyCount: "{n}/4명", needMore: "파티 {p}에 {n}명을 더 넣어 주세요.", badLine: "파티 {p}의 {l}번째 줄 「{v}」을 확인해 주세요. ㄷ 또는 ㅍ만 {games}글자로 적어요.",
    raidSettings: "레이드 설정", method13: "본1부3", method11: "본1부1", partySize: "파티 인원",
    partyInput: "파티 입력", party: "파티", placeholder: "캐릭터 정보 입력 (예: ㄷㄷㄷㅍ)", clear: "비우기",
    analyze: "분배하기", result: "결과", player: "플레이어", game: "게임", copyAll: "전체 복사", copied: "복사됨!",
    reqSup: "권장 서포터", curSup: "현재 서포터", roomBtn: "랜덤 방제/비번 생성", room: "방제", pw: "비밀번호",
    errCount: "{expected}명이 필요한데 지금 {actual}명을 적었어요.", errInvalid: "{lines}번째 줄을 확인해 주세요. 한 줄에 ㄷ 또는 ㅍ만 {games}글자로 적어요.",
    nextTitle: "로스트아크 도구 이어서 사용하기", busTool: "레이드 버스비 계산기", busToolDescription: "경매·거래 최적 가격을 계산합니다.",
    auctionTool: "로스트아크 경매 계산기", auctionToolDescription: "파티 경매 손익분기 가격을 비교합니다.",
    shareHeader: "로스트아크 {method} 품앗이 분배 · {games}판", shareRoom: "방제 {room} · 비번 {pw}",
    adjusted: "입력한 조합에 맞춰 설정을 {method} · {size}명으로 바꿨어요.",
  },
  ja: {
    partyCount: "{n}/4人", needMore: "パーティ{p}にあと{n}人入力してください。", badLine: "パーティ{p}の{l}行目「{v}」を確認してください。ㄷかㅍだけを{games}文字で入力します。",
    raidSettings: "レイド設定", method13: "本1副3", method11: "本1副1", partySize: "パーティ人数",
    partyInput: "パーティ入力", party: "パーティ", placeholder: "キャラ情報入力 (例: ㄷㄷㄷㅍ)", clear: "クリア",
    analyze: "分配する", result: "結果", player: "プレイヤー", game: "ゲーム", copyAll: "全てコピー", copied: "コピーしました!",
    reqSup: "推奨サポーター", curSup: "現在のサポーター", roomBtn: "ランダム部屋名/パスワード生成", room: "部屋名", pw: "パスワード",
    errCount: "{expected}人必要ですが、今は{actual}人です。", errInvalid: "{lines}行目を確認してください。1行にㄷかㅍだけを{games}文字で入力します。",
    nextTitle: "Lost Arkツールを続けて使う", busTool: "レイドバス料金計算機", busToolDescription: "オークション・取引の最適価格を計算します。",
    auctionTool: "Lost Arkオークション計算機", auctionToolDescription: "パーティオークションの損益分岐価格を比較します。",
    shareHeader: "ロストアーク {method} 分配 · {games}ゲーム", shareRoom: "部屋名 {room} · パスワード {pw}",
    adjusted: "入力に合わせて設定を{method}・{size}人に切り替えました。",
  },
  zh: {
    partyCount: "{n}/4人", needMore: "队伍 {p} 还需填写 {n} 人。", badLine: "请检查队伍 {p} 第 {l} 行“{v}”：只能输入 {games} 个字母（D 或 S）。",
    raidSettings: "团本设置", method13: "本1副3", method11: "本1副1", partySize: "队伍人数",
    partyInput: "队伍输入", party: "队伍", placeholder: "输入角色信息（例：DDDS）", clear: "清空",
    analyze: "分配", result: "结果", player: "玩家", game: "场次", copyAll: "全部复制", copied: "已复制！",
    reqSup: "建议辅助", curSup: "当前辅助", roomBtn: "随机生成房名/密码", room: "房名", pw: "密码",
    errCount: "玩家人数不符：应为 {expected}，实际输入 {actual}。", errInvalid: "请检查第 {lines} 行：每行只能输入 {games} 个字母（D 或 S）。",
    nextTitle: "继续使用命运方舟工具", busTool: "团本巴士费用计算器", busToolDescription: "计算拍卖与交易的最佳价格。",
    auctionTool: "命运方舟拍卖计算器", auctionToolDescription: "比较队伍拍卖的保本价格。",
    shareHeader: "命运方舟 {method} 互助分配 · 共{games}场", shareRoom: "房名 {room} · 密码 {pw}",
    adjusted: "已按输入内容将设置切换为 {method} · {size} 人。",
  },
  fr: {
    partyCount: "{n}/4 joueurs", needMore: "Ajoutez {n} joueur(s) dans le groupe {p}.", badLine: "Groupe {p}, ligne {l} : « {v} » doit contenir exactement {games} lettres, D ou S.",
    raidSettings: "Réglages du raid", method13: "1 main / 3 alt", method11: "1 main / 1 alt", partySize: "Taille du groupe",
    partyInput: "Saisie des groupes", party: "Groupe", placeholder: "Saisissez les personnages (ex. DDDS)", clear: "Effacer",
    analyze: "Répartir", result: "Résultat", player: "Joueur", game: "Partie", copyAll: "Tout copier", copied: "Copié !",
    reqSup: "Supports conseillés", curSup: "Supports actuels", roomBtn: "Générer salon / mot de passe", room: "Salon", pw: "Mot de passe",
    errCount: "Nombre de joueurs incorrect : {expected} attendus, {actual} saisis.", errInvalid: "Vérifiez la ou les lignes {lines} : chaque ligne doit contenir exactement {games} lettres, D ou S.",
    nextTitle: "Continuer avec un outil Lost Ark", busTool: "Calculateur de frais de bus", busToolDescription: "Calcule le meilleur prix d'enchère et d'échange.",
    auctionTool: "Calculateur d'enchères Lost Ark", auctionToolDescription: "Compare les prix d'équilibre des enchères de groupe.",
    shareHeader: "Lost Ark · répartition {method} · {games} parties", shareRoom: "Salon {room} · Mot de passe {pw}",
    adjusted: "Votre saisie correspond à {method} · {size} joueurs : les réglages ont été ajustés.",
  },
  es: {
    partyCount: "{n}/4 jugadores", needMore: "Añade {n} jugador(es) al grupo {p}.", badLine: "Grupo {p}, línea {l}: «{v}» necesita exactamente {games} letras, solo D o S.",
    raidSettings: "Ajustes de la raid", method13: "1 main / 3 alt", method11: "1 main / 1 alt", partySize: "Tamaño del grupo",
    partyInput: "Entrada de grupos", party: "Grupo", placeholder: "Escribe los personajes (ej. DDDS)", clear: "Borrar",
    analyze: "Repartir", result: "Resultado", player: "Jugador", game: "Partida", copyAll: "Copiar todo", copied: "¡Copiado!",
    reqSup: "Supports recomendados", curSup: "Supports actuales", roomBtn: "Generar sala / contraseña", room: "Sala", pw: "Contraseña",
    errCount: "Número de jugadores incorrecto: se esperaban {expected}, hay {actual}.", errInvalid: "Revisa la(s) línea(s) {lines}: cada línea necesita exactamente {games} letras, solo D o S.",
    nextTitle: "Sigue con otra herramienta de Lost Ark", busTool: "Calculadora de tarifa de bus", busToolDescription: "Calcula el mejor precio de subasta e intercambio.",
    auctionTool: "Calculadora de subastas de Lost Ark", auctionToolDescription: "Compara los precios de equilibrio de las subastas de grupo.",
    shareHeader: "Lost Ark · reparto {method} · {games} partidas", shareRoom: "Sala {room} · Contraseña {pw}",
    adjusted: "Tu entrada encaja con {method} · {size} jugadores, así que ajustamos los ajustes.",
  },
};

const PRESETS_4 = ["ㄷㄷㄷㄷ", "ㄷㄷㄷㅍ", "ㄷㄷㅍㅍ", "ㄷㅍㅍㅍ", "ㅍㄷㄷㄷ", "ㅍㅍㄷㄷ", "ㅍㅍㅍㄷ", "ㅍㅍㅍㅍ"];
const PRESETS_2 = ["ㄷㄷ", "ㄷㅍ", "ㅍㄷ", "ㅍㅍ"];

interface Props {
  locale: Locale;
}

export default function LostarkRaidDistribution({ locale }: Props) {
  const t = L[locale] ?? L.en;

  const [raidType, setRaidType] = useState<RaidType>("1-3");
  const [partySize, setPartySize] = useState<PartySize>("16");
  const [inputs, setInputs] = useState<string[]>(["", "", "", ""]);
  const [result, setResult] = useState<string[][] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [room, setRoom] = useState<{ roomCode: string; password: string } | null>(null);
  const [copied, setCopied] = useState(false);
  const [blurred, setBlurred] = useState<Record<number, boolean>>({});
  const [tried, setTried] = useState(false);
  const boxes = useRef<(HTMLTextAreaElement | null)[]>([]);
  const [notice, setNotice] = useState<string | null>(null);

  const games = getGameCount(raidType);
  const partyCount = parseInt(partySize, 10) / 4;
  const presets = games === 2 ? PRESETS_2 : PRESETS_4;

  const checks = checkParties(inputs.slice(0, partyCount), games);
  const badLineText = (i: number) => {
    const bad = checks[i].bad[0];
    return bad ? fillText(t.badLine, { p: i + 1, l: bad.line, v: bad.text, games }) : "";
  };

  // Some people paste the whole raid into the first box. That works too, so no per-party counting then.
  const splitByParty = checks.every((c) => c.count <= 4);
  const needMoreText = (i: number) => (checks[i].count < 4 ? fillText(t.needMore, { p: i + 1, n: 4 - checks[i].count }) : "");

  const sup = calculateSupporterInfo(inputs, partySize, raidType);

  const track = (
    event: DistributionAnalyticsEvent,
    details: { playerCount?: number; errorType?: "count" | "invalid"; raidType?: RaidType; partySize?: PartySize; adjusted?: boolean } = {},
  ) => {
    const analytics = window as Window & { gtag?: (...args: unknown[]) => void };
    const eventRaidType = details.raidType ?? raidType;
    analytics.gtag?.("event", event, distributionAnalyticsPayload({ raidType: eventRaidType, partySize, gameCount: getGameCount(eventRaidType), ...details }));
  };

  const setInput = (i: number, v: string) => {
    const next = [...inputs];
    next[i] = v;
    setInputs(next);
  };
  const addPreset = (i: number, value: string) => {
    const cur = inputs[i].trimEnd();
    setInput(i, cur === "" ? value : cur + "\n" + value);
  };

  const analyze = () => {
    setRoom(null);
    setNotice(null);
    setTried(false);
    let out = generateDistribution(inputs.slice(0, partyCount), raidType, partySize);
    if (out.error) {
      // 2026-10-13: the default 본1부3·16 setting stays on while people paste an 8-player
      // or 본1부1 lineup. Switch to the settings the input fits, as long as every line
      // still sits in a party box that stays visible after the switch.
      const next = inferDistributionSettings(inputs.slice(0, partyCount), raidType, partySize);
      const nextPartyCount = next ? parseInt(next.partySize, 10) / 4 : 0;
      if (next && parsePlayerLines(inputs.slice(nextPartyCount, partyCount)).length === 0) {
        out = generateDistribution(inputs.slice(0, nextPartyCount), next.raidType, next.partySize);
        if (!out.error) {
          setRaidType(next.raidType);
          setPartySize(next.partySize);
          setNotice(t.adjusted.replace("{method}", next.raidType === "1-3" ? t.method13 : t.method11).replace("{size}", next.partySize));
          track("distribution_complete", { playerCount: out.result?.length, raidType: next.raidType, partySize: next.partySize, adjusted: true });
          setError(null);
          setResult(out.result);
          return;
        }
      }
    }
    if (out.error === "count") {
      setTried(true);
      track("distribution_error", { errorType: "count" });
      // 2026-12-28: say which party to fill, and put the cursor there.
      const at = splitByParty ? checks.findIndex((c) => c.count < 4) : -1;
      const lines = splitByParty ? checks.map((_, i) => needMoreText(i)).filter(Boolean) : [];
      const total = t.errCount.replace("{expected}", String(out.errorDetail?.expected)).replace("{actual}", String(out.errorDetail?.actual));
      setError([total, ...lines].join(" "));
      if (at >= 0) boxes.current[at]?.focus();
      setResult(null);
    } else if (out.error === "invalid") {
      setTried(true);
      track("distribution_error", { errorType: "invalid" });
      // 2026-10-05: a bare line number did not say what was wrong; name the expected length too.
      const at = checks.findIndex((c) => c.bad.length > 0);
      setError(at >= 0 ? badLineText(at) : t.errInvalid.replace("{lines}", out.errorDetail?.lines ?? "").replace("{games}", String(games)));
      if (at >= 0) boxes.current[at]?.focus();
      setResult(null);
    } else {
      const distribution = out.result;
      if (!distribution) return;
      track("distribution_complete", { playerCount: distribution.length });
      setError(null);
      setResult(distribution);
    }
  };

  const copyAll = () => {
    if (!result) return;
    track("result_copy");
    const text = formatDistributionShare({
      result,
      header: t.shareHeader.replace("{method}", raidType === "1-3" ? t.method13 : t.method11).replace("{games}", String(result[0].length)),
      url: `https://game.oiyo.net/${locale}/lostark-raid-distribution/`,
      room,
      roomLine: t.shareRoom,
    });
    navigator.clipboard.writeText(text).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    });
  };

  const trackRelatedClick = (itemId: string) => {
    const analytics = window as Window & { gtag?: (...args: unknown[]) => void };
    analytics.gtag?.("event", "select_content", { content_type: "related_tool", item_id: itemId });
  };

  const inputCls =
    "rounded-md border border-border bg-background px-3 py-2 text-foreground focus:outline-2 focus:outline-offset-2 focus:outline-primary";
  const btn = (active: boolean) =>
    `rounded-md border px-4 py-2 text-sm font-semibold transition-colors ${active ? "border-primary bg-primary text-primary-foreground" : "border-border bg-background text-foreground hover:border-primary/40"}`;

  return (
    <div className="rounded-lg border border-border bg-card p-5">
      {/* Raid settings */}
      <p className="text-sm font-medium text-muted-foreground">{t.raidSettings}</p>
      <div className="mt-1 flex flex-wrap gap-2">
        <button type="button" className={btn(raidType === "1-3")} onClick={() => { setRaidType("1-3"); setResult(null); }}>{t.method13}</button>
        <button type="button" className={btn(raidType === "1-1")} onClick={() => { setRaidType("1-1"); setResult(null); }}>{t.method11}</button>
        <span className="mx-2 self-center text-border">|</span>
        {(["4", "8", "16"] as PartySize[]).map((s) => (
          <button key={s} type="button" className={btn(partySize === s)} onClick={() => { setPartySize(s); setResult(null); }}>{s}</button>
        ))}
      </div>

      {/* Party inputs */}
      <p className="mt-5 text-sm font-medium text-muted-foreground">{t.partyInput}</p>
      <div className="mt-1 grid gap-3 sm:grid-cols-2">
        {Array.from({ length: partyCount }).map((_, i) => (
          <div key={i} className="rounded-md border border-border p-3">
            <div className="mb-1 flex items-center justify-between">
              <span className="text-xs font-bold text-foreground">
                {t.party} {i + 1}{" "}
                {splitByParty && <span className={checks[i].count === 4 && checks[i].bad.length === 0 ? "text-success" : "text-muted-foreground"} data-party-count>{fillText(t.partyCount, { n: checks[i].count })}</span>}
              </span>
              <button type="button" className="text-xs text-muted-foreground hover:text-primary" onClick={() => setInput(i, "")}>{t.clear}</button>
            </div>
            <textarea ref={(node) => { boxes.current[i] = node; }} aria-label={`${t.party} ${i + 1}`} rows={4} value={inputs[i]} placeholder={t.placeholder} onChange={(e) => setInput(i, e.target.value)} onBlur={() => setBlurred((b) => ({ ...b, [i]: true }))} className={`w-full font-mono text-sm ${inputCls}`} />
            {(blurred[i] || tried) && checks[i].bad.length > 0 ? (
              <p className="mt-1 text-xs font-semibold text-destructive">{badLineText(i)}</p>
            ) : tried && splitByParty && checks[i].count < 4 ? (
              <p className="mt-1 text-xs font-semibold text-destructive">{needMoreText(i)}</p>
            ) : null}
            <div className="mt-2 flex flex-wrap gap-1">
              {presets.map((p) => (
                <button key={p} type="button" onClick={() => addPreset(i, p)} className="rounded-full border border-border px-2 py-0.5 text-[11px] font-mono text-muted-foreground hover:border-primary/40 hover:text-primary">{p}</button>
              ))}
            </div>
          </div>
        ))}
      </div>

      <div className="mt-3 text-xs text-muted-foreground">
        {t.reqSup}: <b className="text-foreground">{sup.requiredSupporters}</b> · {t.curSup}: <b className={sup.isDeficient ? "text-warning" : "text-foreground"}>{sup.supporterCount}</b>
      </div>

      <button type="button" onClick={analyze} className="mt-4 w-full rounded-md bg-primary px-4 py-2.5 font-semibold text-primary-foreground transition-opacity hover:opacity-90">{t.analyze}</button>

      {notice && (
        <div className="mt-4 rounded-md border border-primary/30 bg-primary/10 px-3 py-2 text-sm text-foreground" role="status">{notice}</div>
      )}

      {error && (
        <div role="alert" className="mt-4 rounded-md border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-foreground">{error}</div>
      )}

      {result && (
        <div className="mt-5">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2 rounded-md border border-border bg-muted/40 px-3 py-2 text-xs text-muted-foreground">
            <span>
              <strong className="text-foreground">{raidType === "1-3" ? t.method13 : t.method11}</strong> · {partySize}명 ({result[0].length} {t.game}) · {t.curSup}:{" "}
              <strong className={sup.isDeficient ? "text-warning" : "text-primary"}>
                {sup.supporterCount}/{sup.requiredSupporters}
              </strong>
            </span>
            <a
              href={`/${locale}/lostark-auction-calculator/`}
              onClick={() => trackRelatedClick("lostark-auction-calculator-inline")}
              className="inline-flex items-center gap-1 font-semibold text-primary hover:underline"
            >
              ⚖️ {t.auctionTool} →
            </a>
          </div>
          <div className="mb-2 flex items-center justify-between">
            <p className="text-sm font-bold text-foreground">{t.result}</p>
            <button type="button" onClick={copyAll} className="rounded-md border border-border px-3 py-1 text-xs font-semibold text-foreground hover:border-primary/40">{copied ? t.copied : t.copyAll}</button>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-center text-sm">
              <thead>
                <tr className="border-b border-border text-muted-foreground">
                  <th className="px-2 py-1 text-left font-medium">{t.player}</th>
                  {result[0].map((_, j) => (<th key={j} className="px-2 py-1 font-medium">{t.game} {j + 1}</th>))}
                </tr>
              </thead>
              <tbody>
                {result.map((player, i) => (
                  <tr key={i} className="border-b border-border/40">
                    <td className="px-2 py-1 text-left font-medium text-foreground">{Math.floor(i / 4) + 1}-{(i % 4) + 1}</td>
                    {player.map((cell, j) => (
                      <td key={j} className="px-2 py-1 font-mono">
                        <span className={`${isDealerChar(cell) ? "text-primary" : "text-warning"} ${isMainChar(cell) ? "font-bold underline" : ""}`}>{cleanChar(cell)}</span>
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <button type="button" onClick={() => { track("room_code_generate"); setRoom(generateRoomCode()); }} className="mt-4 rounded-md border border-border px-3 py-1.5 text-xs font-semibold text-foreground hover:border-primary/40">{t.roomBtn}</button>
          {room && (
            <div className="mt-2 flex gap-4 text-sm text-foreground">
              <span>{t.room}: <b className="font-mono">{room.roomCode}</b></span>
              <span>{t.pw}: <b className="font-mono">{room.password}</b></span>
            </div>
          )}

          <div className="mt-6 border-t border-border pt-5">
            <p className="mb-2 text-sm font-bold text-foreground">{t.nextTitle}</p>
            <ItemGroup>
              <a href={`/${locale}/lostark-bus-calculator/`} role="listitem" onClick={() => trackRelatedClick("lostark-bus-calculator")}>
                <Item variant="outline" size="sm" className="hover:border-primary/40 hover:bg-primary/5">
                  <ItemMedia aria-hidden="true">🚌</ItemMedia>
                  <ItemContent>
                    <ItemTitle>{t.busTool}</ItemTitle>
                    <ItemDescription>{t.busToolDescription}</ItemDescription>
                  </ItemContent>
                  <ItemActions aria-hidden="true" className="text-primary">→</ItemActions>
                </Item>
              </a>
              <a href={`/${locale}/lostark-auction-calculator/`} role="listitem" onClick={() => trackRelatedClick("lostark-auction-calculator")}>
                <Item variant="outline" size="sm" className="hover:border-primary/40 hover:bg-primary/5">
                  <ItemMedia aria-hidden="true">⚖️</ItemMedia>
                  <ItemContent>
                    <ItemTitle>{t.auctionTool}</ItemTitle>
                    <ItemDescription>{t.auctionToolDescription}</ItemDescription>
                  </ItemContent>
                  <ItemActions aria-hidden="true" className="text-primary">→</ItemActions>
                </Item>
              </a>
            </ItemGroup>
          </div>
        </div>
      )}
    </div>
  );
}
