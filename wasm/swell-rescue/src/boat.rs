//! A hull in a seaway. The hull is cut into upright columns; each one asks the sea how deep it stands and how the
//! water there is moving, and answers with buoyancy and drag. Pitching over a crest, slamming into the trough,
//! surfing, broaching and capsizing all come out of that; none of them is scripted.
use crate::sea::{self, Water};
use crate::vec::*;

pub const RHO: f32 = 1025.0;
pub const G: f32 = 9.81;
const ROWS: usize = 9;
const COLS: usize = 5;
/// Topside a breaking crest can push on when it arrives square to the side, m2.
const CREST_AREA: f32 = 11.0;

#[derive(Clone, Copy)]
struct Column { x: f32, z: f32, bottom: f32, top: f32, area: f32, was: f32 }

#[derive(Clone, Copy)]
pub struct Hull {
    pub length: f32,
    pub beam: f32,
    pub draught: f32,
    pub freeboard: f32,
    /// Closed wheelhouse: height above deck and how much of the length it covers. It floats when rolled under.
    pub house: f32,
    /// Weight height above the waterline.
    pub weight_y: f32,
    pub thrust: f32,
    pub drag: f32,
    pub windage: f32,
}

pub const LIFEBOAT: Hull = Hull { length: 14.0, beam: 4.5, draught: 1.0, freeboard: 1.25, house: 1.9, weight_y: 0.05, thrust: 112_000.0, drag: 330.0, windage: 20.0 };
pub const TRAWLER: Hull = Hull { length: 19.0, beam: 5.8, draught: 1.9, freeboard: 1.5, house: 2.4, weight_y: 0.1, thrust: 0.0, drag: 900.0, windage: 48.0 };

pub struct Boat {
    pub hull: Hull,
    pub p: V3,
    pub q: Quat,
    pub v: V3,
    pub w: V3,
    pub mass: f32,
    inertia: V3,
    columns: Vec<Column>,
    /// Centre of weight in the hull frame.
    pub cog: V3,
    pub throttle: f32,
    pub rudder: f32,
    /// Hardest entry of a bottom column into the water during the last step, m/s, and where.
    pub slam: f32,
    pub slam_at: V3,
    /// Bottom columns in the water, 0..1.
    pub wet: f32,
    /// How hard a breaking crest is hitting now, 0..1.
    pub breaker: f32,
    /// How hard it is breaking round the hull, whichever way the boat lies.
    pub surf: f32,
    /// The push of that crest.
    crest: V3,
}

/// How strongly a wave is breaking here, 0..1: white on top, and water that runs.
pub fn breaking(w: &Water) -> f32 {
    if w.height < 0.5 { return 0.0 }
    ((w.foam - 0.05) / 0.15).clamp(0.0, 1.0) * ((w.flow[0].hypot(w.flow[2]) - 1.7) / 1.5).clamp(0.0, 1.0)
}

impl Boat {
    pub fn new(hull: Hull, x: f32, z: f32, yaw: f32, time: f32) -> Boat {
        let mut columns = Vec::with_capacity(ROWS * COLS);
        let (dz, dx) = (hull.length / ROWS as f32, hull.beam / COLS as f32);
        for r in 0..ROWS {
            let u = (r as f32 + 0.5) / ROWS as f32; // stern 0 .. bow 1
            let taper = if u > 0.55 { 1.0 - ((u - 0.55) / 0.45).powi(2) * 0.8 } else { 1.0 };
            let rise = if u > 0.6 { (u - 0.6) / 0.4 } else { 0.0 };
            for c in 0..COLS {
                let s = (c as f32 + 0.5) / COLS as f32 * 2.0 - 1.0;
                let vee = s.abs();
                let bottom = -hull.draught * (1.0 - 0.55 * vee) * (1.0 - 0.45 * rise * rise);
                let mut top = hull.freeboard + rise * 0.7;
                if (0.3..0.66).contains(&u) && vee < 0.7 { top += hull.house }
                columns.push(Column { x: s * hull.beam * 0.5 * taper, z: (u - 0.5) * hull.length, bottom, top, area: dx * dz * taper, was: 0.0 });
            }
        }
        // It weighs what it displaces at the drawn waterline, and is trimmed level there.
        let mut volume = 0.0;
        let mut moment = 0.0;
        for c in &columns { volume += c.area * -c.bottom; moment += c.area * -c.bottom * c.z }
        let mass = volume * RHO;
        let (l, b, h) = (hull.length, hull.beam, hull.draught + hull.freeboard + hull.house * 0.5);
        let k = mass / 12.0 * 0.95;
        Boat {
            hull,
            p: [x, sea::sample(x, z, time).height, z],
            q: Quat::yaw(yaw),
            v: [0.0; 3],
            w: [0.0; 3],
            mass,
            inertia: [k * (l * l * 0.8 + h * h), k * (l * l * 0.8 + b * b), k * (b * b * 1.25 + h * h)],
            columns,
            cog: [0.0, hull.weight_y, moment / volume],
            throttle: 0.0,
            rudder: 0.0,
            slam: 0.0,
            slam_at: [0.0; 3],
            wet: 1.0,
            breaker: 0.0,
            surf: 0.0,
            crest: [0.0; 3],
        }
    }

