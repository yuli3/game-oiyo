import { readFileSync } from 'node:fs';
import { renderToString } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { locales } from '../../lib/i18n';
import { BELL_COPY } from '../../lib/games/bell-warden/copy';
import BellWarden from './BellWarden';

const page = (l: (typeof locales)[number]) => renderToString(<BellWarden locale={l} copy={BELL_COPY[l]} />);
describe('BellWarden 첫 화면', () => {
  it('여섯 언어로 그려지고 다른 언어가 새지 않는다', () => {
    for (const l of locales) { const h = page(l); expect(h).toContain('bell-stage'); expect(h).toContain('<canvas'); expect(h).toContain(BELL_COPY[l].start); if (l !== 'ko') expect(h, l).not.toMatch(/[가-힣]/); if (l === 'zh') expect(h).not.toMatch(/[ぁ-ヿ]/); expect(page(l)).toBe(h); }
  });
  it('시작을 누르기 전에는 3D 코드를 받지 않는다', () => {
    const src = readFileSync('src/components/games/BellWarden.tsx', 'utf8'); expect(src).not.toMatch(/^import (?!type).*(three|bell-warden\/(engine|view|model|assets))/m); expect(src).toContain("import('./bell-warden/engine')");
  });
});
