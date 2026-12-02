// Tent colours you earn in Stage mode (2026-12-02): the progress reward of the G3 pass. Each skin needs a number of
// cleared stages; the choice is kept on this device. The board turns the tent sprite's hue.

export interface TentSkin {
  id: 'classic' | 'sky' | 'berry' | 'moss' | 'gold';
  need: number;
  /** Hue turn in degrees for the tent sprite (0 keeps the orange tent). */
  hue: number;
  swatch: string;
}

export const TENT_SKINS: readonly TentSkin[] = [
  { id: 'classic', need: 0, hue: 0, swatch: '#ea580c' },
  { id: 'sky', need: 5, hue: 175, swatch: '#38bdf8' },
  { id: 'berry', need: 10, hue: 300, swatch: '#ec4899' },
  { id: 'moss', need: 20, hue: 95, swatch: '#22c55e' },
  { id: 'gold', need: 30, hue: 25, swatch: '#eab308' },
];

export const TENT_SKIN_KEY = 'oiyo:tents-skin:v1';

export function unlockedSkins(cleared: number): TentSkin[] {
  return TENT_SKINS.filter((s) => cleared >= s.need);
}

/** The skins that the latest clear unlocked: cleared went from `before` to `after`. */
export function newlyUnlocked(before: number, after: number): TentSkin[] {
  return TENT_SKINS.filter((s) => s.need > 0 && before < s.need && after >= s.need);
}

export function skinById(id: string | null | undefined, cleared: number): TentSkin {
  const s = TENT_SKINS.find((k) => k.id === id);
  return s && cleared >= s.need ? s : TENT_SKINS[0];
}

export function loadSkinId(): string | null {
  try { return window.localStorage.getItem(TENT_SKIN_KEY); } catch { return null; }
}

export function storeSkinId(id: string): void {
  try { window.localStorage.setItem(TENT_SKIN_KEY, id); } catch { /* private mode */ }
}
