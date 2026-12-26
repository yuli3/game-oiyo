//! True Orbit core. Rust decides what happens (where worlds are, how craft move, whether a mission is met); the C++
//! side, linked into the same module, builds the ground and draws it. Both read the same memory: `WORLD` and `CRAFT`.
//!
//! One thread, one instance: the page calls in from its frame loop, so plain statics are enough.
#![allow(static_mut_refs)]
#![allow(clippy::missing_safety_doc)]
#![allow(clippy::too_many_arguments)]

mod bodies;
mod flight;
mod land;
mod plan;
mod vec3;

use bodies::*;
use flight::*;
use land::*;
use plan::*;
use vec3::V3;

/// Per body: position xyz (km, Sun at 0), then the body x, y, z axes. 12 numbers.
pub const WORLD_STRIDE: usize = 12;
#[no_mangle]
pub static mut WORLD: [f64; N * WORLD_STRIDE] = [0.0; N * WORLD_STRIDE];

/// 0-2 position (km, Sun at 0) · 3-5 velocity in its frame (km/s) · 6 frame body · 7-9 place in its frame (km)
/// 10-12 up axis · 13-15 forward axis · 16 throttle · 17 fuel left (0-1) · 18 height (km or, landing, m)
/// 19 climb (km/s or m/s) · 20 sideways speed · 21 ground slope (deg) · 22 phase 0 fly 1 landed 2 crashed
/// 23-27 touchdown numbers · 28 lowest, 29 highest point of the orbit (km above ground) · 30 speed (km/s)
/// 31-33 site minus craft, inertial (m) · 34 lean east, 35 lean north (deg) · 36 metres to the site · 37 kind 0 none 1 orbiter 2 lander
#[no_mangle]
pub static mut CRAFT: [f64; 40] = [0.0; 40];

/// In and out numbers for the page. See each function.
#[no_mangle]
pub static mut IO: [f64; 160] = [0.0; 160];

struct Sim {
    t: f64,
    ship: Option<State>,
    path: Path,
    nodes: Vec<Node>,
    goals: Vec<Goal>,
    target: Option<Target>,
    lander: Option<Lander>,
    verdicts: Vec<Verdict>,
    drawn: Vec<f64>,
}

static mut SIM: Sim = Sim {
    t: 0.0,
    ship: None,
    path: Path { pts: Vec::new(), impact: None, cut: false },
    nodes: Vec::new(),
    goals: Vec::new(),
    target: None,
    lander: None,
    verdicts: Vec::new(),
    drawn: Vec::new(),
};

fn sim() -> &'static mut Sim {
    unsafe { &mut *std::ptr::addr_of_mut!(SIM) }
}
fn io() -> &'static mut [f64; 160] {
    unsafe { &mut *std::ptr::addr_of_mut!(IO) }
}
fn craft() -> &'static mut [f64; 40] {
    unsafe { &mut *std::ptr::addr_of_mut!(CRAFT) }
}
fn put(to: &mut [f64], v: V3) {
    to[0] = v.0;
    to[1] = v.1;
    to[2] = v.2;
}

#[no_mangle]
pub extern "C" fn world_ptr() -> *const f64 {
    std::ptr::addr_of!(WORLD) as *const f64
}
#[no_mangle]
pub extern "C" fn craft_ptr() -> *const f64 {
    std::ptr::addr_of!(CRAFT) as *const f64
}
#[no_mangle]
pub extern "C" fn io_ptr() -> *mut f64 {
    std::ptr::addr_of_mut!(IO) as *mut f64
}
/// Memory for the page to fill (textures of heights, star lists). Never freed: each is loaded once.
#[no_mangle]
pub extern "C" fn alloc(bytes: usize) -> *mut u8 {
    let mut v: Vec<u64> = Vec::with_capacity(bytes.div_ceil(8));
    let p = v.as_mut_ptr() as *mut u8;
    std::mem::forget(v);
    p
}

