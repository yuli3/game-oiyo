#!/usr/bin/env bash
# Rebuild the Biathlon core (rules, models and WebGL2 drawing, all C++) into one WebAssembly module. The built file is
# committed, so CI and `npm run build` need no compiler.
# Needs: clang 16+ with the WebAssembly target and wasm-ld.
# On a Mac: brew install llvm lld, then BIATHLON_CLANG=$(brew --prefix llvm)/bin/clang++ BIATHLON_LD=$(brew --prefix lld)/bin/wasm-ld
set -euo pipefail
cd "$(dirname "$0")/../wasm/biathlon"
out=$(mktemp -d)
trap 'rm -rf "$out"' EXIT
for f in rules models scene; do
  "${BIATHLON_CLANG:-clang++}" --target=wasm32 -std=c++20 -O3 -msimd128 -mbulk-memory -ffreestanding -fno-exceptions -fno-rtti \
    -fno-threadsafe-statics -ffast-math -fno-finite-math-only -nostdlib -fvisibility=hidden -Wall -Wextra \
    -Wno-missing-field-initializers -c "$f.cpp" -o "$out/$f.o"
done
mkdir -p ../../public/games/biathlon
"${BIATHLON_LD:-wasm-ld}" --no-entry --allow-undefined --export-dynamic -z stack-size=131072 --export=__wasm_call_ctors \
  "$out/rules.o" "$out/models.o" "$out/scene.o" -o ../../public/games/biathlon/core.wasm --lto-O3 --strip-all
ls -l ../../public/games/biathlon/core.wasm
