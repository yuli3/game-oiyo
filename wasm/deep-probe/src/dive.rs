//! One dive: the probe in the water and the rules of the job. Fixed steps of 1/60 s.
use crate::abyss;
use crate::plan::{Kind, Plan, SURVEY_CELL, SURVEY_CELLS};
use crate::vec::{add, ahead, dot, flat, len, mul, sub, wrap, Dice, V3};

pub const DT: f32 = 1.0 / 60.0;
/// The probe is about three metres long; it touches rock inside this radius.
pub const RADIUS: f32 = 1.3;
const THRUST: f32 = 1.25;
const ASTERN: f32 = 0.55;
const LIFT: f32 = 0.7;
const DRAG: f32 = 0.13;
const DRAG_UP: f32 = 0.2;
const TURN: f32 = 0.95;
/// Hovering: slower than this over the ground counts as holding still.
pub const HOLD_SPEED: f32 = 1.0;
pub const PING_COST: f32 = 6.0;
pub const PING_WAIT: f32 = 3.0;
const STING: f32 = 0.04;

#[derive(Clone, Copy, PartialEq, Eq)]
pub enum Phase { Diving = 0, Won = 1, Crushed = 2, Flat = 3 }

pub mod ev {
    pub const SAMPLE: u32 = 1;
    pub const PHOTO: u32 = 2;
    pub const RING: u32 = 3;
    pub const FOUND: u32 = 4;
    pub const ECHO: u32 = 5;
    pub const GOT: u32 = 6;
    pub const SENSOR: u32 = 7;
    pub const BUMP: u32 = 8;
    pub const STING: u32 = 9;
    pub const HOT: u32 = 10;
    pub const CREAK: u32 = 11;
    pub const ALL_DONE: u32 = 12;
    pub const WON: u32 = 13;
    pub const CRUSHED: u32 = 14;
    pub const FLAT: u32 = 15;
    pub const PING: u32 = 16;
    pub const LOW: u32 = 17;
    pub const MISSED_RING: u32 = 18;
    pub const SCARED: u32 = 19;
    pub const NOTHING: u32 = 20;
    pub const HOOK: u32 = 21;
    pub const DROP: u32 = 22;
    pub const DELIVER: u32 = 23;
    pub const CAUGHT: u32 = 24;
    pub const KNOCK: u32 = 25;
    pub const SURVEYED: u32 = 26;
    pub const CELL: u32 = 27;
}

/// Cable length for a towed crate, metres; how much it weighs in water (m/s² it sinks at); its share of the pull.
pub const ROPE: f32 = 3.5;
const CRATE_SINK: f32 = 0.9;
const CRATE_MASS: f32 = 0.7;
const ROPE_PULL: f32 = 0.45;
/// A drifter only lets itself be caught by a probe moving with it, slower than this relative to it.
pub const CATCH_SPEED: f32 = 1.7;
/// Surveying: no higher than this over the floor, no faster than this.
pub const SURVEY_HEIGHT: f32 = 6.5;
pub const SURVEY_SPEED: f32 = 2.8;

#[derive(Clone, Copy)]
pub struct Job {
    pub kind: Kind,
    pub at: V3,
    pub extra: f32,
    pub done: bool,
    pub hold: f32,
    /// Rings passed; for a beacon, whether sonar has shown it; for a crate, whether it is hooked; for a survey, the
    /// cells mapped as bits; for a drifter, when it last bounced off.
    pub count: f32,
    /// A crate's or a drifter's velocity.
    pub vel: V3,
    /// Where it started (a drifter keeps within reach of it).
    pub home: V3,
}

