import { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  Building2,
  Clapperboard,
  FastForward,
  FlaskConical,
  Gauge,
  Handshake,
  Landmark,
  Pause,
  Play,
  Rocket,
  RotateCcw,
  ShieldCheck,
  OctagonPause,
  Store,
  Zap,
} from 'lucide-react';
import type { Locale } from '../../lib/i18n';
import {
  AdaptiveTierMonitor,
  QUALITY_PROFILES,
  detectDeviceHints,
  resolveQualityTier,
  type QualityPreference,
  type ResolvedQualityTier,
} from '../../lib/games/engine/quality-tier';
import {
  CASHFLOW_SCENARIOS,
  TOTAL_DAYS,
  applyCreditLineDraw,
  applyEarlyPayFactoring,
  applySupplierExtension,
  createCashflowState,
  getCashConversionCycle,
  getNextDrainDays,
  getScenario,
  stepCashflowState,
  toggleGrowthThrottle,
  type CashflowEvent,
  type CashflowScenarioId,
  type CashflowState,
} from '../../lib/games/cashflow-cliff';
import {
  CHART_RECT,
  CashflowCliffRenderer,
  TANK_AR,
  TANK_CASH,
  TANK_DRAIN,
  TANK_PROFIT,
} from '../../lib/games/cashflow-cliff-renderer';

export interface CashflowCliffProps {
  locale: Locale;
}

interface Copy {
  dayLabel: string;
  cccLabel: string;
  nextPayroll: string;
  nextVat: string;
  arTitle: string;
  arSub: string;
  cashTitle: string;
  cashSub: string;
  profitTitle: string;
  profitSub: string;
  drainTitle: string;
  drainSub: string;
  cliffLine: string;
  vatBomb: string;
  factoringBtn: string;
  creditBtn: string;
  throttleOn: string;
  throttleOff: string;
  extendApBtn: string;
  extendedDone: string;
  pause: string;
  resume: string;
  reset: string;
  cinema: string;
  standard: string;
  qualityAuto: string;
  qualityHigh: string;
  qualityLow: string;
  arSlider: string;
  growthSlider: string;
  marginSlider: string;
  profitableBankruptTitle: string;
  profitableBankruptSub: string;
  lossBankruptTitle: string;
  survivedTitle: string;
  replay: string;
  webglFallback: string;
  notes: readonly [string, string, string];
}

