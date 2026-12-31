import { createAimSfx } from "./aim-sfx";

// Reuse the range's audited, short effect voices, with one context for the whole match.
export function createUrbanStrikeSfx(resolveCtor?: Parameters<typeof createAimSfx>[0]) {
  const range = createAimSfx(resolveCtor);
  return {
    shot: () => range.miss(),
    hit: () => range.hit(1),
    kill: () => range.go(),
    hurt: () => range.expire(),
    reload: () => range.tick(),
    capture: () => range.cue(880, 0.12),
    finish: (won: boolean) => won ? range.result(true) : range.expire(),
    setMuted: range.setMuted,
    close: range.close,
  };
}
export type UrbanStrikeSfx = ReturnType<typeof createUrbanStrikeSfx>;
