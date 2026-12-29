import { describe, expect, it } from 'vitest';
import { en } from './copy/en';
import { ko } from './copy/ko';
import { bellLine } from './text';

describe('bell names', () => {
  it('spells the first twelve bells out in Korean and keeps digits after that', () => {
    expect(bellLine(ko.bell, 1)).toBe('첫 번째 종');
    expect(bellLine(ko.resume, 12)).toBe('열두 번째 종부터 이어서');
    expect(bellLine(ko.bell, 13)).toBe('13번째 종');
    expect(bellLine(en.bell, 5)).toBe('Bell 5');
  });
});