const COPY: Record<Locale, Copy> = {
  ko: {
    dayLabel: '경과일',
    cccLabel: '현금전환주기',
    nextPayroll: '급여일',
    nextVat: '부가세',
    arTitle: '매출채권 (AR)',
    arSub: '입금 대기 중',
    cashTitle: '실제 현금 금고',
    cashSub: '통장 잔고',
    profitTitle: '장부 순이익',
    profitSub: '손익계산서 흑자',
    drainTitle: '원가·세금 출혈',
    drainSub: '선결제·부가세',
    cliffLine: '0원 절벽선 (부도)',
    vatBomb: '부가세',
    factoringBtn: '조기결제 할인 (AR 45% 회수)',
    creditBtn: '신용한도 인출 (+42M)',
    throttleOn: '성장 브레이크 해제',
    throttleOff: '성장 브레이크 (출혈 -45%)',
    extendApBtn: '공급사 결제 연장 (+18일)',
    extendedDone: 'AP 협상 완료 ✓',
    pause: '일시정지',
    resume: '재개',
    reset: '초기화',
    cinema: '9:16 숏폼',
    standard: '일반 화면',
    qualityAuto: '화질 자동',
    qualityHigh: '고화질',
    qualityLow: '절전',
    arSlider: '매출채권 회수일 (AR Days)',
    growthSlider: '일 매출 성장률 (Growth)',
    marginSlider: '매출총이익률 (Gross Margin)',
    profitableBankruptTitle: '💥 흑자도산! (Profitable Bankruptcy)',
    profitableBankruptSub: '장부상 큰 흑자였지만 매출채권 입금 전에 통장 현금이 0원이 되어 부도났습니다.',
    lossBankruptTitle: '현금 고갈 — 자금 경색 부도',
    survivedTitle: '🏆 90일 현금흐름 생존 성공!',
    replay: '다시 경영하기',
    webglFallback: '이 브라우저에서는 WebGL 2를 사용할 수 없습니다.',
    notes: [
      '흑자도산의 역설: 회계상 순이익은 물건을 납품한 날(발생주의) 즉시 커지지만, 실제 현금은 45~60일 뒤에 입금됩니다. 급성장할수록 선결제 원가가 먼저 빠져나가 통장이 마릅니다.',
      '현금전환주기(CCC = AR일 − AP일): 고객에게 돈 받는 날(AR)이 공급사에 돈 주는 날(AP)보다 길수록, 매출이 폭증할 때 오히려 회사가 위험해집니다.',
      'CFO 생존 4대 레버: 조기결제 할인(팩토링), 공급사 결제 연장(AP), 성장 브레이크(수주 속도 조절), 긴급 신용한도로 현금 절벽을 방어할 수 있습니다.',
    ],
  },
  en: {
    dayLabel: 'Day',
    cccLabel: 'Cash Cycle',
    nextPayroll: 'Payroll',
    nextVat: 'VAT',
    arTitle: 'LOCKED AR',
    arSub: 'Unpaid Invoices',
    cashTitle: 'CASH VAULT',
    cashSub: 'Bank Balance',
    profitTitle: 'BOOK PROFIT',
    profitSub: 'Accrual P&L',
    drainTitle: 'COGS & TAX',
    drainSub: 'Upfront Burn',
    cliffLine: '$0 CLIFF (INSOLVENCY)',
    vatBomb: 'VAT',
    factoringBtn: 'Early-Pay Factor (45% AR)',
    creditBtn: 'Draw Credit (+$42K)',
    throttleOn: 'Release Growth Brake',
    throttleOff: 'Growth Brake (-45% Burn)',
    extendApBtn: 'Extend Supplier AP (+18d)',
    extendedDone: 'AP Extended ✓',
    pause: 'Pause',
    resume: 'Resume',
    reset: 'Reset',
    cinema: '9:16 Shorts',
    standard: 'Standard',
    qualityAuto: 'Auto GFX',
    qualityHigh: 'High GFX',
    qualityLow: 'Eco GFX',
    arSlider: 'AR Collection Delay (Days)',
    growthSlider: 'Daily Order Growth Rate',
    marginSlider: 'Gross Profit Margin',
    profitableBankruptTitle: '💥 PROFITABLE BANKRUPTCY!',
    profitableBankruptSub: 'Strong profit on paper, yet your Cash Vault hit $0 before locked invoices paid out.',
    lossBankruptTitle: 'CASH DEPLETED — INSOLVENCY',
    survivedTitle: '🏆 SURVIVED ALL 90 DAYS!',
    replay: 'Run Again',
    webglFallback: 'WebGL 2 is unavailable in this browser.',
    notes: [
      'The Profitable Bankruptcy Paradox: Accrual P&L books revenue the day you ship, while real cash waits 45–60 days—hypergrowth drains upfront inventory cash faster than collections arrive.',
      'Cash Conversion Cycle (AR − AP): Whenever customer collection days exceed supplier terms, scaling faster actually widens the working-capital cash gap.',
      'Real CFO Survival Levers: Convert locked receivables via Early-Pay Discounting, extend Supplier AP terms, or apply a counter-intuitive Growth Brake to stop upfront cash bleeding.',
    ],
  },
  ja: {
    dayLabel: '経過日',
    cccLabel: '資金循環',
    nextPayroll: '給与日',
    nextVat: '納税',
    arTitle: '売掛金 (AR)',
    arSub: '入金待ち',
    cashTitle: '現金残高',
    cashSub: '口座キャッシュ',
    profitTitle: '帳簿純利益',
    profitSub: '損益計算書黒字',
    drainTitle: '原価・税支出',
    drainSub: '先行払い',
    cliffLine: '0円ライン（黒字倒産）',
    vatBomb: '納税',
    factoringBtn: 'ファクタリング (AR 45%回収)',
    creditBtn: '融資枠引出 (+42M)',
    throttleOn: '成長ブレーキ解除',
    throttleOff: '成長ブレーキ (支出-45%)',
    extendApBtn: '仕入支払延長 (+18日)',
    extendedDone: '支払延長済 ✓',
    pause: '一時停止',
    resume: '再開',
    reset: 'リセット',
    cinema: '9:16 縦画面',
    standard: '通常表示',
    qualityAuto: '画質自動',
    qualityHigh: '高画質',
    qualityLow: '軽量',
    arSlider: '売掛金回収サイト (日)',
    growthSlider: '日次売上成長率',
    marginSlider: '売上総利益率',
    profitableBankruptTitle: '💥 黒字倒産発生！',
    profitableBankruptSub: '帳簿上は大きな黒字でしたが、売掛金入金前に現金が底をつきました。',
    lossBankruptTitle: '資金ショート — 倒産',
    survivedTitle: '🏆 90日間キャッシュフロー防衛成功！',
    replay: 'もう一度経営する',
    webglFallback: 'WebGL 2を利用できません。',
    notes: [
      '黒字倒産の逆説：発生主義の利益は出荷日に増えますが、現金は45〜60日後に入金されます。',
      'キャッシュ・コンバージョン・サイクル（AR−AP）が長いほど、急成長は資金繰りを圧迫します。',
      '早期回収割引・支払サイト延長・受注ブレーキなど実務のCFOレバーで資金崖を回避できます。',
    ],
  },
  zh: {
    dayLabel: '天数',
    cccLabel: '现金周期',
    nextPayroll: '发薪日',
    nextVat: '税款',
    arTitle: '应收账款 (AR)',
    arSub: '待回款',
    cashTitle: '真实资金库',
    cashSub: '银行现金',
    profitTitle: '账面净利润',
    profitSub: '利润表盈利',
    drainTitle: '成本与税费',
    drainSub: '预付流出',
    cliffLine: '零现金悬崖（破产线）',
    vatBomb: '缴税',
    factoringBtn: '保理贴现 (回收45% AR)',
    creditBtn: '提取授信 (+42M)',
    throttleOn: '解除增长刹车',
    throttleOff: '增长刹车 (流出-45%)',
    extendApBtn: '延长应付账期 (+18天)',
    extendedDone: '账期已延长 ✓',
    pause: '暂停',
    resume: '继续',
    reset: '重置',
    cinema: '9:16 短视频',
    standard: '标准视图',
    qualityAuto: '画质自动',
    qualityHigh: '高画质',
    qualityLow: '节能',
    arSlider: '应收账款账期 (天)',
    growthSlider: '日订单增速',
    marginSlider: '毛利率',
    profitableBankruptTitle: '💥 盈利性破产（黑字倒产）！',
    profitableBankruptSub: '账面利润可观，但在应收账款回笼前公司现金已归零。',
    lossBankruptTitle: '现金耗尽 — 资金链断裂',
    survivedTitle: '🏆 成功熬过 90 天现金流大考！',
    replay: '重新经营',
    webglFallback: '当前浏览器不支持 WebGL 2。',
    notes: [
      '黑字倒产悖论：权责发生制下发货即确认利润，但现金要等45~60天到账，高速扩张反而加速失血。',
      '现金周转周期 (AR−AP) 越长，营运资金缺口就越大。',
      '善用应收保理贴现、延长供应商账期与主动限流，即可化险为夷。',
    ],
  },
  fr: {
    dayLabel: 'Jour',
    cccLabel: 'Cycle Cash',
    nextPayroll: 'Paie',
    nextVat: 'TVA',
    arTitle: 'CRÉANCES (AR)',
    arSub: 'En attente',
    cashTitle: 'TRÉSORERIE',
    cashSub: 'Solde Bancaire',
    profitTitle: 'PROFIT NET',
    profitSub: 'Compte Résultat',
    drainTitle: 'COÛTS & TVA',
    drainSub: 'Sorties',
    cliffLine: 'FALAISE 0€ (FAILLITE)',
    vatBomb: 'TVA',
    factoringBtn: 'Affacturage (45% AR)',
    creditBtn: 'Ligne Crédit (+42K)',
    throttleOn: 'Relâcher Frein',
    throttleOff: 'Frein Croissance (-45%)',
    extendApBtn: 'Délai Fournisseur (+18j)',
    extendedDone: 'Délai Étendu ✓',
    pause: 'Pause',
    resume: 'Reprendre',
    reset: 'Réinitialiser',
    cinema: '9:16 Shorts',
    standard: 'Standard',
    qualityAuto: 'GFX Auto',
    qualityHigh: 'GFX Haut',
    qualityLow: 'GFX Éco',
    arSlider: 'Délai Clients AR (Jours)',
    growthSlider: 'Croissance Quotidienne',
    marginSlider: 'Marge Brute',
    profitableBankruptTitle: '💥 FAILLITE EN BÉNÉFICE !',
    profitableBankruptSub: 'Bénéfice record sur le papier, mais trésorerie à zéro avant encaissement.',
    lossBankruptTitle: 'TRÉSORERIE ÉPUISÉE',
    survivedTitle: '🏆 SURVIE 90 JOURS RÉUSSIE !',
    replay: 'Rejouer',
    webglFallback: 'WebGL 2 indisponible.',
    notes: [
      'Paradoxe de la croissance : les factures augmentent le bénéfice comptable avant l’arrivée du cash.',
      'Plus l’écart entre délais clients (AR) et fournisseurs (AP) grandit, plus le BFR explose.',
      'Utilisez affacturage, crédit court terme et frein commercial pour sécuriser votre trésorerie.',
    ],
  },
  es: {
    dayLabel: 'Día',
    cccLabel: 'Ciclo Caja',
    nextPayroll: 'Nómina',
    nextVat: 'IVA',
    arTitle: 'COBROS (AR)',
    arSub: 'Pendientes',
    cashTitle: 'CAJA REAL',
    cashSub: 'Saldo Bancario',
    profitTitle: 'BENEFICIO',
    profitSub: 'P&L Contable',
    drainTitle: 'COSTES E IVA',
    drainSub: 'Salidas',
    cliffLine: 'ABISMO $0 (QUIEBRA)',
    vatBomb: 'IVA',
    factoringBtn: 'Factoring (45% AR)',
    creditBtn: 'Crédito (+$42K)',
    throttleOn: 'Soltar Freno',
    throttleOff: 'Freno Crecimiento (-45%)',
    extendApBtn: 'Plazo Proveedor (+18d)',
    extendedDone: 'Plazo Ampliado ✓',
    pause: 'Pausa',
    resume: 'Reanudar',
    reset: 'Reiniciar',
    cinema: '9:16 Shorts',
    standard: 'Estándar',
    qualityAuto: 'GFX Auto',
    qualityHigh: 'GFX Alto',
    qualityLow: 'GFX Eco',
    arSlider: 'Plazo de Cobro AR (Días)',
    growthSlider: 'Crecimiento Diario',
    marginSlider: 'Margen Bruto',
    profitableBankruptTitle: '💥 ¡QUIEBRA RENTABLE!',
    profitableBankruptSub: 'Gran beneficio en libros, pero tu caja llegó a $0 antes de cobrar facturas.',
    lossBankruptTitle: 'CAJA AGOTADA — INSOLVENCIA',
    survivedTitle: '🏆 ¡SOBREVIVISTE 90 DÍAS!',
    replay: 'Jugar de nuevo',
    webglFallback: 'WebGL 2 no disponible.',
    notes: [
      'Paradoja contable: el beneficio crece al facturar, pero el efectivo tarda 45-60 días en llegar.',
      'Si cobras más tarde de lo que pagas (AR > AP), crecer rápido agota tu liquidez.',
      'Aplica factoring, extiende pagos a proveedores o frena pedidos para evitar el abismo.',
    ],
  },
};

