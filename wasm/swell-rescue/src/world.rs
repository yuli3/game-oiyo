//! One run: the lifeboat, the people in the water, the drifting trawler, the rocks and the goals.
//! Everything advances in steps of 1/60 s; the long waves are recomputed every third step.
use crate::boat::{breaking, Boat, LIFEBOAT, TRAWLER};
use crate::jobs::{Blaze, Boom, Ear, Fire, Slick, SEATS, SIGHT};
use crate::sea;
use crate::vec::*;

pub const DT: f32 = 1.0 / 60.0;
pub const TICK: u32 = 3;
pub const TICK_DT: f32 = DT * TICK as f32;
pub const MAX_FLOATERS: usize = 64;
pub const MAX_SPRAY: usize = 1400;

#[derive(Clone, Copy, PartialEq)]
pub enum Kind { Person, Raft }
#[derive(Clone, Copy, PartialEq)]
pub enum At { Water, Aboard }

pub struct Soul { pub x: f32, pub z: f32, pub y: f32, pub kind: Kind, pub at: At, pub warmth: f32, pub limit: f32, pub spin: f32,
    /// In a search, whether the crew have set eyes on them.
    pub seen: bool }
pub struct Gate { pub x: f32, pub z: f32, pub yaw: f32, pub half: f32 }
pub struct Rock { pub x: f32, pub z: f32, pub r: f32 }
#[derive(Clone, Copy, Default)]
pub struct Floater { pub x: f32, pub z: f32, pub y: f32, pub vx: f32, pub vz: f32, pub nx: f32, pub nz: f32, pub yaw: f32 }
#[derive(Clone, Copy, Default)]
pub struct Drop { pub p: V3, pub v: V3, pub age: f32, pub life: f32 }

/// What just happened, for sound and screen. Numbers are shared with TypeScript (sim.ts).
#[repr(u32)]
#[derive(Clone, Copy)]
pub enum Event { Gate = 1, Pickup = 2, Hooked = 3, Snapped = 4, Slam = 5, Bump = 6, Home = 7, Won = 8, Wrecked = 9, Capsized = 10, Cold = 11, Late = 12, Lost = 13, NearCold = 14, Breaker = 15, Ran = 16, Dodged = 17,
    Doused = 18, Fast = 19, Closed = 20, Missed = 21, Torn = 22, Short = 23, Heard = 24, Found = 25, Burnt = 26, Relit = 27 }

#[derive(Clone, Copy, PartialEq)]
pub enum Over { No, Won, Lost }

/// What the boat has been fitted with, as shares of the plain boat. Only the endless watch changes them.
#[derive(Clone, Copy)]
pub struct Gear {
    /// Hull lost to a given blow, speed at which hands and lines still reach, water on a fire, strength of the tow rope.
    pub harm: f32, pub hands: f32, pub hose: f32, pub rope: f32,
}
impl Default for Gear { fn default() -> Gear { Gear { harm: 1.0, hands: 1.0, hose: 1.0, rope: 1.0 } } }

pub struct World {
    pub gear: Gear,
    pub start: f32,
    pub steps: u32,
    pub wind: f32,
    pub wind_dir: f32,
    pub boat: Boat,
    pub tow: Option<Boat>,
    pub souls: Vec<Soul>,
    pub gates: Vec<Gate>,
    pub rocks: Vec<Rock>,
    pub home: Option<(f32, f32, f32)>,
    pub floaters: Vec<Floater>,
    pub spray: Vec<Drop>,
    next_drop: usize,
    pub gate: usize,
    pub hold: f32,
    pub hooked: bool,
    pub tension: f32,
    pub health: f32,
    pub limit: f32,
    pub over: Over,
    pub rules: bool,
    upside_down: f32,
    slam_rest: f32,
    blow: f32,
    blow_rest: f32,
    fair: f32,
    /// The breaking crest on its way here: strength 0..1 and the direction it runs to.
    pub threat: (f32, f32),
    /// A breaker will strike the side: the way to turn to meet it, + to port, - to starboard, 0 none.
    pub alarm: f32,
    pub lookout: Lookout,
    /// Whether this sea can break at all; a calm one needs no lookout.
    scouting: bool,
    /// Hull lost to rocks, dropping off crests, breakers, fire.
    pub toll: [f32; 4],
    pub fire: Option<Fire>,
    pub slick: Option<Slick>,
    pub ear: Ear,
    warned: bool,
    pub events: Vec<(Event, f32)>,
    /// The thing to come alongside: metres away, speed over the water beside it, and the speed hands can manage.
    pub near: Option<(f32, f32, f32)>,
    /// People knocked by the hull at speed.
    pub ran: u32,
    ran_rest: f32,
    dice: Dice,
}

/// How far ahead the lookout sees, in tenths of a second, and the patch of sea it keeps for each of them.
const AHEAD: usize = 30;
const CELLS: usize = 37;
const CELL: f32 = 3.5;

/// Where the sea will be breaking at one moment to come: strength and direction, on a grid round (x, z).
struct Patch { x: f32, z: f32, cells: Vec<[f32; 3]> }

