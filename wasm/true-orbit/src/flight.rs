//! Coasting flight. The craft is integrated in the frame of the world whose sphere of influence it is in, with the
//! other worlds pulling as perturbers (Dormand-Prince 5(4), f64). Burns are instant changes of velocity.
use crate::bodies::*;
use crate::vec3::V3;

#[derive(Clone, Copy, Debug)]
pub struct State {
    pub t: f64,
    pub c: usize,
    pub r: V3,
    pub v: V3,
}

#[derive(Clone, Copy, Debug, Default)]
pub struct Node {
    pub t: f64,
    /// Forward, up (orbit normal) and out (away from the world), km/s.
    pub dv: V3,
}

/// Children that matter as perturbers, by central body.
fn perturbers(c: usize) -> &'static [usize] {
    match c {
        SUN => &[1, 2, 3, 4, 5, 6, 7, 8, 9],
        EARTH => &[SUN, MOON],
        MARS | 1 | 2 | 7 => &[SUN],
        5 => &[SUN, 11, 12, 13, 14],
        6 => &[SUN, 15, 16],
        8 => &[SUN, 17],
        9 => &[SUN, 18],
        MOON => &[SUN, EARTH],
        11..=14 => &[SUN, 5],
        15 | 16 => &[SUN, 6],
        17 => &[SUN, 8],
        _ => &[SUN, 9],
    }
}

/// Position of `j` as seen from `c`, without the loss of digits of two heliocentric positions where possible.
pub fn relative(j: usize, c: usize, t: f64) -> V3 {
    if j == c {
        V3::ZERO
    } else if j != SUN && BODIES[j].parent == c {
        local(j, t)
    } else if c != SUN && BODIES[c].parent == j {
        -local(c, t)
    } else {
        position(j, t) - position(c, t)
    }
}

fn accel(c: usize, r: V3, t: f64, perturb: bool) -> V3 {
    let d2 = r.dot(r);
    let mut a = r * (-BODIES[c].gm / (d2 * d2.sqrt()));
    if perturb {
        for &j in perturbers(c) {
            let d = relative(j, c, t);
            let s = d - r;
            let (ls, ld) = (s.len(), d.len());
            let gm = BODIES[j].gm;
            a += s * (gm / (ls * ls * ls)) - d * (gm / (ld * ld * ld));
        }
    }
    a
}

/// One Dormand-Prince step. Returns the new state and an error estimate relative to the tolerance.
fn dp_step(s: &State, h: f64, perturb: bool) -> (State, f64) {
    const A: [[f64; 6]; 6] = [
        [1.0 / 5.0, 0.0, 0.0, 0.0, 0.0, 0.0],
        [3.0 / 40.0, 9.0 / 40.0, 0.0, 0.0, 0.0, 0.0],
        [44.0 / 45.0, -56.0 / 15.0, 32.0 / 9.0, 0.0, 0.0, 0.0],
        [19372.0 / 6561.0, -25360.0 / 2187.0, 64448.0 / 6561.0, -212.0 / 729.0, 0.0, 0.0],
        [9017.0 / 3168.0, -355.0 / 33.0, 46732.0 / 5247.0, 49.0 / 176.0, -5103.0 / 18656.0, 0.0],
        [35.0 / 384.0, 0.0, 500.0 / 1113.0, 125.0 / 192.0, -2187.0 / 6784.0, 11.0 / 84.0],
    ];
    const C: [f64; 6] = [0.2, 0.3, 0.8, 8.0 / 9.0, 1.0, 1.0];
    const E: [f64; 7] = [
        71.0 / 57600.0,
        0.0,
        -71.0 / 16695.0,
        71.0 / 1920.0,
        -17253.0 / 339200.0,
        22.0 / 525.0,
        -1.0 / 40.0,
    ];
    let mut kr = [V3::ZERO; 7];
    let mut kv = [V3::ZERO; 7];
    kr[0] = s.v;
    kv[0] = accel(s.c, s.r, s.t, perturb);
    let (mut r, mut v) = (s.r, s.v);
    for i in 0..6 {
        r = s.r;
        v = s.v;
        for j in 0..=i {
            r += kr[j] * (h * A[i][j]);
            v += kv[j] * (h * A[i][j]);
        }
        kr[i + 1] = v;
        kv[i + 1] = accel(s.c, r, s.t + C[i] * h, perturb);
    }
    let (mut er, mut ev) = (V3::ZERO, V3::ZERO);
    for i in 0..7 {
        er += kr[i] * (h * E[i]);
        ev += kv[i] * (h * E[i]);
    }
    let tol = 1e-10;
    let e = (er.len() / (tol * s.r.len() + 1e-7)).max(ev.len() / (tol * s.v.len() + 1e-10));
    (State { t: s.t + h, c: s.c, r, v }, e)
}

