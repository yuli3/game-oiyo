//! Gravity Atlas simulation core.
//!
//! Plain Newtonian N-body gravity in the orbital plane, G = 1.
//!   * massive bodies pull on each other (kick-drift-kick leapfrog, f64)
//!   * one ship is pulled by every body with the same integrator
//!   * tens of thousands of massless dust particles are pulled by every body (f32, semi-implicit Euler)
//!   * `predict` replays the very same step function on a scratch copy, so the line the player is
//!     shown is the path the ship will fly, bit for bit
//!
//! No wasm-bindgen: JavaScript reads and writes the static buffers through the exported pointers.
#![allow(static_mut_refs)]

pub const MAX_BODIES: usize = 16;
pub const BODY_STRIDE: usize = 8; // x y vx vy mass radius id flags
pub const MAX_PARTICLES: usize = 40_000;
pub const MAX_PATH: usize = 8_192;
pub const CLOSEST_STRIDE: usize = 6; // distance, ship x y, body x y, time

static mut BODIES: [f64; MAX_BODIES * BODY_STRIDE] = [0.0; MAX_BODIES * BODY_STRIDE];
static mut SCRATCH: [f64; MAX_BODIES * BODY_STRIDE] = [0.0; MAX_BODIES * BODY_STRIDE];
static mut NB: usize = 0;
/// x y vx vy alive time
static mut SHIP: [f64; 6] = [0.0; 6];
static mut PARTICLES: [f32; MAX_PARTICLES * 4] = [0.0; MAX_PARTICLES * 4];
static mut NP: usize = 0;
static mut PATH: [f32; MAX_PATH * 2] = [0.0; MAX_PATH * 2];
static mut CLOSEST: [f64; MAX_BODIES * CLOSEST_STRIDE] = [0.0; MAX_BODIES * CLOSEST_STRIDE];
static mut PREDICT_END: i32 = 0;
static mut MERGE: bool = false;
static mut MERGES: u32 = 0;
static mut ABSORBED: u32 = 0;
// Dust advances every fourth tick, even across separate step() calls (2026-12-21).
static mut DUST_ORIGIN: [[f32; 2]; MAX_BODIES] = [[0.0; 2]; MAX_BODIES];
static mut PARTICLE_TICK: u32 = 0;

/// Softening between massive bodies only, so a near miss in the sandbox does not fling them to infinity.
const BODY_SOFT2: f64 = 0.04;
/// Dust is stepped once for every this many body steps.
const PARTICLE_EVERY: u32 = 4;
/// Dust this far out is parked and skipped.
const FAR: f32 = 1.0e8;

#[no_mangle]
pub extern "C" fn bodies_ptr() -> *mut f64 { unsafe { BODIES.as_mut_ptr() } }
#[no_mangle]
pub extern "C" fn ship_ptr() -> *mut f64 { unsafe { SHIP.as_mut_ptr() } }
#[no_mangle]
pub extern "C" fn particles_ptr() -> *mut f32 { unsafe { PARTICLES.as_mut_ptr() } }
#[no_mangle]
pub extern "C" fn path_ptr() -> *mut f32 { unsafe { PATH.as_mut_ptr() } }
#[no_mangle]
pub extern "C" fn closest_ptr() -> *mut f64 { unsafe { CLOSEST.as_mut_ptr() } }
#[no_mangle]
pub extern "C" fn max_bodies() -> u32 { MAX_BODIES as u32 }
#[no_mangle]
pub extern "C" fn max_particles() -> u32 { MAX_PARTICLES as u32 }
#[no_mangle]
pub extern "C" fn max_path() -> u32 { MAX_PATH as u32 }

#[no_mangle]
pub extern "C" fn set_counts(bodies: u32, particles: u32) {
    unsafe {
        NB = (bodies as usize).min(MAX_BODIES);
        NP = (particles as usize).min(MAX_PARTICLES);
        MERGES = 0;
        ABSORBED = 0;
        PARTICLE_TICK = 0;
    }
}
#[no_mangle]
pub extern "C" fn body_count() -> u32 { unsafe { NB as u32 } }
#[no_mangle]
pub extern "C" fn set_merge(on: u32) { unsafe { MERGE = on != 0 } }
#[no_mangle]
pub extern "C" fn merge_count() -> u32 { unsafe { MERGES } }
#[no_mangle]
pub extern "C" fn absorbed_count() -> u32 { unsafe { ABSORBED } }
#[no_mangle]
pub extern "C" fn predict_end() -> i32 { unsafe { PREDICT_END } }

