// 마지막 종지기 / The Last Bell-Warden: twelve bells down, one weapon in hand, and light to fight in.
// Rules live in lib/games/bell-warden, the picture in bell-warden/view.ts, the running of a fight in bell-warden/engine.ts.
import { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowDown, ArrowUp, Equal, Link2, Maximize2, Minimize2, Pause, Share2, Swords, Volume2, VolumeX, X } from 'lucide-react';
import { useArcadePortal } from '../../lib/games/arcade-portal';
import { createBellWardenSfx, type BellWardenSfx } from '../../lib/games/bell-warden-sfx';
import type { BellCopy } from '../../lib/games/bell-warden/copy/ko';
import { allLooks, dayNumber, freshSave, loadSave, lookOf, makeSeed, noTotals, openBells, seedDay, writeSave, type Run, type Save } from '../../lib/games/bell-warden/save';
import { BELLS, carryAt, type Card, type Sim } from '../../lib/games/bell-warden/sim';
import { bellLine, fill, powerName, powerText, weaponName } from '../../lib/games/bell-warden/text';
import { FAMILIES, LOOKS, dailyWeapon, rack, weaponKey, worth, type Weapon } from '../../lib/games/bell-warden/weapons';
import { createHaptics, readHapticsEnabled } from '../../lib/games/haptics';
import { recordAchievementEvent, recordBest, recordResult } from '../../lib/games/records';
import { buildChallengeUrl, parseChallengeUrl } from '../../lib/games/seed-challenge';
import type { Locale } from '../../lib/i18n';
import type { Ending, Engine } from './bell-warden/engine';