/// What the lookout has seen coming.
#[derive(Default)]
struct Watch { on: bool, sure: u32, turn: f32, age: f32, quiet: f32, surf: f32, struck: bool }

#[derive(Default)]
pub struct Lookout {
    patches: Vec<Patch>,
    next: usize,
    /// Way through the water with the swing of the waves smoothed out, and the smoothed turn.
    way: [f32; 2],
    turning: f32,
    seen: Watch,
    /// Seconds to the blow, and whether the boat now lies so that it will part round the hull.
    pub eta: f32,
    pub steady: bool,
}

pub const ROPE: f32 = 42.0;
pub const ROPE_LIMIT: f32 = 125_000.0;
/// Slowest speed over the water, m/s, at which the hull hurts somebody it touches.
const KNOCK: f32 = 5.0;
/// Speeds over the water at which people can be lifted, a line passed, and a berth taken.
const LIFT: f32 = 3.0;
const PASS: f32 = 3.4;
const BERTH: f32 = 5.0;

impl World {
    pub fn new(start: f32, wind: f32, wind_dir: f32) -> World {
        World {
            gear: Gear::default(),
            start, steps: 0, wind, wind_dir,
            boat: Boat::new(LIFEBOAT, 0.0, 0.0, 0.0, start),
            tow: None,
            souls: Vec::with_capacity(16), gates: Vec::with_capacity(32), rocks: Vec::with_capacity(48), home: None,
            floaters: Vec::with_capacity(MAX_FLOATERS), spray: vec![Drop::default(); MAX_SPRAY], next_drop: 0,
            gate: 0, hold: 0.0, hooked: false, tension: 0.0, health: 100.0, limit: 0.0, over: Over::No, rules: true,
            upside_down: 0.0, slam_rest: 0.0, blow: 0.0, blow_rest: 0.0, fair: 1.0, threat: (0.0, 0.0), alarm: 0.0, lookout: Lookout::default(), scouting: false, toll: [0.0; 4], fire: None, slick: None, ear: Ear::default(), warned: false, events: Vec::with_capacity(32), near: None, ran: 0, ran_rest: 0.0, dice: Dice(0x9e37_79b9),
        }
    }

    /// Everything about a run that the stage and the weather do not already say.
    pub fn pack(&self) -> Vec<f32> {
        let mut o = vec![self.steps as f32, self.health, self.gate as f32, if self.hooked { 1.0 } else { 0.0 }, self.ran as f32, self.toll[0], self.toll[1], self.toll[2], self.toll[3]];
        o.extend(self.boat.pack());
        if let Some(t) = &self.tow { o.extend(t.pack()) }
        for s in &self.souls { o.extend([s.x, s.z, if s.at == At::Aboard { 2.0 } else if s.seen { 1.0 } else { 0.0 }, s.warmth, s.spin]) }
        if let Some(f) = &self.fire { o.extend(f.flames); o.push(f.hull) }
        // A barrier half laid is hauled in again; only the spill itself is kept.
        if let Some(k) = &self.slick { o.push(if k.closed { 1.0 } else { 0.0 }); o.extend(k.blobs.iter().flatten()) }
        o
    }
    /// Take a run up again in a world that holds the same stage. False if the numbers do not fit it.
    pub fn unpack(&mut self, d: &[f32]) -> bool {
        let boats = if self.tow.is_some() { 2 } else { 1 };
        let jobs = 9 + boats * Boat::PACK + self.souls.len() * 5;
        let spill = jobs + if self.fire.is_some() { 4 } else { 0 };
        if d.len() != spill + self.slick.as_ref().map_or(0, |k| 1 + k.blobs.len() * 2) || d.iter().any(|v| !v.is_finite()) { return false }
        // On a tick, so the next step reads fresh water.
        self.steps = d[0] as u32 / TICK * TICK;
        self.health = d[1].clamp(1.0, 100.0);
        self.gate = (d[2] as usize).min(self.gates.len());
        self.hooked = d[3] > 0.5 && self.tow.is_some();
        self.ran = d[4] as u32;
        self.toll.copy_from_slice(&d[5..9]);
        self.boat.unpack(&d[9..]);
        if let Some(t) = &mut self.tow { t.unpack(&d[9 + Boat::PACK..]) }
        for (s, v) in self.souls.iter_mut().zip(d[9 + boats * Boat::PACK..].chunks(5)) {
            (s.x, s.z, s.warmth, s.spin) = (v[0], v[1], v[3], v[4]);
            s.at = if v[2] > 1.5 { At::Aboard } else { At::Water };
            s.seen = v[2] > 0.5;
        }
        if let Some(f) = &mut self.fire { f.flames.copy_from_slice(&d[jobs..jobs + 3]); f.hull = d[jobs + 3] }
        if let Some(k) = &mut self.slick {
            k.closed = d[spill] > 0.5;
            for (b, v) in k.blobs.iter_mut().zip(d[spill + 1..].chunks(2)) { b.copy_from_slice(v) }
        }
        // The first splash back into the water is not a slam.
        self.slam_rest = 1.0;
        true
    }

    pub fn time(&self) -> f32 { self.start + self.steps as f32 * DT }
    pub fn seconds(&self) -> f32 { self.steps as f32 * DT }