#[no_mangle]
pub extern "C" fn burn(dvx: f64, dvy: f64) {
    unsafe {
        SHIP[2] += dvx;
        SHIP[3] += dvy;
    }
}

#[inline(always)]
fn body_accels(b: &[f64], nb: usize, acc: &mut [f64; MAX_BODIES * 2]) {
    for a in acc.iter_mut().take(nb * 2) { *a = 0.0; }
    for i in 0..nb {
        let (xi, yi, mi) = (b[i * BODY_STRIDE], b[i * BODY_STRIDE + 1], b[i * BODY_STRIDE + 4]);
        for j in (i + 1)..nb {
            let dx = b[j * BODY_STRIDE] - xi;
            let dy = b[j * BODY_STRIDE + 1] - yi;
            let r2 = dx * dx + dy * dy + BODY_SOFT2;
            let inv = 1.0 / (r2 * r2.sqrt());
            let mj = b[j * BODY_STRIDE + 4];
            acc[i * 2] += mj * dx * inv;
            acc[i * 2 + 1] += mj * dy * inv;
            acc[j * 2] -= mi * dx * inv;
            acc[j * 2 + 1] -= mi * dy * inv;
        }
    }
}

/// Pull of every body on a point. Returns the acceleration and the index of a body the point is inside, if any.
#[inline(always)]
fn point_accel(b: &[f64], nb: usize, x: f64, y: f64) -> (f64, f64, i32) {
    let (mut ax, mut ay, mut hit) = (0.0, 0.0, -1);
    for i in 0..nb {
        let dx = b[i * BODY_STRIDE] - x;
        let dy = b[i * BODY_STRIDE + 1] - y;
        let r2 = dx * dx + dy * dy;
        let radius = b[i * BODY_STRIDE + 5];
        if r2 < radius * radius { hit = i as i32; }
        let inv = b[i * BODY_STRIDE + 4] / (r2 * r2.sqrt() + 1.0e-12);
        ax += dx * inv;
        ay += dy * inv;
    }
    (ax, ay, hit)
}

/// One kick-drift-kick step for the bodies and, when `ship` is alive, the ship. Returns the body the ship hit, or -1.
#[inline(always)]
fn advance(b: &mut [f64], nb: usize, ship: &mut [f64; 6], dt: f64) -> i32 {
    let mut acc = [0.0f64; MAX_BODIES * 2];
    let h = 0.5 * dt;
    let alive = ship[4] != 0.0;
    let mut hit = -1;
    let mut first = 1.0;
    body_accels(b, nb, &mut acc);
    if alive {
        let (ax, ay, _) = point_accel(b, nb, ship[0], ship[1]);
        ship[2] += ax * h;
        ship[3] += ay * h;

    }
    for i in 0..nb {
        let o = i * BODY_STRIDE;
        b[o + 2] += acc[i * 2] * h;
        b[o + 3] += acc[i * 2 + 1] * h;
        // Both half-kicked velocities are constant during drift. Endpoint tests miss
        // fast crossings, so solve for first entry in the body's frame (2026-12-21).
        if alive && b[o + 5] > 0.0 {
            let x = ship[0] - b[o];
            let y = ship[1] - b[o + 1];
            let dx = (ship[2] - b[o + 2]) * dt;
            let dy = (ship[3] - b[o + 3]) * dt;
            let c = x*x + y*y - b[o + 5]*b[o + 5];
            let dot = x*dx + y*dy;
            if c < 0.0 {
                first = 0.0;
                hit = i as i32;
            } else if dot < 0.0 {
                let disc = dot*dot - (dx*dx + dy*dy)*c;
                if disc > 0.0 {
                    let entry = c / (disc.sqrt() - dot);
                    if entry < first {
                        first = entry;
                        hit = i as i32;
                    }
                }
            }
        }
        b[o] += b[o + 2] * dt;
        b[o + 1] += b[o + 3] * dt;
    }
    body_accels(b, nb, &mut acc);
    for i in 0..nb {
        let o = i * BODY_STRIDE;
        b[o + 2] += acc[i * 2] * h;
        b[o + 3] += acc[i * 2 + 1] * h;
    }
    if alive {
        ship[0] += ship[2] * dt * first;
        ship[1] += ship[3] * dt * first;
    }
    if alive && hit < 0 {
        let (ax, ay, inside) = point_accel(b, nb, ship[0], ship[1]);
        ship[2] += ax * h;
        ship[3] += ay * h;
        hit = inside;
    }
    ship[5] += dt;
    hit
}

