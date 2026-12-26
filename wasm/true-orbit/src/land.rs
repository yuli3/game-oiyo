//! The last kilometres: a lander under thrust over the real ground. Axes turn with the world; metres and seconds.
use crate::bodies::*;
use crate::vec3::V3;

extern "C" {
    /// Ground height above the reference radius, metres. Lives in the C++ terrain engine, which also draws it.
    fn terrain_height(body: i32, x: f64, y: f64, z: f64) -> f64;
}

pub fn ground(body: usize, dir: V3) -> f64 {
    let d = dir.unit();
    unsafe { terrain_height(body as i32, d.0, d.1, d.2) }
}

#[derive(Clone, Copy, PartialEq, Debug)]
pub enum Phase {
    Flying,
    Landed,
    Crashed,
}

pub struct Craft {
    pub dry: f64,
    pub fuel: f64,
    pub thrust: f64,
    pub isp: f64,
    /// Lowest steady throttle once lit.
    pub idle: f64,
    /// Centre of mass above the feet, and feet from the axis, metres.
    pub height: f64,
    pub feet: f64,
    /// Drag area times coefficient, m2.
    pub drag: f64,
}

/// Close to the Apollo lunar module on final approach.
pub const EAGLE: Craft =
    Craft { dry: 6_900.0, fuel: 1_500.0, thrust: 45_040.0, isp: 311.0, idle: 0.1, height: 3.4, feet: 4.3, drag: 0.0 };
/// Close to the powered descent stage that lowered Curiosity and Perseverance.
pub const SKYCRANE: Craft =
    Craft { dry: 2_600.0, fuel: 500.0, thrust: 26_400.0, isp: 221.0, idle: 0.1, height: 2.2, feet: 2.4, drag: 14.0 };

pub struct Lander {
    pub body: usize,
    pub craft: &'static Craft,
    pub p: V3,
    pub v: V3,
    pub up: V3,
    pub fwd: V3,
    pub throttle: f64,
    pub fuel: f64,
    pub phase: Phase,
    pub site: V3,
    /// Touchdown: down speed, sideways speed, lean and slope (deg), metres from the site.
    pub touch: [f64; 5],
    pub clock: f64,
    /// Faults. A thruster stuck open pushes east and north (m/s2) and swells and fades by `sway` (0-1).
    pub push: [f64; 3],
    /// How quickly the craft turns, 1 when all is well.
    pub agile: f64,
}

pub struct Local {
    pub up: V3,
    pub east: V3,
    pub north: V3,
}

pub fn local_axes(p: V3) -> Local {
    let up = p.unit();
    let east = V3(0.0, 0.0, 1.0).cross(up).unit();
    Local { up, east, north: up.cross(east) }
}

pub fn direction(lat: f64, lon: f64) -> V3 {
    let (sa, ca) = lat.to_radians().sin_cos();
    let (so, co) = lon.to_radians().sin_cos();
    V3(ca * co, ca * so, sa)
}

impl Lander {
    /// `back` metres short of the site along `heading`, `alt` metres above the ground there.
    #[allow(clippy::too_many_arguments)]
    pub fn new(body: usize, lat: f64, lon: f64, back: f64, alt: f64, heading: f64, speed: f64, sink: f64) -> Lander {
        let craft = if body == MARS { &SKYCRANE } else { &EAGLE };
        let radius = BODIES[body].radius * 1000.0;
        let d = direction(lat, lon);
        let site = d * (radius + ground(body, d));
        let l = local_axes(d);
        let (s, c) = heading.to_radians().sin_cos();
        let run = l.north * c + l.east * s;
        let start = (d * radius - run * back).unit();
        let base = start * (radius + ground(body, start) + alt);
        let q = local_axes(base);
        let fwd = (run - q.up * run.dot(q.up)).unit();
        let v = fwd * speed - q.up * sink;
        // Leaning back against the motion, as on a real approach.
        let up = (q.up - fwd * (speed * 0.012).min(0.5)).unit();
        Lander {
            body,
            craft,
            p: base,
            v,
            up,
            fwd,
            throttle: 0.0,
            fuel: craft.fuel,
            phase: Phase::Flying,
            site,
            touch: [0.0; 5],
            clock: 0.0,
            push: [0.0; 3],
            agile: 1.0,
        }
    }

    pub fn gravity(&self) -> f64 {
        BODIES[self.body].gm * 1e9 / self.p.dot(self.p)
    }

    /// Feet above the ground straight below.
    pub fn altitude(&self) -> f64 {
        self.p.len() - BODIES[self.body].radius * 1000.0 - ground(self.body, self.p) - self.craft.height
    }

    /// Ground slope under the feet, degrees, and its normal.
    pub fn slope(&self) -> (f64, V3) {
        let l = local_axes(self.p);
        let w = self.craft.feet;
        let h = |v: V3| ground(self.body, self.p + v);
        let dx = (h(l.east * w) - h(l.east * -w)) / (2.0 * w);
        let dy = (h(l.north * w) - h(l.north * -w)) / (2.0 * w);
        let n = (l.up - l.east * dx - l.north * dy).unit();
        (n.dot(l.up).clamp(-1.0, 1.0).acos().to_degrees(), n)
    }

