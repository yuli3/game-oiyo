//! Where every world really is. Units: km, s, km/s. Frame: ecliptic and equinox of J2000, Sun at the origin.
//! Time: seconds since J2000.0 (2000-01-01 12:00).
//!
//! - Planets: JPL "Approximate Positions of the Planets", table 1 (1800-2050).
//! - Moon: the largest periodic terms of Meeus, Astronomical Algorithms ch. 47 (ELP-2000/82).
//! - Poles and spins: IAU WGCCRE 2015. The other moons keep one face to their planet, so their place on a
//!   circular orbit is read from that same spin angle.
use crate::vec3::{Rot, V3};

pub const AU: f64 = 149_597_870.7;
pub const DAY: f64 = 86_400.0;
pub const CENTURY: f64 = 36_525.0 * DAY;
const D2R: f64 = std::f64::consts::PI / 180.0;
/// Obliquity of the ecliptic at J2000.
const EPS: f64 = 23.439_291_1 * D2R;

pub const N: usize = 19;
pub const SUN: usize = 0;
pub const EARTH: usize = 3;
pub const MARS: usize = 4;
pub const MOON: usize = 10;
pub const TRITON: usize = 17;

pub struct Body {
    pub gm: f64,
    /// Equatorial radius, km.
    pub radius: f64,
    pub parent: usize,
    /// Mean distance from the parent, km (sets the sphere of influence).
    pub a: f64,
    /// Pole right ascension, declination, prime meridian at J2000 (deg) and spin (deg/day).
    pub spin: [f64; 4],
}

const fn b(gm: f64, radius: f64, parent: usize, a: f64, spin: [f64; 4]) -> Body {
    Body { gm, radius, parent, a, spin }
}

pub static BODIES: [Body; N] = [
    b(132_712_440_041.939, 695_700.0, 0, 0.0, [286.13, 63.87, 84.176, 14.1844]),
    b(22_031.868_551, 2_439.4, 0, 0.387_098 * AU, [281.0103, 61.4155, 329.5988, 6.138_510_8]),
    b(324_858.592, 6_051.8, 0, 0.723_332 * AU, [272.76, 67.16, 160.20, -1.481_368_8]),
    b(398_600.435_507, 6_378.137, 0, AU, [0.0, 90.0, 190.147, 360.985_623_5]),
    b(42_828.375_816, 3_396.19, 0, 1.523_68 * AU, [317.681, 52.887, 176.049, 350.891_982_4]),
    b(126_686_531.9, 71_492.0, 0, 5.2044 * AU, [268.057, 64.495, 284.95, 870.536]),
    b(37_931_206.234, 60_268.0, 0, 9.5826 * AU, [40.589, 83.537, 38.90, 810.793_902_4]),
    b(5_793_951.256, 25_559.0, 0, 19.2184 * AU, [257.311, -15.175, 203.81, -501.160_092_8]),
    b(6_835_099.97, 24_764.0, 0, 30.07 * AU, [299.36, 43.46, 249.978, 541.139_775_7]),
    b(869.326, 1_188.3, 0, 39.482 * AU, [132.993, -6.163, 302.695, 56.362_522_5]),
    b(4_902.800_118, 1_737.4, 3, 384_400.0, [269.9949, 66.5392, 38.3213, 13.176_358_15]),
    b(5_959.9155, 1_821.5, 5, 421_800.0, [268.05, 64.50, 200.39, 203.488_953_8]),
    b(3_202.7121, 1_560.8, 5, 671_100.0, [268.08, 64.51, 36.022, 101.374_723_5]),
    b(9_887.8328, 2_631.2, 5, 1_070_400.0, [268.20, 64.57, 44.064, 50.317_608_1]),
    b(7_179.2834, 2_410.3, 5, 1_882_700.0, [268.72, 64.83, 259.51, 21.571_071_5]),
    b(8_978.1371, 2_575.0, 6, 1_221_900.0, [39.4827, 83.4279, 186.5855, 22.576_976_8]),
    b(7.2105, 252.1, 6, 238_400.0, [40.66, 83.52, 6.32, 262.731_899_6]),
    b(1_428.4955, 1_352.6, 8, 354_800.0, [299.36, 41.17, 296.53, -61.257_263_7]),
    b(105.8799, 606.0, 9, 19_600.0, [132.993, -6.163, 122.695, 56.362_522_5]),
];

