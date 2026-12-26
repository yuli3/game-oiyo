/** Numbers, distances and dates in the reader's language. */
import { toDate } from './core';

const LOCALES: Record<string, string> = { ko: 'ko-KR', en: 'en-US', ja: 'ja-JP', zh: 'zh-CN', fr: 'fr-FR', es: 'es-ES' };

export function formats(lang: string) {
  const l = LOCALES[lang] ?? 'en-US';
  const plain = [0, 1, 2].map((d) => new Intl.NumberFormat(l, { maximumFractionDigits: d, minimumFractionDigits: d === 1 ? 1 : 0 }));
  const short = new Intl.NumberFormat(l, { notation: 'compact', maximumSignificantDigits: 4 });
  const unit = (u: string) => new Intl.NumberFormat(l, { style: 'unit', unit: u, unitDisplay: 'narrow', maximumFractionDigits: 0 });
  const [d, h, m, s] = ['day', 'hour', 'minute', 'second'].map(unit);
  const day = new Intl.DateTimeFormat(l, { dateStyle: 'medium', timeZone: 'UTC' });
  const stamp = new Intl.DateTimeFormat(l, { dateStyle: 'medium', timeStyle: 'short', timeZone: 'UTC' });
  const percent = new Intl.NumberFormat(l, { style: 'percent', maximumFractionDigits: 0 });
  const bare = (v: number) => (Math.abs(v) >= 1e6 ? short.format(v) : plain[Math.abs(v) < 20 ? 1 : 0].format(v));
  return {
    num: (v: number) => plain[1].format(v),
    km: (v: number) => `${bare(v)} km`,
    range: ([a, b]: [number, number]) => `${bare(a)}–${bare(b)} km`,
    m: (v: number) => (v >= 10000 ? `${plain[1].format(v / 1000)} km` : `${plain[v < 20 ? 1 : 0].format(v)} m`),
    kms: (v: number) => `${plain[2].format(v)} km/s`,
    dv: (v: number, sign = false) => `${sign && v > 0 ? '+' : ''}${plain[Math.abs(v) >= 100 ? 0 : 1].format(Math.abs(v) < 0.05 ? 0 : v)} m/s`,
    g: (v: number) => `${plain[2].format(v)} m/s²`,
    deg: (v: number) => `${plain[1].format(v)}°`,
    pct: (v: number) => percent.format(v),
    day: (iso: string) => day.format(new Date(iso)),
    stamp: (t: number) => `${stamp.format(toDate(t))} UTC`,
    isoDay: (t: number) => new Date(toDate(t)).toISOString().slice(0, 10),
    /** A length of time in its two largest units. */
    span: (t: number) => {
      const q = Math.round(t);
      if (q >= 86400) return `${d.format(Math.floor(q / 86400))} ${h.format(Math.floor((q % 86400) / 3600))}`;
      if (q >= 3600) return `${h.format(Math.floor(q / 3600))} ${m.format(Math.floor((q % 3600) / 60))}`;
      if (q < 60) return s.format(q);
      return `${m.format(Math.floor(q / 60))} ${s.format(q % 60)}`;
    },
  };
}
