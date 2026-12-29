import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { catalog, EXCLUDED, VIEWPORTS } from './audit-mobile-fit.mjs';
import { classRisk, inspectTsx } from './lib/mobile-fit-static.mjs';

test('catalog uses only the hub list, keeps exceptions and rejects missing/duplicate lists', () => {
  const text = `const GAMES: Game[] = [
    { slug: "board", emoji: "a", cat: "board" },
    { slug: "dice", kind: "tool", emoji: "b", cat: "luck" },
    { slug: "orbit-fleet", emoji: "c", cat: "arcade" },
];
const elsewhere = [{ slug: "not-listed", emoji: "d" }];`;
  assert.deepEqual(catalog(text).map((e) => [e.slug, e.kind, e.excluded]), [
    ['board', 'game', false], ['dice', 'tool', false], ['orbit-fleet', 'game', true],
  ]);
  assert.throws(() => catalog('const unrelated = []'));
  assert.throws(() => catalog(text.replace('slug: "dice"', 'slug: "board"')));
  assert.deepEqual(VIEWPORTS, [[320, 568], [375, 667], [667, 375], [844, 390]]);
  for (const slug of ['star-fleet', 'orbit-fleet', 'isometric-city', 'quake-wave-sim']) assert.ok(EXCLUDED.includes(slug));
});

test('static scan keeps nested touch controls, their ancestor hiding rule, and line evidence', () => {
  const nodes = inspectTsx(`export default function Game() { return <div className="sm:hidden">
    <div><button onTouchStart={() => move()} className="size-8">Go</button></div>
    <img className="size-4" />
  </div>; }`, 'Fixture.tsx');
  const button = nodes.find((n) => n.tag === 'button');
  assert.equal(button.line, 2);
  assert.equal(button.file, 'Fixture.tsx');
  assert.ok(button.ancestors.includes('sm:hidden'));
  assert.equal(classRisk(button.classes, 320, 568).small, true);
  assert.equal(classRisk(button.ancestors.join(' '), 375, 667).hidden, false);
  assert.equal(classRisk(button.ancestors.join(' '), 667, 375).hidden, true);
  assert.equal(nodes.find((n) => n.tag === 'img').control, false);
});

test('static dimensions distinguish minimum, maximum and real fixed dimensions', () => {
  assert.equal(classRisk('min-w-[472px]', 320, 568).wide, true);
  assert.equal(classRisk('max-w-[472px] w-full', 320, 568).wide, false);
  assert.equal(classRisk('h-100', 667, 375).tall, true);
  assert.equal(classRisk('size-11', 320, 568).small, false);
  assert.equal(classRisk('min-h-8', 320, 568).small, false);
  assert.equal(classRisk('md:pointer-fine:hidden', 844, 390).hidden, false);
});

test('every listed entry has a source route and selected exclusions stay visible in the inventory', async () => {
  const entries = catalog(await readFile(new URL('../src/pages/[...lang]/index.astro', import.meta.url), 'utf8'));
  for (const entry of entries) {
    assert.ok((await readFile(new URL(`../src/pages/[...lang]/${entry.slug}.astro`, import.meta.url), 'utf8')).length > 0);
  }
  for (const slug of ['isometric-city', 'quake-wave-sim']) assert.equal(entries.find((e) => e.slug === slug)?.excluded, true);
});