const SLUG = 'bell-warden';
type Pane = 'title' | 'load' | 'rack' | 'armory' | 'play' | 'offer' | 'pause' | 'end' | 'error' | 'nogl';
const clock = (t: number): string => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`;

function Powers({ c, w }: { c: BellCopy; w: Weapon }) {
  return (
    <ul className="bell-powers">
      {w.pow.map(([k, l]) => <li key={k}><b>{powerName(c, k, l)}</b><span>{powerText(c, k, l)}</span></li>)}
    </ul>
  );
}

export default function BellWarden({ locale, copy: c }: { locale: Locale; copy: BellCopy }) {
  const { isImmersive, containerRef, enterPortal, togglePortal, labels } = useArcadePortal({ locale });
  const [pane, setPane] = useState<Pane>('title');
  const [save, setSave] = useState<Save>(freshSave);
  const [part, setPart] = useState(0);
  const [seed, setSeed] = useState(0);
  const [from, setFrom] = useState(0);
  const [touch, setTouch] = useState(false);
  const [rival, setRival] = useState<number | null>(null);
  const [offer, setOffer] = useState<{ cards: Card[]; hand: Weapon; spoils: boolean } | null>(null);
  const [ending, setEnding] = useState<(Ending & { record: boolean }) | null>(null);
  const [said, setSaid] = useState('');
  const [mounted, setMounted] = useState(false);
  const [family, setFamily] = useState(0);
  const canvas = useRef<HTMLCanvasElement | null>(null);
  const nums = useRef<HTMLCanvasElement | null>(null);
  const stage = useRef<HTMLDivElement | null>(null);
  const engine = useRef<Engine | null>(null);
  const sfx = useRef<BellWardenSfx | null>(null);
  const kept = useRef<Save>(save);
  const calm = useRef(false);
  const linked = useRef<{ seed: number; score: number | null } | null>(null);

  const keep = useCallback((f: (s: Save) => Save) => { const n = f(kept.current); kept.current = n; setSave(n); writeSave(n); }, []);
  const sound = useCallback(() => { const s = (sfx.current ??= createBellWardenSfx()); s.setMuted(kept.current.muted); return s; }, []);

  useEffect(() => {
    const s = loadSave(), q = parseChallengeUrl(new URLSearchParams(window.location.search)), still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    kept.current = s; setSave(s); calm.current = s.calm || still; setTouch(window.matchMedia('(pointer: coarse)').matches); setMounted(true); recordAchievementEvent(SLUG, 'opened');
    if (q.isChallenge) { linked.current = { seed: q.seed, score: q.challengerScore ?? null }; setRival(q.challengerScore ?? null); window.history.replaceState(null, '', window.location.pathname); }
    return () => { engine.current?.dispose(); engine.current = null; sfx.current?.close(); sfx.current = null; };
  }, []);

  const finish = useCallback((e: Ending) => {
    const t = e.run.tot, record = t.score > kept.current.best;
    keep((s) => ({ ...s, best: Math.max(s.best, t.score), wins: s.wins + (e.won ? 1 : 0), run: e.won ? e.run : null }));
    recordBest(SLUG, t.score, 'score', String(t.bells)); recordResult(SLUG, e.won ? 'w' : 'l'); setEnding({ ...e, record }); setSaid(''); setPane('end');
  }, [keep]);

  const boot = useCallback(async (): Promise<Engine | null> => {
    if (engine.current) return engine.current;
    if (!stage.current || !canvas.current || !nums.current) return null;
    const probe = document.createElement('canvas'); if (!probe.getContext('webgl2')) { setPane('nogl'); return null; }
    setPart(0); setPane('load');
    try {
      const { Engine: E } = await import('./bell-warden/engine'), haptics = createHaptics({ enabled: readHapticsEnabled() });
      const g = new E(stage.current, canvas.current, nums.current, c, sound(), {
        offer: (s: Sim) => { setOffer({ cards: s.offer ?? [], hand: s.w, spoils: s.boss != null }); setPane('offer'); },
        hold: (w) => { const k = weaponKey(w); if (!kept.current.found.includes(k)) keep((s) => ({ ...s, found: [...s.found, k] })); },
        bell: (run: Run) => { recordAchievementEvent(SLUG, 'cleared'); keep((s) => ({ ...s, deep: Math.max(s.deep, run.tier), run })); },
        end: finish, pause: () => { engine.current?.pause(true); setPane('pause'); },
        broken: () => { engine.current?.dispose(); engine.current = null; setPane('error'); },
        buzz: (k) => { if (!calm.current) haptics.fire(k === 'hurt' ? 'fail' : k === 'break' ? 'win' : 'tap'); },
      }, window.matchMedia('(pointer: coarse)').matches);
      await Promise.all([g.open(calm.current, setPart), sound().load()]);
      engine.current = g; if (import.meta.env.DEV) Object.assign(window, { bellEngine: g }); return g;
    } catch { setPane('error'); return null; }
  }, [c, finish, keep, sound]);

  const big = useCallback(() => { if (window.matchMedia('(pointer: coarse)').matches && !isImmersive) void enterPortal(); else containerRef.current?.scrollIntoView({ block: 'start' }); }, [containerRef, enterPortal, isImmersive]);
  const descend = useCallback(async (run: Run) => { const g = await boot(); if (!g) return; recordAchievementEvent(SLUG, 'played'); setPane('play'); requestAnimationFrame(() => { g.size(); g.start(run); }); }, [boot]);
  const openRack = useCallback(async (bell: number, same?: number) => {
    big(); const l = linked.current, s = same ?? l?.seed ?? makeSeed(dayNumber(new Date()), Math.random()); if (same == null) linked.current = null;
    setSeed(s); setFrom(bell); if (await boot()) { engine.current?.stop(); setPane('rack'); }
  }, [big, boot]);
  const take = (w: Weapon) => { sound().pick(); void descend({ seed, tier: from, from, carry: carryAt(seed, from, w), tot: noTotals() }); };
  const resume = () => { big(); const r = kept.current.run; if (r) { setSeed(r.seed); setFrom(r.from); void descend(r); } };
  const choose = useCallback((i: number) => { setOffer(null); setPane('play'); engine.current?.choose(i); }, []);
  const back = () => { engine.current?.pause(false); setPane('play'); };
  const quit = () => { engine.current?.stop(); setPane('title'); };
  const mute = () => { keep((s) => ({ ...s, muted: !s.muted })); sfx.current?.setMuted(kept.current.muted); };
  const setCalm = (v: boolean) => { calm.current = v; engine.current?.setCalm(v); keep((s) => ({ ...s, calm: v })); };
  const copyOut = async (text: string) => { try { await navigator.clipboard.writeText(text); setSaid(c.copied); } catch { setSaid(c.copyFail); } };

  // cards answer to 1, 2, 3 and Esc closes what can be closed
  useEffect(() => {
    if (pane !== 'offer' && pane !== 'pause' && pane !== 'armory') return;
    const f = (e: KeyboardEvent) => {
      if (pane === 'offer' && /^(Digit|Numpad)[1-3]$/.test(e.code)) { e.preventDefault(); choose(+e.code.slice(-1) - 1); }
      else if (pane === 'pause' && !e.repeat && (e.code === 'Escape' || e.code === 'KeyP')) { e.preventDefault(); engine.current?.pause(false); setPane('play'); }
      else if (pane === 'armory' && e.code === 'Escape') setPane('title');
    };
    window.addEventListener('keydown', f); return () => window.removeEventListener('keydown', f);
  }, [pane, choose]);
  // the first button of a new panel takes the focus, so the keyboard never gets lost behind it
  useEffect(() => { if (pane !== 'title' && pane !== 'play') stage.current?.querySelector<HTMLElement>('[data-first]')?.focus({ preventScroll: true }); }, [pane]);

  const picture = (w: Weapon) => <img src={`/games/bell-warden/arms/${weaponKey(w)}.webp`} alt="" width={288} height={288} loading="lazy" className="bell-thumb" draggable={false} />;
  const seen = (w: Weapon) => save.found.includes(weaponKey(w));
  const compare = (w: Weapon, hand: Weapon) => { const k = worth(w) / worth(hand); return k > 1.05 ? <em data-way="up"><ArrowUp aria-hidden="true" />{c.better}</em> : k < 0.95 ? <em data-way="down"><ArrowDown aria-hidden="true" />{c.worse}</em> : <em data-way="same"><Equal aria-hidden="true" />{c.same}</em>; };
  const today = mounted ? dailyWeapon(dayNumber(new Date())) : null;
  const run = save.run;
  const sharing = ending ? { d: ending.run.tot.bells, s: ending.run.tot.score, w: weaponName(c, ending.sim.w) } : null;
  const link = () => buildChallengeUrl({ baseUrl: window.location.origin, locale, slug: SLUG, seed: ending?.run.seed ?? seed, score: ending?.run.tot.score });

  return (
    <section ref={containerRef} className="bell-root" data-game-surface data-locale={locale} data-pane={pane} data-touch={touch ? '1' : '0'} data-full={isImmersive ? '1' : '0'}>
      <div ref={stage} className="bell-stage">
        <picture>
          <source media="(max-aspect-ratio: 4/5)" srcSet="/games/bell-warden/poster-tall.webp" />
          <img src="/games/bell-warden/poster.webp" alt="" width={1600} height={1000} className="bell-poster" fetchPriority="high" draggable={false} />
        </picture>
        <canvas ref={canvas} className="bell-canvas" aria-label={c.view} role="img" />
        <canvas ref={nums} className="bell-nums" aria-hidden="true" />

        <div className="bell-hud" aria-hidden={pane !== 'play' && pane !== 'pause'}>
          <div className="bell-boss" data-b="boss" data-on="0">
            <p><b data-b="bName" /><span data-b="bLit" /></p>
            <div className="bell-bar"><i data-b="bGhost" data-tone="ghost" /><i data-b="bHp" data-tone="boss" /></div>
            <div className="bell-bar bell-bar-thin"><i data-b="bBrk" data-tone="brk" /></div>
          </div>
          <div className="bell-me">
            <div className="bell-bar"><i data-b="hp" data-tone="hp" /><span data-b="hpN" /></div>
            <div className="bell-bar bell-bar-lan" data-b="lanBox"><i data-b="lan" data-tone="lan" /></div>
            <div className="bell-bar bell-bar-sta"><i data-b="sta" data-tone="sta" /></div>
            <small data-b="bell" />
          </div>
          <div className="bell-combo" data-b="combo" data-on="0" aria-hidden="true">×<b data-b="comboN" /></div>
        </div>
        <div className="bell-caption" data-b="cap" data-on="0" role="status"><b data-b="capA" /><span data-b="capB" /></div>
        <div className="bell-joy" data-b="joy" data-on="0" aria-hidden="true"><i data-b="knob" /></div>
        <div className="bell-pad">
          <button type="button" data-b="bFlare" data-k="flare">{c.flare}</button>
          <button type="button" data-b="bDash" data-k="dash">{c.dash}</button>
          <button type="button" data-b="bAtk" data-k="atk">{c.atk}</button>
        </div>

        {pane === 'title' && (
          <div className="bell-pane bell-title">
            <h2>{c.title}</h2>
            <p className="bell-sub">{c.sub}</p>
            <p className="bell-goal">{rival != null ? fill(c.rival, { n: rival.toLocaleString(locale) }) : c.goal}</p>
            <div className="bell-row">
              {run && rival == null
                ? <><button type="button" className="bell-go" onClick={resume}>{bellLine(c.resume, run.tier + 1)}</button><button type="button" className="bell-ghost" onClick={() => void openRack(0)}>{c.fresh}</button></>
                : <button type="button" className="bell-go" onClick={() => void openRack(0)}>{c.start}</button>}
            </div>
            {openBells(save.deep).length > 1 && rival == null && (
              <div className="bell-row">{openBells(save.deep).slice(1).map((b) => <button key={b} type="button" className="bell-chip" onClick={() => void openRack(b)}>{bellLine(c.from, b + 1)}</button>)}</div>
            )}
            <div className="bell-today">
              {today && <p>{picture(today)}<span><b>{c.daily}</b>{weaponName(c, today)}<small>{c.dailyNote}</small></span></p>}
              {save.found.length > 0 && <button type="button" className="bell-ghost" onClick={() => setPane('armory')}><Swords aria-hidden="true" />{c.armory} <small>{fill(c.found, { n: save.found.length, m: LOOKS })}</small></button>}
            </div>
            <ul className="bell-how">{c.how.map(([a, b]) => <li key={a}><b>{a}</b><span>{b}</span></li>)}</ul>
            <p className="bell-keys">{touch ? c.keysTouch : c.keysPc}{save.best > 0 && <> · {fill(c.top, { n: save.best.toLocaleString(locale) })}</>}</p>
          </div>
        )}

        {pane === 'load' && <div className="bell-pane bell-veil" role="status"><p>{c.load}</p><progress max={1} value={part} aria-label={c.load} /></div>}
        {(pane === 'error' || pane === 'nogl') && <div className="bell-pane bell-veil" role="alert"><p>{pane === 'nogl' ? c.noGl : c.loadFail}</p>{pane === 'error' && <button type="button" className="bell-go" data-first onClick={() => void (async () => { if (await boot()) setPane('title'); })()}>{c.retry}</button>}</div>}

        {pane === 'rack' && (
          <div className="bell-pane bell-veil">
            <h2>{c.rack}</h2>
            <div className="bell-cards">
              {rack(seed, seedDay(seed)).map((w, i) => (
                <button key={weaponKey(w)} type="button" className="bell-card" data-rar={w.rar} data-first={i === 0 ? '' : undefined} onClick={() => take(w)}>
                  <small>{i === 0 ? c.daily : c.rar[w.rar]}</small>{picture(w)}<strong>{weaponName(c, w)}</strong><Powers c={c} w={w} />{!seen(w) && <em data-way="new">{c.unseen}</em>}
                </button>
              ))}
            </div>
            <p className="bell-note">{c.rackNote} {c.keep}</p>
          </div>
        )}

        {pane === 'offer' && offer && (
          <div className="bell-pane bell-veil">
            <h2>{offer.spoils ? c.spoils : c.room}</h2>
            <div className="bell-cards">
              {offer.cards.map((k, i) => (
                <button key={i} type="button" className="bell-card" data-rar={k.k === 'boon' ? 2 : k.w.rar} data-kind={k.k} data-first={i === 0 ? '' : undefined} onClick={() => choose(i)}>
                  <small>{c.kinds[k.k]}{k.k === 'weapon' && ` · ${c.rar[k.w.rar]}`}</small>
                  {k.k === 'boon' ? <><img src="/games/bell-warden/lantern.webp" alt="" width={288} height={288} className="bell-thumb bell-flame" draggable={false} /><strong>{c.boons[k.b][0]}</strong><p>{c.boons[k.b][1]}</p></> : (
                    <>{picture(k.w)}<strong>{weaponName(c, k.w)}</strong>
                      {k.k === 'forge' ? <ul className="bell-powers">{k.got.map((g, n) => <li key={n}><b>{g.k === 'plus' ? fill(c.got.plus, { n: g.n }) : g.k === 'up' ? fill(c.got.up, { p: c.powers[g.p][0], n: g.n }) : g.k === 'new' ? fill(c.got.new, { p: c.powers[g.p][0] }) : fill(c.got.finish, { f: c.finish[g.f] })}</b>{(g.k === 'new' || g.k === 'up') && <span>{powerText(c, g.p, g.k === 'up' ? g.n : 1)}</span>}</li>)}</ul> : <Powers c={c} w={k.w} />}
                      {k.k === 'weapon' && compare(k.w, offer.hand)}</>
                  )}
                </button>
              ))}
            </div>
            <div className="bell-hand"><span>{c.now}</span><b>{weaponName(c, offer.hand)}</b><small>{offer.hand.pow.map(([p, l]) => powerName(c, p, l)).join(' · ')}</small><button type="button" className="bell-ghost" onClick={() => choose(-1)}>{c.skip}</button></div>
          </div>
        )}

        {pane === 'pause' && (
          <div className="bell-pane bell-veil">
            <h2>{c.pause}</h2>
            <button type="button" className="bell-go" data-first onClick={back}>{c.resumeBtn}</button>
            <label className="bell-check"><input type="checkbox" checked={!save.muted} onChange={mute} />{c.sound}</label>
            <label className="bell-check"><input type="checkbox" checked={save.calm} onChange={(e) => setCalm(e.target.checked)} />{c.calm}</label>
            <button type="button" className="bell-ghost" onClick={quit}>{c.quit}</button>
            <p className="bell-note">{c.keep}</p>
          </div>
        )}

        {pane === 'armory' && (
          <div className="bell-pane bell-veil bell-armory">
            <header><h2>{c.armory}</h2><p>{fill(c.found, { n: save.found.length, m: LOOKS })}</p><button type="button" className="bell-icon" data-first aria-label={c.close} onClick={() => setPane('title')}><X aria-hidden="true" /></button></header>
            <div className="bell-row">{FAMILIES.map((f, i) => <button key={f} type="button" className="bell-chip" aria-pressed={i === family} onClick={() => setFamily(i)}>{c.shapes[f][0]} <small>{save.found.filter((k) => lookOf(k).fam === f).length}</small></button>)}</div>
            <ul className="bell-shelf">
              {allLooks().map(lookOf).filter((w) => w.fam === FAMILIES[family]).map((w) => (
                <li key={weaponKey(w)} data-have={seen(w) ? '1' : '0'}>{seen(w) ? <>{picture(w)}<b>{weaponName(c, w)}</b></> : <span aria-hidden="true">?</span>}</li>
              ))}
            </ul>
            <p className="bell-note">{c.armoryNote}</p>
          </div>
        )}

        {pane === 'end' && ending && sharing && (
          <div className="bell-pane bell-veil bell-end" data-won={ending.won ? '1' : '0'}>
            <h2>{ending.won ? c.won : c.lost}</h2>
            <p className="bell-sub">{ending.won ? c.ending : ending.left != null ? fill(c.left, { b: c.boss[ending.sim.bossKind], n: Math.ceil(ending.left * 100) }) : bellLine(c.bell, ending.run.tier + 1)}</p>
            <p className="bell-score"><span>{c.stats.score}</span><b>{sharing.s.toLocaleString(locale)}</b>{ending.record ? <em>{c.record}</em> : <small>{fill(c.top, { n: save.best.toLocaleString(locale) })}</small>}</p>
            {rival != null && <p className="bell-goal">{sharing.s > rival ? c.beat : fill(c.short, { n: (rival - sharing.s).toLocaleString(locale) })}</p>}
            <div className="bell-result">
              <figure>{picture(ending.sim.w)}<figcaption>{sharing.w}</figcaption></figure>
              <dl>{([['depth', ending.run.tot.bells], ['time', clock(ending.run.tot.time)], ['kills', ending.run.tot.kills], ['hurt', ending.run.tot.hurt], ['best', ending.run.tot.best], ['perfect', ending.run.tot.perfect]] as const).map(([k, v]) => <div key={k}><dt>{c.stats[k]}</dt><dd>{v}</dd></div>)}</dl>
            </div>
            <div className="bell-row">
              {ending.won ? <button type="button" className="bell-go" data-first onClick={() => void descend(ending.run)}>{c.endless}</button> : <button type="button" className="bell-go" data-first onClick={() => void openRack(ending.run.from)}>{c.next}</button>}
              <button type="button" className="bell-ghost" onClick={() => void openRack(ending.run.from, ending.run.seed)}>{c.again}</button>
            </div>
            <div className="bell-row">
              <button type="button" className="bell-ghost" onClick={() => void copyOut(`${fill(c.shareText, sharing)}\n${link()}`)}><Share2 aria-hidden="true" />{c.share}</button>
              <button type="button" className="bell-ghost" onClick={() => void copyOut(link())}><Link2 aria-hidden="true" />{c.challenge}</button>
              <button type="button" className="bell-ghost" onClick={quit}>{c.quit}</button>
            </div>
            <p className="bell-note" role="status">{said}</p>
          </div>
        )}

        <div className="bell-top">
          <button type="button" className="bell-icon" aria-label={save.muted ? labels.unmute : labels.mute} onClick={mute}>{save.muted ? <VolumeX aria-hidden="true" /> : <Volume2 aria-hidden="true" />}</button>
          <button type="button" className="bell-icon" aria-label={isImmersive ? labels.exit : c.full} onClick={togglePortal}>{isImmersive ? <Minimize2 aria-hidden="true" /> : <Maximize2 aria-hidden="true" />}</button>
          {pane === 'play' && <button type="button" className="bell-icon" aria-label={c.pause} onClick={() => { engine.current?.pause(true); setPane('pause'); }}><Pause aria-hidden="true" /></button>}
        </div>
      </div>
    </section>
  );
}
