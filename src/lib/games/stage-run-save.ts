import type { Skater } from './speed-skate';
import type { Lang, TypingState } from './typing-defense';

// Active runs have their own keys: clearing or resuming must never write a result or a stage clear.
export const SKATE_RUN_KEY = 'oiyo:speed-skate:run:v1';
export const typingRunKey = (lang: Lang) => `oiyo:typing-defense:run:v1:${lang}`;
export const RESUME_RUN_LABEL: Record<string, string> = {
  ko: '계속하기', en: 'Resume', ja: '再開', zh: '继续', fr: 'Reprendre', es: 'Continuar',
};
export const object = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
export const finite = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
export const nonnegative = (v: unknown): v is number => finite(v) && v >= 0;
export const integer = (v: unknown): v is number => nonnegative(v) && Number.isSafeInteger(v);

export function readRun<T>(key: string, valid: (v: unknown) => v is T): T | null {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw || raw.length > 100_000) return null;
    const v: unknown = JSON.parse(raw);
    return object(v) && v.version === 1 && valid(v.run) ? v.run : null;
  } catch { return null; }
}

export function writeRun(key: string, run: unknown | null): void {
  try {
    if (run === null) window.localStorage.removeItem(key);
    else window.localStorage.setItem(key, JSON.stringify({ version: 1, run }));
  } catch { /* A blocked or full store must not interrupt play. */ }
}

/** Read live refs at pagehide, rather than an earlier React render, before a reload leaves the page. */
export function watchRunSave(save: () => void): () => void {
  const timer = window.setInterval(save, 500);
  window.addEventListener('pagehide', save);
  document.addEventListener('visibilitychange', save);
  return () => {
    window.clearInterval(timer);
    window.removeEventListener('pagehide', save);
    document.removeEventListener('visibilitychange', save);
  };
}

export function isSkateRun(v: unknown): v is Skater {
  if (!object(v) || !object(v.race)) return false;
  const r = v.race;
  return integer(r.stage) && r.stage < 30 &&
    ['length', 'cadence', 'window', 'goal', 'par'].every(k => finite(r[k]) && (r[k] as number) > 0) &&
    ['t', 'd', 'v', 'since', 'finish'].every(k => nonnegative(v[k])) &&
    ['strokes', 'perfects', 'wobbles'].every(k => integer(v[k])) &&
    (v.last === 0 || v.last === -1 || v.last === 1) && v.over === false && v.won === false &&
    (v.d as number) < (r.length as number) && (v.v as number) <= 16 && v.finish === 0 &&
    (v.perfects as number) <= (v.strokes as number);
}

export interface TypingRun { state: TypingState; typed: string }
export function isTypingRun(v: unknown): v is TypingRun {
  if (!object(v) || !object(v.state) || typeof v.typed !== 'string' || v.typed.length > 1000) return false;
  const s = v.state;
  return integer(s.wave) && s.wave < 30 && ['ko', 'en', 'ja', 'zh', 'fr', 'es'].includes(String(s.lang)) &&
    s.status === 'play' && integer(s.hp) && s.hp > 0 && s.hp <= 5 &&
    nonnegative(s.time) && finite(s.slowUntil) && s.slowUntil >= -1 &&
    ['score', 'combo', 'bestCombo', 'typedChars'].every(k => integer(s[k])) &&
    Array.isArray(s.words) && s.words.length > 0 && s.words.length <= 40 && s.words.every(w =>
      object(w) && integer(w.id) && typeof w.text === 'string' && w.text.length <= 300 &&
      ['word', 'gold', 'bomb', 'boss'].includes(String(w.kind)) && finite(w.x) && finite(w.y) &&
      nonnegative(w.speed) && nonnegative(w.spawnAt) && typeof w.spawned === 'boolean');
}