    /// The wind now: steady, with gusts that are the same for everybody.
    pub fn gust(&self) -> V3 {
        let t = self.seconds();
        let g = 1.0 + 0.13 * (t * 0.37).sin() + 0.09 * (t * 0.83 + 1.3).sin() + 0.05 * (t * 1.9 + 4.0).sin();
        [self.wind * g * self.wind_dir.sin(), 0.0, self.wind * g * self.wind_dir.cos()]
    }

    fn emit(&mut self, e: Event, v: f32) { if self.events.len() < 32 { self.events.push((e, v)) } }

    pub fn add_tow(&mut self, x: f32, z: f32, yaw: f32) { self.tow = Some(Boat::new(TRAWLER, x, z, yaw, self.start)) }

    pub fn left(&self) -> usize { self.souls.iter().filter(|s| s.at == At::Water).count() }
    /// The nearest of those nobody has set eyes on yet.
    pub fn unseen(&self) -> usize { if self.ear.on { self.souls.iter().filter(|s| s.at == At::Water && !s.seen).count() } else { 0 } }
    /// Whether there is a boat to be towed, not just put out.
    fn towing(&self) -> bool { self.tow.is_some() && self.fire.is_none() }
    pub fn burning(&self) -> bool { self.fire.as_ref().is_some_and(|f| f.burning() > 0) }
    pub fn spilling(&self) -> bool { self.slick.as_ref().is_some_and(|k| !k.closed) }
    pub fn gates_done(&self) -> bool { self.gate >= self.gates.len() }

    pub fn step(&mut self, throttle: f32, rudder: f32) {
        if self.steps % TICK == 0 { unsafe { sea::ocean_tick(self.time() + TICK_DT) } }
        self.steps += 1;
        let time = self.time();
        let wind = self.gust();
        let (throttle, rudder) = if self.over == Over::Lost { (0.0, 0.0) } else { (throttle, rudder) };

        let pull = self.rope();
        self.boat.step(DT, time, throttle, rudder, wind, pull.map(|(f, at, _)| (f, at)));
        if let Some(t) = &mut self.tow {
            let other = pull.map(|(f, _, at)| (mul(f, -1.0), at));
            t.step(DT, time, 0.0, 0.0, wind, other);
        }
        self.hit_rocks();
        self.hit_hulk();
        self.jobs(wind);
        self.drift(time, wind);
        self.float_things(time, wind);
        self.throw_spray(time, wind);
        if self.boat.slam > 4.4 && self.slam_rest <= 0.0 {
            let hard = self.boat.slam;
            self.slam_rest = 0.7;
            self.emit(Event::Slam, hard);
            // Dropping off a crest with the engines still driving is what breaks a hull; eased off, it only bangs.
            if self.rules { self.hurt(1, (hard - 4.8).max(0.0) * (0.7 + 12.0 * self.boat.throttle.max(0.0).powi(2))) }
        }
        if self.steps % 6 == 0 { self.watch(time); if self.scouting { self.look_out(time) } }
        // A crest breaking on the side: one blow per wave, worth as much as the worst of it.
        self.blow_rest -= DT;
        if self.boat.breaker > 0.12 && self.blow <= 0.0 {
            // A blow nobody could see coming costs a third.
            self.fair = if !self.scouting || (self.lookout.seen.on && self.lookout.seen.age > 1.1) { 1.0 } else { 0.35 };
        }
        if self.boat.breaker > 0.12 { self.blow = self.blow.max(self.boat.breaker) }
        else if self.blow > 0.0 && self.blow_rest <= 0.0 {
            let v = self.blow;
            self.blow = 0.0;
            self.blow_rest = 1.5;
            self.emit(Event::Breaker, v);
            if self.rules { self.hurt(2, v * 34.0 * self.fair) }
            self.lookout.seen.struck = true;
            self.burst(v);
        }
        self.slam_rest -= DT;
        if self.rules && self.over == Over::No { self.judge() }
    }

