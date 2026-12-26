//! The little vector maths the boat needs.
pub type V3 = [f32; 3];

pub fn add(a: V3, b: V3) -> V3 { [a[0] + b[0], a[1] + b[1], a[2] + b[2]] }
pub fn sub(a: V3, b: V3) -> V3 { [a[0] - b[0], a[1] - b[1], a[2] - b[2]] }
pub fn mul(a: V3, s: f32) -> V3 { [a[0] * s, a[1] * s, a[2] * s] }
pub fn dot(a: V3, b: V3) -> f32 { a[0] * b[0] + a[1] * b[1] + a[2] * b[2] }
pub fn cross(a: V3, b: V3) -> V3 {
    [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
}
pub fn len(a: V3) -> f32 { dot(a, a).sqrt() }

/// Unit quaternion, x y z w.
#[derive(Clone, Copy)]
pub struct Quat(pub [f32; 4]);

impl Quat {
    pub fn yaw(a: f32) -> Quat { Quat([0.0, (a * 0.5).sin(), 0.0, (a * 0.5).cos()]) }
    /// Body axes in the world: port (x), up (y), ahead (z).
    pub fn axes(&self) -> [V3; 3] {
        let [x, y, z, w] = self.0;
        [
            [1.0 - 2.0 * (y * y + z * z), 2.0 * (x * y + z * w), 2.0 * (x * z - y * w)],
            [2.0 * (x * y - z * w), 1.0 - 2.0 * (x * x + z * z), 2.0 * (y * z + x * w)],
            [2.0 * (x * z + y * w), 2.0 * (y * z - x * w), 1.0 - 2.0 * (x * x + y * y)],
        ]
    }
    pub fn spin(&mut self, w: V3, dt: f32) {
        let [x, y, z, s] = self.0;
        let h = dt * 0.5;
        let q = [
            x + h * (w[0] * s + w[1] * z - w[2] * y),
            y + h * (w[1] * s + w[2] * x - w[0] * z),
            z + h * (w[2] * s + w[0] * y - w[1] * x),
            s - h * (w[0] * x + w[1] * y + w[2] * z),
        ];
        let n = 1.0 / (q[0] * q[0] + q[1] * q[1] + q[2] * q[2] + q[3] * q[3]).sqrt();
        self.0 = [q[0] * n, q[1] * n, q[2] * n, q[3] * n];
    }
}

/// xorshift, for spray and scatter only.
pub struct Dice(pub u32);
impl Dice {
    pub fn unit(&mut self) -> f32 {
        self.0 ^= self.0 << 13;
        self.0 ^= self.0 >> 17;
        self.0 ^= self.0 << 5;
        (self.0 >> 8) as f32 / 16_777_216.0
    }
    pub fn signed(&mut self) -> f32 { self.unit() * 2.0 - 1.0 }
}

pub fn wrap(mut a: f32) -> f32 {
    use std::f32::consts::PI;
    while a > PI { a -= 2.0 * PI }
    while a < -PI { a += 2.0 * PI }
    a
}