    pub const PACK: usize = 15;
    pub fn pack(&self) -> [f32; Boat::PACK] {
        let (p, q, v, w) = (self.p, self.q.0, self.v, self.w);
        [p[0], p[1], p[2], q[0], q[1], q[2], q[3], v[0], v[1], v[2], w[0], w[1], w[2], self.throttle, self.rudder]
    }
    pub fn unpack(&mut self, d: &[f32]) {
        self.p.copy_from_slice(&d[0..3]);
        self.q.0.copy_from_slice(&d[3..7]);
        self.q.spin([0.0; 3], 0.0); // back to unit length
        self.v.copy_from_slice(&d[7..10]);
        self.w.copy_from_slice(&d[10..13]);
        (self.throttle, self.rudder) = (d[13], d[14]);
    }

    pub fn world(&self, local: V3) -> V3 {
        let a = self.q.axes();
        add(self.p, add(mul(a[0], local[0]), add(mul(a[1], local[1]), mul(a[2], local[2]))))
    }
    pub fn yaw(&self) -> f32 { let f = self.q.axes()[2]; f[0].atan2(f[2]) }
    pub fn velocity_at(&self, arm: V3) -> V3 { add(self.v, cross(self.w, arm)) }

    /// `pull` is an outside force and the hull-frame point it acts on (the tow line).
    pub fn step(&mut self, dt: f32, time: f32, throttle: f32, rudder: f32, wind: V3, pull: Option<(V3, V3)>) {
        let ease = |now: f32, to: f32, rate: f32| now + (to - now).clamp(-rate * dt, rate * dt);
        self.throttle = ease(self.throttle, throttle.clamp(-1.0, 1.0), 1.1);
        self.rudder = ease(self.rudder, rudder.clamp(-1.0, 1.0), 2.6);
        self.slam = 0.0;

        let waters: Vec<Water> = {
            let a = self.q.axes();
            self.columns.iter().map(|c| {
                let x = self.p[0] + a[0][0] * c.x + a[2][0] * c.z;
                let z = self.p[2] + a[0][2] * c.x + a[2][2] * c.z;
                sea::sample(x, z, time)
            }).collect()
        };
        self.meet_crest(time);
        const SUB: usize = 3;
        let h = dt / SUB as f32;
        for _ in 0..SUB { self.substep(h, &waters, wind, pull) }
    }

    /// The white top of a breaking wave runs much faster than the water under it. Bow or stern on, it parts around the
    /// hull; side on, it strikes the whole topside above the weight and rolls the boat over its own keel.
    fn meet_crest(&mut self, time: f32) {
        self.breaker = 0.0;
        self.surf = 0.0;
        self.crest = [0.0; 3];
        if self.hull.thrust <= 0.0 { return }
        let w = sea::sample(self.p[0], self.p[2], time);
        let run = w.flow[0].hypot(w.flow[2]);
        let strength = breaking(&w);
        if strength <= 0.0 { return }
        self.surf = strength;
        let to = [w.flow[0] / run, 0.0, w.flow[2] / run];
        let axes = self.q.axes();
        let broad = dot(to, axes[0]).abs();
        self.breaker = strength * broad * broad;
        let fast = (run * 2.4 - dot(self.v, to)).max(0.0);
        self.crest = mul(to, 0.5 * RHO * fast * fast * strength * (3.0 + CREST_AREA * broad * broad));
    }