/// Longest step that keeps the drawn line smooth and cannot jump over a sphere of influence.
fn step_limit(s: &State, perturb: bool) -> f64 {
    let d = s.r.len();
    let pace = (BODIES[s.c].gm / (d * d * d)).sqrt().max(s.v.len() / d * 0.8);
    let mut h = 0.12 / pace;
    if perturb {
        for &j in perturbers(s.c) {
            if j == SUN || BODIES[j].parent != s.c {
                continue;
            }
            let gap = (relative(j, s.c, s.t) - s.r).len() - soi(j);
            let speed = s.v.len() + (BODIES[s.c].gm / BODIES[j].a).sqrt();
            h = h.min((gap.max(0.0) * 0.5 + soi(j) * 0.15) / speed);
        }
    }
    h.max(0.5)
}

/// Hand the craft over to another frame when it crosses a sphere of influence.
fn hand_over(s: &State) -> Option<State> {
    let c = s.c;
    if c != SUN && s.r.len() > soi(c) * 1.02 {
        let p = BODIES[c].parent;
        return Some(State { t: s.t, c: p, r: s.r + local(c, s.t), v: s.v + local_velocity(c, s.t) });
    }
    for j in 1..N {
        if BODIES[j].parent != c || j == c {
            continue;
        }
        if c == SUN && (BODIES[j].a - s.r.len()).abs() > BODIES[j].a * 0.35 {
            continue;
        }
        let d = local(j, s.t);
        if (s.r - d).len() < soi(j) {
            return Some(State { t: s.t, c: j, r: s.r - d, v: s.v - local_velocity(j, s.t) });
        }
    }
    None
}

pub fn burn(s: &State, dv: V3) -> State {
    let pro = s.v.unit();
    let nrm = s.r.cross(s.v).unit();
    let out = pro.cross(nrm);
    State { v: s.v + pro * dv.0 + nrm * dv.1 + out * dv.2, ..*s }
}

/// Fly without recording. Used to place craft exactly.
pub fn coast(mut s: State, t_end: f64, perturb: bool) -> State {
    let dir = (t_end - s.t).signum();
    let mut h = step_limit(&s, perturb) * 0.5;
    while (t_end - s.t) * dir > 1e-6 {
        let step = h.min(step_limit(&s, perturb)).min((t_end - s.t).abs());
        let (n, e) = dp_step(&s, step * dir, perturb);
        if e <= 1.0 || step < 1e-3 {
            s = n;
            if perturb {
                if let Some(q) = hand_over(&s) {
                    s = q;
                }
            }
        }
        h = step * (0.9 * e.max(1e-6).powf(-0.2)).clamp(0.2, 4.0);
    }
    s
}

pub const MAX_POINTS: usize = 6000;

pub struct Path {
    pub pts: Vec<State>,
    /// World hit before the end, if any.
    pub impact: Option<usize>,
    /// The path ran out of room before its end time.
    pub cut: bool,
}

