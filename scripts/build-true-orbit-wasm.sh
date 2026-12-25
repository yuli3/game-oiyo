#!/usr/bin/env bash
# Build the True Orbit core: Rust (mechanics) and C++ (terrain and WebGL2 drawing) linked into one WebAssembly file.
# The result is committed, so CI and `npm run build` need neither compiler.
# Needs: rustup target add wasm32-unknown-unknown, and clang 16+ with the wasm32 target (macOS: brew install llvm).
set -euo pipefail
cd "$(dirname "$0")/../wasm/true-orbit"
CXX="${CXX:-clang++}"
OUT="$PWD/target/cpp"
mkdir -p "$OUT"
LINK=""
for f in terrain craft scene; do
  "$CXX" --target=wasm32 -std=c++20 -O3 -msimd128 -mbulk-memory -ffreestanding -fno-exceptions -fno-rtti \
    -fno-threadsafe-statics -ffast-math -fno-finite-math-only -nostdlib -Wall -Wextra -Wno-missing-field-initializers -c "cpp/$f.cpp" -o "$OUT/$f.o"
  LINK="$LINK -Clink-arg=$OUT/$f.o"
done
# Calls the page serves (gl_*) stay undefined; everything the page calls in C++ is exported by name.
for s in render_init render_bake render set_stars set_heights add_patch set_site terrain_reset terrain_warm \
  view_set view_go view_blend view_shift view_shake view_sunny show show_goal label_ptr; do
  LINK="$LINK -Clink-arg=--export=$s"
done
# Without this export the linker wraps every export so that each call reruns the C++ static constructors,
# which wipes state between calls. The page calls it once instead (core.ts).
LINK="$LINK -Clink-arg=--export=__wasm_call_ctors"
# Cargo does not watch the C++ objects.
touch src/lib.rs
RUSTFLAGS="-Ctarget-feature=+simd128,+bulk-memory -Clink-arg=--allow-undefined $LINK" \
  cargo build --release --target wasm32-unknown-unknown
mkdir -p ../../public/games/true-orbit
cp target/wasm32-unknown-unknown/release/true_orbit_core.wasm ../../public/games/true-orbit/core.wasm
ls -l ../../public/games/true-orbit/core.wasm