/// a (au), e, I, L, long. perihelion, long. node (deg), then the change of each per century.
static ELEMENTS: [[f64; 12]; 9] = [
    [0.38709927, 0.20563593, 7.00497902, 252.25032350, 77.45779628, 48.33076593, 0.00000037, 0.00001906, -0.00594749, 149472.67411175, 0.16047689, -0.12534081],
    [0.72333566, 0.00677672, 3.39467605, 181.97909950, 131.60246718, 76.67984255, 0.00000390, -0.00004107, -0.00078890, 58517.81538729, 0.00268329, -0.27769418],
    [1.00000261, 0.01671123, -0.00001531, 100.46457166, 102.93768193, 0.0, 0.00000562, -0.00004392, -0.01294668, 35999.37244981, 0.32327364, 0.0],
    [1.52371034, 0.09339410, 1.84969142, -4.55343205, -23.94362959, 49.55953891, 0.00001847, 0.00007882, -0.00813131, 19140.30268499, 0.44441088, -0.29257343],
    [5.20288700, 0.04838624, 1.30439695, 34.39644051, 14.72847983, 100.47390909, -0.00011607, -0.00013253, -0.00183714, 3034.74612775, 0.21252668, 0.20469106],
    [9.53667594, 0.05386179, 2.48599187, 49.95424423, 92.59887831, 113.66242448, -0.00125060, -0.00050991, 0.00193609, 1222.49362201, -0.41897216, -0.28867794],
    [19.18916464, 0.04725744, 0.77263783, 313.23810451, 170.95427630, 74.01692503, -0.00196176, -0.00004397, -0.00242939, 428.48202785, 0.40805281, 0.04240589],
    [30.06992276, 0.00859048, 1.77004347, -55.12002969, 44.96476227, 131.78422574, 0.00026291, 0.00005105, 0.00035372, 218.45945325, -0.32241464, -0.00508664],
    [39.48211675, 0.24882730, 17.14001206, 238.92903833, 224.06891629, 110.30393684, -0.00031596, 0.00005170, 0.00004818, 145.20780515, -0.04062942, -0.01183482],
];

fn heliocentric(row: usize, t: f64) -> V3 {
    let c = t / CENTURY;
    let q = &ELEMENTS[row];
    let el = |i: usize| q[i] + q[i + 6] * c;
    let (a, e, inc) = (el(0) * AU, el(1), el(2) * D2R);
    let (l, peri, node) = (el(3) * D2R, el(4) * D2R, el(5) * D2R);
    let tau = std::f64::consts::TAU;
    let m = (l - peri).rem_euclid(tau);
    let mut ea = m + e * m.sin();
    for _ in 0..8 {
        let d = (ea - e * ea.sin() - m) / (1.0 - e * ea.cos());
        ea -= d;
        if d.abs() < 1e-14 {
            break;
        }
    }
    let x = a * (ea.cos() - e);
    let y = a * (1.0 - e * e).sqrt() * ea.sin();
    let (sw, cw) = (peri - node).sin_cos();
    let (so, co) = node.sin_cos();
    let (si, ci) = inc.sin_cos();
    V3(
        (cw * co - sw * so * ci) * x + (-sw * co - cw * so * ci) * y,
        (cw * so + sw * co * ci) * x + (-sw * so + cw * co * ci) * y,
        sw * si * x + cw * si * y,
    )
}

