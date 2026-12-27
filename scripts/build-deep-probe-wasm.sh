#!/usr/bin/env bash
# Rebuild the Deep Probe core: C++ sea floor, water and animals (clang) and Rust probe and rules, linked into one
# WebAssembly module. The built file is committed, so CI and `npm run build` need neither compiler.
# Needs: rustup target add wasm32-unknown-unknown, clang 16+ with the WebAssembly target, llvm-ar.
# On a Mac: brew install llvm, then DEEP_CLANG=$(brew --prefix llvm)/bin/clang DEEP_AR=$(brew --prefix llvm)/bin/llvm-ar
set -euo pipefail
cd "$(dirname "$0")/../wasm/deep-probe"
RUSTFLAGS="-C target-feature=+simd128 -C link-arg=-zstack-size=524288" cargo build --release --target wasm32-unknown-unknown
mkdir -p ../../public/games/deep-probe
cp target/wasm32-unknown-unknown/release/deep_probe_sim.wasm ../../public/games/deep-probe/sim.wasm
ls -l ../../public/games/deep-probe/sim.wasm
