import { describe, expect, it } from 'vitest';
import { clears } from './clears';

// Zone 3 of five: the autopilot must be able to clear every dive, on at least five of six seas.
describe('deep probe bot, zone 3', () => {
  for (let i = 12; i < 18; i += 1) {
    it(`clears dive ${i + 1}`, async () => {
      expect(await clears(i, 5)).toBeGreaterThanOrEqual(5);
    }, 120_000);
  }
});
