import { renderToString } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import OneRoomSpaceship from './OneRoomSpaceship';
import { locales } from '../../lib/i18n';

describe('OneRoomSpaceship server render', () => {
  it('renders the cabin frame, the title card and the console grid in every locale, with no Korean outside ko', () => {
    for (const locale of locales) {
      const html = renderToString(<OneRoomSpaceship locale={locale} />);
      expect(html, locale).toContain('role="grid"');
      expect(html.match(/role="gridcell"/g)?.length, locale).toBe(4);
      // The frame's final size comes from CSS before hydration (no layout shift).
      expect(html, locale).toContain('aspect-10/11');
      expect(html, locale).toContain('aria-live="polite"');
      if (locale !== 'ko') expect(/[가-힣]/.test(html), locale).toBe(false);
    }
  });

  it('every button has a visible press state and a 44 px target', () => {
    const html = renderToString(<OneRoomSpaceship locale="en" />);
    const buttons = html.match(/<button[^>]*>/g) ?? [];
    expect(buttons.length).toBeGreaterThan(10);
    for (const b of buttons) {
      expect(b, b).toMatch(/active:/);
      expect(b, b).toMatch(/min-h-11/);
    }
  });

  it('renders the same markup twice (no randomness before hydration)', () => {
    expect(renderToString(<OneRoomSpaceship locale="en" />)).toBe(renderToString(<OneRoomSpaceship locale="en" />));
  });
});