    fn substep(&mut self, dt: f32, waters: &[Water], wind: V3, pull: Option<(V3, V3)>) {
        let axes = self.q.axes();
        let to_world = |l: V3| add(mul(axes[0], l[0]), add(mul(axes[1], l[1]), mul(axes[2], l[2])));
        let centre = add(self.p, to_world(self.cog));
        let mut force = [0.0, -self.mass * G, 0.0];
        let mut torque = [0.0f32; 3];
        let mut push = |f: V3, at: V3| {
            force = add(force, f);
            torque = add(torque, cross(sub(at, centre), f));
        };
        let total: f32 = self.columns.iter().map(|c| c.area).sum();
        let mut wet = 0.0;
        let mut stern_wet = 0.0;
        for (i, c) in self.columns.iter_mut().enumerate() {
            let water = &waters[i];
            let low = add(self.p, to_world([c.x, c.bottom, c.z]));
            let high = add(self.p, to_world([c.x, c.top, c.z]));
            let (dl, dh) = (water.height - low[1], water.height - high[1]);
            let part = if dl > 0.0 && dh > 0.0 { 1.0 } else if dl <= 0.0 && dh <= 0.0 { 0.0 } else { dl.max(dh) / (dl - dh).abs() };
            if part <= 0.0 { c.was = 0.0; continue }
            let from_low = dl >= dh;
            let mid = part * 0.5;
            let t = if from_low { mid } else { 1.0 - mid };
            let at = add(low, mul(sub(high, low), t));
            push([0.0, RHO * G * c.area * (c.top - c.bottom) * part, 0.0], at);
            let share = c.area / total;
            let depth = (part * (c.top - c.bottom) / self.hull.draught).min(1.6);
            wet += share * part.min(0.4) / 0.4;
            if c.z < -self.hull.length * 0.3 { stern_wet += share * 4.0 }
            // Water moving past this column, in the hull's own directions.
            let vel = sub(add(self.v, cross(self.w, sub(at, centre))), water.flow);
            let (side, up, ahead) = (dot(vel, axes[0]), dot(vel, axes[1]), dot(vel, axes[2]));
            let scale = self.hull.length * self.hull.draught / 14.0;
            let fs = -(3600.0 * side + 4200.0 * side * side.abs()) * share * depth * scale;
            let fu = -(2000.0 * up + 700.0 * up * up.abs()) * c.area * depth.min(1.0);
            let fa = -(self.hull.drag * (ahead * ahead.abs() + 3.6 * ahead)) * share * (0.4 + 0.6 * depth);
            push(add(mul(axes[0], fs), add(mul(axes[1], fu), mul(axes[2], fa))), at);
            // A dry bottom hitting the water.
            if c.was == 0.0 && from_low && -up > self.slam { self.slam = -up; self.slam_at = low }
            c.was = part;
        }
        self.wet = wet;
        if self.hull.thrust > 0.0 {
            let bite = stern_wet.min(1.0);
            let power = if self.throttle >= 0.0 { self.throttle } else { self.throttle * 0.45 };
            let a = self.rudder * 0.52;
            let fast = dot(self.v, axes[2]).max(0.0);
            // Rudder +1 turns to starboard: the jets push the stern to port.
            let f = mul(add(mul(axes[2], a.cos()), mul(axes[0], a.sin() * power.signum())), self.hull.thrust * power * bite);
            push(f, add(self.p, to_world([0.0, -0.35, -self.hull.length * 0.46])));
            // Nearly stopped, the two jets work against each other and turn the boat on the spot.
            let pivot = mul(axes[0], self.rudder * self.hull.thrust * 0.085 * (1.0 - fast / 4.5).max(0.0) * bite);
            push(pivot, add(self.p, to_world([0.0, -0.3, -self.hull.length * 0.45])));
            push(mul(pivot, -1.0), add(self.p, to_world([0.0, -0.3, self.hull.length * 0.4])));
            // Fins behind the jets keep steering when the engines are eased.
            push(mul(axes[0], self.rudder * fast.min(13.0).powi(2) * 420.0 * bite), add(self.p, to_world([0.0, -0.35, -self.hull.length * 0.42])));
            // With way on, the hull carries its bow a little high.
            push(mul(axes[1], 95.0 * fast * fast * wet), add(self.p, to_world([0.0, 0.0, self.hull.length * 0.13 + self.cog[2]])));
            // A turning hull leans into the turn.
            push(mul(axes[0], self.rudder * fast * fast * 22.0 * wet), add(self.p, to_world([0.0, -1.0, self.cog[2]])));
            push(mul(axes[0], -self.rudder * fast * fast * 22.0 * wet), add(self.p, to_world([0.0, 1.0, self.cog[2]])));
        }
        let gale = sub(wind, self.v);
        let broad = 0.45 + 0.55 * dot(gale, axes[0]).abs() / len(gale).max(0.1);
        push(mul(gale, 0.62 * self.hull.windage * broad * len(gale)), add(self.p, to_world([0.0, self.hull.freeboard + 0.5, 0.3])));
        push(self.crest, add(self.p, to_world([0.0, self.hull.freeboard + 0.6, 0.6])));
        if let Some((f, local)) = pull { push(f, add(self.p, to_world(local))) }

        self.v = add(self.v, mul(force, dt / self.mass));
        // Spin in the hull frame, where the inertia is constant.
        let local = |a: V3| [dot(a, axes[0]), dot(a, axes[1]), dot(a, axes[2])];
        let (tl, wl) = (local(torque), local(self.w));
        let iw = [self.inertia[0] * wl[0], self.inertia[1] * wl[1], self.inertia[2] * wl[2]];
        let gyro = cross(wl, iw);
        let mut nw = [0.0; 3];
        for k in 0..3 { nw[k] = (wl[k] + dt * (tl[k] - gyro[k]) / self.inertia[k]).clamp(-6.0, 6.0) }
        self.w = to_world(nw);
        let c = add(centre, mul(self.v, dt));
        self.q.spin(self.w, dt);
        let axes = self.q.axes();
        let arm = add(mul(axes[0], self.cog[0]), add(mul(axes[1], self.cog[1]), mul(axes[2], self.cog[2])));
        self.p = sub(c, arm);
    }
}
