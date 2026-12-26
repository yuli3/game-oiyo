//! The jobs that ask for something other than going there and stopping: a hull on fire to hold the monitor on, a slick to
//! ring with a floating barrier, and people nobody can see, whose whistle is drowned by the lifeboat's own engine.
use crate::boat::Boat;
use crate::vec::*;

/// The trawler on fire. Three seats of fire along the deck; water has to land on each until it is out.
pub struct Fire {
    /// How fiercely each burns, 0 out .. 1.
    pub flames: [f32; 3],
    /// What is left of the hull before it burns through, 1..0, and how many seconds a full fire takes.
    pub hull: f32,
    pub lasts: f32,
    /// Where the jet comes down, and whether it is on.
    pub jet: V3,
    pub on: bool,
    /// Which fire the water is landing on, -1 none.
    pub hit: i32,
    /// Heat on the lifeboat, 0..1.
    pub heat: f32,
    /// How near each cold seat is to catching again, 0..1.
    pub risk: [f32; 3],
}
/// Along the trawler's deck.
pub const SEATS: [f32; 3] = [-6.0, 0.0, 6.0];
/// How far the crew can swing the monitor off the bow, radians.
pub const SWING: f32 = 0.3;
const NEAR: f32 = 15.0;
/// Still-air reach of the jet, m. A headwind takes some of it away.
const REACH: f32 = 42.0;

pub enum Blaze { Nothing, Out(usize), Again, Lost }
/// Seconds a fire at full blaze needs to light the seat beside it again.
const LEAP: f32 = 11.0;

impl Fire {
    pub fn new(lasts: f32) -> Fire { Fire { flames: [1.0; 3], hull: 1.0, lasts, jet: [0.0; 3], on: false, hit: -1, heat: 0.0, risk: [0.0; 3] } }
    pub fn burning(&self) -> usize { self.flames.iter().filter(|f| **f > 0.0).count() }

    /// The fire the crew aims at: the one nearest the bow line.
    pub fn aim(&self, boat: &Boat, hulk: &Boat) -> Option<(usize, V3, f32, f32)> {
        let mut best: Option<(usize, V3, f32, f32)> = None;
        for (i, z) in SEATS.iter().enumerate() {
            if self.flames[i] <= 0.0 { continue }
            let p = hulk.world([0.0, 2.4, *z]);
            let (dx, dz) = (p[0] - boat.p[0], p[2] - boat.p[2]);
            let off = wrap(dx.atan2(dz) - boat.yaw());
            if best.is_none_or(|b| off.abs() < b.2.abs()) { best = Some((i, p, off, dx.hypot(dz))) }
        }
        best
    }

    pub fn reach(&self, yaw: f32, wind: V3) -> f32 { REACH + ((wind[0] * yaw.sin() + wind[2] * yaw.cos()) * 0.55).clamp(-13.0, 5.0) }

    pub fn step(&mut self, dt: f32, boat: &Boat, hulk: &Boat, wind: V3, water: f32) -> Blaze {
        self.hit = -1;
        self.on = false;
        self.heat = 0.0;
        let mut out = Blaze::Nothing;
        if let Some((i, p, off, d)) = self.aim(boat, hulk) {
            let yaw = boat.yaw();
            self.heat = ((21.0 - d) / 8.0).clamp(0.0, 1.0);
            self.on = d < 75.0 && off.abs() < 1.2;
            if self.on {
                // The crew follow the fire with the monitor as far as its stops; the deck tilting takes half of that back.
                let pitch = boat.q.axes()[2][1];
                let to = yaw + off.clamp(-SWING, SWING);
                let range = d.clamp(NEAR, self.reach(to, wind)) * (1.0 + pitch * 0.35);
                self.jet = [boat.p[0] + to.sin() * range, p[1], boat.p[2] + to.cos() * range];
                if (self.jet[0] - p[0]).hypot(self.jet[2] - p[2]) < 3.8 {
                    self.hit = i as i32;
                    self.flames[i] -= dt / 6.0 * water;
                    if self.flames[i] <= 0.0 { self.flames[i] = 0.0; out = Blaze::Out(self.burning()) }
                }
            }
        }
        // Left alone it climbs back.
        for (i, f) in self.flames.iter_mut().enumerate() { if *f > 0.0 && i as i32 != self.hit { *f = (*f + dt * 0.035).min(1.0) } }
        for i in 0..3 {
            if self.flames[i] > 0.0 { self.risk[i] = 0.0; continue }
            let beside = (if i > 0 { self.flames[i - 1] } else { 0.0 }).max(if i < 2 { self.flames[i + 1] } else { 0.0 });
            self.risk[i] = if beside > 0.85 { self.risk[i] + dt / LEAP } else { (self.risk[i] - dt * 0.1).max(0.0) };
            if self.risk[i] >= 1.0 { self.flames[i] = 0.35; out = Blaze::Again }
        }
        self.hull -= dt / self.lasts * self.flames.iter().sum::<f32>() / 3.0;
        if self.hull <= 0.0 && self.burning() > 0 { self.hull = 0.0; return Blaze::Lost }
        out
    }
}

