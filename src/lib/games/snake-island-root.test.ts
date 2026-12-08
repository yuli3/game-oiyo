import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

// The snake page mounts SnakeGame with client:visible. Astro hydrates a visible island when an
// IntersectionObserver sees its first element; a display:contents root has no box, so it is never
// seen and the quick-play game never starts (found in the 375 px smoke of the daily share link).
describe('snake island root', () => {
  it('renders a root element with a box, not display:contents', () => {
    const src = readFileSync(new URL('../../components/games/SnakeGame.tsx', import.meta.url), 'utf8');
    const root = src.match(/<div data-juice="off" className="([^"]*)">/);
    expect(root).not.toBeNull();
    expect(root![1].split(/\s+/)).not.toContain('contents');
  });
});
