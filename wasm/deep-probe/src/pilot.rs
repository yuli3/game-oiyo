//! The autopilot: flies a dive from start to finish the way a careful pilot would. It proves every dive can be done
//! (the tests run it on many seeds per dive) and shows the way on `?auto=1`. It knows only what the pilot can see:
//! hidden instruments come from its own sonar pulses.
use crate::abyss;
use crate::dive::{Dive, Phase, HOLD_SPEED, ROPE};
use crate::plan::{Kind, SURVEY_CELL, SURVEY_CELLS};
use crate::vec::{ahead, flat, len, sub, wrap, V3};

pub struct Pilot { pub search: f32, pub last_ping: f32, stuck: f32, escape: f32 }

impl Pilot {
    pub const fn new() -> Pilot { Pilot { search: 0.0, last_ping: -99.0, stuck: 0.0, escape: 0.0 } }

    /// Controls for this step: ahead, turn (+ right), rise, and whether to ping.
    pub fn fly(&mut self, d: &Dive) -> (f32, f32, f32, bool) {
        if d.phase != Phase::Diving { return (0.0, 0.0, 0.0, false) }
        let t = d.time();
        let p = d.pos;
        // Wedged against rock with nothing to hold: back off and climb for a few seconds, then try again.
        if d.speed() < 0.15 && d.holding < 0 { self.stuck += 1.0 / 60.0 } else { self.stuck = 0.0 }
        if self.stuck > 5.0 { self.stuck = 0.0; self.escape = 3.0 }
        if self.escape > 0.0 {
            self.escape -= 1.0 / 60.0;
            return (-1.0, 0.6, 1.0, false);
        }
        let hidden = d.jobs.iter().any(|j| j.kind == Kind::Beacon && !j.done && j.count == 0.0);
        let mut ping = false;

        // Pick the nearest job whose place is known; otherwise go looking.
        let mut goal: Option<(V3, Kind, usize)> = None;
        let mut best = f32::MAX;
        let towing = d.jobs.iter().position(|j| j.kind == Kind::Tow && !j.done && j.count > 0.0);
        for (i, j) in d.jobs.iter().enumerate() {
            if j.done || (j.kind == Kind::Beacon && j.count == 0.0) { continue }
            // With a crate on the cable, the only job is getting it home.
            if let Some(k) = towing { if i != k { continue } }
            let dist = len(sub(j.at, p));
            if dist < best { best = dist; goal = Some((j.at, j.kind, i)) }
        }
        let mut drifter: Option<V3> = None;
        let mut stop = true;
        let mut face: Option<V3> = None;
        let target: V3 = if d.all_done() {
            d.plan.lift
        } else if let Some((at, kind, i)) = goal {
            match kind {
                Kind::Photo => {
                    // Stand off a few metres, facing the animal, and come in slowly.
                    let to = sub(at, p);
                    let fd = flat(to).max(0.1);
                    face = Some(at);
                    let stand = 7.5;
                    [at[0] - to[0] / fd * stand, at[1], at[2] - to[2] / fd * stand]
                }
                Kind::Rings => {
                    let n = d.ring_start(i) + d.jobs[i].count as usize;
                    let r = d.plan.rings[n];
                    let c = [r[0], r[1], r[2]];
                    let f = ahead(r[3]);
                    let side = (p[0] - c[0]) * f[0] + (p[2] - c[2]) * f[2];
                    let lat = (p[0] - c[0]) * f[2] - (p[2] - c[2]) * f[0];
                    stop = false;
                    // A carrot on the ring's axis, a few metres ahead of where the probe is along it: steering at it
                    // pulls the probe onto the axis while it keeps moving. Past the ring without counting: go round.
                    if side > 0.5 || (side > -3.0 && lat.abs() > 4.0) { [c[0] - f[0] * 9.0 + f[2] * lat.signum() * 6.0, c[1], c[2] - f[2] * 9.0 - f[0] * lat.signum() * 6.0] }
                    else { let k = (side + 6.0).min(7.0); [c[0] + f[0] * k, c[1], c[2] + f[2] * k] }
                }
                Kind::Tow if d.jobs[i].count > 0.0 => {
                    let l = d.plan.lift;
                    [l[0], l[1], l[2]]
                }
                Kind::Tow => [at[0], at[1] + 2.0, at[2]],
                Kind::Survey => {
                    // Mow the square: the nearest cell not mapped yet, low over the floor.
                    let half = SURVEY_CELL * SURVEY_CELLS as f32 * 0.5;
                    let mask = d.jobs[i].count as u32;
                    let mut pick = at;
                    let mut near = f32::MAX;
                    for c in 0..SURVEY_CELLS * SURVEY_CELLS {
                        if mask & (1 << c) != 0 { continue }
                        let x = at[0] - half + SURVEY_CELL * ((c % SURVEY_CELLS) as f32 + 0.5);
                        let z = at[2] - half + SURVEY_CELL * ((c / SURVEY_CELLS) as f32 + 0.5);
                        let dd = (x - p[0]).hypot(z - p[2]);
                        if dd < near { near = dd; pick = [x, abyss::ground(x, z) + 3.2, z] }
                    }
                    stop = false;
                    pick
                }
                Kind::Float => {
                    let v = d.jobs[i].vel;
                    drifter = Some(v);
                    let fd = flat(sub(at, p));
                    let lead = (fd / 2.4).min(6.0);
                    stop = false;
                    [at[0] + v[0] * lead, at[1], at[2] + v[2] * lead]
                }
                _ => at,
            }
        } else {
            // Search: follow a fresh echo, else spiral out from the lift.
            stop = false;
            if !d.echo.is_nan() && d.echo_age < 25.0 {
                let f = ahead(d.echo);
                [p[0] + f[0] * 30.0, abyss::ground(p[0] + f[0] * 10.0, p[2] + f[2] * 10.0) + 6.0, p[2] + f[2] * 30.0]
            } else {
                self.search += 1.0 / 60.0;
                let a = self.search * 0.12;
                let r = 25.0 + self.search * 0.7;
                let (x, z) = (a.sin() * r.min(66.0), a.cos() * r.min(66.0));
                [x, abyss::ground(x, z) + 6.0, z]
            }
        };
        // Sonar costs battery: now and then on the way to other jobs, more often when only the hidden ones are left.
        let every = if goal.is_some() { 15.0 } else if !d.echo.is_nan() && d.echo_age < 25.0 { 9.0 } else { 6.0 };
        if hidden && d.ping_wait == 0.0 && t - self.last_ping > every { ping = true; self.last_ping = t }

        // Height: clear of the ground ahead, never below the hull's limit.
        let to = sub(target, p);
        let fd = flat(to);
        let mut want_y = target[1];
        let survey = goal.map_or(false, |g| g.1 == Kind::Survey) && !d.all_done();
        let ring = (goal.map_or(false, |g| g.1 == Kind::Rings) || survey) && !d.all_done();
        let hauling = towing.is_some();
        if fd > 6.0 {
            // Threading rings in a canyon, look only a short way ahead, or the walls would lift the probe out of it.
            let (reach, gap) = if ring { (8.0, 2.5) } else { (20.0, 4.0) };
            let mut top = abyss::ground(p[0], p[2]);
            for k in 1..=4 {
                let s = (k as f32 * reach / 4.0).min(fd);
                top = top.max(abyss::ground(p[0] + to[0] / fd * s, p[2] + to[2] / fd * s));
            }
            want_y = want_y.max(top + gap);
        }
        if hauling { want_y = want_y.max(abyss::ground(p[0], p[2]) + ROPE + 2.5) }
        want_y = want_y.max(abyss::ground(target[0], target[2]) + 2.2).max(-(d.plan.rating - 5.0));

        // Desired ground velocity: toward the target, slowing to a stop, bent away from rock, plumes and jellyfish.
        let speed = if stop { (fd * 0.45).min(2.6) } else { 2.4 };
        let speed = if goal.map_or(false, |g| g.1 == Kind::Rings) && stop { speed.max(0.9) } else { speed };
        let speed = if face.is_some() && fd < 16.0 { speed.min(0.9) } else { speed };
        let speed = if hauling { speed.min(1.5) } else if survey { speed.min(2.0) } else { speed };
        let mut v = if fd > 0.05 { [to[0] / fd * speed, 0.0, to[2] / fd * speed] } else { [0.0; 3] };
        // A drifter: match its speed and close in gently, so it does not bounce off.
        if let Some(fv) = drifter {
            let at = goal.map(|g| g.0).unwrap_or(target);
            let dd = flat(sub(at, p)).max(0.05);
            let s = (dd * 0.35).min(2.0);
            v = [fv[0] + (at[0] - p[0]) / dd * s, 0.0, fv[2] + (at[2] - p[2]) / dd * s];
            want_y = at[1];
        }
        let mut push = |cx: f32, cz: f32, r: f32, k: f32| {
            let dx = p[0] - cx;
            let dz = p[2] - cz;
            let dd = dx.hypot(dz).max(0.01);
            if dd < r { let s = k * (r - dd) / r; v[0] += dx / dd * s; v[2] += dz / dd * s }
        };
        for s in abyss::spires().chunks(4) { if p[1] < s[3] + 3.0 { push(s[0], s[1], s[2] + 5.0, 2.2) } }
        for s in abyss::vents().chunks(5) { if p[1] < s[3] + 24.0 { push(s[0], s[1], 4.0, 2.6) } }
        for j in abyss::jellies().chunks(5) { if (j[1] - p[1]).abs() < 3.5 { push(j[0], j[2], 5.0, 2.0) } }

        // Look a little ahead: rock coming up pushes the wish away from it, and up.
        let look = [p[0] + d.vel[0] * 1.5, p[1] + d.vel[1] * 1.5, p[2] + d.vel[2] * 1.5];
        let (gap, out) = abyss::clear(look);
        let wall = if (stop && fd < 6.0) || ring { 2.2 } else { 4.0 };
        if gap < wall {
            let k = (wall - gap) * 0.9;
            v[0] += out[0] * k;
            v[2] += out[2] * k;
            if out[1] > 0.6 { want_y = want_y.max(p[1] + out[1] * k * 3.0) }
        }

        // Thrust against the water so the ground velocity comes out right.
        let fwd = ahead(d.yaw);
        let need = [v[0] - d.water[0], 0.0, v[2] - d.water[2]];
        let err = [v[0] - d.vel[0], 0.0, v[2] - d.vel[2]];
        let close = fd < 1.5 && stop && !ring;
        let want_yaw = if let (Some(f), true) = (face, fd < 18.0) { (f[0] - p[0]).atan2(f[2] - p[2]) }
            else if flat(need) > 0.25 && !close { need[0].atan2(need[2]) }
            else { d.yaw };
        let off = wrap(want_yaw - d.yaw);
        let turn = (-off * 2.2 + d.spin * 0.6).clamp(-1.0, 1.0);
        let along = need[0] * fwd[0] + need[2] * fwd[2];
        let fix = err[0] * fwd[0] + err[2] * fwd[2];
        let mut ahead_c = (along * 0.25 + fix * 0.9) * off.cos().max(0.0).powi(2);
        if face.is_some() || close { ahead_c = along * 0.2 + fix * 1.1 }
        let rise = ((want_y - p[1]) * 0.45 - d.vel[1] * 1.4 - (d.plan.trim + d.pull[1]) / 0.7).clamp(-1.0, 1.0);
        let _ = HOLD_SPEED;
        (ahead_c.clamp(-1.0, 1.0), turn, rise, ping)
    }
}
