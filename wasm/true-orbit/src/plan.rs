//! What a mission asks for, how far a plan is from it, and a helper that nudges a plan closer.
use crate::bodies::{rotation, BODIES};
use crate::flight::*;
use crate::vec3::V3;

/// kind 1: end in an orbit around `body` with lowest height in lo..hi and highest height in lo2..hi2.
/// kind 2: pass `body` at a height in lo..hi, after the previous goal.
/// kind 4: end in an orbit around `body` tilted lo..hi degrees from its equator.
/// kind 3: come within `hi` km of the other craft, after the previous goal.
#[derive(Clone, Copy, Debug, Default)]
pub struct Goal {
    pub kind: usize,
    pub body: usize,
    pub lo: f64,
    pub hi: f64,
    pub lo2: f64,
    pub hi2: f64,
}

/// Another craft on a circular orbit.
#[derive(Clone, Copy, Debug)]
pub struct Target {
    pub c: usize,
    pub t: f64,
    pub x: V3,
    pub y: V3,
    pub radius: f64,
    pub rate: f64,
}

impl Target {
    pub fn at(&self, t: f64) -> State {
        let (s, c) = (self.rate * (t - self.t)).sin_cos();
        let w = self.radius * self.rate;
        State { t, c: self.c, r: (self.x * c + self.y * s) * self.radius, v: (self.y * c - self.x * s) * w }
    }
}

#[derive(Clone, Copy, Debug, Default)]
pub struct Verdict {
    /// 0 when met; grows with the distance from the goal.
    pub cost: f64,
    /// Heights (km) or distance reached, and when.
    pub a: f64,
    pub b: f64,
    pub t: f64,
}

fn outside(x: f64, lo: f64, hi: f64) -> f64 {
    if x < lo {
        lo - x
    } else if x > hi {
        x - hi
    } else {
        0.0
    }
}

pub fn judge(path: &Path, goals: &[Goal], target: &Option<Target>, after: f64, out: &mut Vec<Verdict>) -> f64 {
    out.clear();
    let mut from = after;
    let mut total = 0.0;
    for g in goals {
        let radius = BODIES[g.body].radius;
        let mut q = Verdict::default();
        match g.kind {
            1 => {
                let e = path.end();
                q.t = e.t;
                if e.c == g.body {
                    let (pe, ap) = apsides(&e);
                    q.a = pe - radius;
                    q.b = ap - radius;
                    let span = (g.hi2 + radius).max(1.0);
                    let far = if ap.is_finite() { q.b } else { 20.0 * span + pe };
                    q.cost = (outside(q.a, g.lo, g.hi) + outside(far, g.lo2, g.hi2)) / span;
                    if path.impact.is_some() {
                        q.cost += 0.2;
                    }
                } else {
                    let (d, t) = path.closest(g.body, from);
                    q.a = d - radius;
                    q.b = f64::INFINITY;
                    q.t = t;
                    q.cost = 10.0 + d / BODIES[g.body].a.max(1.0);
                }
            }
            4 => {
                let e = path.end();
                q.t = e.t;
                let n = e.r.cross(e.v).unit();
                q.a = n.dot(rotation(g.body, e.t).2).clamp(-1.0, 1.0).acos().to_degrees();
                q.cost = if e.c == g.body { outside(q.a, g.lo, g.hi) / 45.0 } else { 10.0 };
            }
            2 => {
                let (d, t) = path.closest(g.body, from);
                q.a = d - radius;
                q.t = t;
                q.cost = outside(q.a, g.lo, g.hi) / (radius + g.hi);
                from = t;
            }
            _ => {
                let mut best = (f64::INFINITY, 0.0, 0.0);
                if let Some(o) = target {
                    let mut near = |t: f64| {
                        let (s, e) = (path.sample(t), o.at(t));
                        let d = if s.c == o.c { (s.r - e.r).len() } else { f64::INFINITY };
                        if d < best.0 {
                            best = (d, t, (s.v - e.v).len());
                        }
                        d
                    };
                    let mut at = 0.0;
                    let mut low = f64::INFINITY;
                    for p in &path.pts {
                        if p.t >= from {
                            let d = near(p.t);
                            if d < low {
                                low = d;
                                at = p.t;
                            }
                        }
                    }
                    let mut w = 400.0;
                    while w > 0.05 {
                        let (l, r) = (near(at - w), near(at + w));
                        let m = near(at);
                        if l < m && l < r && at - w >= from {
                            at -= w;
                        } else if r < m {
                            at += w;
                        } else {
                            w *= 0.5;
                        }
                    }
                }
                q.a = best.0;
                q.t = best.1;
                q.b = best.2;
                q.cost = outside(q.a, 0.0, g.hi) / 1000.0;
                from = q.t;
            }
        }
        total += q.cost;
        out.push(q);
    }
    total
}

fn shift(n: &mut Node, axis: usize, by: f64) {
    match axis {
        0 => n.t += by,
        1 => n.dv.0 += by,
        2 => n.dv.1 += by,
        _ => n.dv.2 += by,
    }
}

/// Nudge the burns downhill. `t_step` seconds and `v_step` km/s are the first sizes tried. Returns the new cost.
#[allow(clippy::too_many_arguments)]
pub fn refine(
    start: State,
    nodes: &mut [Node],
    free_from: usize,
    span: f64,
    goals: &[Goal],
    target: &Option<Target>,
    path: &mut Path,
    mut t_step: f64,
    mut v_step: f64,
    rounds: usize,
) -> f64 {
    let mut seen = Vec::new();
    let mut score = |nodes: &[Node], path: &mut Path| {
        for w in nodes.windows(2) {
            if w[1].t < w[0].t {
                return 1e9;
            }
        }
        if nodes[0].t < start.t {
            return 1e9;
        }
        fly(start, nodes, start.t + span, path);
        // A whisper of fuel cost keeps the search from wandering along equal answers.
        let fuel: f64 = nodes.iter().map(|n| n.dv.len()).sum();
        judge(path, goals, target, start.t, &mut seen) + fuel * 1e-7
    };
    let mut best = score(nodes, path);
    for _ in 0..rounds {
        if best < 1e-5 {
            break;
        }
        // Try a hop along every slider, then run down the one that helps most.
        let mut pick: Option<(usize, usize, f64)> = None;
        let mut low = best;
        for i in free_from..nodes.len() {
            for axis in 0..4usize {
                let size = if axis == 0 { t_step } else { v_step };
                if size == 0.0 {
                    continue;
                }
                for hop in [size, -size] {
                    let keep = nodes[i];
                    shift(&mut nodes[i], axis, hop);
                    let c = score(nodes, path);
                    nodes[i] = keep;
                    if c < low {
                        low = c;
                        pick = Some((i, axis, hop));
                    }
                }
            }
        }
        let moved = pick.is_some();
        if let Some((i, axis, mut hop)) = pick {
            loop {
                let keep = nodes[i];
                shift(&mut nodes[i], axis, hop);
                let c = score(nodes, path);
                if c < best {
                    best = c;
                    hop *= 2.0;
                } else {
                    nodes[i] = keep;
                    break;
                }
            }
        }
        if !moved {
            t_step *= 0.4;
            v_step *= 0.4;
        }
    }
    best = score(nodes, path);
    best
}
