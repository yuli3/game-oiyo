import { readFileSync } from 'node:fs';
import { renderToString } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { locales } from '../../lib/i18n';
import { STAR_FLEET_COPY } from '../../lib/games/star-fleet-copy';
import OrbitFleet from './OrbitFleet';

describe('OrbitFleet SSR, 6-locale parity, and architecture guard', () => {
  it('renders cleanly in all 6 locales with zero Korean leakage outside ko', () => {
    for (const locale of locales) {
      const html = renderToString(<OrbitFleet locale={locale} />);
      expect(html, locale).toContain('orbit-fleet-stage');
      expect(html, locale).toContain('<canvas');
      if (locale !== 'ko') {
        expect(/[가-힣]/.test(html), `Korean leaked into ${locale}`).toBe(false);
      }
      if (locale === 'zh') {
        expect(/[가-힣぀-ヿ]/.test(html), 'Korean/Japanese kana leaked into zh').toBe(false);
      }
    }
  });

  it('produces deterministic SSR markup before hydration', () => {
    expect(renderToString(<OrbitFleet locale="ko" />)).toBe(renderToString(<OrbitFleet locale="ko" />));
    expect(renderToString(<OrbitFleet locale="en" />)).toBe(renderToString(<OrbitFleet locale="en" />));
  });

  it('keeps Korean player-facing hints in polite 해요체', () => {
    const ko = STAR_FLEET_COPY.ko;
    const sentences = [
      ko.subtitle,
      ...ko.stageIntro,
      ko.hintPick,
      ko.hintLocked,
      ko.hintStorm,
      ko.hintBurst,
      ko.hintWait,
      ko.hintWaited,
      ko.hintFewTurns,
      ko.hintRingComplete,
      ko.failReasons.hull_breach,
      ko.failReasons.out_of_pulses,
      ko.challengeCopied,
      ko.resultCardCopied,
      ko.allClearedNote,
    ];
    for (const s of sentences) {
      expect(s, s).toMatch(/요[.!]?$/);
    }
  });

  it('uses custom raw WebGL2 without importing Three.js or Unity', () => {
    const files = [
      'src/components/games/OrbitFleet.tsx',
      'src/components/games/orbit-fleet/renderer.ts',
      'src/components/games/orbit-fleet/math3d.ts',
      'src/lib/games/star-fleet.ts',
    ];
    for (const f of files) {
      const src = readFileSync(f, 'utf8');
      expect(src, f).not.toMatch(/from\s+['"]three['"]|@react-three/);
    }
  });
});