/// Fly the plan and keep every step. `nodes` must be in time order.
pub fn fly(start: State, nodes: &[Node], t_end: f64, path: &mut Path) {
    path.pts.clear();
    path.impact = None;
    path.cut = false;
    let mut s = start;
    path.pts.push(s);
    let mut next = 0;
    let mut h = step_limit(&s, true) * 0.5;
    let mut guard = 0;
    while s.t < t_end - 1e-6 {
        guard += 1;
        if path.pts.len() >= MAX_POINTS || guard > MAX_POINTS * 3 {
            path.cut = true;
            return;
        }
        while next < nodes.len() && nodes[next].t <= s.t + 1e-6 {
            s = burn(&s, nodes[next].dv);
            next += 1;
            path.pts.push(s);
        }
        let stop = if next < nodes.len() { nodes[next].t.min(t_end) } else { t_end };
        let step = h.min(step_limit(&s, true)).min(stop - s.t).max(1e-6);
        let (n, e) = dp_step(&s, step, true);
        h = step * (0.9 * e.max(1e-6).powf(-0.2)).clamp(0.2, 4.0);
        if e > 1.0 && step > 1e-3 {
            continue;
        }
        let radius = BODIES[n.c].radius;
        if n.r.len() < radius && s.r.len() >= radius {
            // Walk back to the ground.
            let (mut lo, mut hi) = (0.0, step);
            let mut at = n;
            for _ in 0..40 {
                let mid = 0.5 * (lo + hi);
                at = dp_step(&s, mid, true).0;
                if at.r.len() < radius {
                    hi = mid;
                } else {
                    lo = mid;
                }
            }
            path.pts.push(at);
            path.impact = Some(n.c);
            return;
        }
        s = n;
        path.pts.push(s);
        if let Some(q) = hand_over(&s) {
            s = q;
            path.pts.push(s);
        }
    }
}

/// Cubic Hermite between two states of one frame.
pub fn blend(a: &State, b: &State, t: f64) -> (V3, V3) {
    let h = b.t - a.t;
    if h <= 0.0 {
        return (b.r, b.v);
    }
    let x = ((t - a.t) / h).clamp(0.0, 1.0);
    let (x2, x3) = (x * x, x * x * x);
    let r = a.r * (2.0 * x3 - 3.0 * x2 + 1.0)
        + a.v * (h * (x3 - 2.0 * x2 + x))
        + b.r * (-2.0 * x3 + 3.0 * x2)
        + b.v * (h * (x3 - x2));
    let v = (a.r * (6.0 * x2 - 6.0 * x) + b.r * (6.0 * x - 6.0 * x2)) * (1.0 / h)
        + a.v * (3.0 * x2 - 4.0 * x + 1.0)
        + b.v * (3.0 * x2 - 2.0 * x);
    (r, v)
}

impl Path {
    pub fn end(&self) -> State {
        *self.pts.last().unwrap()
    }

    pub fn sample(&self, t: f64) -> State {
        let p = &self.pts;
        if t <= p[0].t {
            return p[0];
        }
        // Last point at or before t: at a burn, the state after the burn.
        let i = p.partition_point(|q| q.t <= t) - 1;
        if i + 1 >= p.len() || p[i + 1].c != p[i].c {
            return p[i];
        }
        let (r, v) = blend(&p[i], &p[i + 1], t);
        State { t, c: p[i].c, r, v }
    }