pub struct Dive {
    pub plan: Plan,
    pub steps: u32,
    pub pos: V3,
    pub vel: V3,
    pub yaw: f32,
    pub spin: f32,
    pub pitch: f32,
    pub roll: f32,
    pub battery: f32,
    pub hull: f32,
    pub phase: Phase,
    pub jobs: Vec<Job>,
    pub water: V3,
    pub heat: f32,
    pub creak: f32,
    pub silt: f32,
    pub ping_age: f32,
    pub ping_wait: f32,
    pub echo: f32,
    pub echo_age: f32,
    pub sting_wait: f32,
    pub holding: i32,
    pub thrust: f32,
    pub aim: f32,
    pub lost_rock: f32,
    pub lost_heat: f32,
    pub lost_deep: f32,
    pub stung: u32,
    pub pings: u32,
    pub home_hold: f32,
    /// The towed crate's tug on the probe last step, m/s².
    pub pull: V3,
    pub drops: u32,
    low_said: u8,
    creak_said: f32,
    hot_said: f32,
    scare_said: f32,
    pub events: Vec<(u32, f32)>,
    dice: Dice,
}

impl Dive {
    pub fn new(plan: Plan) -> Dive {
        unsafe {
            abyss::life_reset(plan.fish, plan.jellies, plan.seed ^ plan.index as u32);
            for b in &plan.bigs { abyss::life_big(b[0], b[1], b[2], b[3], b[4], b[5], b[6]) }
        }
        let jobs = plan.tasks.iter().map(|t| Job { kind: t.kind, at: t.at, extra: t.extra, done: false, hold: 0.0, count: 0.0, vel: [0.0; 3], home: t.at }).collect();
        let lift = plan.lift;
        // Point the probe at the first job, so the start already faces the work.
        let first = plan.tasks.first().map(|t| t.at).unwrap_or([0.0, 0.0, 10.0]);
        let yaw = (first[0] - lift[0]).atan2(first[2] - lift[2]);
        let battery = plan.battery;
        let seed = plan.seed;
        let mut d = Dive {
            plan, steps: 0, pos: [lift[0], lift[1] - 1.5, lift[2]], vel: [0.0; 3], yaw, spin: 0.0, pitch: 0.0, roll: 0.0, battery, hull: 100.0,
            phase: Phase::Diving, jobs, water: [0.0; 3], heat: 0.0, creak: 0.0, silt: 0.0, ping_age: 99.0, ping_wait: 0.0, echo: f32::NAN, echo_age: 99.0,
            sting_wait: 0.0, holding: -1, thrust: 0.0, aim: 0.0, lost_rock: 0.0, lost_heat: 0.0, lost_deep: 0.0, stung: 0, pings: 0, home_hold: 0.0, pull: [0.0; 3], drops: 0,
            low_said: 0, creak_said: 0.0, hot_said: 0.0, scare_said: 0.0, events: Vec::new(), dice: Dice::new(seed ^ 0x5eed),
        };
        unsafe { abyss::life_step(0.0, 0.0, d.pos[0], d.pos[1], d.pos[2], 0.0, 0.0, 0.0) };
        d.water = abyss::current(d.pos, 0.0);
        d
    }

    pub fn time(&self) -> f32 { self.steps as f32 * DT }
    pub fn depth(&self) -> f32 { -self.pos[1] }
    pub fn done(&self) -> usize { self.jobs.iter().filter(|j| j.done).count() }
    pub fn all_done(&self) -> bool { self.jobs.iter().all(|j| j.done) }
    pub fn speed(&self) -> f32 { len(self.vel) }
    fn say(&mut self, e: u32, v: f32) { if self.events.len() < 32 { self.events.push((e, v)) } }