    /// Fire, spill and whistles.
    fn jobs(&mut self, wind: V3) {
        if self.over != Over::No { return }
        if let (Some(f), Some(t)) = (&mut self.fire, &self.tow) {
            let was = f.hit;
            let what = f.step(DT, &self.boat, t, wind, self.gear.hose);
            let (heat, on, jet) = (f.heat, f.on, f.jet);
            if on && self.steps % 5 == 0 && (was >= 0 || self.steps % 15 == 0) {
                let v = [(self.dice.unit() - 0.5) * 3.2, 1.0 + self.dice.unit() * 2.6, (self.dice.unit() - 0.5) * 3.2];
                self.drop(jet, v, 0.8);
            }
            if heat > 0.0 && self.rules { self.hurt(3, heat * 7.0 * DT) }
            match what {
                Blaze::Out(n) => self.emit(Event::Doused, n as f32),
                Blaze::Again => self.emit(Event::Relit, 0.0),
                Blaze::Lost if self.rules => { self.over = Over::Lost; self.emit(Event::Burnt, 0.0); return }
                _ => {}
            }
        }
        if let Some(k) = &mut self.slick {
            // Driving through it stirs it about.
            if !k.closed { for b in k.blobs.iter_mut() { let [x, z] = b; shove(&self.boat, x, z, 1.6); } }
            match k.step(DT, &self.boat, wind) {
                Boom::Nothing => {}
                Boom::Fast => self.emit(Event::Fast, 0.0),
                Boom::Closed => self.emit(Event::Closed, 0.0),
                Boom::Missed(n) => self.emit(Event::Missed, n as f32),
                Boom::Torn => self.emit(Event::Torn, 0.0),
                Boom::Short => self.emit(Event::Short, 0.0),
            }
        }
        if self.ear.on {
            let (x, z) = (self.boat.p[0], self.boat.p[2]);
            let mut found = false;
            for s in self.souls.iter_mut().filter(|s| s.at == At::Water && !s.seen) { if (s.x - x).hypot(s.z - z) < SIGHT { s.seen = true; found = true } }
            if found { let n = self.unseen() as f32; self.emit(Event::Found, n) }
            // While somebody is in sight, nobody else is listened for.
            let busy = self.souls.iter().any(|s| s.at == At::Water && s.seen);
            let near = if busy { None } else { self.souls.iter().filter(|s| s.at == At::Water).map(|s| (s.x, s.z)).min_by(|a, b| (a.0 - x).hypot(a.1 - z).total_cmp(&(b.0 - x).hypot(b.1 - z))) };
            if self.ear.step(DT, &self.boat, near) { let v = self.ear.far; self.emit(Event::Heard, v) }
        }
    }

    /// The trawler is solid too.
    fn hit_hulk(&mut self) {
        let Some(t) = &self.tow else { return };
        if self.hooked { return }
        let mut hurt = 0.0f32;
        for z in SEATS {
            let c = t.world([0.0, 0.0, z]);
            for q in [0.36, 0.0, -0.36] {
                let b = &mut self.boat;
                let p = b.world([0.0, 0.0, q * b.hull.length]);
                let (dx, dz) = (p[0] - c[0], p[2] - c[2]);
                let d = dx.hypot(dz).max(0.01);
                let gap = t.hull.beam * 0.5 + b.hull.beam * 0.45 - d;
                if gap <= 0.0 { continue }
                let n = [dx / d, 0.0, dz / d];
                let vn = dot(sub(b.velocity_at(sub(p, b.p)), t.v), n);
                b.p = add(b.p, mul(n, gap));
                if vn < 0.0 { b.v = add(b.v, mul(n, -vn * 1.25)); hurt = hurt.max((1.0 + vn * vn * 0.5).min(35.0)) }
            }
        }
        if hurt > 0.0 && self.slam_rest <= 0.0 {
            self.slam_rest = 0.6;
            self.emit(Event::Bump, hurt);
            if self.rules { self.hurt(0, hurt) }
        }
    }

    fn hurt(&mut self, by: usize, amount: f32) {
        if self.over != Over::No { return }
        let amount = amount * self.gear.harm;
        self.toll[by] += amount;
        self.health = (self.health - amount).max(0.0)
    }

    /// Start looking ahead, once the weather is set.
    pub fn post_lookout(&mut self) {
        self.scouting = unsafe { sea::ocean_significant() } > 3.0;
        self.alarm = 0.0;
        self.lookout = Lookout::default();
        if !self.scouting { return }
        let time = self.time();
        unsafe { sea::ocean_scout_start(time) }
        for n in 1..=AHEAD { self.chart(time + n as f32 * 0.1) }
    }

    /// Write down where the sea breaks at `time`, round where the boat may be by then.
    fn chart(&mut self, time: f32) {
        unsafe { sea::ocean_scout(time) };
        let l = &mut self.lookout;
        if l.patches.len() < AHEAD { l.patches.push(Patch { x: 0.0, z: 0.0, cells: vec![[0.0; 3]; CELLS * CELLS] }) }
        let at = l.next;
        l.next = (at + 1) % AHEAD;
        let half = (CELLS / 2) as f32 * CELL;
        let p = &mut l.patches[at];
        p.x = self.boat.p[0] + l.way[0] * 2.0 - half;
        p.z = self.boat.p[2] + l.way[1] * 2.0 - half;
        for j in 0..CELLS { for i in 0..CELLS {
            let w = sea::ahead(p.x + i as f32 * CELL, p.z + j as f32 * CELL);
            let run = w.flow[0].hypot(w.flow[2]).max(0.1);
            p.cells[j * CELLS + i] = [breaking(&w), w.flow[0] / run, w.flow[2] / run];
        } }
    }

