#!/usr/bin/env bash
# Rebuild the Gravity Atlas physics core (Rust -> WebAssembly). The built file is committed, so CI and
# `npm run build` do not need Rust. Needs: rustup target add wasm32-unknown-unknown
set -euo pipefail
cd "$(dirname "$0")/../wasm/gravity-atlas"
cargo build --release --target wasm32-unknown-unknown
cp target/wasm32-unknown-unknown/release/gravity_atlas_sim.wasm ../../public/games/gravity-atlas/sim.wasm
ls -l ../../public/games/gravity-atlas/sim.wasm
