import { describe, expect, it } from 'vitest';
import { PLANET_FRAG } from '../../../components/games/gravity-atlas/shaders';

const balance = (src: string, open: string, close: string) =>
  (src.match(new RegExp(`\\${open}`, 'g')) ?? []).length - (src.match(new RegExp(`\\${close}`, 'g')) ?? []).length;

describe('Gravity Atlas planet material', () => {
  it('dims terra terrain under thick cloud clusters and keeps the cloud tops bright', () => {
    expect(PLANET_FRAG).toContain('float cloudShadow = 0.0;');
    expect(PLANET_FRAG).toContain('cloudShadow = smoothstep(0.42, 0.72, shadowNoise) * (0.45 + 0.55 * cloud);');
    expect(PLANET_FRAG).toContain('float lightKill = 1.0 - 0.72 * cloudShadow;');
    expect(PLANET_FRAG).toContain('lit += uLightCol[i] * d * lightKill;');
    expect(PLANET_FRAG).toContain(
      'glint += uLightCol[i] * pow(max(dot(N, H), 0.0), gloss) * spec * soft * lightKill;',
    );
    expect(PLANET_FRAG).toContain('vec3 ambient = vec3(0.012, 0.014, 0.022) * (1.0 - 0.45 * cloudShadow);');
  });

  it('keeps the planet shader syntactically balanced so it can compile', () => {
    expect(balance(PLANET_FRAG, '{', '}')).toBe(0);
    expect(balance(PLANET_FRAG, '(', ')')).toBe(0);
  });
});