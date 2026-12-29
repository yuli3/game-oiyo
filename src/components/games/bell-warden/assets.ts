// The sculpted parts are gzip packs; the browser unpacks them itself. Only what the next fight needs is fetched.
import type { BossKind } from '../../../lib/games/bell-warden/sim';
import { unpack, type Parts } from './model';
import type { Assets } from './view';

const BASE = '/games/bell-warden/';
async function pack(name: string): Promise<Parts> {
  const r = await fetch(`${BASE}${name}.pack`);
  if (!r.ok || !r.body) throw new Error(`bell-warden: ${name} ${r.status}`);
  const raw = new Uint8Array(await r.arrayBuffer());
  // some hosts already undo the gzip on the way
  const buf = raw[0] === 0x1f && raw[1] === 0x8b ? await new Response(new Blob([raw]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer() : raw.buffer;
  return unpack(buf);
}
const image = (name: string): Promise<HTMLImageElement> => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = `${BASE}${name}.jpg`; });

export async function loadCore(progress: (part: number) => void): Promise<Assets> {
  let done = 0; const step = <T,>(p: Promise<T>): Promise<T> => p.then((v) => { done += 1; progress(done / 9); return v; });
  const [knight, husk, folk, room, arms, warden, a, b, c] = await Promise.all([step(pack('knight')), step(pack('husk')), step(pack('folk')), step(pack('room')), step(pack('arms')), step(pack('warden')), step(image('floor_c')), step(image('floor_n')), step(image('floor_r'))]);
  return { knight, husk, folk, room, arms, boss: { warden }, img: [a, b, c] };
}
const going: Partial<Record<BossKind, Promise<void>>> = {};
export function loadBoss(A: Assets, kind: BossKind): Promise<void> {
  if (A.boss[kind]) return Promise.resolve();
  return (going[kind] ??= pack(kind === 'knight' ? 'unlit' : kind).then((p) => { A.boss[kind] = kind === 'knight' ? { ...A.knight, ...p } : p; }, (e: unknown) => { delete going[kind]; throw e; }));
}
