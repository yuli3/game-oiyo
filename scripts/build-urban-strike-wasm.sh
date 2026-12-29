#!/usr/bin/env bash
# Needs clang 16+ and wasm-ld. On Mac: brew install llvm lld.
# URBAN_STRIKE_CLANG=/opt/homebrew/opt/llvm/bin/clang++ URBAN_STRIKE_LD=/opt/homebrew/opt/lld/bin/wasm-ld bash scripts/build-urban-strike-wasm.sh
# Commit core.wasm so normal site builds need no C++ toolchain.
set -euo pipefail
cd "$(dirname "$0")/../wasm/urban-strike"
out=$(mktemp -d)
trap 'rm -rf "$out"' EXIT
for f in rules scene; do
 "${URBAN_STRIKE_CLANG:-clang++}" --target=wasm32 -std=c++20 -O3 -msimd128 -mbulk-memory -ffreestanding -fno-exceptions -fno-rtti \
  -fno-threadsafe-statics -ffast-math -fno-finite-math-only -nostdlib -fvisibility=hidden -Wall -Wextra \
  -Wno-missing-field-initializers -c "$f.cpp" -o "$out/$f.o"
done
mkdir -p ../../public/games/urban-strike
"${URBAN_STRIKE_LD:-wasm-ld}" --no-entry --allow-undefined --export-dynamic -z stack-size=131072 \
 "$out/rules.o" "$out/scene.o" -o ../../public/games/urban-strike/core.wasm --lto-O3 --strip-all
chmod 644 ../../public/games/urban-strike/core.wasm
ls -l ../../public/games/urban-strike/core.wasm
