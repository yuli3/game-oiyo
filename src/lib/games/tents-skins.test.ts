import { describe, expect, it } from 'vitest';
import { TENT_SKINS, newlyUnlocked, skinById, unlockedSkins } from './tents-skins';

describe('tent skins', () => {
  it('starts with the classic tent only', () => {
    expect(unlockedSkins(0).map((s) => s.id)).toEqual(['classic']);
  });
  it('unlocks every skin by 30 cleared stages', () => {
    expect(unlockedSkins(30)).toHaveLength(TENT_SKINS.length);
  });
  it('reports exactly the skins a clear crosses into', () => {
    expect(newlyUnlocked(4, 5).map((s) => s.id)).toEqual(['sky']);
    expect(newlyUnlocked(5, 6)).toEqual([]);
    expect(newlyUnlocked(9, 21).map((s) => s.id)).toEqual(['berry', 'moss']);
  });
  it('falls back to classic for a locked or unknown choice', () => {
    expect(skinById('gold', 3).id).toBe('classic');
    expect(skinById('nope', 30).id).toBe('classic');
    expect(skinById('moss', 20).id).toBe('moss');
  });
});