    /// `lean_e`, `lean_n`: wanted lean of the thrust, degrees. `power`: 0..1.
    pub fn step(&mut self, dt: f64, lean_e: f64, lean_n: f64, power: f64) {
        if self.phase != Phase::Flying {
            self.throttle = 0.0;
            return;
        }
        self.clock += dt;
        let l = local_axes(self.p);
        let want =
            (l.up + l.east * lean_e.to_radians().tan() + l.north * lean_n.to_radians().tan()).unit();
        // Turn towards the wanted lean at up to 16 deg/s, softening as it arrives.
        let ang = self.up.dot(want).clamp(-1.0, 1.0).acos();
        if ang > 1e-6 {
            let k = ((ang * 3.5).min(16f64.to_radians()) * self.agile * dt / ang).min(1.0);
            self.up = (self.up * (1.0 - k) + want * k).unit();
        }
        self.fwd = (self.fwd - self.up * self.fwd.dot(self.up)).unit();
        let cmd = if power <= 0.01 || self.fuel <= 0.0 { 0.0 } else { self.craft.idle + (1.0 - self.craft.idle) * power };
        self.throttle += (cmd - self.throttle) * (dt / 0.18).min(1.0);
        if cmd == 0.0 && self.throttle < 0.02 {
            self.throttle = 0.0;
        }
        let mass = self.craft.dry + self.fuel;
        let force = self.craft.thrust * self.throttle;
        self.fuel = (self.fuel - force / (self.craft.isp * 9.80665) * dt).max(0.0);
        let spin = V3(0.0, 0.0, BODIES[self.body].spin[3].to_radians() / DAY);
        let mut a = self.up * (force / mass) - l.up * self.gravity();
        a = a - spin.cross(self.v) * 2.0 - spin.cross(spin.cross(self.p));
        if self.push[0] != 0.0 || self.push[1] != 0.0 {
            let swell = 1.0 + self.push[2] * (self.clock * 0.7).sin();
            a += (l.east * self.push[0] + l.north * self.push[1]) * swell;
        }
        if self.craft.drag > 0.0 {
            // Mars: about 0.020 kg/m3 at the datum, 11.1 km scale height.
            let h = self.p.len() - BODIES[self.body].radius * 1000.0;
            let rho = 0.020 * (-h / 11_100.0).exp();
            a = a - self.v * (0.5 * rho * self.craft.drag * self.v.len() / mass);
        }
        self.v += a * dt;
        self.p += self.v * dt;
        if self.altitude() <= 0.0 {
            let l = local_axes(self.p);
            let down = -self.v.dot(l.up);
            let side = (self.v - l.up * self.v.dot(l.up)).len();
            let lean = self.up.dot(l.up).clamp(-1.0, 1.0).acos().to_degrees();
            let (slope, normal) = self.slope();
            let miss = (self.p.unit() - self.site.unit()).len() * self.site.len();
            self.touch = [down, side, lean, slope, miss];
            // Apollo's limits were about 3 m/s down, 1.2 m/s sideways and a 12 degree slope.
            let ok = down <= 3.0 && side <= 1.5 && lean <= 12.0 && slope <= 13.0;
            self.phase = if ok { Phase::Landed } else { Phase::Crashed };
            self.p = l.up * (self.p.len() - self.altitude());
            if ok {
                self.up = normal;
                self.fwd = (self.fwd - self.up * self.fwd.dot(self.up)).unit();
            }
            self.v = V3::ZERO;
            self.throttle = 0.0;
        }
    }

    /// Throttle that settles on sinking at `sink` m/s, whatever the lean.
    pub fn hold_sink(&self, sink: f64) -> f64 {
        let up = self.p.unit();
        let az = self.gravity() + (-sink - self.v.dot(up)) * 0.9;
        let need = az * (self.craft.dry + self.fuel) / (self.craft.thrust * self.up.dot(up).max(0.5));
        ((need - self.craft.idle) / (1.0 - self.craft.idle)).clamp(0.02, 1.0)
    }

    /// A plain guidance law: cancel the sideways motion over the site while sinking on a height schedule.
    pub fn autopilot(&self) -> (f64, f64, f64) {
        let l = local_axes(self.p);
        let alt = self.altitude().max(0.0);
        let to = self.site.unit() * self.p.len() - self.p;
        let (te, tn) = (to.dot(l.east), to.dot(l.north));
        let (ve, vn) = (self.v.dot(l.east), self.v.dot(l.north));
        let g = self.gravity();
        let room = (te * te + tn * tn).sqrt();
        // Speed from which a gentle lean still stops at the site.
        let brake = 0.16 * g;
        let fast = (2.0 * brake * room).sqrt().min(room * 0.25);
        let k = if room > 0.01 { fast / room } else { 0.0 };
        // Lean against a stuck thruster too: its push shows on the accelerometers.
        let (mut ae, mut an) = ((te * k - ve) * 0.55 - self.push[0], (tn * k - vn) * 0.55 - self.push[1]);
        let most = 0.5 * g;
        let l2 = (ae * ae + an * an).sqrt();
        if l2 > most {
            ae *= most / l2;
            an *= most / l2;
        }
        let hold = if room > 60.0 && alt < 120.0 { 0.0 } else { 1.0 };
        let sink = (0.9 + (alt * 0.075).min(45.0)) * hold;
        let vz = self.v.dot(l.up);
        let mut az = g + (-sink - vz) * 0.9;
        az = az.max(0.35 * g);
        let mass = self.craft.dry + self.fuel;
        let need = (ae * ae + an * an + az * az).sqrt() * mass / self.craft.thrust;
        let power = ((need - self.craft.idle) / (1.0 - self.craft.idle)).clamp(0.02, 1.0);
        (ae.atan2(az).to_degrees(), an.atan2(az).to_degrees(), power)
    }
}
