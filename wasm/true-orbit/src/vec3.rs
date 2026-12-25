//! Tiny f64 vector and matrix helpers.
use std::ops::{Add, AddAssign, Mul, Neg, Sub};

#[derive(Clone, Copy, Debug, Default, PartialEq)]
pub struct V3(pub f64, pub f64, pub f64);

impl V3 {
    pub const ZERO: V3 = V3(0.0, 0.0, 0.0);
    pub fn dot(self, b: V3) -> f64 {
        self.0 * b.0 + self.1 * b.1 + self.2 * b.2
    }
    pub fn cross(self, b: V3) -> V3 {
        V3(
            self.1 * b.2 - self.2 * b.1,
            self.2 * b.0 - self.0 * b.2,
            self.0 * b.1 - self.1 * b.0,
        )
    }
    pub fn len(self) -> f64 {
        self.dot(self).sqrt()
    }
    pub fn unit(self) -> V3 {
        let l = self.len();
        if l > 0.0 {
            self * (1.0 / l)
        } else {
            V3(0.0, 0.0, 1.0)
        }
    }
}
impl Add for V3 {
    type Output = V3;
    fn add(self, b: V3) -> V3 {
        V3(self.0 + b.0, self.1 + b.1, self.2 + b.2)
    }
}
impl AddAssign for V3 {
    fn add_assign(&mut self, b: V3) {
        *self = *self + b;
    }
}
impl Sub for V3 {
    type Output = V3;
    fn sub(self, b: V3) -> V3 {
        V3(self.0 - b.0, self.1 - b.1, self.2 - b.2)
    }
}
impl Neg for V3 {
    type Output = V3;
    fn neg(self) -> V3 {
        V3(-self.0, -self.1, -self.2)
    }
}
impl Mul<f64> for V3 {
    type Output = V3;
    fn mul(self, s: f64) -> V3 {
        V3(self.0 * s, self.1 * s, self.2 * s)
    }
}

/// Column vectors of a rotation: body x, y, z axes written in the inertial frame.
#[derive(Clone, Copy, Debug)]
pub struct Rot(pub V3, pub V3, pub V3);

impl Rot {
    pub fn apply(&self, v: V3) -> V3 {
        self.0 * v.0 + self.1 * v.1 + self.2 * v.2
    }
}
