//! The dive planner. Thirty dives in five layers of the ocean; every dive is drawn fresh from a seed, so the floor,
//! the jobs, where they lie and the trouble on the way are different each time. What a dive number fixes is how hard
//! it may be: deeper water, stronger current, more jellyfish and vents, thicker murk, a hull rated closer to the
//! floor, more jobs farther apart and a battery with less to spare.
use crate::abyss;
use crate::vec::{flat, Dice, V3};

pub const STAGES: usize = 30;
pub const PER_ZONE: usize = 6;
pub const MAX_TASKS: usize = 6;
pub const MAX_RINGS: usize = 7;

/// The five layers: shallowest and deepest floor of each, metres.
pub const ZONES: [(f32, f32); 5] = [(60.0, 190.0), (320.0, 950.0), (1200.0, 3600.0), (4100.0, 5900.0), (6400.0, 10900.0)];

#[derive(Clone, Copy, PartialEq, Eq, Debug)]
pub enum Kind {
    /// Pick up a rock, a nodule or a shell from the floor.
    Sample = 1,
    /// Hold a large animal in the camera, lit and close.
    Photo = 2,
    /// Fly a survey line through numbered rings, in order.
    Rings = 3,
    /// Find a lost instrument that only shows up on sonar, and bring it back.
    Beacon = 4,
    /// Set a temperature sensor beside a hot vent, without cooking in its plume.
    Sensor = 5,
    /// Sweep a square of floor low and slow, so the sonar maps most of its cells.
    Survey = 6,
    /// Catch a broken drifter that the current carries away; come alongside at its own speed, or it bounces off.
    Float = 7,
    /// Hook a heavy crate and haul it on a cable to the lift; it swings, drags the probe down, and a hard knock drops it.
    Tow = 8,
}

/// Survey squares: cells per side and the size of one cell, metres.
pub const SURVEY_CELLS: usize = 4;
pub const SURVEY_CELL: f32 = 4.0;
/// The dive in which each kind of job first turns up. Later kinds open later layers.
const UNLOCK: [(Kind, usize); 8] = [
    (Kind::Sample, 0), (Kind::Photo, 0), (Kind::Rings, 0), (Kind::Survey, 3), (Kind::Beacon, 6), (Kind::Float, 9), (Kind::Sensor, 12), (Kind::Tow, 18),
];

/// Things that make one dive unlike another, beyond the floor itself.
pub mod quirk {
    pub const STRONG_CURRENT: u32 = 1;
    pub const SNOW_STORM: u32 = 2;
    pub const OLD_BATTERY: u32 = 3;
    pub const WEAK_SONAR: u32 = 4;
    pub const JELLY_BLOOM: u32 = 5;
    pub const ANGRY_VENTS: u32 = 6;
    pub const HEAVY: u32 = 7;
    pub const DIM_LAMPS: u32 = 8;
    pub const CALM: u32 = 9;
    pub const FRESH_BATTERY: u32 = 10;
}

#[derive(Clone, Copy)]
pub struct Task {
    pub kind: Kind,
    pub at: V3,
    /// Rings: how many; Photo: which animal; Sensor: which vent; Survey: cells needed; Float: first heading; others 0.
    pub extra: f32,
}

#[derive(Clone)]
pub struct Plan {
    pub index: usize,
    pub seed: u32,
    pub zone: usize,
    /// Depth of the floor at the lift, metres.
    pub base: f32,
    pub relief: f32,
    pub canyon: f32,
    pub rough: f32,
    pub spires: i32,
    pub vents: i32,
    pub cur_dir: f32,
    pub current: f32,
    pub swirl: f32,
    pub gust: f32,
    pub fish: i32,
    pub jellies: i32,
    /// Depth the hull is rated for; below it the hull gives.
    pub rating: f32,
    /// Battery, in seconds of idling (the lamps and air alone).
    pub battery: f32,
    /// Seconds for the time star: a steady pilot's route plus room to look around.
    pub par: f32,
    /// How far you can see in the murk, and how far the lamps reach, metres.
    pub murk: f32,
    pub lamps: f32,
    pub sonar: f32,
    /// Vertical pull when the thrusters are idle, m/s² (negative sinks).
    pub trim: f32,
    pub vent_power: f32,
    pub quirks: [u32; 2],
    pub lift: V3,
    pub tasks: Vec<Task>,
    pub rings: Vec<[f32; 4]>,
    pub ring_radius: f32,
    /// Photo animals: x y z roam speed shy kind.
    pub bigs: Vec<[f32; 7]>,
}

