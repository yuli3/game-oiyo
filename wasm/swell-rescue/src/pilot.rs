//! The autopilot: steers a run by the same two levers the player has. It proves every stage can be done, sets the
//! par times, and drives the title picture.
use crate::vec::*;
use std::f32::consts::PI;
use crate::world::{At, World};

/// (throttle, rudder)
pub fn steer(w: &World) -> (f32, f32) {
    let b = &w.boat;
    let (x, z) = (b.p[0], b.p[2]);
    let (mut tx, mut tz, mut stop, mut cap) = (x + b.yaw().sin() * 100.0, z + b.yaw().cos() * 100.0, false, 13.5f32);
    let mut towing = false;
    let mut gate = false;
    if w.gate < w.gates.len() {
        let g = &w.gates[w.gate];
        // Either way through counts, so make for the middle, a little toward the near side of the line.
        let along = (x - g.x) * g.yaw.sin() + (z - g.z) * g.yaw.cos();
        let lead = (along.abs() * 0.3).min(18.0) * along.signum();
        tx = g.x + g.yaw.sin() * lead;
        tz = g.z + g.yaw.cos() * lead;
        gate = true;
    } else if w.left() > 0 {
        let mut best = f32::MAX;
        for s in w.souls.iter().filter(|s| s.at == At::Water) {
            // Nearest first, but whoever is coldest counts as nearer.
            let d = (s.x - x).hypot(s.z - z) * (0.35 + s.warmth);
            if d < best { best = d; tx = s.x; tz = s.z }
        }
        // While there is still way on, pass alongside, not over them.
        let (dx, dz) = (tx - x, tz - z);
        let d = dx.hypot(dz);
        if d > 6.0 && b.v[0].hypot(b.v[2]) > 4.5 {
            let s = if wrap(dx.atan2(dz) - b.yaw()) > 0.0 { -5.5 } else { 5.5 };
            tx += dz / d * s;
            tz -= dx / d * s;
        }
        stop = true;
    } else if let Some(t) = &w.tow {
        if !w.hooked {
            let bow = t.world([0.0, 0.0, t.hull.length * 0.5 + 9.0]);
            tx = bow[0]; tz = bow[2];
            stop = true;
        } else if let Some((hx, hz, _)) = w.home {
            // Aim past the harbour mark so the trawler itself comes in.
            let d = (hx - x).hypot(hz - z).max(1.0);
            tx = hx + (hx - x) / d * 70.0;
            tz = hz + (hz - z) / d * 70.0;
            cap = 5.6;
            towing = true;
        }
    } else if let Some((hx, hz, _)) = w.home {
        tx = hx; tz = hz; stop = true;
    }

    // Look along a fan of headings and take the one closest to the way there that stays clear of the rocks.
    let straight = (tx - x).atan2(tz - z);
    let dist = (tx - x).hypot(tz - z).max(0.1);
    let berth = if towing { 17.0 } else { 9.0 };
    let reach = (dist + 4.0).min(120.0);
    let mut heading = straight;
    let mut best = f32::MAX;
    for i in -22..=22i32 {
        let a = straight + i as f32 * 0.085;
        let (ux, uz) = (a.sin(), a.cos());
        let mut cost = (i as f32 * 0.085).abs() + 0.22 * wrap(a - b.yaw()).abs();
        for r in &w.rocks {
            let (rx, rz) = (r.x - x, r.z - z);
            let ahead = (rx * ux + rz * uz).clamp(0.0, reach);
            let room = (rx - ux * ahead).hypot(rz - uz * ahead) - r.r;
            if room < berth { cost += (berth - room) * 0.45 * (1.0 - 0.6 * ahead / 120.0) }
        }
        if cost < best { best = cost; heading = a }
    }
    let speed = b.v[0].hypot(b.v[2]);
    for r in &w.rocks {
        if (r.x - x).hypot(r.z - z) - r.r < 26.0 + speed * 1.6 { cap = cap.min(8.0) }
    }
    // Never take a breaking crest on the side: bow or stern to it until it has gone by.
    let (threat, to) = w.threat;
    if threat > 0.12 && !towing && !(gate && dist < 16.0) {
        let (stern, bow) = (wrap(heading - to), wrap(heading - to - PI));
        let (off, base) = if stern.abs() < bow.abs() { (stern, to) } else { (bow, to + PI) };
        heading = base + off.clamp(-0.45, 0.45);
        cap = cap.min(9.0);
    }
    let turning = wrap(heading - b.yaw()).abs();
    // The mark has to lie outside the boat's turning circle at this speed.
    if gate { cap = cap.min((0.5 * dist / (2.0 * turning.min(1.57).sin().max(0.05))).max(4.5)) }
    // Hold the course made good, not just where the bow points: wind and sea set the boat sideways.
    let set = if speed > 4.0 { wrap(b.v[0].atan2(b.v[2]) - b.yaw()).clamp(-0.5, 0.5) * 0.55 } else { 0.0 };
    let off = wrap(heading - b.yaw() - set);
    let rudder = (-off * 1.9 + b.w[1] * 1.1).clamp(-1.0, 1.0);
    let axes = b.q.axes();
    let ahead = dot(b.v, axes[2]);
    // Ease off when the bow is about to fly, and in turns.
    let pitch = axes[2][1];
    let rise = b.velocity_at(mul(axes[2], 5.0))[1];
    let rough = ((rise - 1.6).max(0.0) * 1.5 + (pitch - 0.12).max(0.0) * 14.0).min(6.0);
    let mut want = (cap - rough).max(4.0) * (1.0 - 0.55 * (off.abs() / 1.6).min(1.0));
    if stop { want = want.min(0.9 + (dist - 6.0).max(0.0) * 0.2) }
    if towing { want = want.min(1.6 + (w.seconds() * 0.03).min(4.0)) }
    let mut throttle = ((want - ahead) * 0.42 + want * 0.055).clamp(-0.8, 1.0);
    // In the air, or about to be: engines off before the landing.
    if b.wet < 0.6 { throttle = throttle.min(0.0) }
    if towing { throttle = throttle.min(1.0 - w.tension / 110_000.0).max(0.0) }
    // Too slow to steer with way on: use the jets.
    if off.abs() > 0.5 && ahead < 3.0 && dist > 9.0 { throttle = throttle.max(0.45) }
    (throttle, rudder)
}