/// Put every world where it is at `t` (seconds since J2000).
#[no_mangle]
pub extern "C" fn set_time(t: f64) {
    sim().t = t;
    let w = unsafe { &mut *std::ptr::addr_of_mut!(WORLD) };
    for i in 0..N {
        let q = &mut w[i * WORLD_STRIDE..(i + 1) * WORLD_STRIDE];
        put(q, position(i, t));
        let r = rotation(i, t);
        put(&mut q[3..], r.0);
        put(&mut q[6..], r.1);
        put(&mut q[9..], r.2);
    }
}

#[no_mangle]
pub extern "C" fn body_radius(i: usize) -> f64 {
    BODIES[i].radius
}
#[no_mangle]
pub extern "C" fn body_gm(i: usize) -> f64 {
    BODIES[i].gm
}
#[no_mangle]
pub extern "C" fn body_soi(i: usize) -> f64 {
    soi(i)
}

// ---- Craft in orbit ----------------------------------------------------------------------------------------------

#[no_mangle]
pub extern "C" fn clear_craft() {
    let s = sim();
    s.ship = None;
    s.lander = None;
    s.target = None;
    s.path.pts.clear();
    s.nodes.clear();
    s.goals.clear();
    craft().fill(0.0);
}

fn begin(s: State) {
    let q = sim();
    q.lander = None;
    q.ship = Some(s);
    q.path.pts.clear();
    q.path.pts.push(s);
}

/// An orbit from lowest and highest height (km) in the plane of `x`,`n`, at `angle` degrees past the lowest point.
fn orbit_state(body: usize, t: f64, pe: f64, ap: f64, x: V3, n: V3, angle: f64) -> State {
    let radius = BODIES[body].radius;
    let (rp, ra) = (pe + radius, ap + radius);
    let e = (ra - rp) / (ra + rp);
    let p = rp * (1.0 + e);
    let (sn, cs) = angle.to_radians().sin_cos();
    let y = n.cross(x).unit();
    let r = p / (1.0 + e * cs);
    let w = (BODIES[body].gm / p).sqrt();
    State { t, c: body, r: (x * cs + y * sn) * r, v: (x * -sn + y * (e + cs)) * w }
}

/// Start in orbit round `body`, tilted `inc` degrees from its equator, rising node at `node` degrees.
#[no_mangle]
pub extern "C" fn start_orbit(body: usize, t: f64, pe: f64, ap: f64, inc: f64, node: f64, angle: f64) {
    let r = rotation(body, t);
    // Equatorial axes that do not turn with the world.
    let z = r.2;
    let x0 = V3(1.0, 0.0, 0.0);
    let x = (x0 - z * x0.dot(z)).unit();
    let y = z.cross(x);
    let (sn, cn) = node.to_radians().sin_cos();
    let (si, ci) = inc.to_radians().sin_cos();
    let line = x * cn + y * sn;
    let normal = z * ci + line.cross(z) * si;
    begin(orbit_state(body, t, pe, ap, line, normal, angle));
}

/// Start in a round orbit whose plane holds `target` as it will be at `t_arrive`. `angle` is measured from the point
/// opposite the target.
#[no_mangle]
pub extern "C" fn start_orbit_towards(body: usize, t: f64, alt: f64, target: usize, t_arrive: f64, angle: f64) {
    let to = relative(target, body, t_arrive);
    let vel = local_velocity(target, t_arrive);
    let n = to.cross(vel).unit();
    begin(orbit_state(body, t, alt, alt, -to.unit(), n, angle));
}

/// Start in a round orbit from which `target` can be reached at `t_arrive`: the plane holds the departure direction.
/// Returns the ideal burn (km/s); IO[0] is the burn angle in degrees before the departure direction.
#[no_mangle]
pub extern "C" fn start_departure(body: usize, t: f64, alt: f64, target: usize, t_arrive: f64, angle: f64) -> f64 {
    let gm = BODIES[SUN].gm;
    let Some((v1, _)) = lambert(gm, position(body, t), position(target, t_arrive), t_arrive - t) else {
        return -1.0;
    };
    let vinf = v1 - velocity(body, t);
    let dir = vinf.unit();
    let north = V3(0.0, 0.0, 1.0);
    let n = (north - dir * north.dot(dir)).unit();
    let r = BODIES[body].radius + alt;
    let g = BODIES[body].gm;
    let v2 = vinf.dot(vinf);
    let ecc = 1.0 + r * v2 / g;
    // Angle from the burn to the way out.
    let turn = (-1.0 / ecc).acos();
    let y = n.cross(dir);
    let x = dir * turn.cos() - y * turn.sin();
    io()[0] = turn.to_degrees();
    begin(orbit_state(body, t, alt, alt, x.unit(), n, angle));
    (v2 + 2.0 * g / r).sqrt() - (g / r).sqrt()
}

