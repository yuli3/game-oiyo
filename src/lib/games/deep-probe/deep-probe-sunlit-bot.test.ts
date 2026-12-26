import { describe, expect, it } from 'vitest';
import { clears } from './clears';

// Zone 1 of five: the autopilot must be able to clear every dive, on nearly every sea.
describe('deep probe bot, zone 1', () => {
  for (let i = 0; i < 6; i += 1) {
    it(`clears dive ${i + 1}`, async () => {
      expect(await clears(i, 5)).toBeGreaterThanOrEqual(5);
    }, 120_000);
  }
});
