// 2026-11-30: Cloudflare Pages counts every _redirects rule after the first placeholder rule as
// dynamic and silently drops everything past 100 — 12 static aliases and the ember-tide redirect
// were 404 in production because of it. Keep static rules first and dynamic ones under the limit.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const rules = readFileSync(new URL('../../../public/_redirects', import.meta.url), 'utf8')
  .split('\n')
  .map(line => line.trim())
  .filter(line => line && !line.startsWith('#'))
  .map(line => line.split(/\s+/)[0]);
const isDynamic = (source: string) => /[:*]/.test(source);

describe('public/_redirects', () => {
  it('keeps every static rule above the first dynamic rule', () => {
    const firstDynamic = rules.findIndex(isDynamic);
    expect(rules.slice(firstDynamic).filter(source => !isDynamic(source))).toEqual([]);
  });
  it('stays within the Cloudflare Pages limits (2,000 static, 100 dynamic)', () => {
    expect(rules.filter(isDynamic).length).toBeLessThanOrEqual(100);
    expect(rules.filter(source => !isDynamic(source)).length).toBeLessThanOrEqual(2000);
  });
});