/// D, M, M', F, longitude (1e-6 deg), distance (m).
static MOON_LR: [[f64; 6]; 32] = [
    [0., 0., 1., 0., 6288774., -20905355.], [2., 0., -1., 0., 1274027., -3699111.], [2., 0., 0., 0., 658314., -2955968.],
    [0., 0., 2., 0., 213618., -569925.], [0., 1., 0., 0., -185116., 48888.], [0., 0., 0., 2., -114332., -3149.],
    [2., 0., -2., 0., 58793., 246158.], [2., -1., -1., 0., 57066., -152138.], [2., 0., 1., 0., 53322., -170733.],
    [2., -1., 0., 0., 45758., -204586.], [0., 1., -1., 0., -40923., -129620.], [1., 0., 0., 0., -34720., 108743.],
    [0., 1., 1., 0., -30383., 104755.], [2., 0., 0., -2., 15327., 10321.], [0., 0., 1., 2., -12528., 0.],
    [0., 0., 1., -2., 10980., 79661.], [4., 0., -1., 0., 10675., -34782.], [0., 0., 3., 0., 10034., -23210.],
    [4., 0., -2., 0., 8548., -21636.], [2., 1., -1., 0., -7888., 24208.], [2., 1., 0., 0., -6766., 30824.],
    [1., 0., -1., 0., -5163., -8379.], [1., 1., 0., 0., 4987., -16675.], [2., -1., 1., 0., 4036., -12831.],
    [2., 0., 2., 0., 3994., -10445.], [4., 0., 0., 0., 3861., -11650.], [2., 0., -3., 0., 3665., 14403.],
    [0., 1., -2., 0., -2689., -7003.], [2., -1., -2., 0., 2390., 10056.], [1., 0., 1., 0., -2348., 6322.],
    [2., -2., 0., 0., 2236., -9884.], [0., 1., 2., 0., -2120., 5751.],
];
/// D, M, M', F, latitude (1e-6 deg).
static MOON_B: [[f64; 5]; 20] = [
    [0., 0., 0., 1., 5128122.], [0., 0., 1., 1., 280602.], [0., 0., 1., -1., 277693.], [2., 0., 0., -1., 173237.],
    [2., 0., -1., 1., 55413.], [2., 0., -1., -1., 46271.], [2., 0., 0., 1., 32573.], [0., 0., 2., 1., 17198.],
    [2., 0., 1., -1., 9266.], [0., 0., 2., -1., 8822.], [2., -1., 0., -1., 8216.], [2., 0., -2., -1., 4324.],
    [2., 0., 1., 1., 4200.], [2., 1., 0., -1., -3359.], [2., -1., -1., 1., 2463.], [2., -1., 0., 1., 2211.],
    [2., -1., -1., -1., 2065.], [0., 1., -1., -1., -1870.], [4., 0., -1., -1., 1828.], [0., 1., 0., 1., -1794.],
];