    /// Nearest pass of `body` after `from`: distance from its centre and the time.
    pub fn closest(&self, body: usize, from: f64) -> (f64, f64) {
        let rel = |s: &State| -> State {
            if s.c == body {
                *s
            } else {
                State {
                    t: s.t,
                    c: body,
                    r: s.r - relative(body, s.c, s.t),
                    v: s.v + velocity(s.c, s.t) - velocity(body, s.t),
                }
            }
        };
        let mut best = (f64::INFINITY, 0.0);
        let mut prev: Option<State> = None;
        for s in &self.pts {
            if s.t < from {
                continue;
            }
            let q = rel(s);
            let d = q.r.len();
            if d < best.0 {
                best = (d, q.t);
            }
            if let Some(p) = prev {
                // A turn-around inside this step.
                if p.r.dot(p.v) < 0.0 && q.r.dot(q.v) > 0.0 && q.t > p.t {
                    let (mut lo, mut hi) = (p.t, q.t);
                    for _ in 0..40 {
                        let mid = 0.5 * (lo + hi);
                        let (r, v) = blend(&p, &q, mid);
                        if r.dot(v) < 0.0 {
                            lo = mid;
                        } else {
                            hi = mid;
                        }
                    }
                    let d = blend(&p, &q, lo).0.len();
                    if d < best.0 {
                        best = (d, lo);
                    }
                }
            }
            prev = Some(q);
        }
        // A path that ends in the ground: report how deep the orbit would have gone.
        if self.impact == Some(body) {
            let e = self.end();
            let (pe, _) = apsides(&e);
            best = (pe.min(BODIES[body].radius), e.t);
        }
        best
    }
}

/// Lowest and highest distance from the centre of the osculating orbit. Highest is infinite when unbound.
pub fn apsides(s: &State) -> (f64, f64) {
    let gm = BODIES[s.c].gm;
    let energy = s.v.dot(s.v) * 0.5 - gm / s.r.len();
    let h = s.r.cross(s.v).len();
    let ecc = (1.0 + 2.0 * energy * h * h / (gm * gm)).max(0.0).sqrt();
    let p = h * h / gm;
    (p / (1.0 + ecc), if ecc < 1.0 { p / (1.0 - ecc) } else { f64::INFINITY })
}

/// Lambert's problem, short prograde way: velocities that go from r1 to r2 in `dt`.
pub fn lambert(gm: f64, r1: V3, r2: V3, dt: f64) -> Option<(V3, V3)> {
    let (l1, l2) = (r1.len(), r2.len());
    let mut th = (r1.dot(r2) / (l1 * l2)).clamp(-1.0, 1.0).acos();
    if r1.cross(r2).2 < 0.0 {
        th = std::f64::consts::TAU - th;
    }
    let a = th.sin() * (l1 * l2 / (1.0 - th.cos())).sqrt();
    if a.abs() < 1e-9 {
        return None;
    }
    let c2 = |z: f64| if z > 1e-6 { (1.0 - z.sqrt().cos()) / z } else if z < -1e-6 { (1.0 - (-z).sqrt().cosh()) / z } else { 0.5 };
    let c3 = |z: f64| {
        if z > 1e-6 {
            let q = z.sqrt();
            (q - q.sin()) / (q * q * q)
        } else if z < -1e-6 {
            let q = (-z).sqrt();
            (q.sinh() - q) / (q * q * q)
        } else {
            1.0 / 6.0
        }
    };
    let y = |z: f64| l1 + l2 + a * (z * c3(z) - 1.0) / c2(z).sqrt();
    let time = |z: f64| {
        let q = y(z);
        if q < 0.0 {
            return f64::NEG_INFINITY;
        }
        ((q / c2(z)).powf(1.5) * c3(z) + a * q.sqrt()) / gm.sqrt()
    };
    let (mut lo, mut hi) = (-60.0, 4.0 * std::f64::consts::PI.powi(2) - 1e-6);
    for _ in 0..200 {
        let mid = 0.5 * (lo + hi);
        if time(mid) < dt {
            lo = mid;
        } else {
            hi = mid;
        }
    }
    let z = 0.5 * (lo + hi);
    let q = y(z);
    let (f, g, gd) = (1.0 - q / l1, a * (q / gm).sqrt(), 1.0 - q / l2);
    Some(((r2 - r1 * f) * (1.0 / g), (r2 * gd - r1) * (1.0 / g)))
}