    /// Follow the boat's course through the seas of the next three seconds, ten times a second.
    fn look_out(&mut self, time: f32) {
        self.chart(time + AHEAD as f32 * 0.1);
        let yaw = self.boat.yaw();
        let l = &mut self.lookout;
        for (w, v) in l.way.iter_mut().zip([self.boat.v[0], self.boat.v[2]]) { *w += (v - *w) * 0.09 }
        l.turning += (self.boat.w[1] - l.turning) * 0.25;
        // The worst blow on the side, and the hardest crest whichever way the boat lies.
        let (mut blow, mut crest) = ((0.0f32, 0.0f32, 0.0f32), 0.0f32);
        for n in 2..=l.patches.len() {
            let tau = n as f32 * 0.1;
            // The newest patch is AHEAD tenths away, the oldest one tenth.
            let p = &l.patches[(l.next + n - 1) % AHEAD];
            let swing = l.turning * tau.min(1.6);
            let (s, c) = (swing * 0.5).sin_cos();
            let (vx, vz) = (l.way[0] * c + l.way[1] * s, l.way[1] * c - l.way[0] * s);
            let (gx, gz) = ((self.boat.p[0] + vx * tau - p.x) / CELL, (self.boat.p[2] + vz * tau - p.z) / CELL);
            let (i, j) = (gx.round(), gz.round());
            if i < 1.0 || j < 1.0 || i > (CELLS - 2) as f32 || j > (CELLS - 2) as f32 { continue }
            let (i, j) = (i as usize, j as usize);
            let side = yaw + swing;
            for (at, weight) in [(j * CELLS + i, 1.0), (j * CELLS + i - 1, 0.4), (j * CELLS + i + 1, 0.4), ((j - 1) * CELLS + i, 0.4), ((j + 1) * CELLS + i, 0.4)] {
                let [strength, x, z] = p.cells[at];
                let broad = x * side.cos() - z * side.sin();
                let hit = strength * weight * broad * broad;
                if hit > blow.0 { blow = (hit, tau, x.atan2(z)) }
                crest = crest.max(strength * weight);
            }
        }
        let w = &mut l.seen;
        w.age += 0.1;
        if !w.on {
            // Seen three times running, so a flicker of foam raises no alarm.
            w.sure = if blow.0 > 0.25 { w.sure + 1 } else { 0 };
            if w.sure >= 3 {
                // Bow or stern to it, whichever is the shorter turn.
                let (stern, bow) = (wrap(blow.2 - yaw), wrap(blow.2 + std::f32::consts::PI - yaw));
                let off = if stern.abs() < bow.abs() { stern } else { bow };
                *w = Watch { on: true, turn: if off < 0.0 { -1.0 } else { 1.0 }, ..Watch::default() };
            }
        } else {
            w.surf = w.surf.max(self.boat.surf);
            w.quiet = if blow.0 > 0.09 || self.boat.breaker > 0.09 { 0.0 } else { w.quiet + 0.1 };
        }
        l.eta = blow.1;
        l.steady = w.on && w.quiet > 0.15 && crest > 0.14;
        self.alarm = if w.on { w.turn } else { 0.0 };
        if w.on && w.quiet > 0.55 && crest <= 0.14 {
            let (surf, struck) = (w.surf, w.struck);
            w.on = false;
            self.alarm = 0.0;
            if !struck && surf > 0.2 { self.emit(Event::Dodged, surf) }
        }
    }

    /// Look up the sea for the next breaking crest, about four seconds out.
    fn watch(&mut self, time: f32) {
        let mut worst = (0.0f32, self.threat.1);
        for i in -2..=2i32 {
            let a = self.wind_dir + i as f32 * 0.35;
            for k in 1..=5 {
                let d = k as f32 * 9.0;
                let w = sea::sample(self.boat.p[0] - a.sin() * d, self.boat.p[2] - a.cos() * d, time);
                let v = breaking(&w) * (1.0 - d / 110.0);
                let to = w.flow[0].atan2(w.flow[2]);
                // Only what is coming this way.
                if v > worst.0 && wrap(to - a).abs() < 0.9 { worst = (v, to) }
            }
        }
        self.threat = if worst.0 > self.threat.0 { worst } else { (self.threat.0 + (worst.0 - self.threat.0) * 0.2, worst.1) };
    }

    /// Force on the lifeboat, where it acts on the lifeboat, where on the trawler.
    fn rope(&mut self) -> Option<(V3, V3, V3)> {
        let tow = self.tow.as_ref()?;
        if !self.hooked { self.tension = 0.0; return None }
        let (a, b) = ([0.0, 1.4, -5.6], [0.0, 2.0, tow.hull.length * 0.47]);
        let (pa, pb) = (self.boat.world(a), tow.world(b));
        let line = sub(pb, pa);
        let d = len(line);
        let dir = mul(line, 1.0 / d.max(0.1));
        let rate = dot(sub(tow.velocity_at(sub(pb, tow.p)), self.boat.velocity_at(sub(pa, self.boat.p))), dir);
        self.tension = if d > ROPE { ((d - ROPE) * 11_000.0 + rate * 9_000.0).max(0.0) } else { 0.0 };
        if self.tension > ROPE_LIMIT * self.gear.rope {
            self.hooked = false;
            self.tension = 0.0;
            self.emit(Event::Snapped, 0.0);
            return None;
        }
        Some((mul(dir, self.tension), a, b))
    }