unsafe fn merge_bodies() {
    let mut i = 0;
    while i < NB {
        let mut j = i + 1;
        while j < NB {
            let (oi, oj) = (i * BODY_STRIDE, j * BODY_STRIDE);
            let dx = BODIES[oj] - BODIES[oi];
            let dy = BODIES[oj + 1] - BODIES[oi + 1];
            let reach = (BODIES[oi + 5] + BODIES[oj + 5]) * 0.8;
            if dx * dx + dy * dy < reach * reach {
                // The heavier one keeps its identity; momentum and volume are conserved.
                let (keep, gone) = if BODIES[oi + 4] >= BODIES[oj + 4] { (oi, oj) } else { (oj, oi) };
                let (m1, m2) = (BODIES[keep + 4], BODIES[gone + 4]);
                let m = m1 + m2;
                let merged = [
                    (BODIES[keep] * m1 + BODIES[gone] * m2) / m,
                    (BODIES[keep + 1] * m1 + BODIES[gone + 1] * m2) / m,
                    (BODIES[keep + 2] * m1 + BODIES[gone + 2] * m2) / m,
                    (BODIES[keep + 3] * m1 + BODIES[gone + 3] * m2) / m,
                    m,
                    (BODIES[keep + 5].powi(3) + BODIES[gone + 5].powi(3)).cbrt(),
                    BODIES[keep + 6],
                    BODIES[keep + 7],
                ];
                BODIES[oi..oi + BODY_STRIDE].copy_from_slice(&merged);
                // Compaction must preserve the surviving body's start point (2026-12-21).
                DUST_ORIGIN[i] = DUST_ORIGIN[keep / BODY_STRIDE];
                DUST_ORIGIN.copy_within(j + 1..NB, j);
                for k in j..NB - 1 {
                    for f in 0..BODY_STRIDE { BODIES[k * BODY_STRIDE + f] = BODIES[(k + 1) * BODY_STRIDE + f]; }
                }
                NB -= 1;
                MERGES += 1;
            } else {
                j += 1;
            }
        }
        i += 1;
    }
}

unsafe fn step_particles(dt: f32) {
    let nb = NB;
    let mut bx = [0.0f32; MAX_BODIES];
    let mut by = [0.0f32; MAX_BODIES];
    let mut bm = [0.0f32; MAX_BODIES];
    let mut br2 = [0.0f32; MAX_BODIES];
    let mut reach2 = [0.0f32; MAX_BODIES];
    for i in 0..nb {
        bx[i] = BODIES[i * BODY_STRIDE] as f32;
        by[i] = BODIES[i * BODY_STRIDE + 1] as f32;
        bm[i] = BODIES[i * BODY_STRIDE + 4] as f32;
        let r = BODIES[i * BODY_STRIDE + 5] as f32;
        br2[i] = r * r;
        // A particle drifting under one unit cannot reach beyond this expanded
        // sphere. Longer steps always take the exact path below (2026-12-21).
        let [sx, sy] = DUST_ORIGIN[i];
        let reach = r + 1.0 + (bx[i] - sx).hypot(by[i] - sy);
        reach2[i] = reach * reach;
    }
    for p in PARTICLES[..NP * 4].chunks_exact_mut(4) {
        let (x, y) = (p[0], p[1]);
        if x > FAR { continue; }
        let (mut ax, mut ay) = (0.0f32, 0.0f32);
        let mut near = false;
        for i in 0..nb {
            let dx = bx[i] - x;
            let dy = by[i] - y;
            let r2 = dx * dx + dy * dy;
            near |= r2 <= reach2[i];
            let inv = bm[i] / (r2 * r2.sqrt() + 1.0e-6);
            ax += dx * inv;
            ay += dy * inv;
        }
        p[2] += ax * dt;
        p[3] += ay * dt;
        let end_x = x + p[2] * dt;
        let end_y = y + p[3] * dt;
        // Closest point on the relative segment catches crossings missed by endpoint
        // sampling. Strict inequality preserves grazing trajectories (2026-12-21).
        let (mx, my) = (end_x - x, end_y - y);
        let dead = (near || mx * mx + my * my >= 1.0) && (0..nb).any(|i| {
            let [sx, sy] = DUST_ORIGIN[i];
            let (rx, ry) = (x - sx, y - sy);
            let (dx, dy) = (end_x - bx[i] - rx, end_y - by[i] - ry);
            let len2 = dx * dx + dy * dy;
            let t = if len2 > 0.0 { (-(rx * dx + ry * dy) / len2).clamp(0.0, 1.0) } else { 0.0 };
            let (cx, cy) = (rx + t * dx, ry + t * dy);
            cx * cx + cy * cy < br2[i]
        });
        if dead {
            p[0] = FAR * 10.0;
            p[2] = 0.0;
            p[3] = 0.0;
            ABSORBED += 1;
            continue;
        }
        p[0] = end_x;
        p[1] = end_y;
    }
}