    /// Send a sonar pulse. Shows hidden instruments in range, and a rough bearing to ones farther off.
    pub fn ping(&mut self) {
        if self.phase != Phase::Diving || self.ping_wait > 0.0 { return }
        self.ping_wait = PING_WAIT;
        self.ping_age = 0.0;
        self.battery -= PING_COST;
        self.pings += 1;
        self.say(ev::PING, 0.0);
        let range = self.plan.sonar;
        let mut nearest: Option<(f32, V3)> = None;
        let mut found = 0;
        for i in 0..self.jobs.len() {
            let j = self.jobs[i];
            if j.kind != Kind::Beacon || j.done || j.count > 0.0 { continue }
            let d = len(sub(j.at, self.pos));
            if d <= range { self.jobs[i].count = 1.0; found += 1; self.say(ev::FOUND, d) }
            else if d <= range * 2.5 && nearest.map_or(true, |n| d < n.0) { nearest = Some((d, j.at)) }
        }
        if found == 0 {
            if let Some((d, at)) = nearest {
                // A faint echo: the bearing is off by more the farther it comes from.
                let spread = 0.12 + 0.2 * (d / (range * 2.5));
                self.echo = wrap((at[0] - self.pos[0]).atan2(at[2] - self.pos[2]) + self.dice.signed() * spread);
                self.echo_age = 0.0;
                self.say(ev::ECHO, d);
            } else if self.jobs.iter().any(|j| j.kind == Kind::Beacon && !j.done && j.count == 0.0) {
                self.say(ev::NOTHING, 0.0);
            }
        }
    }

    /// Whether a crate hangs on the cable now.
    pub fn towing(&self) -> bool { self.jobs.iter().any(|j| j.kind == Kind::Tow && !j.done && j.count > 0.0) }

    /// Crates: a hooked one swings on its cable and tugs the probe; a loose one sinks to the floor. Returns the tug.
    fn cable(&mut self, t: f32) -> V3 {
        let mut tug = [0.0; 3];
        for i in 0..self.jobs.len() {
            let mut j = self.jobs[i];
            if j.kind != Kind::Tow || j.done { continue }
            let water = abyss::current(j.at, t);
            let rel = sub(j.vel, water);
            let mut acc = mul(rel, -0.6 * len(rel));
            acc[1] -= CRATE_SINK;
            if j.count > 0.0 {
                let r = sub(j.at, self.pos);
                let l = len(r).max(1e-3);
                if l > ROPE {
                    let dir = mul(r, 1.0 / l);
                    let closing = dot(sub(j.vel, self.vel), dir);
                    let tension = (9.0 * (l - ROPE) + 2.5 * closing).max(0.0);
                    acc = sub(acc, mul(dir, tension / CRATE_MASS));
                    tug = add(tug, mul(dir, tension * ROPE_PULL));
                }
            }
            j.vel = add(j.vel, mul(acc, DT));
            j.at = add(j.at, mul(j.vel, DT));
            let g = abyss::ground(j.at[0], j.at[2]) + 0.45;
            if j.at[1] < g {
                j.at[1] = g;
                j.vel[1] = j.vel[1].max(0.0);
                j.vel[0] *= 0.9;
                j.vel[2] *= 0.9;
            }
            self.jobs[i] = j;
        }
        self.pull = tug;
        tug
    }

    /// Drifters: carried by the current, wandering, never far from where they started.
    fn drift(&mut self, t: f32) {
        let pace = 0.5 + 0.6 * self.plan.index as f32 / 29.0;
        let floor_limit = -(self.plan.rating - 6.0);
        for i in 0..self.jobs.len() {
            let mut j = self.jobs[i];
            if j.kind != Kind::Float || j.done { continue }
            let head = j.extra + 0.9 * (t * 0.11 + i as f32 * 1.7).sin();
            let water = abyss::current(j.at, t);
            let mut want = add(mul(water, 0.7), [head.sin() * pace, 0.0, head.cos() * pace]);
            let off = sub(j.home, j.at);
            let far = flat(off);
            if far > 20.0 { let k = (far - 20.0) * 0.12; want[0] += off[0] / far * k; want[2] += off[2] / far * k }
            let bob = j.home[1] + 2.0 * (t * 0.35 + i as f32).sin();
            let low = abyss::ground(j.at[0], j.at[2]) + 3.0;
            want[1] = (bob.max(low).max(floor_limit) - j.at[1]) * 0.4;
            j.vel = add(j.vel, mul(sub(want, j.vel), DT / 1.5));
            j.at = add(j.at, mul(j.vel, DT));
            let s = abyss::site() * 0.78;
            for k in [0, 2] { if j.at[k].abs() > s { j.at[k] = s.copysign(j.at[k]); j.vel[k] *= -0.5 } }
            self.jobs[i] = j;
        }
    }

