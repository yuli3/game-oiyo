# oiyo-reversi-wasm

64-bit bitboard Othello/Reversi alpha-beta AI engine in Rust, targeting WebAssembly (`wasm32-unknown-unknown`) for `game.oiyo.net`.

## Build & Test (when Rust toolchain is installed)

```bash
cargo test
wasm-pack build --target web --release
```

Bit index `i` (`0..64`) matches `src/lib/games/ai/reversi.ts` (`row = i / 8, col = i % 8`), so `best_move_u32(mine_lo, mine_hi, opp_lo, opp_hi, depth)` is a drop-in high-speed upgrade for Master/Grandmaster AI (8–10 ply).
