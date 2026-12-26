import { describe, expect, it } from 'vitest';
import { clears } from './clears';

// Zone 5 of five: the autopilot must be able to clear every dive, on at least three of six seas.
describe('deep probe bot, zone 5', () => {
  for (let i = 24; i < 30; i += 1) {
    it(`clears dive ${i + 1}`, async () => {
      expect(await clears(i, 3)).toBeGreaterThanOrEqual(3);
    }, 120_000);
  }
});