    fn hit_rocks(&mut self) {
        let mut hurt = 0.0;
        let mut lost = false;
        for r in &self.rocks {
            for (boat, mine) in [(Some(&mut self.boat), true), (self.tow.as_mut(), false)] {
                let Some(b) = boat else { continue };
                for z in [0.36, 0.0, -0.36] {
                    let p = b.world([0.0, 0.0, z * b.hull.length]);
                    let (dx, dz) = (p[0] - r.x, p[2] - r.z);
                    let d = (dx * dx + dz * dz).sqrt().max(0.01);
                    let gap = r.r + b.hull.beam * 0.45 - d;
                    if gap <= 0.0 { continue }
                    let n = [dx / d, 0.0, dz / d];
                    let arm = sub(p, b.p);
                    let vn = dot(b.velocity_at(arm), n);
                    b.p = add(b.p, mul(n, gap));
                    if vn < 0.0 {
                        b.v = add(b.v, mul(n, -vn * 1.35));
                        b.w = add(b.w, mul(cross(arm, n), -vn * 0.012));
                        if mine { hurt = f32::max(hurt, (3.0 + vn * vn * 0.6).min(45.0)) } else if vn < -1.2 { lost = true }
                    }
                }
            }
        }
        if hurt > 0.0 && self.slam_rest <= 0.0 {
            self.slam_rest = 0.6;
            self.emit(Event::Bump, hurt);
            if self.rules { self.hurt(0, hurt) }
        }
        if lost && self.rules && self.over == Over::No { self.over = Over::Lost; self.emit(Event::Lost, 0.0) }
    }

    /// People ride the water: its own circles, a little wind drift, and the boat's side.
    fn drift(&mut self, time: f32, wind: V3) {
        let mut knocked = false;
        for s in &mut self.souls {
            if s.at != At::Water { continue }
            let w = sea::sample(s.x, s.z, time);
            let k = if s.kind == Kind::Raft { 0.028 } else { 0.012 };
            s.x += (w.flow[0] + wind[0] * k) * DT;
            s.z += (w.flow[2] + wind[2] * k) * DT;
            s.y = w.height;
            s.spin += DT * 0.2;
            let touched = shove(&self.boat, &mut s.x, &mut s.z, if s.kind == Kind::Raft { 1.7 } else { 0.5 });
            let rush = (self.boat.v[0] - w.flow[0]).hypot(self.boat.v[2] - w.flow[2]);
            if touched && rush > KNOCK && self.ran_rest <= 0.0 && self.rules && self.over == Over::No {
                s.warmth -= 0.2;
                knocked = true;
            }
        }
        self.ran_rest -= DT;
        if knocked { self.ran += 1; self.ran_rest = 3.0; self.emit(Event::Ran, self.ran as f32) }
    }

    fn float_things(&mut self, time: f32, wind: V3) {
        for f in &mut self.floaters {
            let w = sea::sample(f.x, f.z, time);
            let (ax, az) = (sea::sample(f.x + 1.5, f.z, time).height, sea::sample(f.x, f.z + 1.5, time).height);
            f.nx = (w.height - ax) / 1.5;
            f.nz = (w.height - az) / 1.5;
            let k = 1.0 - (-DT * 1.6f32).exp();
            f.vx += (w.flow[0] + wind[0] * 0.03 - f.vx) * k;
            f.vz += (w.flow[2] + wind[2] * 0.03 - f.vz) * k;
            f.x += f.vx * DT;
            f.z += f.vz * DT;
            let (x, z) = (f.x, f.z);
            shove(&self.boat, &mut f.x, &mut f.z, 0.8);
            f.vx += (f.x - x) * 6.0;
            f.vz += (f.z - z) * 6.0;
            f.y = if f.y > w.height + 0.05 { (f.y - 9.0 * DT).max(w.height) } else { w.height };
        }
    }

    fn drop(&mut self, p: V3, v: V3, life: f32) {
        self.spray[self.next_drop] = Drop { p, v, age: 0.0, life };
        self.next_drop = (self.next_drop + 1) % MAX_SPRAY;
    }

    /// A crest going to pieces against the side: a sheet of water the length of the hull, blown over the deck.
    fn burst(&mut self, v: f32) {
        let axes = self.boat.q.axes();
        let to = [self.threat.1.sin(), 0.0, self.threat.1.cos()];
        let side = if dot(to, axes[0]) > 0.0 { -1.0 } else { 1.0 };
        for _ in 0..(60.0 + 160.0 * v) as usize {
            let along = self.dice.signed() * 0.46;
            let p = self.boat.world([side * self.boat.hull.beam * 0.55, 0.3 + self.dice.unit() * 0.9, self.boat.hull.length * along]);
            let up = 3.0 + self.dice.unit() * (4.0 + 5.0 * v);
            let vel = add(mul(to, 1.0 + self.dice.unit() * 5.0), [self.dice.signed() * 1.4, up, self.dice.signed() * 1.4]);
            let life = 0.9 + self.dice.unit() * 1.1;
            self.drop(p, add(vel, mul(self.boat.v, 0.6)), life);
        }
    }