/// Large animals per layer, two each; the index is the species id the page names.
const SPECIES: [[u32; 2]; 5] = [[0, 1], [2, 3], [4, 5], [6, 7], [8, 9]];
/// Cruising speed (m/s) of each species, and how quickly it spooks (multiplier on the shy distance).
const SPECIES_MOTION: [(f32, f32); 10] = [(1.1, 1.0), (1.5, 1.2), (0.7, 0.8), (0.9, 1.3), (0.5, 0.9), (0.6, 1.1), (0.25, 0.7), (0.0, 0.6), (0.7, 1.2), (1.0, 1.5)];

fn lerp(a: f32, b: f32, t: f32) -> f32 { a + (b - a) * t }

/// Whether a floor point is fine for a job: inside the site, not too steep, above the hull's limit.
fn good_spot(x: f32, z: f32, rating: f32) -> bool {
    let s = abyss::site() * 0.7;
    if x.abs() > s || z.abs() > s { return false }
    let y = abyss::floor(x, z);
    if -y > rating - 6.0 { return false }
    if abyss::ground(x, z) > y + 0.5 { return false }
    for v in abyss::vents().chunks(5) { if (x - v[0]).hypot(z - v[1]) < 6.0 { return false } }
    for p in abyss::spires().chunks(4) { if (x - p[0]).hypot(z - p[1]) < p[2] + 3.0 { return false } }
    let e = 1.5;
    let slope = ((abyss::floor(x + e, z) - abyss::floor(x - e, z)).abs() + (abyss::floor(x, z + e) - abyss::floor(x, z - e)).abs()) / (2.0 * e);
    slope < 0.9
}

/// A floor spot at a random bearing, between near and far metres from the lift.
fn spot(d: &mut Dice, near: f32, far: f32, rating: f32, taken: &[V3]) -> (f32, f32) {
    let mut fallback = (near, 0.0);
    for tries in 0..200 {
        let a = d.range(0.0, std::f32::consts::TAU);
        let r = d.range(near, far);
        let (x, z) = (a.sin() * r, a.cos() * r);
        if tries == 0 { fallback = (x, z) }
        if !good_spot(x, z, rating) { continue }
        if taken.iter().any(|t| (t[0] - x).hypot(t[2] - z) < 14.0) { continue }
        return (x, z);
    }
    fallback
}

