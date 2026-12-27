//! The C++ half (cpp/abyss.cpp), seen from Rust, and the maths it borrows from here.

extern "C" {
    pub fn abyss_set(seed: u32, base: f32, relief: f32, canyon: f32, rough: f32, spires: i32, vents: i32, cur_dir: f32, current: f32, swirl: f32, gust: f32);
    fn abyss_floor(x: f32, z: f32) -> f32;
    fn abyss_ground(x: f32, z: f32) -> f32;
    fn abyss_clear(x: f32, y: f32, z: f32) -> f32;
    fn abyss_current(x: f32, y: f32, z: f32, t: f32);
    fn abyss_out() -> *const f32;
    pub fn abyss_site() -> f32;
    fn abyss_spires() -> i32;
    fn abyss_vents() -> i32;
    fn abyss_spire_ptr() -> *const f32;
    fn abyss_vent_ptr() -> *const f32;
    fn abyss_canyon_z(x: f32) -> f32;
    fn abyss_canyon() -> f32;
    pub fn life_reset(fish: i32, jelly: i32, seed: u32);
    pub fn life_big(x: f32, y: f32, z: f32, roam: f32, speed: f32, shy: f32, kind: f32);
    pub fn life_step(dt: f32, t: f32, px: f32, py: f32, pz: f32, vx: f32, vy: f32, vz: f32);
    fn life_jelly() -> i32;
    fn life_bigs() -> i32;
    fn life_jelly_ptr() -> *const f32;
    fn life_big_ptr() -> *const f32;
}

#[no_mangle]
extern "C" fn ab_sinf(x: f32) -> f32 { x.sin() }
#[no_mangle]
extern "C" fn ab_cosf(x: f32) -> f32 { x.cos() }
#[no_mangle]
extern "C" fn ab_expf(x: f32) -> f32 { x.exp() }
#[no_mangle]
extern "C" fn ab_atan2f(y: f32, x: f32) -> f32 { y.atan2(x) }

pub fn floor(x: f32, z: f32) -> f32 { unsafe { abyss_floor(x, z) } }
pub fn ground(x: f32, z: f32) -> f32 { unsafe { abyss_ground(x, z) } }
fn out(n: usize) -> &'static [f32] { unsafe { std::slice::from_raw_parts(abyss_out(), n) } }
/// Distance to the nearest rock, and the way out of it.
pub fn clear(p: [f32; 3]) -> (f32, [f32; 3]) {
    let d = unsafe { abyss_clear(p[0], p[1], p[2]) };
    let o = out(4);
    (d, [o[1], o[2], o[3]])
}
pub fn current(p: [f32; 3], t: f32) -> [f32; 3] {
    unsafe { abyss_current(p[0], p[1], p[2], t) };
    let o = out(3);
    [o[0], o[1], o[2]]
}
pub fn site() -> f32 { unsafe { abyss_site() } }
/// x z r top, per spire.
pub fn spires() -> &'static [f32] { unsafe { std::slice::from_raw_parts(abyss_spire_ptr(), abyss_spires() as usize * 4) } }
/// x z r top power, per vent.
pub fn vents() -> &'static [f32] { unsafe { std::slice::from_raw_parts(abyss_vent_ptr(), abyss_vents() as usize * 5) } }
pub fn canyon_z(x: f32) -> f32 { unsafe { abyss_canyon_z(x) } }
pub fn canyon() -> f32 { unsafe { abyss_canyon() } }
/// x y z size pulse, per jellyfish.
pub fn jellies() -> &'static [f32] { unsafe { std::slice::from_raw_parts(life_jelly_ptr(), life_jelly() as usize * 5) } }
/// x y z yaw kind phase, per large animal.
pub fn bigs() -> &'static [f32] { unsafe { std::slice::from_raw_parts(life_big_ptr(), life_bigs() as usize * 6) } }