    /// One step. ahead: -1..1 (astern..ahead), turn: -1..1 (+ to the right), rise: -1..1 (+ up).
    pub fn step(&mut self, ahead_in: f32, turn_in: f32, rise_in: f32) {
        if self.phase != Phase::Diving {
            // After the end the probe drifts and the animals go on.
            self.steps += 1;
            self.vel = mul(self.vel, 0.98);
            self.pos = add(self.pos, mul(self.vel, DT));
            let t = self.time();
            unsafe { abyss::life_step(DT, t, self.pos[0], self.pos[1], self.pos[2], 0.0, 0.0, 0.0) };
            return;
        }
        let a = ahead_in.clamp(-1.0, 1.0);
        let turn = turn_in.clamp(-1.0, 1.0);
        let rise = rise_in.clamp(-1.0, 1.0);
        let t = self.time();
        self.steps += 1;

        // Turning: the yaw rate eases toward what the stick asks.
        self.spin += (-turn * TURN - self.spin) * (DT / 0.35);
        self.yaw = wrap(self.yaw + self.spin * DT);
        let fwd = ahead(self.yaw);
        self.water = abyss::current(self.pos, t);
        let rel = sub(self.vel, self.water);
        let push = if a >= 0.0 { a * THRUST } else { a * ASTERN };
        let mut acc = mul(fwd, push);
        acc[1] += rise * LIFT + self.plan.trim;
        // Drag against the water, not the ground: a current carries the probe along.
        let hr = flat(rel);
        acc[0] -= DRAG * hr * rel[0];
        acc[2] -= DRAG * hr * rel[2];
        acc[1] -= DRAG_UP * rel[1].abs() * rel[1];
        // A little side drag keeps the probe from skating sideways.
        let side = [fwd[2], 0.0, -fwd[0]];
        let slip = dot(rel, side);
        acc = sub(acc, mul(side, slip * 0.6));
        acc = add(acc, self.cable(t));
        self.vel = add(self.vel, mul(acc, DT));
        let before = self.pos;
        self.pos = add(self.pos, mul(self.vel, DT));

        // The edge of the site and the surface far above are walls too.
        let s = abyss::site() * 0.86;
        for k in [0, 2] { if self.pos[k].abs() > s { self.pos[k] = s.copysign(self.pos[k]); self.vel[k] *= -0.2 } }
        let ceiling = self.plan.lift[1] + 90.0;
        if self.pos[1] > ceiling { self.pos[1] = ceiling; self.vel[1] = self.vel[1].min(0.0) }

        // Rock: push out, lose what pressed into it, and pay for a hard knock.
        let (clear, n) = abyss::clear(self.pos);
        if clear < RADIUS {
            self.pos = add(self.pos, mul(n, RADIUS - clear));
            let into = -dot(self.vel, n);
            if into > 0.0 {
                self.vel = add(self.vel, mul(n, into * 1.15));
                if into > 0.9 {
                    let hurt = (into - 0.9) * 13.0;
                    self.hull -= hurt;
                    self.lost_rock += hurt;
                    self.say(ev::BUMP, into);
                    // A hard knock shakes a towed crate off its hook.
                    if into > 1.5 {
                        if let Some(i) = self.jobs.iter().position(|j| j.kind == Kind::Tow && !j.done && j.count > 0.0) {
                            self.jobs[i].count = 0.0;
                            self.jobs[i].hold = 0.0;
                            self.drops += 1;
                            self.say(ev::DROP, i as f32);
                        }
                    }
                }
            }
            if n[1] > 0.6 { self.silt = 1.0 }
            self.vel = mul(self.vel, 0.985);
        }

        // Pressure below the rating.
        let depth = self.depth();
        self.creak = ((depth - (self.plan.rating - 15.0)) / 15.0).clamp(0.0, 1.5);
        if depth > self.plan.rating {
            let hurt = (2.0 + (depth - self.plan.rating) * 0.6) * DT;
            self.hull -= hurt;
            self.lost_deep += hurt;
        }
        if self.creak > 0.0 && t - self.creak_said > 4.0 { self.creak_said = t; self.say(ev::CREAK, self.creak) }

        // Heat in a vent's plume.
        self.heat = 0.0;
        for v in abyss::vents().chunks(5) {
            let r = (self.pos[0] - v[0]).hypot(self.pos[2] - v[1]);
            let h = self.pos[1] - v[3];
            if r < 3.0 && h > -2.0 && h < 22.0 { self.heat = self.heat.max(v[4] * self.plan.vent_power * (1.0 - r / 3.0) * (1.0 - h.max(0.0) / 22.0)) }
        }
        if self.heat > 0.0 {
            let hurt = self.heat * 16.0 * DT;
            self.hull -= hurt;
            self.lost_heat += hurt;
            if t - self.hot_said > 2.5 { self.hot_said = t; self.say(ev::HOT, self.heat) }
        }

        // Jellyfish sting the electrics.
        self.sting_wait = (self.sting_wait - DT).max(0.0);
        if self.sting_wait == 0.0 {
            let p = self.pos;
            if abyss::jellies().chunks(5).any(|j| len(sub([j[0], j[1], j[2]], p)) < j[3] * 1.1 + RADIUS) {
                self.battery -= self.plan.battery * STING;
                self.stung += 1;
                self.sting_wait = 1.5;
                self.say(ev::STING, 0.0);
            }
        }

        // The battery.
        self.thrust = (a.abs() * 0.8 + rise.abs() * 0.5 + turn.abs() * 0.15).min(1.0);
        self.battery -= (1.0 + 1.6 * self.thrust) * DT;
        let share = self.battery / self.plan.battery;
        if share < 0.2 && self.low_said == 0 { self.low_said = 1; self.say(ev::LOW, 0.2) }
        if share < 0.1 && self.low_said == 1 { self.low_said = 2; self.say(ev::LOW, 0.1) }

        self.ping_age += DT;
        self.ping_wait = (self.ping_wait - DT).max(0.0);
        self.echo_age += DT;
        self.silt = (self.silt - DT / 6.0).max(0.0);

        // The look of the probe: it noses down when diving and leans into turns.
        let want_pitch = (self.vel[1] * 0.25).clamp(-0.35, 0.35) - a * 0.05;
        self.pitch += (want_pitch - self.pitch) * (DT / 0.5);
        self.roll += ((self.spin * 0.35).clamp(-0.3, 0.3) - self.roll) * (DT / 0.4);

        unsafe { abyss::life_step(DT, t, self.pos[0], self.pos[1], self.pos[2], self.vel[0], self.vel[1], self.vel[2]) };
        self.drift(t);
        self.work(before);

        if self.hull <= 0.0 { self.hull = 0.0; self.phase = Phase::Crushed; self.say(ev::CRUSHED, 0.0) }
        else if self.battery <= 0.0 { self.battery = 0.0; self.phase = Phase::Flat; self.say(ev::FLAT, 0.0) }
    }