/// Start on the way between two worlds: left `from` at `t0`, will meet `to` at `t1`, and it is now `t`.
#[no_mangle]
pub extern "C" fn start_cruise(from: usize, t0: f64, to: usize, t1: f64, t: f64) -> i32 {
    let gm = BODIES[SUN].gm;
    let (r0, r1) = (position(from, t0), position(to, t1));
    let Some((v0, _)) = lambert(gm, r0, r1, t1 - t0) else {
        return 0;
    };
    let mid = coast(State { t: t0, c: SUN, r: r0, v: v0 }, t, false);
    begin(mid);
    1
}

/// Start at a place and speed in the frame of `body` (km, km/s), read from IO[0..6].
#[no_mangle]
pub extern "C" fn start_state(body: usize, t: f64) {
    let q = io();
    begin(State { t, c: body, r: V3(q[0], q[1], q[2]), v: V3(q[3], q[4], q[5]) });
}

/// Another craft on a round orbit in the plane of ours, `ahead` degrees in front.
#[no_mangle]
pub extern "C" fn add_target(alt: f64, ahead: f64) {
    let q = sim();
    if let Some(s) = q.ship {
        let n = s.r.cross(s.v).unit();
        let x = s.r.unit();
        let y = n.cross(x);
        let (sn, cs) = ahead.to_radians().sin_cos();
        let radius = BODIES[s.c].radius + alt;
        q.target = Some(Target {
            c: s.c,
            t: s.t,
            x: x * cs + y * sn,
            y: y * cs - x * sn,
            radius,
            rate: (BODIES[s.c].gm / radius.powi(3)).sqrt(),
        });
    }
}

/// Goals from IO: six numbers each (kind, body, lo, hi, lo2, hi2).
#[no_mangle]
pub extern "C" fn set_goals(n: usize) {
    let q = io();
    sim().goals = (0..n.min(8))
        .map(|i| {
            let g = &q[i * 6..];
            Goal { kind: g[0] as usize, body: g[1] as usize, lo: g[2], hi: g[3], lo2: g[4], hi2: g[5] }
        })
        .collect();
}

fn report(cost: f64) {
    let q = sim();
    let o = io();
    o[0] = cost;
    o[1] = q.path.impact.map_or(-1.0, |b| b as f64);
    o[2] = q.path.end().t;
    o[3] = q.path.pts.len() as f64;
    o[4] = q.path.cut as i32 as f64;
    for (i, v) in q.verdicts.iter().enumerate() {
        o[8 + i * 4] = v.cost;
        o[9 + i * 4] = v.a;
        o[10 + i * 4] = v.b;
        o[11 + i * 4] = v.t;
    }
}

fn read_nodes(n: usize) {
    let q = io();
    sim().nodes = (0..n.min(8))
        .map(|i| Node { t: q[i * 4], dv: V3(q[i * 4 + 1], q[i * 4 + 2], q[i * 4 + 3]) })
        .collect();
}

/// Fly a plan of `n` burns (IO: time, forward, up, out each) for `span` seconds and judge it. Results in IO:
/// 0 cost · 1 world hit or -1 · 2 end time · 3 points · 8+4i goal i: cost, a, b, time.
#[no_mangle]
pub extern "C" fn plan(n: usize, span: f64) -> f64 {
    read_nodes(n);
    let q = sim();
    let Some(s) = q.ship else {
        return -1.0;
    };
    fly(s, &q.nodes, s.t + span, &mut q.path);
    let cost = judge(&q.path, &q.goals, &q.target, s.t, &mut q.verdicts);
    report(cost);
    cost
}