/// Something spilled that has to be fenced in before it spreads.
pub struct Slick {
    /// Patches: x, z.
    pub blobs: Vec<[f32; 2]>,
    /// The buoy the barrier is made fast to.
    pub post: [f32; 2],
    /// The barrier on the water so far, post end first.
    pub line: Vec<[f32; 2]>,
    /// All of it, and what is still on the drum, m.
    pub length: f32,
    pub left: f32,
    pub laying: bool,
    pub closed: bool,
    /// How hard it is being dragged out, 0..1; at 1 it tears.
    pub strain: f32,
    rest: f32,
}
pub const BOOM_POINTS: usize = 200;
const STEP: f32 = 3.5;
/// Within this of the post the barrier is made fast.
const POST: f32 = 13.0;

#[derive(Clone, Copy, PartialEq)]
pub enum Boom { Nothing, Fast, Closed, Missed(usize), Torn, Short }

impl Slick {
    pub fn new(x: f32, z: f32, length: f32) -> Slick { Slick { blobs: Vec::new(), post: [x, z], line: Vec::with_capacity(BOOM_POINTS), length, left: length, laying: false, closed: false, strain: 0.0, rest: 0.0 } }
    pub fn centre(&self) -> [f32; 2] {
        let n = self.blobs.len().max(1) as f32;
        [self.blobs.iter().map(|b| b[0]).sum::<f32>() / n, self.blobs.iter().map(|b| b[1]).sum::<f32>() / n]
    }
    /// Metres from the middle to the farthest patch.
    pub fn spread(&self) -> f32 { let c = self.centre(); self.blobs.iter().map(|b| (b[0] - c[0]).hypot(b[1] - c[1])).fold(0.0, f32::max) }
    fn drop(&mut self, why: Boom) -> Boom {
        self.line.clear();
        self.laying = false;
        self.left = self.length;
        self.strain = 0.0;
        self.rest = 1.5;
        why
    }

    pub fn step(&mut self, dt: f32, boat: &Boat, wind: V3) -> Boom {
        // Everything floating goes the same way, so a ring that is closed stays closed.
        let set = [wind[0] * 0.008 * dt, wind[2] * 0.008 * dt];
        for p in self.line.iter_mut() { p[0] += set[0]; p[1] += set[1] }
        let c = self.centre();
        for b in self.blobs.iter_mut() {
            let (dx, dz) = (b[0] - c[0], b[1] - c[1]);
            let d = dx.hypot(dz).max(0.1);
            let creep = if self.closed { 0.0 } else { 0.05 * dt };
            b[0] += set[0] + dx / d * creep;
            b[1] += set[1] + dz / d * creep;
        }
        if self.closed { return Boom::Nothing }
        self.rest -= dt;
        let stern = boat.world([0.0, 0.0, -6.8]);
        let at = [stern[0], stern[2]];
        let home = |p: [f32; 2]| (boat.p[0] - p[0]).hypot(boat.p[2] - p[1]);
        if !self.laying {
            if self.rest <= 0.0 && home(self.post) < POST { self.laying = true; self.line.push(self.post); self.line.push(at); return Boom::Fast }
            return Boom::Nothing;
        }
        let speed = boat.v[0].hypot(boat.v[2]);
        // The first stretch gives: whoever arrives at speed sees the pull and has time to slow down.
        let most = if self.length - self.left < 65.0 { 0.92 } else { 1.35 };
        self.strain += (((speed - 5.5) / 4.3).clamp(0.0, most) - self.strain) * dt * 1.1;
        if self.strain >= 1.0 { return self.drop(Boom::Torn) }
        let last = self.line[self.line.len() - 1];
        let run = (at[0] - last[0]).hypot(at[1] - last[1]);
        if run >= STEP {
            self.left -= run;
            // Crossing what is already laid closes the ring there; so does coming back to the post.
            let n = self.line.len();
            let cut = (1..n.saturating_sub(6)).find(|&i| crosses(self.line[i - 1], self.line[i], last, at));
            self.line.push(at);
            // A loop round nothing much is only a kink; carry on.
            if let Some(i) = cut { if self.missed(i - 1) == 0 { return self.close(i - 1) } }
            if self.left <= 0.0 || self.line.len() >= BOOM_POINTS { return self.drop(Boom::Short) }
        }
        if self.length - self.left > 70.0 && home(self.line[0]) < POST { return self.close(0) }
        Boom::Nothing
    }

