//! Deep Probe simulation core. Rust owns the probe, the dive rules, the dive planner and the autopilot; the floor, the
//! water and the animals are C++ (cpp/abyss.cpp), linked into the same module. JavaScript calls the plain functions
//! below and reads flat buffers.
mod abyss;
mod dive;
mod pilot;
mod plan;
mod vec;

use std::cell::UnsafeCell;

const STATE: usize = 48;
const PLAN: usize = 32;
const JOB: usize = 11;

struct Shared {
    dive: Option<dive::Dive>,
    pilot: pilot::Pilot,
    state: [f32; STATE],
    plan: [f32; PLAN],
    jobs: [f32; plan::MAX_TASKS * JOB],
    rings: [f32; plan::MAX_RINGS * 4],
    bigs: [f32; 3 * 7],
    events: [f32; 64],
}
struct Cell(UnsafeCell<Shared>);
// WebAssembly without threads: one caller at a time.
unsafe impl Sync for Cell {}
static SHARED: Cell = Cell(UnsafeCell::new(Shared {
    dive: None, pilot: pilot::Pilot { search: 0.0, last_ping: -99.0 }, state: [0.0; STATE], plan: [0.0; PLAN],
    jobs: [0.0; plan::MAX_TASKS * JOB], rings: [0.0; plan::MAX_RINGS * 4], bigs: [0.0; 21], events: [0.0; 64],
}));
#[allow(clippy::mut_from_ref)]
fn shared() -> &'static mut Shared { unsafe { &mut *SHARED.0.get() } }

fn publish() {
    let s = shared();
    let Some(d) = &s.dive else { return };
    let st = &mut s.state;
    st[0] = d.time();
    st[1..4].copy_from_slice(&d.pos);
    st[4] = d.yaw;
    st[5] = d.pitch;
    st[6] = d.roll;
    st[7..10].copy_from_slice(&d.vel);
    st[10] = (d.battery / d.plan.battery).max(0.0);
    st[11] = d.hull;
    st[12] = d.depth();
    st[13] = d.pos[1] - abyss::ground(d.pos[0], d.pos[2]);
    st[14] = d.heat;
    st[15] = d.creak;
    st[16] = d.ping_age;
    st[17] = d.ping_wait;
    st[18] = d.phase as u32 as f32;
    st[19] = d.done() as f32;
    st[20] = if d.holding < 0 { 0.0 } else if d.holding as usize >= d.jobs.len() { d.home_hold } else { d.jobs[d.holding as usize].hold };
    st[21] = d.holding as f32;
    st[22] = d.echo;
    st[23] = d.echo_age;
    st[24] = d.silt;
    st[25..28].copy_from_slice(&d.water);
    st[28] = d.speed();
    st[29] = d.thrust;
    st[30] = d.all_done() as u32 as f32;
    st[31] = d.aim;
    st[32] = d.lost_rock;
    st[33] = d.lost_heat;
    st[34] = d.lost_deep;
    st[35] = d.stung as f32;
    st[36] = d.pings as f32;
    st[37] = d.home_hold;
    let p = d.pos;
    st[38] = abyss::jellies().chunks(5).map(|j| vec::len(vec::sub([j[0], j[1], j[2]], p)) - j[3]).fold(99.0, f32::min);
    st[39] = d.stars() as f32;
    for (i, j) in d.jobs.iter().enumerate() {
        let o = &mut s.jobs[i * JOB..i * JOB + JOB];
        o.copy_from_slice(&[j.kind as u32 as f32, j.at[0], j.at[1], j.at[2], j.extra, j.done as u32 as f32, j.hold, j.count, j.vel[0], j.vel[1], j.vel[2]]);
    }
}

fn publish_plan() {
    let s = shared();
    let Some(d) = &s.dive else { return };
    let p = &d.plan;
    s.plan = [0.0; PLAN];
    let v = [
        p.index as f32, p.zone as f32, p.base, p.rating, p.battery, p.murk, p.lamps, p.sonar, p.current, p.cur_dir, p.quirks[0] as f32, p.quirks[1] as f32,
        d.jobs.len() as f32, p.lift[0], p.lift[1], p.lift[2], p.trim, p.jellies as f32, p.vents as f32, p.spires as f32, p.ring_radius, p.rings.len() as f32,
        p.vent_power, p.canyon, p.fish as f32, p.par,
    ];
    s.plan[..v.len()].copy_from_slice(&v);
    s.rings = [0.0; plan::MAX_RINGS * 4];
    for (i, r) in p.rings.iter().take(plan::MAX_RINGS).enumerate() { s.rings[i * 4..i * 4 + 4].copy_from_slice(r) }
    s.bigs = [0.0; 21];
    for (i, b) in p.bigs.iter().take(3).enumerate() { s.bigs[i * 7..i * 7 + 7].copy_from_slice(b) }
    s.jobs = [0.0; plan::MAX_TASKS * JOB];
}