/// Improve the burns from `free_from` on. New burns are left in IO[64..], results as for `plan`.
#[no_mangle]
pub extern "C" fn nudge(n: usize, free_from: usize, span: f64, t_step: f64, v_step: f64, rounds: usize) -> f64 {
    read_nodes(n);
    let q = sim();
    let Some(s) = q.ship else {
        return -1.0;
    };
    refine(s, &mut q.nodes, free_from, span, &q.goals, &q.target, &mut q.path, t_step, v_step, rounds);
    let cost = judge(&q.path, &q.goals, &q.target, s.t, &mut q.verdicts);
    report(cost);
    for (i, m) in q.nodes.iter().enumerate() {
        let o = &mut io()[64 + i * 4..];
        o[0] = m.t;
        o[1] = m.dv.0;
        o[2] = m.dv.1;
        o[3] = m.dv.2;
    }
    cost
}

/// Make the planned place at `t` the new start (a burn has been flown for real).
#[no_mangle]
pub extern "C" fn commit(t: f64) {
    let q = sim();
    if q.ship.is_some() && !q.path.pts.is_empty() {
        let i = q.path.pts.partition_point(|p| p.t <= t).max(1) - 1;
        let s = coast(q.path.pts[i], t.min(q.path.end().t).max(q.path.pts[i].t), true);
        q.ship = Some(s);
    }
}

/// Put the craft on its planned path at `t` and fill `CRAFT`.
#[no_mangle]
pub extern "C" fn craft_at(t: f64) {
    let q = sim();
    let o = craft();
    if q.lander.is_some() || q.path.pts.is_empty() {
        return;
    }
    let s = q.path.sample(t);
    put(o, position(s.c, t) + s.r);
    put(&mut o[3..], s.v);
    o[6] = s.c as f64;
    put(&mut o[7..], s.r);
    let out = s.r.unit();
    let fwd = s.v.unit();
    // Long axis along the motion, with "down" towards the world.
    put(&mut o[10..], fwd);
    put(&mut o[13..], (out - fwd * out.dot(fwd)).unit());
    let radius = BODIES[s.c].radius;
    let (pe, ap) = apsides(&s);
    o[18] = s.r.len() - radius;
    o[19] = s.v.dot(out);
    o[20] = (s.v - out * s.v.dot(out)).len();
    o[22] = 0.0;
    o[28] = pe - radius;
    o[29] = ap - radius;
    o[30] = s.v.len();
    o[37] = 1.0;
}

/// The other craft at `t`: position in IO[0..3] (km, Sun at 0). Returns 0 when there is none.
#[no_mangle]
pub extern "C" fn target_at(t: f64) -> i32 {
    match &sim().target {
        Some(g) => {
            put(io(), position(g.c, t) + g.at(t).r);
            1
        }
        None => 0,
    }
}

/// The planned path as seen from `focus` (which moves): x, y, z, t per point, km. Returns the count; `path_ptr` holds it.
#[no_mangle]
pub extern "C" fn path_seen_from(focus: usize) -> usize {
    let q = sim();
    q.drawn.clear();
    let mut put = |p: &State| {
        let r = p.r - relative(focus, p.c, p.t);
        q.drawn.extend_from_slice(&[r.0, r.1, r.2, p.t]);
    };
    // Close to the craft the line has to pass through it: extra points, ever closer in time to now.
    let near: Vec<f64> = (0..24).map(|k| 0.004 * 2f64.powi(k)).collect();
    let mut extra: Vec<f64> = near.iter().rev().map(|d| q.t - d).collect();
    extra.push(q.t);
    extra.extend(near.iter().map(|d| q.t + d));
    let (first, last) = (q.path.pts.first().map_or(0.0, |p| p.t), q.path.pts.last().map_or(0.0, |p| p.t));
    let mut e = extra.into_iter().filter(|t| *t > first && *t < last).peekable();
    for p in &q.path.pts {
        while let Some(t) = e.next_if(|t| *t < p.t) {
            put(&q.path.sample(t));
        }
        put(p);
    }
    q.drawn.len() / 4
}
#[no_mangle]
pub extern "C" fn path_ptr() -> *const f64 {
    sim().drawn.as_ptr()
}

