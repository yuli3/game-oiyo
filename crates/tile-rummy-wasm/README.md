# oiyo-tile-rummy-wasm

Fast Tile Rummy (Rummikub) meld validator & points engine in Rust, targeting WebAssembly (`wasm32-unknown-unknown`) for `game.oiyo.net`.

## Build & Test (when Rust toolchain is installed)

```bash
cargo test
wasm-pack build --target web --release
```
