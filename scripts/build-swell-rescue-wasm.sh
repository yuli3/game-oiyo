#!/usr/bin/env bash
# Rebuild the Swell Rescue core: C++ sea (clang) and Rust boat, linked into one WebAssembly module. The built file is
# committed, so CI and `npm run build` need neither compiler.
# Needs: rustup target add wasm32-unknown-unknown, clang 16+ with the WebAssembly target, llvm-ar.
# On a Mac: brew install llvm, then SWELL_CLANG=$(brew --prefix llvm)/bin/clang SWELL_AR=$(brew --prefix llvm)/bin/llvm-ar
set -euo pipefail
cd "$(dirname "$0")/../wasm/swell-rescue"
RUSTFLAGS="-C target-feature=+simd128 -C link-arg=-zstack-size=524288" cargo build --release --target wasm32-unknown-unknown
mkdir -p ../../public/games/swell-rescue
cp target/wasm32-unknown-unknown/release/swell_rescue_sim.wasm ../../public/games/swell-rescue/sim.wasm
ls -l ../../public/games/swell-rescue/sim.wasm
