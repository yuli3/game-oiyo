import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { MOONLIT_GARDEN } from './snake-canvas';

// One art direction: the board draws from MOONLIT_GARDEN, the HUD and result screen use --color-snake-* tokens.
// The tokens must stay equal to the object, so the board, HUD and result screen cannot drift apart.
describe('snake art direction: moonlit pixel garden', () => {
  const css = readFileSync(new URL('../../styles/global.css', import.meta.url), 'utf8');
  const component = readFileSync(new URL('../../components/games/SnakeGame.tsx', import.meta.url), 'utf8');
  const tokens: Record<string, string> = {
    night: MOONLIT_GARDEN.night,
    moss: MOONLIT_GARDEN.moss,
    moon: MOONLIT_GARDEN.moon,
    dew: MOONLIT_GARDEN.dew,
    dusk: MOONLIT_GARDEN.dusk,
    jade: MOONLIT_GARDEN.jade,
    ink: MOONLIT_GARDEN.ink,
    'ink-muted': MOONLIT_GARDEN.inkMuted,
  };

  it('names its palette and material', () => {
    expect(MOONLIT_GARDEN.name).toBe('moonlit pixel garden');
    expect(MOONLIT_GARDEN.material).toBe('dew on moss under moonlight');
  });

  it('the theme tokens mirror the palette object', () => {
    for (const [name, hex] of Object.entries(tokens)) {
      expect(css).toContain(`--color-snake-${name}: ${hex};`);
    }
  });

  it('the HUD, ready card, D-pad and result banners use the garden tokens, not generic greys', () => {
    expect(component).not.toMatch(/bg-muted\/60|border-border|bg-background\/70|text-destructive|text-chart-2/);
    const uses = component.match(/border-snake-moss border-t-snake-moon\/50 bg-snake-night/g) ?? [];
    expect(uses.length).toBeGreaterThanOrEqual(8);
    expect(component).toContain("'border-snake-moon/60 text-snake-moon'");
    expect(component).toContain("'border-snake-dusk/60 text-snake-dusk'");
  });
});