/// The Moon seen from the centre of the Earth.
fn moon_geocentric(t: f64) -> V3 {
    let c = t / CENTURY;
    let rad = |d: f64| (d.rem_euclid(360.0)) * D2R;
    let lp = 218.3164477 + 481267.88123421 * c - 0.0015786 * c * c;
    let d = rad(297.8501921 + 445267.1114034 * c - 0.0018819 * c * c);
    let m = rad(357.5291092 + 35999.0502909 * c - 0.0001536 * c * c);
    let mp = rad(134.9633964 + 477198.8675055 * c + 0.0087414 * c * c);
    let f = rad(93.2720950 + 483202.0175233 * c - 0.0036539 * c * c);
    let e = 1.0 - 0.002516 * c;
    let ecc = |k: f64| if k == 0.0 { 1.0 } else if k.abs() == 1.0 { e } else { e * e };
    let (mut sl, mut sr, mut sb) = (0.0, 0.0, 0.0);
    for q in &MOON_LR {
        let arg = q[0] * d + q[1] * m + q[2] * mp + q[3] * f;
        let (s, co) = arg.sin_cos();
        sl += q[4] * ecc(q[1]) * s;
        sr += q[5] * ecc(q[1]) * co;
    }
    for q in &MOON_B {
        sb += q[4] * ecc(q[1]) * (q[0] * d + q[1] * m + q[2] * mp + q[3] * f).sin();
    }
    let a1 = rad(119.75 + 131.849 * c);
    let a2 = rad(53.09 + 479264.290 * c);
    let lr = rad(lp);
    sl += 3958.0 * a1.sin() + 1962.0 * (lr - f).sin() + 318.0 * a2.sin();
    sb += -2235.0 * lr.sin();
    // Mean equinox of date back to J2000: general precession in longitude.
    let lon = rad(lp + sl * 1e-6 - 1.396_971 * c);
    let lat = sb * 1e-6 * D2R;
    let r = 385_000.56 + sr * 1e-3;
    V3(r * lat.cos() * lon.cos(), r * lat.cos() * lon.sin(), r * lat.sin())
}

fn equatorial_to_ecliptic(v: V3) -> V3 {
    let (s, c) = EPS.sin_cos();
    V3(v.0, c * v.1 + s * v.2, -s * v.1 + c * v.2)
}

/// Triton's tilted path swings round Neptune once in 688 years, and its pole and spin angle with it (deg, by multiples
/// of that angle): right ascension, declination, prime meridian.
static TRITON_SWING: [[f64; 3]; 9] = [
    [-32.35, 22.55, 22.25], [-6.28, 2.10, 6.73], [-2.08, 0.55, 2.05], [-0.74, 0.16, 0.74], [-0.28, 0.05, 0.28],
    [-0.11, 0.02, 0.11], [-0.07, 0.01, 0.05], [-0.02, 0.0, 0.02], [-0.01, 0.0, 0.01],
];

/// Body-fixed axes: x = prime meridian on the equator, z = north pole (IAU sense).
pub fn rotation(i: usize, t: f64) -> Rot {
    let q = &BODIES[i].spin;
    let days = t / DAY;
    let (mut ra, mut dec, mut w) = (q[0], q[1], q[2] + (q[3] * days).rem_euclid(360.0));
    if i == MOON {
        // The largest libration terms.
        let e1 = (125.045 - 0.052_992_1 * days) * D2R;
        let e2 = (250.089 - 0.105_984_2 * days) * D2R;
        let e3 = (260.008 + 13.012_009_4 * days) * D2R;
        ra += -3.8787 * e1.sin() - 0.1204 * e2.sin() + 0.0700 * e3.sin();
        dec += 1.5419 * e1.cos() + 0.0239 * e2.cos() - 0.0278 * e3.cos();
        w += 3.5610 * e1.sin() + 0.1208 * e2.sin() - 0.0642 * e3.sin();
    }
    if i == TRITON {
        let n7 = (177.85 + 52.316 * t / CENTURY) * D2R;
        for (k, q) in TRITON_SWING.iter().enumerate() {
            let (s, c) = (n7 * (k + 1) as f64).sin_cos();
            ra += q[0] * s;
            dec += q[1] * c;
            w += q[2] * s;
        }
    }
    let (sr, cr) = (ra * D2R).sin_cos();
    let (sd, cd) = (dec * D2R).sin_cos();
    let (sw, cw) = (w * D2R).sin_cos();
    let node = V3(-sr, cr, 0.0);
    let pole = V3(cd * cr, cd * sr, sd);
    let east = pole.cross(node);
    let x = node * cw + east * sw;
    let y = pole.cross(x);
    Rot(equatorial_to_ecliptic(x), equatorial_to_ecliptic(y), equatorial_to_ecliptic(pole))
}