    fn missed(&self, from: usize) -> usize { let ring = &self.line[from..]; self.blobs.iter().filter(|b| !inside(ring, **b)).count() }
    fn close(&mut self, from: usize) -> Boom {
        let missed = self.missed(from);
        if missed > 0 { return self.drop(Boom::Missed(missed)) }
        self.closed = true;
        self.laying = false;
        self.strain = 0.0;
        Boom::Closed
    }
}

fn crosses(a: [f32; 2], b: [f32; 2], c: [f32; 2], d: [f32; 2]) -> bool {
    let side = |p: [f32; 2], q: [f32; 2], r: [f32; 2]| (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]);
    side(a, b, c) * side(a, b, d) < 0.0 && side(c, d, a) * side(c, d, b) < 0.0
}
fn inside(ring: &[[f32; 2]], p: [f32; 2]) -> bool {
    let mut odd = false;
    for i in 0..ring.len() {
        let (a, b) = (ring[i], ring[(i + 1) % ring.len()]);
        if (a[1] > p[1]) != (b[1] > p[1]) && p[0] < (b[0] - a[0]) * (p[1] - a[1]) / (b[1] - a[1]) + a[0] { odd = !odd }
    }
    odd
}

/// Listening for people nobody can see.
#[derive(Default)]
pub struct Ear {
    pub on: bool,
    next: f32,
    calls: u32,
    /// The last whistle heard: where from (bearing), how far, how long ago, and where the boat was.
    pub to: f32,
    pub far: f32,
    pub age: f32,
    pub from: [f32; 2],
    pub quiet: bool,
}
/// The engine has to be below this for a whistle to carry.
pub const HUSH: f32 = 0.2;
/// They come into sight this near.
pub const SIGHT: f32 = 46.0;
const EVERY: f32 = 3.4;

impl Ear {
    pub fn new() -> Ear { Ear { on: true, next: 2.0, age: 99.0, ..Ear::default() } }
    /// `nearest` is the closest unseen person. True when a whistle is heard.
    pub fn step(&mut self, dt: f32, boat: &Boat, nearest: Option<(f32, f32)>) -> bool {
        self.age += dt;
        self.quiet = boat.throttle.abs() < HUSH;
        self.next -= dt;
        // Go quiet and the next one comes soon.
        if !self.quiet { self.next = self.next.max(0.9) }
        let Some((x, z)) = nearest else { return false };
        if self.next > 0.0 { return false }
        self.next = EVERY;
        self.calls += 1;
        let (dx, dz) = (x - boat.p[0], z - boat.p[2]);
        self.far = dx.hypot(dz);
        // The farther off, the vaguer; no two calls err the same way.
        let miss = (self.calls as f32 * 2.399).sin() * (self.far / 1100.0).min(0.3);
        self.to = wrap(dx.atan2(dz) + miss);
        self.age = 0.0;
        self.from = [boat.p[0], boat.p[2]];
        true
    }
}
