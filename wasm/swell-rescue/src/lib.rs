//! Swell Rescue simulation core. Rust owns the boat, the rescue rules and the autopilot; the sea itself is C++
//! (cpp/ocean.cpp), linked into the same module. JavaScript calls the plain functions below and reads flat buffers.
mod boat;
mod jobs;
mod pilot;
mod sea;
mod vec;
mod world;

use std::cell::UnsafeCell;
use vec::len;
use world::*;

const STATE: usize = 84;
const SAVE: usize = 192;
const OIL: usize = 24;
const SOUL: usize = 8;
const FLOATER: usize = 6;
const DROP: usize = 5;

struct Shared {
    world: Option<World>,
    state: [f32; STATE],
    souls: [f32; 16 * SOUL],
    floaters: [f32; MAX_FLOATERS * FLOATER],
    spray: [f32; MAX_SPRAY * DROP],
    events: [f32; 64],
    probe: [f32; 8],
    save: [f32; SAVE],
    oil: [f32; OIL * 2],
    boom: [f32; jobs::BOOM_POINTS * 2],
}
struct Cell(UnsafeCell<Shared>);
// WebAssembly without threads: one caller at a time.
unsafe impl Sync for Cell {}
static SHARED: Cell = Cell(UnsafeCell::new(Shared {
    world: None, state: [0.0; STATE], souls: [0.0; 16 * SOUL], floaters: [0.0; MAX_FLOATERS * FLOATER],
    spray: [0.0; MAX_SPRAY * DROP], events: [0.0; 64], probe: [0.0; 8], save: [0.0; SAVE],
    oil: [0.0; OIL * 2], boom: [0.0; jobs::BOOM_POINTS * 2],
}));
#[allow(clippy::mut_from_ref)]
fn shared() -> &'static mut Shared { unsafe { &mut *SHARED.0.get() } }
fn world() -> &'static mut World { shared().world.get_or_insert_with(|| World::new(0.0, 0.0, 0.0)) }

