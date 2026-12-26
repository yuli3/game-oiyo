import { describe, expect, it } from 'vitest';
import { clears } from './clears';

// Zone 4 of five: the autopilot must be able to clear every dive, on at least four of six seas.
describe('deep probe bot, zone 4', () => {
  for (let i = 18; i < 24; i += 1) {
    it(`clears dive ${i + 1}`, async () => {
      expect(await clears(i, 4)).toBeGreaterThanOrEqual(4);
    }, 120_000);
  }
});