    fn throw_spray(&mut self, time: f32, wind: V3) {
        for d in &mut self.spray {
            if d.life <= 0.0 { continue }
            d.age += DT;
            if d.age > d.life { d.life = 0.0; continue }
            // Fine water: pulled down, dragged along by the wind.
            let k = DT * 0.9;
            d.v = [d.v[0] + (wind[0] - d.v[0]) * k, d.v[1] - (6.5 + d.v[1] * 0.5) * DT, d.v[2] + (wind[2] - d.v[2]) * k];
            d.p = add(d.p, mul(d.v, DT));
        }
        let axes = self.boat.q.axes();
        let ahead = dot(self.boat.v, axes[2]);
        // The bow throws water aside, harder when it drops.
        let bow = self.boat.world([0.0, -0.1, self.boat.hull.length * 0.36]);
        let bow_down = -self.boat.velocity_at(sub(bow, self.boat.p))[1];
        let near = sea::sample(bow[0], bow[2], time);
        if bow[1] < near.height + 0.7 && ahead > 3.0 {
            let force = (ahead * 0.18 + bow_down.max(0.0) * 1.5 + self.boat.slam * 0.8).min(9.0);
            let n = (force * force * 0.16) as usize;
            for i in 0..n.min(14) {
                let side = if i % 2 == 0 { 1.0 } else { -1.0 };
                let along = 0.12 + self.dice.unit() * 0.3;
                let p = self.boat.world([side * self.boat.hull.beam * 0.42, 0.1, self.boat.hull.length * along]);
                let out = 1.0 + self.dice.unit() * force * 0.55;
                let lift = 0.8 + self.dice.unit() * force * 0.62;
                let v = add(mul(self.boat.v, 0.62), add(mul(axes[0], side * out), [self.dice.signed() * 0.7, lift, self.dice.signed() * 0.7]));
                let life = 0.7 + self.dice.unit() * 0.9;
                self.drop([p[0], p[1].max(near.height - 0.2), p[2]], v, life);
            }
        }
        // Jet wash.
        if self.boat.throttle.abs() > 0.2 && self.steps % 2 == 0 {
            let p = self.boat.world([self.dice.signed() * 1.4, 0.0, -self.boat.hull.length * 0.52]);
            let v = add(mul(axes[2], -2.0 * self.boat.throttle), [self.dice.signed(), 0.8 + 1.8 * self.dice.unit() * self.boat.throttle.abs(), self.dice.signed()]);
            self.drop(p, add(v, mul(self.boat.v, 0.4)), 0.6);
        }
        // Spindrift torn off breaking crests.
        if self.wind > 11.0 {
            for _ in 0..((self.wind - 9.0) * 0.5) as usize {
                let (x, z) = (self.boat.p[0] + self.dice.signed() * 75.0, self.boat.p[2] + self.dice.signed() * 75.0);
                let w = sea::sample(x, z, time);
                if w.foam > 0.35 && w.flow[1] > -0.4 {
                    for _ in 0..3 {
                        let v = [wind[0] * 0.5 + self.dice.signed(), 0.7 + self.dice.unit() * 1.6, wind[2] * 0.5 + self.dice.signed()];
                        let life = 0.7 + self.dice.unit();
                        let (jx, jz) = (self.dice.signed(), self.dice.signed()); self.drop([x + jx, w.height + 0.1, z + jz], v, life);
                    }
                }
            }
        }
        // Surf on the rocks.
        if !self.rocks.is_empty() && self.steps % 2 == 0 {
            let i = (self.dice.unit() * self.rocks.len() as f32) as usize % self.rocks.len();
            let (rx, rz, rr) = { let r = &self.rocks[i]; (r.x, r.z, r.r) };
            if (rx - self.boat.p[0]).hypot(rz - self.boat.p[2]) < 260.0 {
                let a = self.dice.unit() * 6.283;
                let (x, z) = (rx + a.sin() * rr, rz + a.cos() * rr);
                let w = sea::sample(x, z, time);
                if w.flow[1] > 0.7 {
                    for _ in 0..8 {
                        let v = [a.sin() * 1.5 + self.dice.signed() * 1.5, w.flow[1] * (1.0 + 2.0 * self.dice.unit()), a.cos() * 1.5 + self.dice.signed() * 1.5];
                        let life = 0.8 + self.dice.unit();
                        let (jx, jz) = (self.dice.signed(), self.dice.signed()); self.drop([x + jx, w.height, z + jz], v, life);
                    }
                }
            }
        }
    }

    /// Speed over the water beside a point, the number that decides whether hands can reach.
    pub fn closing(&self, x: f32, z: f32) -> f32 {
        let w = sea::sample(x, z, self.time());
        (self.boat.v[0] - w.flow[0]).hypot(self.boat.v[2] - w.flow[2])
    }

    /// Whatever the boat has to stop for next.
    fn beside(&self) -> Option<(f32, f32, f32)> {
        if self.gate < self.gates.len() || self.burning() || self.spilling() { return None }
        let (bx, bz) = (self.boat.p[0], self.boat.p[2]);
        let nearest = self.souls.iter().filter(|s| s.at == At::Water && (s.seen || !self.ear.on)).map(|s| ((bx - s.x).hypot(bz - s.z), s)).min_by(|a, b| a.0.total_cmp(&b.0));
        if let Some((d, s)) = nearest { return Some((d, self.closing(s.x, s.z), LIFT * self.gear.hands)) }
        if self.unseen() > 0 { return None }
        if let (true, Some(t)) = (self.towing(), &self.tow) {
            if self.hooked { return None }
            let bow = t.world([0.0, 0.0, t.hull.length * 0.5]);
            return Some((len(sub(bow, self.boat.world([0.0, 0.0, -6.0]))), self.closing(bow[0], bow[2]), PASS * self.gear.hands));
        }
        self.home.map(|(x, z, r)| (((bx - x).hypot(bz - z) - r).max(0.0), len(self.boat.v), BERTH))
    }