/// New water and an empty world. Angles are the direction things move to, radians, 0 = +z.
#[no_mangle]
pub extern "C" fn world_reset(wind: f32, wind_dir: f32, fetch: f32, swell_h: f32, swell_t: f32, swell_dir: f32, chop: f32, seed: u32) {
    let start = 40.0;
    // The spectrum measures angles from +x; the game from +z.
    let turn = |a: f32| std::f32::consts::FRAC_PI_2 - a;
    unsafe { sea::ocean_set(wind, turn(wind_dir), fetch, swell_h, swell_t, turn(swell_dir), chop, seed, start, TICK_DT) };
    let mut w = World::new(start, wind, wind_dir);
    w.post_lookout();
    shared().world = Some(w);
    publish();
}
/// Change the weather under a running world, keeping everything afloat (sea lab).
#[no_mangle]
pub extern "C" fn world_weather(wind: f32, wind_dir: f32, fetch: f32, swell_h: f32, swell_t: f32, swell_dir: f32, chop: f32, seed: u32) {
    let turn = |a: f32| std::f32::consts::FRAC_PI_2 - a;
    let w = world();
    // Land on a tick boundary so the next step reads fresh water.
    w.steps -= w.steps % TICK;
    unsafe { sea::ocean_set(wind, turn(wind_dir), fetch, swell_h, swell_t, turn(swell_dir), chop, seed, w.time(), TICK_DT) };
    w.wind = wind;
    w.wind_dir = wind_dir;
    w.post_lookout();
}
#[no_mangle]
pub extern "C" fn world_boat(x: f32, z: f32, yaw: f32) { let w = world(); w.boat = boat::Boat::new(boat::LIFEBOAT, x, z, yaw, w.start); publish() }
#[no_mangle]
pub extern "C" fn world_rock(x: f32, z: f32, r: f32) { world().rocks.push(Rock { x, z, r }) }
#[no_mangle]
pub extern "C" fn world_gate(x: f32, z: f32, yaw: f32, half: f32) { world().gates.push(Gate { x, z, yaw, half }) }
#[no_mangle]
pub extern "C" fn world_soul(x: f32, z: f32, raft: u32, limit: f32) {
    let w = world();
    if w.souls.len() < 16 {
        let y = sea::sample(x, z, w.time()).height;
        w.souls.push(Soul { x, z, y, kind: if raft != 0 { Kind::Raft } else { Kind::Person }, at: At::Water, warmth: 1.0, limit, spin: x + z, seen: false });
    }
}
#[no_mangle]
pub extern "C" fn world_tow(x: f32, z: f32, yaw: f32) { world().add_tow(x, z, yaw); publish() }
/// The trawler is on fire, and burns through in so many seconds.
#[no_mangle]
pub extern "C" fn world_fire(lasts: f32) { world().fire = Some(jobs::Fire::new(lasts)); publish() }
/// A spill to fence in, starting from a buoy at (x, z) with so many metres of barrier.
#[no_mangle]
pub extern "C" fn world_slick(x: f32, z: f32, length: f32) { world().slick = Some(jobs::Slick::new(x, z, length)) }
#[no_mangle]
pub extern "C" fn world_oil(x: f32, z: f32) { if let Some(k) = &mut world().slick { if k.blobs.len() < OIL { k.blobs.push([x, z]) } } publish() }
/// Nobody can be seen from afar; they have to be heard.
#[no_mangle]
pub extern "C" fn world_search() { world().ear = jobs::Ear::new() }
#[no_mangle]
pub extern "C" fn world_home(x: f32, z: f32, r: f32) { world().home = Some((x, z, r)) }
/// The hull as it comes from the last call, 1..100, and what the boat has been fitted with (see Gear). Follows world_boat.
#[no_mangle]
pub extern "C" fn world_gear(health: f32, harm: f32, thrust: f32, hands: f32, hose: f32, rope: f32) {
    let w = world();
    w.health = health.clamp(1.0, 100.0);
    w.boat.hull.thrust = boat::LIFEBOAT.thrust * thrust;
    w.gear = Gear { harm, hands, hose, rope };
    publish();
}
/// Time limit in seconds (0 = none) and whether goals and damage count.
#[no_mangle]
pub extern "C" fn world_rules(limit: f32, rules: u32) { let w = world(); w.limit = limit; w.rules = rules != 0; publish() }
#[no_mangle]
pub extern "C" fn world_floater(x: f32, z: f32, yaw: f32, height: f32) {
    let w = world();
    if w.floaters.len() >= MAX_FLOATERS { w.floaters.remove(0); }
    let y = sea::sample(x, z, w.time()).height + height;
    w.floaters.push(Floater { x, z, y, yaw, ..Floater::default() });
}
#[no_mangle]
pub extern "C" fn world_clear_floaters() { world().floaters.clear() }

/// Write the run under way into the save buffer; returns how many numbers.
#[no_mangle]
pub extern "C" fn world_save() -> u32 {
    let d = world().pack();
    if d.len() > SAVE { return 0 }
    shared().save[..d.len()].copy_from_slice(&d);
    d.len() as u32
}
/// Read it back, after the same stage has been set up. Follow with world_weather(), which moves the sea to that time.
#[no_mangle]
pub extern "C" fn world_load(n: u32) -> u32 {
    let d = shared().save;
    let ok = world().unpack(&d[..(n as usize).min(SAVE)]);
    publish();
    ok as u32
}

#[no_mangle]
pub extern "C" fn world_step(throttle: f32, rudder: f32, steps: u32) {
    let w = world();
    for _ in 0..steps { w.step(throttle, rudder) }
    publish();
}
/// Steps flown by the autopilot. Stops early when the run ends; returns 0 running, 1 won, 2 lost.
#[no_mangle]
pub extern "C" fn world_auto(steps: u32) -> u32 {
    let w = world();
    for _ in 0..steps {
        let (t, r) = pilot::steer(w);
        w.step(t, r);
        if w.over != Over::No && w.rules { break }
    }
    publish();
    match w.over { Over::No => 0, Over::Won => 1, Over::Lost => 2 }
}