/// Marker `k` for the page (IO[120 + 4k]: place, km, and radius, km): where the plan is at `t`, drawn as the path is.
#[no_mangle]
pub extern "C" fn mark_path(k: usize, t: f64, focus: usize) {
    let q = sim();
    if k < 8 && !q.path.pts.is_empty() {
        let p = q.path.sample(t);
        let o = &mut io()[120 + k * 4..];
        put(o, position(focus, q.t) + p.r - relative(focus, p.c, p.t));
        o[3] = 0.001;
    }
}
/// Marker `k`: where `body` will be at `t`, as seen from `focus`.
#[no_mangle]
pub extern "C" fn mark_body(k: usize, body: usize, t: f64, focus: usize) {
    if k < 8 {
        let o = &mut io()[120 + k * 4..];
        put(o, position(focus, sim().t) + relative(body, focus, t));
        o[3] = BODIES[body].radius;
    }
}
/// Marker `k`: the other craft at `t`.
#[no_mangle]
pub extern "C" fn mark_target(k: usize, t: f64) {
    if let (true, Some(g)) = (k < 8, &sim().target) {
        let o = &mut io()[120 + k * 4..];
        put(o, position(g.c, sim().t) + g.at(t).r);
        o[3] = 0.001;
    }
}

/// The orbit of a world round its parent, `n` points over one turn from `t`, into the same buffer.
#[no_mangle]
pub extern "C" fn orbit_of(body: usize, t: f64, n: usize) -> usize {
    let q = sim();
    let b = &BODIES[body];
    let turn = std::f64::consts::TAU * (b.a.powi(3) / BODIES[b.parent].gm).sqrt();
    q.drawn.clear();
    for i in 0..n {
        let r = local(body, t - turn * (i as f64) / (n as f64 - 1.0));
        q.drawn.extend_from_slice(&[r.0, r.1, r.2, t]);
    }
    n
}

// ---- Landing -----------------------------------------------------------------------------------------------------

#[no_mangle]
pub extern "C" fn start_landing(
    body: usize,
    t: f64,
    lat: f64,
    lon: f64,
    back: f64,
    alt: f64,
    heading: f64,
    speed: f64,
    sink: f64,
) {
    let q = sim();
    q.ship = None;
    q.path.pts.clear();
    q.t = t;
    q.lander = Some(Lander::new(body, lat, lon, back, alt, heading, speed, sink));
    lander_out(t);
}

/// How full the tanks are when the player takes over, 0-1.
#[no_mangle]
pub extern "C" fn set_fuel(part: f64) {
    let q = sim();
    if let Some(l) = &mut q.lander {
        l.fuel = l.craft.fuel * part.clamp(0.0, 1.0);
    }
    lander_out(q.t);
}

/// Faults for this descent: a stuck thruster's push east and north (m/s2), how much it swells, and how quickly the
/// craft still turns (1 is healthy).
#[no_mangle]
pub extern "C" fn set_faults(east: f64, north: f64, sway: f64, agile: f64) {
    if let Some(l) = &mut sim().lander {
        l.push = [east, north, sway];
        l.agile = agile.clamp(0.2, 1.0);
    }
}

/// Move the target `east` and `north` metres.
#[no_mangle]
pub extern "C" fn move_site(east: f64, north: f64) {
    if let Some(l) = &mut sim().lander {
        let ax = local_axes(l.site);
        let d = (l.site + ax.east * east + ax.north * north).unit();
        l.site = d * (BODIES[l.body].radius * 1000.0 + ground(l.body, d));
    }
}

/// Steepest slope (deg) within `room` metres of a place: 0 is a table. For choosing where a landing may be set.
#[no_mangle]
pub extern "C" fn slope_at(body: usize, lat: f64, lon: f64, room: f64) -> f64 {
    let d = direction(lat, lon);
    let r = BODIES[body].radius * 1000.0;
    let l = local_axes(d);
    let h = |e: f64, n: f64| ground(body, d * r + l.east * e + l.north * n);
    let mut most = 0.0f64;
    for i in -2..=2 {
        for j in -2..=2 {
            let (e, n) = (room * i as f64 / 2.0, room * j as f64 / 2.0);
            let dx = (h(e + 4.0, n) - h(e - 4.0, n)) / 8.0;
            let dy = (h(e, n + 4.0) - h(e, n - 4.0)) / 8.0;
            most = most.max((dx * dx + dy * dy).sqrt());
        }
    }
    most.atan().to_degrees()
}

