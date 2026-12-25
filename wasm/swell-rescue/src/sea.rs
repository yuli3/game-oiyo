//! The C++ half (cpp/ocean.cpp), seen from Rust, and the maths functions it borrows from here.

extern "C" {
    pub fn ocean_set(wind: f32, wind_dir: f32, fetch: f32, swell_h: f32, swell_t: f32, swell_dir: f32, chop: f32, seed: u32, start: f32, step: f32);
    pub fn ocean_tick(time: f32);
    pub fn ocean_detail(time: f32, dt: f32, fine: u32);
    pub fn ocean_scout_start(time: f32);
    pub fn ocean_scout(time: f32);
    fn ocean_scout_sample(x: f32, z: f32, out: *mut f32);
    fn ocean_sample(x: f32, z: f32, time: f32, out: *mut f32);
    pub fn ocean_disp(cascade: u32) -> *const f32;
    pub fn ocean_disp_before() -> *const f32;
    pub fn ocean_slope(cascade: u32) -> *const f32;
    pub fn ocean_size(cascade: u32) -> f32;
    pub fn ocean_significant() -> f32;
    pub fn ocean_energy(w: f32) -> f32;
}

#[no_mangle]
extern "C" fn sw_sinf(x: f32) -> f32 { x.sin() }
#[no_mangle]
extern "C" fn sw_cosf(x: f32) -> f32 { x.cos() }
#[no_mangle]
extern "C" fn sw_expf(x: f32) -> f32 { x.exp() }
#[no_mangle]
extern "C" fn sw_powf(x: f32, y: f32) -> f32 { x.powf(y) }
#[no_mangle]
extern "C" fn sw_logf(x: f32) -> f32 { x.ln() }

#[derive(Clone, Copy, Default)]
pub struct Water {
    pub height: f32,
    pub foam: f32,
    /// The water's own velocity at the surface.
    pub flow: [f32; 3],
}

/// The water at the lookout's moment, a few seconds from now.
pub fn ahead(x: f32, z: f32) -> Water {
    let mut o = [0f32; 7];
    unsafe { ocean_scout_sample(x, z, o.as_mut_ptr()) };
    Water { height: o[1], foam: o[3], flow: [o[4], o[5], o[6]] }
}

pub fn sample(x: f32, z: f32, time: f32) -> Water {
    let mut o = [0f32; 7];
    unsafe { ocean_sample(x, z, time, o.as_mut_ptr()) };
    Water { height: o[1], foam: o[3], flow: [o[4], o[5], o[6]] }
}