fn publish() {
    let s = shared();
    let Some(w) = &mut s.world else { return };
    let b = &w.boat;
    let o = &mut s.state;
    o[0] = w.seconds();
    o[1..4].copy_from_slice(&b.p);
    o[4..8].copy_from_slice(&b.q.0);
    o[8..11].copy_from_slice(&b.v);
    o[11..14].copy_from_slice(&b.w);
    o[14] = b.throttle;
    o[15] = b.rudder;
    o[16] = w.health;
    o[17] = w.gate as f32;
    o[18] = w.hold.clamp(0.0, 1.0);
    o[19] = w.left() as f32;
    o[20] = if w.hooked { 1.0 } else { 0.0 };
    o[21] = w.tension / (ROPE_LIMIT * w.gear.rope);
    o[22] = match w.over { Over::No => 0.0, Over::Won => 1.0, Over::Lost => 2.0 };
    o[23] = len(b.v);
    o[24] = b.wet;
    let g = w.gust();
    o[25..28].copy_from_slice(&g);
    o[28] = w.time();
    if let Some(t) = &w.tow {
        o[29] = 1.0;
        o[30..33].copy_from_slice(&t.p);
        o[33..37].copy_from_slice(&t.q.0);
    } else { o[29] = 0.0 }
    o[37] = w.souls.len() as f32;
    o[38] = w.floaters.len() as f32;
    o[39] = w.steps as f32;
    // How far the picture is between the last two ticks of the long waves.
    let phase = w.steps % TICK;
    o[40] = if phase == 0 { 1.0 } else { phase as f32 / TICK as f32 };
    o[41] = w.threat.0;
    o[42] = w.threat.1;
    let (d, v, most) = w.near.unwrap_or((-1.0, 0.0, 0.0));
    o[43..46].copy_from_slice(&[d, v, most]);
    o[46] = w.ran as f32;
    o[47] = w.alarm;
    o[48..51].copy_from_slice(&w.toll[..3]);
    o[51] = w.lookout.eta;
    o[52] = if w.lookout.steady { 1.0 } else { 0.0 };
    o[54..84].fill(0.0);
    if let (Some(f), Some(t)) = (&w.fire, &w.tow) {
        o[54] = 1.0;
        o[55..58].copy_from_slice(&f.flames);
        o[58] = f.hull;
        o[59] = if f.on { 1.0 } else { 0.0 };
        o[60..63].copy_from_slice(&f.jet);
        o[63] = f.hit as f32;
        o[64] = f.heat;
        o[79] = f.reach(b.yaw(), g);
        if let Some((_, _, off, d)) = f.aim(b, t) { o[80] = off; o[81] = d }
    }
    if let Some(k) = &w.slick {
        o[54] = 2.0;
        o[65] = k.blobs.len() as f32;
        o[66] = k.line.len() as f32;
        o[67] = k.left / k.length;
        o[68] = if k.laying { 1.0 } else { 0.0 };
        o[69] = if k.closed { 1.0 } else { 0.0 };
        o[70] = k.strain;
        o[71..73].copy_from_slice(&k.post);
        for (i, p) in k.blobs.iter().enumerate() { s.oil[i * 2..i * 2 + 2].copy_from_slice(p) }
        for (i, p) in k.line.iter().enumerate() { s.boom[i * 2..i * 2 + 2].copy_from_slice(p) }
    }
    if w.ear.on {
        o[54] = 3.0;
        o[73..76].copy_from_slice(&[w.ear.age, w.ear.to, w.ear.far]);
        o[76] = if w.ear.quiet { 1.0 } else { 0.0 };
        o[77] = w.unseen() as f32;
    }
    o[78] = w.toll[3];
    for (i, p) in w.souls.iter().enumerate() {
        s.souls[i * SOUL + 7] = if p.seen || !w.ear.on { 1.0 } else { 0.0 };
        s.souls[i * SOUL..i * SOUL + 7].copy_from_slice(&[p.x, p.y, p.z, if p.at == At::Water { 0.0 } else { 1.0 }, p.warmth, if p.kind == Kind::Raft { 1.0 } else { 0.0 }, p.spin]);
    }
    for (i, f) in w.floaters.iter().enumerate() {
        s.floaters[i * FLOATER..(i + 1) * FLOATER].copy_from_slice(&[f.x, f.y, f.z, f.nx, f.nz, f.yaw]);
    }
}