function fmtMoney(val: number, locale: Locale): string {
  const sign = val < 0 ? '-' : '';
  const abs = Math.abs(val);
  if (locale === 'ko') {
    if (abs >= 100) return `${sign}${(abs / 100).toFixed(2)}억`;
    return `${sign}${Math.round(abs * 10) / 10}백만`;
  }
  return `${sign}$${Math.round(abs)}K`;
}

interface HudSnap {
  day: number;
  cash: number;
  bookProfit: number;
  arLocked: number;
  ccc: number;
  payrollIn: number;
  vatIn: number | null;
  factoringCooldown: number;
  creditDrawsLeft: number;
  throttleActive: boolean;
  apExtended: boolean;
  paused: boolean;
  status: CashflowState['status'];
  grade: CashflowState['grade'];
  creditDebt: number;
  recentEvents: CashflowEvent[];
}

export default function CashflowCliff({ locale }: CashflowCliffProps) {
  const c = COPY[locale] ?? COPY.en;

  const [scenarioId, setScenarioId] = useState<CashflowScenarioId>('saas_boom');
  const [cinemaMode, setCinemaMode] = useState(false);
  const [speedMult, setSpeedMult] = useState<1 | 2>(1);
  const [qualityPref, setQualityPref] = useState<QualityPreference>('auto');
  const [resolvedTier, setResolvedTier] = useState<ResolvedQualityTier>('high');
  const [webglFailed, setWebglFailed] = useState(false);

  // CFO Sandbox Lab sliders
  const [labArDays, setLabArDays] = useState(45);
  const [labGrowthPct, setLabGrowthPct] = useState(1.8);
  const [labMarginPct, setLabMarginPct] = useState(45);

  const stateRef = useRef<CashflowState>(createCashflowState('saas_boom', { warmupDays: 18 }));
  const glCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const ovCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const rendererRef = useRef<CashflowCliffRenderer | null>(null);
  const monitorRef = useRef<AdaptiveTierMonitor>(new AdaptiveTierMonitor('high'));
  const qualityPrefRef = useRef<QualityPreference>('auto');

  const toHud = useCallback((st: CashflowState): HudSnap => {
    const drain = getNextDrainDays(st);
    return {
      day: st.day,
      cash: st.cash,
      bookProfit: st.bookProfit,
      arLocked: st.arLocked,
      ccc: getCashConversionCycle(st),
      payrollIn: drain.payrollIn,
      vatIn: drain.vatIn,
      factoringCooldown: st.factoringCooldown,
      creditDrawsLeft: st.creditDrawsLeft,
      throttleActive: st.throttleActive,
      apExtended: st.apExtended,
      paused: st.paused,
      status: st.status,
      grade: st.grade,
      creditDebt: st.creditDebt,
      recentEvents: [...st.recentEvents],
    };
  }, []);

  const [hud, setHud] = useState<HudSnap>(() => toHud(stateRef.current));
  const scenario = getScenario(scenarioId);

  const loadScenario = useCallback(
    (id: CashflowScenarioId, warmupDays = 18) => {
      const sc = getScenario(id);
      setScenarioId(sc.id);
      if (sc.isSandbox) {
        setLabArDays(sc.arDays);
        setLabGrowthPct(Math.round(sc.dailyGrowthRate * 1000) / 10);
        setLabMarginPct(Math.round(sc.grossMargin * 100));
      }
      const next = createCashflowState(sc.id, { warmupDays });
      next.daysPerSec = speedMult === 2 ? 5.2 : 2.6;
      stateRef.current = next;
      setHud(toHud(next));
    },
    [speedMult, toHud],
  );

  // Support shareable ?scenario=saas_boom|factory_b2b|cafe_retail|cfo_lab&warmup=32&cinema=1 deep links
  useEffect(() => {
    const sp = new URLSearchParams(window.location.search);
    const scParam = sp.get('scenario') as CashflowScenarioId | null;
    const warmParam = sp.get('warmup');
    const warm = warmParam !== null && !Number.isNaN(Number(warmParam)) ? Math.max(0, Math.min(89, Number(warmParam))) : 18;
    if (scParam && CASHFLOW_SCENARIOS.some((s) => s.id === scParam)) {
      loadScenario(scParam, warm);
    } else if (warmParam !== null) {
      loadScenario('saas_boom', warm);
    }
    if (sp.get('cinema') === '1') {
      setCinemaMode(true);
    }
  }, [loadScenario]);

  // Apply quality preference
  useEffect(() => {
    qualityPrefRef.current = qualityPref;
    const gl = rendererRef.current?.getContext() ?? null;
    const nextTier = resolveQualityTier(qualityPref, detectDeviceHints(gl));
    monitorRef.current.setTier(nextTier);
    setResolvedTier(nextTier);
    if (rendererRef.current) {
      rendererRef.current.setQualityTier(nextTier);
      rendererRef.current.resize(QUALITY_PROFILES[nextTier].dprCap);
    }
  }, [qualityPref]);

  // Mount WebGL 2 Hydraulic Scene + Crisp HiDPI Typography Overlay
  useEffect(() => {
    const glCanvas = glCanvasRef.current;
    const ovCanvas = ovCanvasRef.current;
    if (!glCanvas || !ovCanvas) return;

    const renderer = CashflowCliffRenderer.create(glCanvas);
    if (!renderer) {
      setWebglFailed(true);
      return;
    }
    setWebglFailed(false);
    rendererRef.current = renderer;

    const initialTier = resolveQualityTier(qualityPrefRef.current, detectDeviceHints(renderer.getContext()));
    monitorRef.current.setTier(initialTier);
    setResolvedTier(initialTier);
    renderer.setQualityTier(initialTier);

    const ctx = ovCanvas.getContext('2d');
    const resizeAll = () => {
      const cap = QUALITY_PROFILES[monitorRef.current.current].dprCap;
      renderer.resize(cap);
      const dpr = Math.min(window.devicePixelRatio || 1, cap);
      const w = Math.max(2, Math.round(ovCanvas.clientWidth * dpr));
      const h = Math.max(2, Math.round(ovCanvas.clientHeight * dpr));
      if (ovCanvas.width !== w || ovCanvas.height !== h) {
        ovCanvas.width = w;
        ovCanvas.height = h;
      }
    };
    resizeAll();
    const ro = new ResizeObserver(resizeAll);
    ro.observe(glCanvas);

    let raf = 0;
    let lastMs = performance.now();
    let hudAccum = 0;

    const tick = (now: number) => {
      const dt = Math.min((now - lastMs) / 1000, 0.05);
      lastMs = now;

      const st = stateRef.current;
      stepCashflowState(st, dt);

      if (monitorRef.current.record(dt, qualityPrefRef.current === 'auto')) {
        const nextTier = monitorRef.current.current;
        setResolvedTier(nextTier);
        renderer.setQualityTier(nextTier);
        resizeAll();
      }

      renderer.render(st, dt);

      // Render crisp vector typography overlay aligned directly to the WebGL 2 tanks & oscilloscope chart
      if (ctx) {
        const w = ovCanvas.width;
        const h = ovCanvas.height;
        const compact = w < 720;
        const s = Math.max(0.75, Math.min(1.45, w / 1150));
        ctx.clearRect(0, 0, w, h);

        const uvToPx = (u: number, v: number) => ({ x: u * w, y: (1 - v) * h });

        const drawTankLabel = (
          tank: { cx: number; cy: number; hw: number; hh: number },
          title: string,
          sub: string,
          valText: string,
          accent: string,
        ) => {
          const top = uvToPx(tank.cx, tank.cy + tank.hh);
          const mid = uvToPx(tank.cx, tank.cy);
          const bot = uvToPx(tank.cx, tank.cy - tank.hh);

          ctx.textAlign = 'center';
          ctx.textBaseline = 'bottom';
          ctx.font = `700 ${Math.round((compact ? 11 : 13) * s)}px system-ui, -apple-system, sans-serif`;
          ctx.fillStyle = 'rgba(241, 245, 249, 0.95)';
          ctx.fillText(title, top.x, top.y - 8 * s);

          // Big crisp value inside tank center with subtle dark shadow for 100% legibility over bright liquid
          ctx.save();
          ctx.shadowColor = 'rgba(2, 6, 23, 0.92)';
          ctx.shadowBlur = 10 * s;
          ctx.textBaseline = 'middle';
          ctx.font = `800 ${Math.round((compact ? 15 : 22) * s)}px ui-monospace, SFMono-Regular, monospace`;
          ctx.fillStyle = accent;
          ctx.fillText(valText, mid.x, mid.y);
          ctx.restore();

          if (!compact) {
            ctx.textBaseline = 'top';
            ctx.font = `500 ${Math.round(11 * s)}px system-ui, -apple-system, sans-serif`;
            ctx.fillStyle = 'rgba(148, 163, 184, 0.92)';
            ctx.fillText(sub, bot.x, bot.y + 6 * s);
          }
        };

        const cashColor = st.cash <= 15 ? '#fb7185' : st.cash <= 45 ? '#fbbf24' : '#5eead4';
        drawTankLabel(TANK_AR, c.arTitle, `${c.arSub} (${Math.round(st.arDays)}d)`, fmtMoney(st.arLocked, locale), '#fcd34d');
        drawTankLabel(TANK_CASH, c.cashTitle, c.cashSub, fmtMoney(st.cash, locale), cashColor);
        drawTankLabel(TANK_PROFIT, c.profitTitle, c.profitSub, `+${fmtMoney(Math.max(0, st.bookProfit), locale)}`, '#6ee7b7');
        drawTankLabel(TANK_DRAIN, c.drainTitle, `${c.drainSub} (AP ${Math.round(st.apDays)}d)`, `-${fmtMoney(st.lastOutflow, locale)}/d`, '#fda4af');

        // Chart Legend & Day 45 / Day 80 VAT Bomb Markers inside lower oscilloscope bezel
        const cTopLeft = uvToPx(CHART_RECT.x0 + 0.015, CHART_RECT.y1 - 0.02);
        const cTopRight = uvToPx(CHART_RECT.x1 - 0.015, CHART_RECT.y1 - 0.02);

        ctx.textAlign = 'left';
        ctx.textBaseline = 'top';
        ctx.font = `700 ${Math.round((compact ? 10 : 12) * s)}px system-ui, -apple-system, sans-serif`;
        ctx.fillStyle = '#6ee7b7';
        ctx.fillText(`● ${c.profitTitle}`, cTopLeft.x, cTopLeft.y);
        ctx.fillStyle = cashColor;
        ctx.fillText(`● ${c.cashTitle}`, cTopLeft.x + (compact ? 74 : 112) * s, cTopLeft.y);
        if (!compact) {
          ctx.fillStyle = '#fcd34d';
          ctx.fillText(`● ${c.arTitle}`, cTopLeft.x + 225 * s, cTopLeft.y);
        }

        ctx.textAlign = 'right';
        ctx.fillStyle = '#fda4af';
        ctx.fillText(`— ${c.cliffLine}`, cTopRight.x, cTopRight.y);

        // VAT Bomb day labels
        const vat45 = uvToPx(CHART_RECT.x0 + 0.5 * (CHART_RECT.x1 - CHART_RECT.x0), CHART_RECT.y0 + 0.015);
        const vat80 = uvToPx(CHART_RECT.x0 + 0.888 * (CHART_RECT.x1 - CHART_RECT.x0), CHART_RECT.y0 + 0.015);
        ctx.textAlign = 'center';
        ctx.textBaseline = 'bottom';
        ctx.font = `600 ${Math.round((compact ? 9 : 11) * s)}px system-ui, -apple-system, sans-serif`;
        ctx.fillStyle = 'rgba(251, 113, 133, 0.9)';
        ctx.fillText(`D45 ${c.vatBomb}`, vat45.x, vat45.y);
        ctx.fillText(`D80 ${c.vatBomb}`, vat80.x, vat80.y);
      }

      hudAccum += dt;
      if (hudAccum >= 0.1 || st.status !== 'running') {
        hudAccum = 0;
        setHud(toHud(st));
      }

      raf = requestAnimationFrame(tick);
    };

    raf = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      renderer.dispose();
      rendererRef.current = null;
    };
  }, [c, locale, toHud]);

  const togglePause = () => {
    stateRef.current.paused = !stateRef.current.paused;
    setHud(toHud(stateRef.current));
  };

  const toggleSpeed = () => {
    const next: 1 | 2 = speedMult === 1 ? 2 : 1;
    setSpeedMult(next);
    stateRef.current.daysPerSec = next === 2 ? 5.2 : 2.6;
  };

  const cycleQuality = () => {
    setQualityPref((prev) => (prev === 'auto' ? 'high' : prev === 'high' ? 'low' : 'auto'));
  };

  const qualityLabel =
    qualityPref === 'auto'
      ? `${c.qualityAuto} (${resolvedTier.toUpperCase()})`
      : qualityPref === 'high'
        ? c.qualityHigh
        : c.qualityLow;

  return (
    <section className="mx-auto w-full max-w-6xl">
      {/* Top Toolbar: Scenarios + Playback / Quality / Cinema */}
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5" role="tablist">
          {CASHFLOW_SCENARIOS.map((sc) => {
            const active = sc.id === scenarioId;
            return (
              <button
                key={sc.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => loadScenario(sc.id, 18)}
                className={
                  active
                    ? 'inline-flex h-10 items-center gap-1.5 rounded-lg bg-primary px-3 text-sm font-semibold text-primary-foreground shadow-sm'
                    : 'inline-flex h-10 items-center gap-1.5 rounded-lg border border-border bg-card px-3 text-sm font-medium text-foreground hover:bg-accent'
                }
              >
                {sc.id === 'saas_boom' ? (
                  <Rocket className="h-4 w-4" aria-hidden="true" />
                ) : sc.id === 'factory_b2b' ? (
                  <Building2 className="h-4 w-4" aria-hidden="true" />
                ) : sc.id === 'cafe_retail' ? (
                  <Store className="h-4 w-4" aria-hidden="true" />
                ) : (
                  <FlaskConical className="h-4 w-4" aria-hidden="true" />
                )}
                <span>{locale === 'ko' ? sc.name.ko : sc.name.en}</span>
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={togglePause}
            className="inline-flex h-10 items-center gap-1.5 rounded-lg border border-border bg-card px-3 text-xs font-medium text-foreground hover:bg-accent"
          >
            {hud.paused ? <Play className="h-4 w-4" aria-hidden="true" /> : <Pause className="h-4 w-4" aria-hidden="true" />}
            {hud.paused ? c.resume : c.pause}
          </button>

          <button
            type="button"
            onClick={toggleSpeed}
            className={
              speedMult === 2
                ? 'inline-flex h-10 items-center gap-1 rounded-lg bg-primary px-3 text-xs font-semibold text-primary-foreground'
                : 'inline-flex h-10 items-center gap-1 rounded-lg border border-border bg-card px-3 text-xs font-medium text-foreground hover:bg-accent'
            }
          >
            <FastForward className="h-4 w-4" aria-hidden="true" />
            {speedMult}×
          </button>

          <button
            type="button"
            onClick={cycleQuality}
            className="inline-flex h-10 items-center gap-1.5 rounded-lg border border-border bg-card px-3 text-xs font-medium text-foreground hover:bg-accent"
          >
            <Gauge className="h-4 w-4" aria-hidden="true" />
            {qualityLabel}
          </button>

          <button
            type="button"
            onClick={() => setCinemaMode((p) => !p)}
            className={
              cinemaMode
                ? 'inline-flex h-10 items-center gap-1.5 rounded-lg bg-primary px-3 text-xs font-semibold text-primary-foreground'
                : 'inline-flex h-10 items-center gap-1.5 rounded-lg border border-border bg-card px-3 text-xs font-medium text-foreground hover:bg-accent'
            }
          >
            <Clapperboard className="h-4 w-4" aria-hidden="true" />
            {cinemaMode ? c.standard : c.cinema}
          </button>

          <button
            type="button"
            onClick={() => loadScenario(scenarioId, 18)}
            className="inline-flex h-10 items-center gap-1.5 rounded-lg border border-border bg-card px-3 text-xs font-medium text-foreground hover:bg-accent"
          >
            <RotateCcw className="h-4 w-4" aria-hidden="true" />
            {c.reset}
          </button>
        </div>
      </div>

      {/* Main 4-Pass WebGL 2 Hydraulic Cashflow Chamber */}
      <div
        className={
          cinemaMode
            ? 'relative mx-auto h-160 w-full max-w-sm overflow-hidden rounded-2xl border border-border bg-foreground shadow-xl'
            : 'relative aspect-video w-full overflow-hidden rounded-2xl border border-border bg-foreground shadow-xl'
        }
      >
        {webglFailed ? (
          <div className="flex h-full w-full items-center justify-center p-6 text-center text-sm text-primary-foreground">
            {c.webglFallback}
          </div>
        ) : (
          <>
            <canvas ref={glCanvasRef} className="absolute inset-0 h-full w-full" aria-hidden="true" />
            <canvas
              ref={ovCanvasRef}
              className="pointer-events-none absolute inset-0 h-full w-full"
              aria-label={locale === 'ko' ? scenario.name.ko : scenario.name.en}
            />
          </>
        )}

        {/* Top-Left Live Day / Cash Conversion Cycle / Drain Countdown HUD */}
        <div className="pointer-events-none absolute top-3 left-3 flex flex-wrap items-center gap-2">
          <div className="rounded-lg bg-background/85 px-2.5 py-1.5 backdrop-blur-md">
            <div className="text-xs text-muted-foreground">{c.dayLabel}</div>
            <div className="text-sm font-bold tabular-nums text-foreground">
              {hud.day} / {TOTAL_DAYS}
            </div>
          </div>

          <div className="rounded-lg bg-background/85 px-2.5 py-1.5 backdrop-blur-md">
            <div className="text-xs text-muted-foreground">{c.cccLabel}</div>
            <div className="text-sm font-bold tabular-nums text-primary">
              {hud.ccc > 0 ? `+${hud.ccc}d` : `${hud.ccc}d`}
            </div>
          </div>

          {!cinemaMode && (
            <div className="hidden rounded-lg bg-background/85 px-2.5 py-1.5 backdrop-blur-md sm:block">
              <div className="text-xs text-muted-foreground">{c.nextPayroll}</div>
              <div className="text-sm font-bold tabular-nums text-foreground">D-{hud.payrollIn}</div>
            </div>
          )}

          {!cinemaMode && hud.vatIn !== null && (
            <div className="hidden rounded-lg bg-background/85 px-2.5 py-1.5 backdrop-blur-md md:block">
              <div className="text-xs text-muted-foreground">{c.nextVat}</div>
              <div className="text-sm font-bold tabular-nums text-destructive">D-{hud.vatIn}</div>
            </div>
          )}
        </div>

        {/* Top-Right Latest Financial Event Pill */}
        {hud.recentEvents[0] && (
          <div className="pointer-events-none absolute top-3 right-3 hidden max-w-xs truncate rounded-lg bg-background/85 px-3 py-1.5 text-xs font-medium text-foreground backdrop-blur-md sm:block">
            {locale === 'ko' ? hud.recentEvents[0].labelKo : hud.recentEvents[0].labelEn}
          </div>
        )}

        {/* Outcome Overlay: Profitable Bankruptcy / Survived */}
        {hud.status !== 'running' && (
          <div className="absolute inset-0 flex items-center justify-center bg-background/75 p-4 backdrop-blur-sm">
            <div className="w-full max-w-md rounded-2xl border border-border bg-card p-6 text-center shadow-xl space-y-4">
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-primary/15 text-primary">
                {hud.status === 'survived' ? (
                  <ShieldCheck className="h-6 w-6" aria-hidden="true" />
                ) : (
                  <AlertTriangle className="h-6 w-6 text-destructive" aria-hidden="true" />
                )}
              </div>
              <h2 className="text-lg font-bold text-foreground">
                {hud.status === 'survived'
                  ? `${c.survivedTitle} (${hud.grade})`
                  : hud.status === 'bankrupt_profitable'
                    ? c.profitableBankruptTitle
                    : c.lossBankruptTitle}
              </h2>
              {hud.status === 'bankrupt_profitable' && (
                <p className="text-sm text-muted-foreground">{c.profitableBankruptSub}</p>
              )}
              <div className="grid grid-cols-3 gap-2 text-center">
                <div>
                  <div className="text-xs text-muted-foreground">{c.profitTitle}</div>
                  <div className="text-base font-bold tabular-nums text-primary">+{fmtMoney(Math.max(0, hud.bookProfit), locale)}</div>
                </div>
                <div>
                  <div className="text-xs text-muted-foreground">{c.cashTitle}</div>
                  <div className="text-base font-bold tabular-nums text-foreground">{fmtMoney(hud.cash, locale)}</div>
                </div>
                <div>
                  <div className="text-xs text-muted-foreground">{c.arTitle}</div>
                  <div className="text-base font-bold tabular-nums text-foreground">{fmtMoney(hud.arLocked, locale)}</div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => loadScenario(scenarioId, 18)}
                className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-primary px-4 text-sm font-semibold text-primary-foreground shadow-sm"
              >
                <RotateCcw className="h-4 w-4" aria-hidden="true" />
                {c.replay}
              </button>
            </div>
          </div>
        )}
      </div>

      {/* CFO Tactical Control Deck (Flat Single Surface — OIYO 결) */}
      <div className="mt-4 rounded-xl border border-border bg-card p-4 space-y-3">
        <p className="text-sm font-medium text-foreground">
          {locale === 'ko' ? scenario.subtitle.ko : scenario.subtitle.en}
        </p>

        {/* 4 Real-World CFO Tactical Action Levers */}
        <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
          <button
            type="button"
            disabled={hud.status !== 'running' || hud.factoringCooldown > 0 || hud.arLocked < 10}
            onClick={() => {
              applyEarlyPayFactoring(stateRef.current);
              setHud(toHud(stateRef.current));
            }}
            className="inline-flex h-11 items-center justify-center gap-1.5 rounded-lg bg-primary px-3 text-xs font-semibold text-primary-foreground shadow-sm disabled:opacity-45"
          >
            <Zap className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span className="truncate">
              {hud.factoringCooldown > 0 ? `AR 쿨다운 (${hud.factoringCooldown}d)` : c.factoringBtn}
            </span>
          </button>

          <button
            type="button"
            disabled={hud.status !== 'running' || hud.creditDrawsLeft <= 0}
            onClick={() => {
              applyCreditLineDraw(stateRef.current);
              setHud(toHud(stateRef.current));
            }}
            className="inline-flex h-11 items-center justify-center gap-1.5 rounded-lg border border-border bg-background px-3 text-xs font-semibold text-foreground hover:bg-accent disabled:opacity-45"
          >
            <Landmark className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span className="truncate">
              {c.creditBtn} ({hud.creditDrawsLeft})
            </span>
          </button>

          <button
            type="button"
            disabled={hud.status !== 'running'}
            onClick={() => {
              toggleGrowthThrottle(stateRef.current);
              setHud(toHud(stateRef.current));
            }}
            className={
              hud.throttleActive
                ? 'inline-flex h-11 items-center justify-center gap-1.5 rounded-lg bg-primary px-3 text-xs font-semibold text-primary-foreground shadow-sm'
                : 'inline-flex h-11 items-center justify-center gap-1.5 rounded-lg border border-border bg-background px-3 text-xs font-semibold text-foreground hover:bg-accent disabled:opacity-45'
            }
          >
            <OctagonPause className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span className="truncate">{hud.throttleActive ? c.throttleOn : c.throttleOff}</span>
          </button>

          <button
            type="button"
            disabled={hud.status !== 'running' || hud.apExtended}
            onClick={() => {
              applySupplierExtension(stateRef.current);
              setHud(toHud(stateRef.current));
            }}
            className="inline-flex h-11 items-center justify-center gap-1.5 rounded-lg border border-border bg-background px-3 text-xs font-semibold text-foreground hover:bg-accent disabled:opacity-45"
          >
            <Handshake className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span className="truncate">{hud.apExtended ? c.extendedDone : c.extendApBtn}</span>
          </button>
        </div>

        {/* CFO Sandbox Live Parameter Sliders */}
        {scenario.isSandbox && (
          <div className="grid gap-4 pt-2 sm:grid-cols-3">
            <label className="block space-y-1.5">
              <div className="flex justify-between text-xs font-medium text-foreground">
                <span>{c.arSlider}</span>
                <span className="tabular-nums text-muted-foreground">{labArDays}d</span>
              </div>
              <input
                type="range"
                min={5}
                max={85}
                step={1}
                value={labArDays}
                onChange={(e) => {
                  const v = Number(e.target.value);
                  setLabArDays(v);
                  stateRef.current.arDays = v;
                }}
                className="h-2 w-full cursor-pointer accent-primary"
              />
            </label>

            <label className="block space-y-1.5">
              <div className="flex justify-between text-xs font-medium text-foreground">
                <span>{c.growthSlider}</span>
                <span className="tabular-nums text-muted-foreground">+{labGrowthPct.toFixed(1)}%/d</span>
              </div>
              <input
                type="range"
                min={0}
                max={3.0}
                step={0.1}
                value={labGrowthPct}
                onChange={(e) => {
                  const v = Number(e.target.value);
                  setLabGrowthPct(v);
                  stateRef.current.dailyGrowthRate = v / 100;
                }}
                className="h-2 w-full cursor-pointer accent-primary"
              />
            </label>

            <label className="block space-y-1.5">
              <div className="flex justify-between text-xs font-medium text-foreground">
                <span>{c.marginSlider}</span>
                <span className="tabular-nums text-muted-foreground">{labMarginPct}%</span>
              </div>
              <input
                type="range"
                min={20}
                max={75}
                step={1}
                value={labMarginPct}
                onChange={(e) => {
                  const v = Number(e.target.value);
                  setLabMarginPct(v);
                  stateRef.current.grossMargin = v / 100;
                }}
                className="h-2 w-full cursor-pointer accent-primary"
              />
            </label>
          </div>
        )}
      </div>

      {/* Finance & Working-Capital Explainer Strip */}
      <ul className="mt-5 grid gap-3 sm:grid-cols-3">
        {c.notes.map((note, idx) => (
          <li key={idx} className="rounded-xl border border-border bg-card p-4 text-sm leading-relaxed text-muted-foreground">
            {note}
          </li>
        ))}
      </ul>
    </section>
  );
}