fn lander_out(t: f64) {
    let q = sim();
    let Some(l) = &q.lander else {
        return;
    };
    let o = craft();
    let rot = rotation(l.body, t);
    let rel = rot.apply(l.p) * 1e-3;
    put(o, position(l.body, t) + rel);
    let ax = local_axes(l.p);
    let climb = l.v.dot(ax.up);
    let side = l.v - ax.up * climb;
    put(&mut o[3..], rot.apply(l.v) * 1e-3);
    o[6] = l.body as f64;
    put(&mut o[7..], rel);
    put(&mut o[10..], rot.apply(l.up));
    put(&mut o[13..], rot.apply(l.fwd));
    o[16] = l.throttle;
    o[17] = l.fuel / l.craft.fuel;
    o[18] = l.altitude();
    o[19] = climb;
    o[20] = side.len();
    o[21] = l.slope().0;
    o[22] = match l.phase {
        Phase::Flying => 0.0,
        Phase::Landed => 1.0,
        Phase::Crashed => 2.0,
    };
    o[23..28].copy_from_slice(&l.touch);
    o[30] = l.v.len() * 1e-3;
    let to = l.site - l.p;
    put(&mut o[31..], rot.apply(to));
    o[34] = l.up.dot(ax.east).atan2(l.up.dot(ax.up)).to_degrees();
    o[35] = l.up.dot(ax.north).atan2(l.up.dot(ax.up)).to_degrees();
    o[36] = (l.p.unit() - l.site.unit()).len() * l.site.len();
    o[37] = 2.0;
    o[38] = l.v.dot(ax.east);
    o[39] = l.v.dot(ax.north);
}

/// Advance the lander by `n` steps of 1/120 s. `auto` 1 hands everything to the guidance; 2 keeps the player's lean and
/// works the engine to sink at `power` m/s, as Apollo's descent computer did for the last stretch (its program 66).
#[no_mangle]
pub extern "C" fn land_step(t: f64, n: usize, lean_e: f64, lean_n: f64, power: f64, auto: i32) {
    if let Some(l) = &mut sim().lander {
        for _ in 0..n {
            let (e, no, p) = match auto {
                1 => l.autopilot(),
                2 => (lean_e, lean_n, l.hold_sink(power)),
                _ => (lean_e, lean_n, power),
            };
            l.step(1.0 / 120.0, e, no, p);
        }
    }
    lander_out(t);
}

/// Bring the site under a lander that may land anywhere (free flight).
#[no_mangle]
pub extern "C" fn site_here() {
    if let Some(l) = &mut sim().lander {
        let d = l.p.unit();
        l.site = d * (BODIES[l.body].radius * 1000.0 + ground(l.body, d));
    }
}

// ---- Maths for the C++ side, which has no library of its own -----------------------------------------------------

#[no_mangle]
pub extern "C" fn m_sin(x: f64) -> f64 {
    x.sin()
}
#[no_mangle]
pub extern "C" fn m_cos(x: f64) -> f64 {
    x.cos()
}
#[no_mangle]
pub extern "C" fn m_tan(x: f64) -> f64 {
    x.tan()
}
#[no_mangle]
pub extern "C" fn m_asin(x: f64) -> f64 {
    x.asin()
}
#[no_mangle]
pub extern "C" fn m_acos(x: f64) -> f64 {
    x.acos()
}
#[no_mangle]
pub extern "C" fn m_atan2(y: f64, x: f64) -> f64 {
    y.atan2(x)
}
#[no_mangle]
pub extern "C" fn m_exp(x: f64) -> f64 {
    x.exp()
}
#[no_mangle]
pub extern "C" fn m_log(x: f64) -> f64 {
    x.ln()
}
#[no_mangle]
pub extern "C" fn m_pow(x: f64, y: f64) -> f64 {
    x.powf(y)
}