    fn judge(&mut self) {
        let up = self.boat.q.axes()[1][1];
        self.upside_down = if up < -0.1 { self.upside_down + DT } else { 0.0 };
        if self.upside_down > 1.6 { self.over = Over::Lost; self.emit(Event::Capsized, 0.0); return }
        if self.health <= 0.0 { self.over = Over::Lost; self.emit(Event::Wrecked, 0.0); return }

        let mut coldest = 1.0f32;
        for s in &mut self.souls {
            if s.at == At::Water { s.warmth -= DT / s.limit; coldest = coldest.min(s.warmth) }
        }
        if coldest <= 0.0 { self.over = Over::Lost; self.emit(Event::Cold, 0.0); return }
        if coldest < 0.25 && !self.warned { self.warned = true; self.emit(Event::NearCold, coldest) }
        if self.limit > 0.0 && self.seconds() > self.limit { self.over = Over::Lost; self.emit(Event::Late, 0.0); return }

        let (bx, bz) = (self.boat.p[0], self.boat.p[2]);
        if self.gate < self.gates.len() {
            let g = &self.gates[self.gate];
            let (dx, dz) = (bx - g.x, bz - g.z);
            let along = dx * g.yaw.sin() + dz * g.yaw.cos();
            let across = dx * g.yaw.cos() - dz * g.yaw.sin();
            if along.abs() < 5.0 && across.abs() < g.half {
                self.gate += 1;
                let n = self.gate as f32;
                self.emit(Event::Gate, n);
            }
        }

        self.near = self.beside();
        let mut holding = false;
        let mut got = None;
        for (i, s) in self.souls.iter().enumerate() {
            if s.at != At::Water { continue }
            let reach = if s.kind == Kind::Raft { 10.0 } else { 8.5 };
            if (bx - s.x).hypot(bz - s.z) < reach && self.closing(s.x, s.z) < LIFT * self.gear.hands {
                holding = true;
                let need = if s.kind == Kind::Raft { 2.6 } else { 1.4 };
                self.hold += DT / need;
                if self.hold >= 1.0 { got = Some(i) }
                break;
            }
        }
        if let Some(i) = got {
            self.souls[i].at = At::Aboard;
            self.hold = 0.0;
            self.warned = false;
            let n = self.left() as f32;
            self.emit(Event::Pickup, n);
        }

        if let (true, Some(t)) = (self.towing(), &self.tow) {
            if !self.hooked {
                let bow = t.world([0.0, 0.0, t.hull.length * 0.5]);
                let stern = self.boat.world([0.0, 0.0, -6.0]);
                if len(sub(bow, stern)) < 24.0 && self.closing(bow[0], bow[2]) < PASS * self.gear.hands {
                    holding = true;
                    self.hold += DT / 2.0;
                    if self.hold >= 1.0 { self.hold = 0.0; self.hooked = true; self.emit(Event::Hooked, 0.0) }
                }
            }
        }

        let mut done = self.gates_done() && self.left() == 0 && !self.burning() && !self.spilling();
        if let Some((hx, hz, hr)) = self.home {
            if done {
                done = match &self.tow {
                    Some(t) if self.fire.is_none() => self.hooked && (t.p[0] - hx).hypot(t.p[2] - hz) < hr,
                    _ => {
                        if (bx - hx).hypot(bz - hz) < hr && len(self.boat.v) < BERTH { holding = true; self.hold += DT / 1.2; self.hold >= 1.0 } else { false }
                    }
                };
                if done { self.emit(Event::Home, 0.0) }
            }
        }
        if !holding { self.hold = (self.hold - DT * 0.8).max(0.0) }
        if done { self.over = Over::Won; let h = self.health; self.emit(Event::Won, h) }
    }
}

/// Keeps a small floating thing outside the lifeboat's hull.
fn shove(boat: &Boat, x: &mut f32, z: &mut f32, r: f32) -> bool {
    let axes = boat.q.axes();
    let (dx, dz) = (*x - boat.p[0], *z - boat.p[2]);
    let (side, ahead) = (dx * axes[0][0] + dz * axes[0][2], dx * axes[2][0] + dz * axes[2][2]);
    let (a, b) = (boat.hull.beam * 0.5 + r, boat.hull.length * 0.5 + r);
    let q = (side / a).powi(2) + (ahead / b).powi(2);
    if q >= 1.0 || q < 1e-6 { return false }
    let k = (1.0 / q.sqrt() - 1.0).min(0.2);
    let (ps, pa) = (side * k, ahead * k * 0.3);
    *x += axes[0][0] * ps + axes[2][0] * pa;
    *z += axes[0][2] * ps + axes[2][2] * pa;
    true
}
