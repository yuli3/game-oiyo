// Compiles cpp/ocean.cpp for WebAssembly with clang and links it into this crate, so Rust and C++ ship as one
// module and call each other directly (no JavaScript in between).
use std::{env, path::PathBuf, process::Command};

fn run(cmd: &mut Command) {
    let status = cmd.status().unwrap_or_else(|e| panic!("{cmd:?}: {e}"));
    assert!(status.success(), "{cmd:?} failed");
}

fn main() {
    println!("cargo:rerun-if-changed=cpp/ocean.cpp");
    let out = PathBuf::from(env::var("OUT_DIR").unwrap());
    let object = out.join("ocean.o");
    let library = out.join("libocean.a");
    let clang = env::var("SWELL_CLANG").unwrap_or_else(|_| "clang".into());
    let ar = env::var("SWELL_AR").unwrap_or_else(|_| "llvm-ar".into());
    run(Command::new(clang)
        .args(["--target=wasm32-unknown-unknown", "-std=c++20", "-O3", "-msimd128", "-ffreestanding", "-nostdlib"])
        .args(["-fno-exceptions", "-fno-rtti", "-fno-threadsafe-statics", "-fvisibility=hidden", "-Wall", "-Wextra", "-Werror"])
        .args(["-c", "cpp/ocean.cpp", "-o"])
        .arg(&object));
    let _ = std::fs::remove_file(&library);
    run(Command::new(ar).arg("crs").arg(&library).arg(&object));
    println!("cargo:rustc-link-search=native={}", out.display());
    println!("cargo:rustc-link-lib=static=ocean");
}
