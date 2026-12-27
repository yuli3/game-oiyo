//! The little vector maths the probe needs, and a seeded die.
pub type V3 = [f32; 3];

pub fn add(a: V3, b: V3) -> V3 { [a[0] + b[0], a[1] + b[1], a[2] + b[2]] }
pub fn sub(a: V3, b: V3) -> V3 { [a[0] - b[0], a[1] - b[1], a[2] - b[2]] }
pub fn mul(a: V3, s: f32) -> V3 { [a[0] * s, a[1] * s, a[2] * s] }
pub fn dot(a: V3, b: V3) -> f32 { a[0] * b[0] + a[1] * b[1] + a[2] * b[2] }
pub fn len(a: V3) -> f32 { dot(a, a).sqrt() }
pub fn flat(a: V3) -> f32 { (a[0] * a[0] + a[2] * a[2]).sqrt() }
pub fn ahead(yaw: f32) -> V3 { [yaw.sin(), 0.0, yaw.cos()] }

pub fn wrap(mut a: f32) -> f32 {
    use std::f32::consts::PI;
    while a > PI { a -= 2.0 * PI }
    while a < -PI { a += 2.0 * PI }
    a
}

/// PCG32. Every dive plan comes from one of these, so a seed always gives the same dive.
#[derive(Clone)]
pub struct Dice(u64);
impl Dice {
    pub fn new(seed: u32) -> Dice {
        let mut d = Dice((seed as u64).wrapping_mul(6364136223846793005).wrapping_add(1442695040888963407));
        d.next();
        d
    }
    pub fn next(&mut self) -> u32 {
        let old = self.0;
        self.0 = old.wrapping_mul(6364136223846793005).wrapping_add(1442695040888963407);
        let x = (((old >> 18) ^ old) >> 27) as u32;
        let r = (old >> 59) as u32;
        x.rotate_right(r)
    }
    pub fn unit(&mut self) -> f32 { ((self.next() >> 8) as f32 + 0.5) / 16_777_216.0 }
    pub fn range(&mut self, a: f32, b: f32) -> f32 { a + (b - a) * self.unit() }
    pub fn below(&mut self, n: u32) -> u32 { self.next() % n.max(1) }
    pub fn signed(&mut self) -> f32 { self.unit() * 2.0 - 1.0 }
}
