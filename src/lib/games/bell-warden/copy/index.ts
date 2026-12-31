import type { Locale } from '../../../i18n';
import { ko, type BellCopy } from './ko';
import { en } from './en';
import { ja } from './ja';
import { zh } from './zh';
import { fr } from './fr';
import { es } from './es';
export type { BellCopy };
export const BELL_COPY: Record<Locale, BellCopy> = { ko, en, ja, zh, fr, es };