/// Plan dive number `index` (0..29) from `seed` and put the probe at the lift.
#[no_mangle]
pub extern "C" fn dive_start(index: u32, seed: u32) {
    let s = shared();
    s.dive = Some(dive::Dive::new(plan::make(index as usize, seed)));
    s.pilot = pilot::Pilot::new();
    publish_plan();
    publish();
}
/// Advance by `steps` fixed steps with the same controls.
#[no_mangle]
pub extern "C" fn dive_step(ahead: f32, turn: f32, rise: f32, steps: u32) {
    if let Some(d) = &mut shared().dive { for _ in 0..steps { d.step(ahead, turn, rise) } }
    publish();
}
#[no_mangle]
pub extern "C" fn dive_ping() { if let Some(d) = &mut shared().dive { d.ping() } publish() }
/// Let the autopilot fly for `steps`. Returns 0 still diving, 1 home, 2 crushed, 3 battery flat.
#[no_mangle]
pub extern "C" fn dive_auto(steps: u32) -> u32 {
    let s = shared();
    let Some(d) = &mut s.dive else { return 0 };
    for _ in 0..steps {
        let (a, t, r, ping) = s.pilot.fly(d);
        if ping { d.ping() }
        d.step(a, t, r);
        if d.phase != dive::Phase::Diving { break }
    }
    let phase = d.phase as u32;
    publish();
    phase
}
/// The controls the autopilot would give now (ahead, turn, rise, ping), written into the event buffer's first four slots.
#[no_mangle]
pub extern "C" fn dive_advice() -> *const f32 {
    let s = shared();
    let Some(d) = &s.dive else { return s.events.as_ptr() };
    let (a, t, r, p) = s.pilot.fly(d);
    s.events[..4].copy_from_slice(&[a, t, r, p as u32 as f32]);
    s.events.as_ptr()
}
/// Move what happened since the last call into the event buffer (type, value pairs); returns how many.
#[no_mangle]
pub extern "C" fn events_take() -> u32 {
    let s = shared();
    let Some(d) = &mut s.dive else { return 0 };
    let n = d.events.len().min(32);
    for (i, (e, v)) in d.events.drain(..n).enumerate() { s.events[i * 2] = e as f32; s.events[i * 2 + 1] = v }
    n as u32
}

#[no_mangle]
pub extern "C" fn state_ptr() -> *const f32 { shared().state.as_ptr() }
#[no_mangle]
pub extern "C" fn plan_ptr() -> *const f32 { shared().plan.as_ptr() }
#[no_mangle]
pub extern "C" fn jobs_ptr() -> *const f32 { shared().jobs.as_ptr() }
#[no_mangle]
pub extern "C" fn rings_ptr() -> *const f32 { shared().rings.as_ptr() }
#[no_mangle]
pub extern "C" fn bigs_ptr() -> *const f32 { shared().bigs.as_ptr() }
#[no_mangle]
pub extern "C" fn events_ptr() -> *const f32 { shared().events.as_ptr() }

// The floor and the animals, handed through from C++ for the picture.
extern "C" {
    fn abyss_grid() -> *const f32;
    fn abyss_grid_size() -> i32;
    fn abyss_spires() -> i32;
    fn abyss_vents() -> i32;
    fn abyss_spire_ptr() -> *const f32;
    fn abyss_vent_ptr() -> *const f32;
    fn life_fish() -> i32;
    fn life_jelly() -> i32;
    fn life_bigs() -> i32;
    fn life_fish_ptr() -> *const f32;
    fn life_jelly_ptr() -> *const f32;
    fn life_big_ptr() -> *const f32;
}
#[no_mangle]
pub extern "C" fn grid_ptr() -> *const f32 { unsafe { abyss_grid() } }
#[no_mangle]
pub extern "C" fn grid_size() -> u32 { unsafe { abyss_grid_size() as u32 } }
#[no_mangle]
pub extern "C" fn site_size() -> f32 { abyss::site() }
#[no_mangle]
pub extern "C" fn floor_at(x: f32, z: f32) -> f32 { abyss::floor(x, z) }
#[no_mangle]
pub extern "C" fn ground_at(x: f32, z: f32) -> f32 { abyss::ground(x, z) }
#[no_mangle]
pub extern "C" fn spires_n() -> u32 { unsafe { abyss_spires() as u32 } }
#[no_mangle]
pub extern "C" fn spires_ptr() -> *const f32 { unsafe { abyss_spire_ptr() } }
#[no_mangle]
pub extern "C" fn vents_n() -> u32 { unsafe { abyss_vents() as u32 } }
#[no_mangle]
pub extern "C" fn vents_ptr() -> *const f32 { unsafe { abyss_vent_ptr() } }
#[no_mangle]
pub extern "C" fn fish_n() -> u32 { unsafe { life_fish() as u32 } }
#[no_mangle]
pub extern "C" fn fish_ptr() -> *const f32 { unsafe { life_fish_ptr() } }
#[no_mangle]
pub extern "C" fn jelly_n() -> u32 { unsafe { life_jelly() as u32 } }
#[no_mangle]
pub extern "C" fn jelly_ptr() -> *const f32 { unsafe { life_jelly_ptr() } }
#[no_mangle]
pub extern "C" fn big_n() -> u32 { unsafe { life_bigs() as u32 } }
#[no_mangle]
pub extern "C" fn big_ptr() -> *const f32 { unsafe { life_big_ptr() } }