    /// The jobs and the lift.
    fn work(&mut self, before: V3) {
        let still = len(self.vel) < HOLD_SPEED;
        let fwd = ahead(self.yaw);
        self.holding = -1;
        self.aim = 0.0;
        let had = self.all_done();
        for i in 0..self.jobs.len() {
            let mut j = self.jobs[i];
            if j.done { continue }
            match j.kind {
                Kind::Sample | Kind::Sensor | Kind::Beacon => {
                    let reach = match j.kind { Kind::Sample => 3.2, Kind::Sensor => 3.4, _ => 3.5 };
                    let need = match j.kind { Kind::Sample => 1.2, Kind::Sensor => 2.0, _ => 1.5 };
                    let shown = j.kind != Kind::Beacon || j.count > 0.0;
                    if shown && len(sub(j.at, self.pos)) < reach + RADIUS && still {
                        j.hold += DT / need;
                        self.holding = i as i32;
                    } else { j.hold = (j.hold - DT).max(0.0) }
                    if j.hold >= 1.0 {
                        j.done = true;
                        j.hold = 1.0;
                        let e = match j.kind { Kind::Sample => ev::SAMPLE, Kind::Sensor => ev::SENSOR, _ => ev::GOT };
                        self.say(e, i as f32);
                    }
                }
                Kind::Photo => {
                    let b = abyss::bigs();
                    let k = j.extra as usize * 6;
                    if k + 6 <= b.len() {
                        let at = [b[k], b[k + 1], b[k + 2]];
                        j.at = at;
                        let to = sub(at, self.pos);
                        let d = len(to);
                        let reach = 14.0_f32.min(if self.plan.zone == 0 { 14.0 } else { self.plan.lamps * 0.75 });
                        let level = (to[0] * fwd[0] + to[2] * fwd[2]) / flat(to).max(1e-3);
                        let tilt = (to[1] / d.max(1e-3)).abs();
                        let framed = d < reach && level > 0.87 && tilt < 0.55;
                        self.aim = self.aim.max(if d < reach * 1.6 { (level - 0.5).max(0.0) * 2.0 * (1.0 - (d / (reach * 1.6))).max(0.0) } else { 0.0 });
                        if framed { j.hold += DT / 1.6; self.holding = i as i32 } else { j.hold = (j.hold - DT * 0.7).max(0.0) }
                        let t = self.time();
                        if d < 9.0 && self.speed() > 1.6 && t - self.scare_said > 5.0 { self.scare_said = t; self.say(ev::SCARED, i as f32) }
                        if j.hold >= 1.0 { j.done = true; j.hold = 1.0; self.say(ev::PHOTO, i as f32) }
                    }
                }
                Kind::Survey => {
                    let half = SURVEY_CELL * SURVEY_CELLS as f32 * 0.5;
                    let cx = ((self.pos[0] - (j.at[0] - half)) / SURVEY_CELL).floor();
                    let cz = ((self.pos[2] - (j.at[2] - half)) / SURVEY_CELL).floor();
                    let n = SURVEY_CELLS as f32;
                    let low = self.pos[1] - abyss::ground(self.pos[0], self.pos[2]) < SURVEY_HEIGHT;
                    if cx >= 0.0 && cz >= 0.0 && cx < n && cz < n && low && self.speed() < SURVEY_SPEED {
                        let bit = 1u32 << (cz as u32 * SURVEY_CELLS as u32 + cx as u32);
                        let mut mask = j.count as u32;
                        if mask & bit == 0 {
                            mask |= bit;
                            j.count = mask as f32;
                            self.say(ev::CELL, mask.count_ones() as f32);
                        }
                        self.holding = i as i32;
                    }
                    let got = (j.count as u32).count_ones() as f32;
                    j.hold = (got / j.extra).min(1.0);
                    if got >= j.extra { j.done = true; j.hold = 1.0; self.say(ev::SURVEYED, i as f32) }
                }
                Kind::Float => {
                    let to = sub(j.at, self.pos);
                    let d = len(to);
                    if d < 2.0 + RADIUS {
                        let rel = len(sub(self.vel, j.vel));
                        let t = self.time();
                        if rel < CATCH_SPEED { j.done = true; j.hold = 1.0; self.say(ev::CAUGHT, i as f32) }
                        else if t - j.count > 1.0 {
                            // Too fast: it bounces away along the line of the hit.
                            j.count = t;
                            let dir = mul(to, 1.0 / d.max(0.1));
                            j.vel = add(j.vel, mul(dir, 1.2 + rel * 0.5));
                            self.say(ev::KNOCK, rel);
                        }
                    }
                }
                Kind::Tow => {
                    if j.count == 0.0 {
                        if len(sub(j.at, self.pos)) < 3.4 + RADIUS && still {
                            j.hold += DT / 1.0;
                            self.holding = i as i32;
                        } else { j.hold = (j.hold - DT).max(0.0) }
                        if j.hold >= 1.0 { j.count = 1.0; j.hold = 0.0; self.say(ev::HOOK, i as f32) }
                    } else {
                        let lift = self.plan.lift;
                        let near_lift = flat([j.at[0] - lift[0], 0.0, j.at[2] - lift[2]]) < 4.5 && flat([self.pos[0] - lift[0], 0.0, self.pos[2] - lift[2]]) < 5.0;
                        if near_lift && still { j.hold += DT / 1.0; self.holding = i as i32 } else { j.hold = (j.hold - DT).max(0.0) }
                        if j.hold >= 1.0 {
                            j.done = true;
                            j.hold = 1.0;
                            j.vel = [0.0; 3];
                            j.at = [lift[0], lift[1] - 0.6, lift[2]];
                            self.say(ev::DELIVER, i as f32);
                        }
                    }
                }
                Kind::Rings => {
                    let start = self.ring_start(i);
                    let next = start + j.count as usize;
                    if let Some(r) = self.plan.rings.get(next).copied() {
                        let c = [r[0], r[1], r[2]];
                        let n = ahead(r[3]);
                        let s0 = dot(sub(before, c), n);
                        let s1 = dot(sub(self.pos, c), n);
                        if s0 < 0.0 && s1 >= 0.0 {
                            let f = s0 / (s0 - s1);
                            let hit = add(before, mul(sub(self.pos, before), f));
                            if len(sub(hit, c)) <= self.plan.ring_radius {
                                j.count += 1.0;
                                self.say(ev::RING, j.count);
                                if j.count >= j.extra { j.done = true; j.hold = 1.0 } else { j.at = { let r = self.plan.rings[next + 1]; [r[0], r[1], r[2]] } }
                            } else if len(sub(hit, c)) < self.plan.ring_radius * 2.5 { self.say(ev::MISSED_RING, 0.0) }
                        }
                        j.hold = j.count / j.extra;
                    }
                }
            }
            self.jobs[i] = j;
        }
        if !had && self.all_done() { self.say(ev::ALL_DONE, 0.0) }
        if self.all_done() {
            let lift = self.plan.lift;
            if len(sub(lift, self.pos)) < 3.5 + RADIUS && still {
                self.home_hold += DT / 1.2;
                self.holding = self.jobs.len() as i32;
            } else { self.home_hold = (self.home_hold - DT).max(0.0) }
            if self.home_hold >= 1.0 { self.phase = Phase::Won; self.say(ev::WON, self.hull) }
        }
    }

    /// Index of a ring job's first ring in the plan's list.
    pub fn ring_start(&self, job: usize) -> usize {
        self.jobs[..job].iter().filter(|j| j.kind == Kind::Rings).map(|j| j.extra as usize).sum()
    }

    /// Stars: one each for beating the par time, a sound hull and a battery to spare; coming home earns at least one.
    pub fn stars(&self) -> u32 {
        if self.phase != Phase::Won { return 0 }
        let met = (self.time() <= self.plan.par) as u32 + (self.hull >= 70.0) as u32 + (self.battery / self.plan.battery >= 0.25) as u32;
        met.max(1)
    }
}