/// Advance the world `steps` times by `dt`. Stops early and returns 100 + body index when the ship hits a body; 0 otherwise.
#[no_mangle]
pub extern "C" fn step(dt: f64, steps: u32) -> i32 {
    unsafe {
        for _ in 0..steps {
            if NP > 0 && PARTICLE_TICK % PARTICLE_EVERY == 0 {
                for i in 0..NB {
                    DUST_ORIGIN[i] = [BODIES[i * BODY_STRIDE] as f32, BODIES[i * BODY_STRIDE + 1] as f32];
                }
            }
            let hit = advance(&mut BODIES, NB, &mut SHIP, dt);
            if MERGE { merge_bodies(); }
            PARTICLE_TICK += 1;
            if NP > 0 && PARTICLE_TICK % PARTICLE_EVERY == 0 {
                step_particles((dt * PARTICLE_EVERY as f64) as f32);
            }
            if hit >= 0 {
                SHIP[4] = 0.0;
                return 100 + hit;
            }
        }
        0
    }
}

/// Fly a copy of the world forward with an extra burn applied now. Writes every `stride`-th ship position to the path
/// buffer and the closest approach to each body to the closest buffer. Returns the number of path points.
#[no_mangle]
pub extern "C" fn predict(dvx: f64, dvy: f64, dt: f64, steps: u32, stride: u32) -> u32 {
    unsafe {
        let nb = NB;
        SCRATCH.copy_from_slice(&BODIES);
        let mut ship = SHIP;
        ship[2] += dvx;
        ship[3] += dvy;
        ship[4] = 1.0;
        let stride = stride.max(1);
        for i in 0..nb { CLOSEST[i * CLOSEST_STRIDE] = f64::MAX; }
        PATH[0] = ship[0] as f32;
        PATH[1] = ship[1] as f32;
        let mut count = 1usize;
        PREDICT_END = 0;
        for s in 1..=steps {
            let hit = advance(&mut SCRATCH, nb, &mut ship, dt);
            for i in 0..nb {
                let o = i * BODY_STRIDE;
                let dx = SCRATCH[o] - ship[0];
                let dy = SCRATCH[o + 1] - ship[1];
                let d = (dx * dx + dy * dy).sqrt();
                let c = i * CLOSEST_STRIDE;
                if d < CLOSEST[c] {
                    CLOSEST[c] = d;
                    CLOSEST[c + 1] = ship[0];
                    CLOSEST[c + 2] = ship[1];
                    CLOSEST[c + 3] = SCRATCH[o];
                    CLOSEST[c + 4] = SCRATCH[o + 1];
                    CLOSEST[c + 5] = ship[5];
                }
            }
            let last = hit >= 0 || s == steps;
            if (s % stride == 0 || last) && count < MAX_PATH {
                PATH[count * 2] = ship[0] as f32;
                PATH[count * 2 + 1] = ship[1] as f32;
                count += 1;
            }
            if hit >= 0 {
                PREDICT_END = 100 + hit;
                break;
            }
        }
        count as u32
    }
}

/// Total mechanical energy of the massive bodies (the softening is included, so this is what the integrator conserves).
#[no_mangle]
pub extern "C" fn energy() -> f64 {
    unsafe {
        let mut e = 0.0;
        for i in 0..NB {
            let o = i * BODY_STRIDE;
            e += 0.5 * BODIES[o + 4] * (BODIES[o + 2] * BODIES[o + 2] + BODIES[o + 3] * BODIES[o + 3]);
            for j in (i + 1)..NB {
                let p = j * BODY_STRIDE;
                let dx = BODIES[p] - BODIES[o];
                let dy = BODIES[p + 1] - BODIES[o + 1];
                e -= BODIES[o + 4] * BODIES[p + 4] / (dx * dx + dy * dy + BODY_SOFT2).sqrt();
            }
        }
        e
    }
}