/// Spray as x y z age(0..1) size; returns how many are alive.
#[no_mangle]
pub extern "C" fn spray_pack() -> u32 {
    let s = shared();
    let Some(w) = &s.world else { return 0 };
    let mut n = 0;
    for d in &w.spray {
        if d.life <= 0.0 { continue }
        let a = d.age / d.life;
        s.spray[n * DROP..(n + 1) * DROP].copy_from_slice(&[d.p[0], d.p[1], d.p[2], a, 0.25 + a * 1.1]);
        n += 1;
    }
    n as u32
}
/// Moves the pending events out as (kind, value) pairs; returns how many.
#[no_mangle]
pub extern "C" fn events_take() -> u32 {
    let s = shared();
    let Some(w) = &mut s.world else { return 0 };
    let n = w.events.len();
    for (i, (e, v)) in w.events.drain(..).enumerate() { s.events[i * 2] = e as u32 as f32; s.events[i * 2 + 1] = v }
    n as u32
}
/// Height, foam and flow of the long waves at a point, now. Written to the probe buffer; returns the height.
#[no_mangle]
pub extern "C" fn sea_at(x: f32, z: f32) -> f32 {
    let w = sea::sample(x, z, world().time());
    let p = &mut shared().probe;
    p[0] = w.height; p[1] = w.foam; p[2..5].copy_from_slice(&w.flow);
    w.height
}

#[no_mangle] pub extern "C" fn state_ptr() -> *const f32 { shared().state.as_ptr() }
#[no_mangle] pub extern "C" fn souls_ptr() -> *const f32 { shared().souls.as_ptr() }
#[no_mangle] pub extern "C" fn floaters_ptr() -> *const f32 { shared().floaters.as_ptr() }
#[no_mangle] pub extern "C" fn spray_ptr() -> *const f32 { shared().spray.as_ptr() }
#[no_mangle] pub extern "C" fn events_ptr() -> *const f32 { shared().events.as_ptr() }
#[no_mangle] pub extern "C" fn save_ptr() -> *const f32 { shared().save.as_ptr() }
#[no_mangle] pub extern "C" fn oil_ptr() -> *const f32 { shared().oil.as_ptr() }
#[no_mangle] pub extern "C" fn boom_ptr() -> *const f32 { shared().boom.as_ptr() }
#[no_mangle] pub extern "C" fn probe_ptr() -> *const f32 { shared().probe.as_ptr() }

#[no_mangle] pub extern "C" fn sea_detail(time: f32, dt: f32, fine: u32) { unsafe { sea::ocean_detail(time, dt, fine) } }
#[no_mangle] pub extern "C" fn sea_disp(c: u32) -> *const f32 { unsafe { sea::ocean_disp(c) } }
#[no_mangle] pub extern "C" fn sea_disp_before() -> *const f32 { unsafe { sea::ocean_disp_before() } }
#[no_mangle] pub extern "C" fn sea_slope(c: u32) -> *const f32 { unsafe { sea::ocean_slope(c) } }
#[no_mangle] pub extern "C" fn sea_size(c: u32) -> f32 { unsafe { sea::ocean_size(c) } }
#[no_mangle] pub extern "C" fn sea_significant() -> f32 { unsafe { sea::ocean_significant() } }
#[no_mangle] pub extern "C" fn sea_energy(w: f32) -> f32 { unsafe { sea::ocean_energy(w) } }
