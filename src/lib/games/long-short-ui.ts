/**
 * Browser helpers shared by the market games (Market Oracle, ETF Season, …): the
 * anonymous player id and nickname they share with Long Short Arena, money and percent
 * formatting, and a small candle chart.
 */
import type { Candle } from "./long-short";
import type { LsLocale } from "./long-short-text";

export const PID_KEY = "oiyo:long-short:pid";
export const NAME_KEY = "oiyo:long-short:name";

export function fill(text: string, ...args: Array<string | number>): string {
  return text.replace(/\{(\d+)\}/g, (_, i) => String(args[Number(i)] ?? ""));
}

export function store(key: string, value?: string): string | null {
  try {
    if (value === undefined) return window.localStorage.getItem(key);
    window.localStorage.setItem(key, value);
  } catch {
    // storage blocked: the game still plays, it just won't remember
  }
  return value ?? null;
}

/** One random id per browser, shared across the market games. Never shown; boards show a 4-digit tag of it. */
export function playerId(): string {
  const saved = store(PID_KEY);
  if (saved && /^[a-f0-9]{16}$/.test(saved)) return saved;
  const bytes = new Uint8Array(8);
  crypto.getRandomValues(bytes);
  const pid = Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
  store(PID_KEY, pid);
  return pid;
}

/** Korean screens show a rise in red and a fall in blue, as Korean brokers do. */
export function palette(locale: LsLocale) {
  const korean = locale === "ko";
  return {
    up: korean ? "#e03131" : "#2f9e44",
    down: korean ? "#1c7ed6" : "#e03131",
    upText: korean ? "text-destructive" : "text-success",
    downText: korean ? "text-info" : "text-destructive",
  };
}

export function money(locale: LsLocale, v: number, compact = false): string {
  const tag = locale === "zh" ? "zh-CN" : locale;
  if (compact && Math.abs(v) >= 1_000_000) {
    return new Intl.NumberFormat(tag, { style: "currency", currency: "KRW", notation: "compact", maximumSignificantDigits: 4 }).format(v);
  }
  return new Intl.NumberFormat(tag, { style: "currency", currency: "KRW", maximumFractionDigits: 0 }).format(v);
}

export function pct(bp: number): string {
  const v = bp / 100;
  return `${v > 0 ? "+" : ""}${v.toFixed(2)}%`;
}

export type ChartOptions = {
  locale: LsLocale;
  width?: number;
  height?: number;
  /** Candle slots across the chart; fewer candles than this leave room on the right. */
  slots?: number;
  /** Index of the candle where trading opened (drawn as a dashed line). */
  openIndex?: number;
  /** Horizontal guide lines, e.g. a predicted close. */
  marks?: Array<{ value: number; color: string; label: string }>;
};

/** Draws candles with volume on a canvas. Sizes are CSS pixels; the canvas scales to its container width. */
export function drawCandles(canvas: HTMLCanvasElement, candles: Candle[], options: ChartOptions): void {
  const W = options.width ?? 360;
  const H = options.height ?? 200;
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  if (canvas.width !== W * dpr || canvas.height !== H * dpr) {
    canvas.width = W * dpr;
    canvas.height = H * dpr;
  }
  const ctx = canvas.getContext("2d");
  if (!ctx || candles.length === 0) return;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  const pal = palette(options.locale);
  const dark = document.documentElement.classList.contains("dark");
  ctx.fillStyle = dark ? "#101418" : "#fbfcfd";
  ctx.fillRect(0, 0, W, H);

  const marks = options.marks ?? [];
  let lo = Math.min(...candles.map((k) => k.l), ...marks.map((m) => m.value));
  let hi = Math.max(...candles.map((k) => k.h), ...marks.map((m) => m.value));
  const pad = (hi - lo) * 0.08 || hi * 0.01;
  lo -= pad;
  hi += pad;
  const left = 6;
  const right = W - 58;
  const top = 8;
  const bottom = H - 46;
  const volTop = H - 40;
  const volBottom = H - 6;
  const slots = Math.max(options.slots ?? candles.length, candles.length);
  const step = (right - left) / slots;
  const y = (v: number) => bottom - ((v - lo) / (hi - lo)) * (bottom - top);

  ctx.strokeStyle = dark ? "#2a3138" : "#e9ecef";
  ctx.fillStyle = dark ? "#8b949e" : "#868e96";
  ctx.font = "10px system-ui, sans-serif";
  ctx.lineWidth = 1;
  for (let i = 0; i <= 4; i++) {
    const v = lo + ((hi - lo) * i) / 4;
    const yy = Math.round(y(v)) + 0.5;
    ctx.beginPath();
    ctx.moveTo(left, yy);
    ctx.lineTo(right, yy);
    ctx.stroke();
    ctx.fillText(money(options.locale, v, true), right + 4, yy + 3);
  }
  if (options.openIndex !== undefined && options.openIndex < slots) {
    const xx = left + options.openIndex * step + step / 2;
    ctx.setLineDash([2, 3]);
    ctx.beginPath();
    ctx.moveTo(xx, top);
    ctx.lineTo(xx, bottom);
    ctx.stroke();
    ctx.setLineDash([]);
  }
  const vMax = Math.max(1, ...candles.map((k) => k.v));
  ctx.globalAlpha = 0.55;
  candles.forEach((k, i) => {
    const h = (k.v / vMax) * (volBottom - volTop);
    ctx.fillStyle = k.c >= k.o ? pal.up : pal.down;
    ctx.fillRect(left + i * step + step * 0.18, volBottom - h, step * 0.64, h);
  });
  ctx.globalAlpha = 1;
  candles.forEach((k, i) => {
    const x = left + i * step;
    const color = k.c >= k.o ? pal.up : pal.down;
    ctx.strokeStyle = color;
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(Math.round(x + step / 2) + 0.5, y(k.h));
    ctx.lineTo(Math.round(x + step / 2) + 0.5, y(k.l));
    ctx.stroke();
    ctx.fillRect(x + step * 0.18, y(Math.max(k.o, k.c)), step * 0.64, Math.max(1, Math.abs(y(k.o) - y(k.c))));
  });
  for (const m of marks) {
    const yy = Math.round(y(m.value)) + 0.5;
    ctx.strokeStyle = m.color;
    ctx.setLineDash([4, 3]);
    ctx.beginPath();
    ctx.moveTo(left, yy);
    ctx.lineTo(right, yy);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = m.color;
    ctx.fillRect(right + 1, yy - 7, W - right - 1, 14);
    ctx.fillStyle = "#fff";
    ctx.fillText(m.label, right + 4, yy + 3);
  }
}