/// Place relative to the parent body.
pub fn local(i: usize, t: f64) -> V3 {
    match i {
        1..=10 => remembered(i, t).0,
        _ => exact(i, t),
    }
}

/// The series for the planets and the Moon are long, and a flight asks for them thousands of times. They are worked out
/// on a fixed grid of times and joined by cubics, which stays within a few metres of the series.
const KEEP: usize = 256;
#[derive(Clone, Copy)]
struct Kept {
    key: i64,
    r: V3,
    v: V3,
}
static mut KEPT: [[Kept; KEEP]; 11] = [[Kept { key: i64::MIN, r: V3::ZERO, v: V3::ZERO }; KEEP]; 11];

fn grid(i: usize, key: i64, every: f64) -> (V3, V3) {
    let k = unsafe { &mut (*std::ptr::addr_of_mut!(KEPT))[i][key.rem_euclid(KEEP as i64) as usize] };
    if k.key != key {
        let t = key as f64 * every;
        let h = if i == MOON { 30.0 } else { 600.0 };
        let f = |d: f64| exact(i, t + d);
        let v = ((f(h) - f(-h)) * 8.0 - (f(2.0 * h) - f(-2.0 * h))) * (1.0 / (12.0 * h));
        *k = Kept { key, r: exact(i, t), v };
    }
    (k.r, k.v)
}

fn remembered(i: usize, t: f64) -> (V3, V3) {
    let h = if i == MOON { 7200.0 } else { 21600.0 };
    let q = (t / h).floor();
    let x = t / h - q;
    let (ar, av) = grid(i, q as i64, h);
    let (br, bv) = grid(i, q as i64 + 1, h);
    let (x2, x3) = (x * x, x * x * x);
    // Written round the first point, so that nothing is lost to rounding.
    let d = br - ar;
    let r = ar + d * (3.0 * x2 - 2.0 * x3) + av * (h * (x3 - 2.0 * x2 + x)) + bv * (h * (x3 - x2));
    let v = d * ((6.0 * x - 6.0 * x2) / h) + av * (3.0 * x2 - 4.0 * x + 1.0) + bv * (3.0 * x2 - 2.0 * x);
    (r, v)
}

fn exact(i: usize, t: f64) -> V3 {
    match i {
        SUN => V3::ZERO,
        EARTH => {
            // The table gives the Earth-Moon barycentre.
            let k = BODIES[MOON].gm / (BODIES[MOON].gm + BODIES[EARTH].gm);
            heliocentric(2, t) - moon_geocentric(t) * k
        }
        1..=9 => heliocentric(i - 1, t),
        MOON => moon_geocentric(t),
        _ => rotation(i, t).0 * -BODIES[i].a,
    }
}

pub fn position(i: usize, t: f64) -> V3 {
    if i == SUN {
        V3::ZERO
    } else if BODIES[i].parent == SUN {
        local(i, t)
    } else {
        local(BODIES[i].parent, t) + local(i, t)
    }
}

pub fn local_velocity(i: usize, t: f64) -> V3 {
    if i == SUN {
        return V3::ZERO;
    }
    if i <= MOON {
        return remembered(i, t).1;
    }
    let h = 30.0;
    // Fourth-order central difference.
    ((local(i, t + h) - local(i, t - h)) * 8.0 - (local(i, t + 2.0 * h) - local(i, t - 2.0 * h))) * (1.0 / (12.0 * h))
}

pub fn velocity(i: usize, t: f64) -> V3 {
    let p = BODIES[i].parent;
    if i == SUN {
        V3::ZERO
    } else if p == SUN {
        local_velocity(i, t)
    } else {
        local_velocity(p, t) + local_velocity(i, t)
    }
}

/// Radius of the sphere of influence.
pub fn soi(i: usize) -> f64 {
    if i == SUN {
        return f64::INFINITY;
    }
    let b = &BODIES[i];
    b.a * (b.gm / BODIES[b.parent].gm).powf(0.4)
}