/// The dive with this number, drawn from this seed.
pub fn make(index: usize, seed: u32) -> Plan {
    let index = index.min(STAGES - 1);
    let mut d = Dice::new(seed ^ (index as u32).wrapping_mul(0x9e37_79b9));
    let zone = index / PER_ZONE;
    let step = (index % PER_ZONE) as f32;
    let t = index as f32 / (STAGES - 1) as f32;
    let (lo, hi) = ZONES[zone];
    let base = lerp(lo, hi, (step + d.unit()) / PER_ZONE as f32).round();

    // Trouble for this dive: none on the first two, one or two later, and now and then a kind one.
    let mut quirks = [0u32; 2];
    if index >= 2 {
        let slots = if index >= 18 && d.unit() < 0.5 + 0.4 * t { 2 } else { 1 };
        for s in 0..slots {
            if d.unit() > 0.45 + 0.5 * t { continue }
            let kind = d.unit() < 0.25 - 0.15 * t;
            for _ in 0..20 {
                let q = if kind { 9 + d.below(2) } else { 1 + d.below(8) };
                let fits = match q {
                    quirk::JELLY_BLOOM | quirk::DIM_LAMPS | quirk::WEAK_SONAR => zone >= 1,
                    quirk::ANGRY_VENTS => zone >= 2,
                    _ => true,
                };
                // Silt storm and dim lamps together leave nothing to see; never stack them.
                let blind = (q == quirk::SNOW_STORM && quirks.contains(&quirk::DIM_LAMPS)) || (q == quirk::DIM_LAMPS && quirks.contains(&quirk::SNOW_STORM));
                if fits && !blind && !quirks.contains(&q) && !(s == 1 && q >= 9) { quirks[s] = q; break }
            }
        }
    }
    let has = |q: u32| quirks.contains(&q);

    let relief = 6.0 + 14.0 * t + d.range(0.0, 4.0);
    let rough = 0.3 + 0.6 * t;
    let canyon = if zone == 4 { d.range(30.0, 42.0) } else if zone >= 1 || d.unit() < 0.4 { (8.0 + 28.0 * t) * d.range(0.6, 1.0) } else { 0.0 };
    let spires = (3.0 + 16.0 * t + d.range(0.0, 4.0)).round() as i32;
    let vents = if zone >= 2 { (1.0 + 3.0 * t + d.range(0.0, 2.0)).round() as i32 } else { 0 };
    let mut current = 0.08 + 0.7 * t + d.range(-0.05, 0.1);
    let mut gust = t;
    if has(quirk::STRONG_CURRENT) { current *= 1.7; gust += 0.4 }
    if has(quirk::CALM) { current *= 0.35; gust *= 0.3 }
    let swirl = 0.1 + 0.5 * t;
    let cur_dir = d.range(0.0, std::f32::consts::TAU);
    let fish = [90, 60, 26, 10, 6][zone];
    let mut jellies = if zone >= 1 { (3.0 + 18.0 * t).round() as i32 } else { 0 };
    if has(quirk::JELLY_BLOOM) { jellies = jellies * 2 + 4 }
    let mut murk = 75.0 - 45.0 * t;
    if has(quirk::SNOW_STORM) { murk *= 0.5 }
    let mut lamps = 26.0 - 6.0 * t;
    if has(quirk::DIM_LAMPS) { lamps *= 0.6 }
    let mut sonar = 60.0;
    if has(quirk::WEAK_SONAR) { sonar *= 0.5 }
    let trim = d.range(-0.03, 0.03) + if has(quirk::HEAVY) { -0.1 } else { 0.0 };
    let vent_power = if has(quirk::ANGRY_VENTS) { 1.6 } else { 1.0 };
    let margin = (120.0 - 75.0 * t).max(45.0);

    unsafe { abyss::abyss_set(seed ^ (index as u32 * 7919), base, relief, canyon, rough, spires, vents, cur_dir, current, swirl, gust) };
    let lift_floor = abyss::floor(0.0, 0.0);
    // The hull limit sits a fixed room below the floor at the lift, so the work around it is always reachable.
    let rating = base.max(-lift_floor) + margin;
    let lift = [0.0, lift_floor + 10.0, 0.0];

    // The jobs. Each layer adds a kind; the first of each kind is drawn before any repeats.
    // At most four jobs, so a deep dive stays a few minutes long; depth adds danger, not chores.
    let count = (2 + (index >= 2) as usize + (index >= 8) as usize).min(MAX_TASKS);
    let mut pool: Vec<Kind> = UNLOCK.iter().filter(|u| index >= u.1).map(|u| u.0).collect();
    if abyss::vents().len() < 5 { pool.retain(|&k| k != Kind::Sensor) }
    for i in (1..pool.len()).rev() { let j = d.below(i as u32 + 1) as usize; pool.swap(i, j) }
    // A kind that opens in this very dive goes first, so the dive leads with what is new in it.
    if let Some(u) = UNLOCK.iter().find(|u| u.1 == index && u.1 > 0) { if let Some(p) = pool.iter().position(|&x| x == u.0) { pool.swap(0, p) } }
    let mut kinds: Vec<Kind> = pool.iter().copied().take(count).collect();
    while kinds.len() < count {
        let extra = [Kind::Sample, Kind::Photo, Kind::Beacon, Kind::Float][d.below(4) as usize];
        let photos = kinds.iter().filter(|&&k| k == Kind::Photo).count();
        if extra == Kind::Photo && photos >= 2 { continue }
        if !pool.contains(&extra) { continue }
        kinds.push(extra);
    }

    let far = 28.0 + 18.0 * t;
    let near = 16.0 + 4.0 * t;
    let mut taken: Vec<V3> = vec![lift];
    let mut tasks = Vec::new();
    let mut rings = Vec::new();
    let mut bigs = Vec::new();
    let mut used_vents: Vec<usize> = Vec::new();
    let ring_radius = 4.2 - 1.5 * t;
    for kind in kinds {
        match kind {
            Kind::Sample | Kind::Beacon => {
                // A lost instrument lies beyond the first ping from the lift, so the sonar job is a real search.
                let (lo, hi) = if kind == Kind::Beacon { let n = near.max(sonar + 8.0); (n, far.max(n + 20.0)) } else { (near, far) };
                let (x, z) = spot(&mut d, lo, hi, rating, &taken);
                let at = [x, abyss::floor(x, z) + 0.6, z];
                taken.push(at);
                tasks.push(Task { kind, at, extra: 0.0 });
            }
            Kind::Photo => {
                let (x, z) = spot(&mut d, near, far, rating, &taken);
                let at = [x, abyss::floor(x, z) + d.range(3.5, 7.0), z];
                taken.push(at);
                let species = SPECIES[zone][d.below(2) as usize];
                let (speed, spook) = SPECIES_MOTION[species as usize];
                // Never shyer than the camera reaches, or the photo could not be taken at all.
                let shy = ((4.0 + 4.0 * t) * spook).min(lamps * 0.75 - 2.5).max(3.0);
                bigs.push([at[0], at[1], at[2], 6.0 + 10.0 * t, (speed * (0.7 + 0.3 * t)).min(0.85), shy, species as f32]);
                tasks.push(Task { kind, at, extra: (bigs.len() - 1) as f32 });
            }
            Kind::Rings => {
                let n = (3.0 + 3.0 * t).round() as usize;
                // Along the canyon if there is one, else on a line out from the lift.
                let along = abyss::canyon() > 6.0;
                let dir = d.range(0.0, std::f32::consts::TAU);
                let mut start = d.range(near, near + 10.0);
                let mut gap = d.range(12.0, 16.0);
                let sign = if d.unit() < 0.5 { -1.0 } else { 1.0 };
                // Keep the whole line well inside the site's walls.
                let room = 70.0;
                let span = gap * (n as f32 - 1.0);
                if start + span > room { gap = gap.min(((room - start) / (n as f32 - 1.0)).max(10.0)); }
                if start + gap * (n as f32 - 1.0) > room { start = (room - gap * (n as f32 - 1.0)).max(-room * 0.5); }
                let x0 = if along { sign * start } else { dir.sin() * start };
                let mut pts: Vec<V3> = Vec::new();
                for k in 0..n.min(MAX_RINGS) {
                    let (x, z) = if along {
                        let x = x0 + sign * gap * k as f32;
                        (x, abyss::canyon_z(x))
                    } else {
                        let r = start + gap * k as f32;
                        let wobble = (k as f32 * 1.3 + dir).sin() * 0.25;
                        ((dir + wobble).sin() * r, (dir + wobble).cos() * r)
                    };
                    let mut y = abyss::ground(x, z).max(-(rating - 6.0)) + d.range(5.0, 9.0);
                    // Room around the ring and on its way in: lift it out of tight spots between walls.
                    for _ in 0..16 {
                        let (c, _) = abyss::clear([x, y, z]);
                        if c > ring_radius + 2.5 { break }
                        y += 1.0;
                    }
                    pts.push([x, y, z]);
                }
                // No steep steps from ring to ring: lift a low ring toward its neighbours so the line stays flyable.
                for _ in 0..pts.len() {
                    for k in 0..pts.len() {
                        let mut y = pts[k][1];
                        if k > 0 { y = y.max(pts[k - 1][1] - 4.0) }
                        if k + 1 < pts.len() { y = y.max(pts[k + 1][1] - 4.0) }
                        pts[k][1] = y;
                    }
                }
                for k in 0..pts.len() {
                    let (a, b) = if k + 1 < pts.len() { (pts[k], pts[k + 1]) } else { (pts[k - 1], pts[k]) };
                    let yaw = (b[0] - a[0]).atan2(b[2] - a[2]);
                    rings.push([pts[k][0], pts[k][1], pts[k][2], yaw]);
                }
                taken.extend(pts.iter().copied());
                tasks.push(Task { kind, at: pts[0], extra: pts.len() as f32 });
            }
            Kind::Sensor => {
                let vs = abyss::vents();
                let n = vs.len() / 5;
                let mut best = None;
                for k in 0..n {
                    if used_vents.contains(&k) { continue }
                    let v = &vs[k * 5..k * 5 + 5];
                    if -abyss::floor(v[0], v[1]) > rating - 8.0 { continue }
                    if best.is_none() || d.unit() < 0.5 { best = Some(k) }
                }
                let Some(k) = best else { continue };
                used_vents.push(k);
                let v = &vs[k * 5..k * 5 + 5];
                // A level patch beside the chimney, outside its plume.
                let a0 = d.range(0.0, std::f32::consts::TAU);
                let mut pick = (v[0] + a0.sin() * 5.5, v[1] + a0.cos() * 5.5);
                let mut flattest = f32::MAX;
                for k in 0..12 {
                    let a = a0 + k as f32 * std::f32::consts::TAU / 12.0;
                    let (x, z) = (v[0] + a.sin() * 5.5, v[1] + a.cos() * 5.5);
                    let e = 1.5;
                    let slope = (abyss::floor(x + e, z) - abyss::floor(x - e, z)).abs() + (abyss::floor(x, z + e) - abyss::floor(x, z - e)).abs();
                    let high = (abyss::floor(x, z) - v[3]).max(0.0);
                    let score = slope + high * 0.5 + if -abyss::floor(x, z) > rating - 6.0 { 99.0 } else { 0.0 };
                    if score < flattest { flattest = score; pick = (x, z) }
                }
                let (x, z) = pick;
                let at = [x, abyss::floor(x, z) + 1.4, z];
                taken.push(at);
                tasks.push(Task { kind, at, extra: k as f32 });
            }
            Kind::Survey => {
                // A square whose corners all lie inside the site and above the hull's limit.
                let half = SURVEY_CELL * SURVEY_CELLS as f32 * 0.5;
                let mut pick = None;
                for _ in 0..60 {
                    let (x, z) = spot(&mut d, near + 4.0, far + 4.0, rating, &taken);
                    let ok = [(-1.0, -1.0), (1.0, -1.0), (-1.0, 1.0), (1.0, 1.0)].iter().all(|&(a, b): &(f32, f32)| {
                        let (cx, cz) = (x + a * half, z + b * half);
                        let s = abyss::site() * 0.72;
                        cx.abs() < s && cz.abs() < s && -abyss::ground(cx, cz) < rating - 9.0
                    });
                    if ok && (x - lift[0]).hypot(z - lift[2]) > half + 8.0 { pick = Some((x, z)); break }
                }
                let Some((x, z)) = pick else { continue };
                let at = [x, abyss::ground(x, z) + 3.0, z];
                taken.push(at);
                let need = (11.0 + 3.0 * t).round().min((SURVEY_CELLS * SURVEY_CELLS) as f32);
                tasks.push(Task { kind, at, extra: need });
            }
            Kind::Float => {
                let (x, z) = spot(&mut d, near, far, rating, &taken);
                let y = (abyss::ground(x, z) + d.range(6.0, 11.0)).max(-(rating - 8.0));
                let at = [x, y, z];
                taken.push(at);
                tasks.push(Task { kind, at, extra: d.range(0.0, std::f32::consts::TAU) });
            }
            Kind::Tow => {
                let (x, z) = spot(&mut d, near, far * 0.85, rating, &taken);
                let at = [x, abyss::floor(x, z) + 0.5, z];
                taken.push(at);
                tasks.push(Task { kind, at, extra: 0.0 });
            }
        }
    }

    // The battery: what a careful pilot spends on the shortest round of the jobs, times a margin that shrinks.
    let mut route = 0.0;
    let mut at = lift;
    let mut left: Vec<(V3, f32)> = tasks.iter().map(|k| {
        let extra = match k.kind {
            Kind::Sample => 7.0,
            Kind::Photo => 16.0 + 8.0 * t,
            Kind::Rings => 6.0,
            Kind::Beacon => 34.0 * if has(quirk::WEAK_SONAR) { 1.4 } else { 1.0 },
            Kind::Sensor => 9.0,
            Kind::Survey => 30.0 + 10.0 * t,
            Kind::Float => 25.0,
            Kind::Tow => 12.0 + flat([k.at[0] - lift[0], 0.0, k.at[2] - lift[2]]) / 1.2,
        };
        (k.at, extra)
    }).collect();
    let mut seconds = 0.0;
    while !left.is_empty() {
        let (i, _) = left.iter().enumerate().fold((0, f32::MAX), |b, (i, (p, _))| {
            let dd = flat([p[0] - at[0], 0.0, p[2] - at[2]]) + (p[1] - at[1]).abs();
            if dd < b.1 { (i, dd) } else { b }
        });
        let (p, extra) = left.remove(i);
        route += flat([p[0] - at[0], 0.0, p[2] - at[2]]) + (p[1] - at[1]).abs() * 1.3;
        seconds += extra;
        at = p;
    }
    for k in 1..rings.len() { route += (rings[k][0] - rings[k - 1][0]).hypot(rings[k][2] - rings[k - 1][2]) }
    route += flat([lift[0] - at[0], 0.0, lift[2] - at[2]]) + (lift[1] - at[1]).abs() * 1.3;
    seconds += route / 2.3;
    seconds *= 1.0 + current * 0.5;
    let spend = seconds * (1.0 + 1.6 * 0.85);
    let mut margin = 2.4 - 0.8 * t;
    if has(quirk::OLD_BATTERY) { margin *= 0.85 }
    if has(quirk::FRESH_BATTERY) { margin *= 1.15 }
    let battery = spend * margin + 30.0;
    let par = ((seconds * 0.75 + 15.0) / 5.0).round() * 5.0;

    Plan {
        index, seed, zone, base, relief, canyon, rough, spires, vents, cur_dir, current, swirl, gust, fish, jellies, rating, battery, par,
        murk, lamps, sonar, trim, vent_power, quirks, lift, tasks, rings, ring_radius, bigs,
    }
}
