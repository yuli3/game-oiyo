//! 64-bit bitboard Reversi (Othello) alpha-beta engine for WebAssembly.
//!
//! Bit index `i` (0..64) maps to `(row = i / 8, col = i % 8)` — identical to
//! `src/lib/games/ai/reversi.ts` so JS/TS and Rust WASM are 1:1 interchangeable.

use wasm_bindgen::prelude::*;

const NOT_A_FILE: u64 = 0xfefe_fefe_fefe_fefe;
const NOT_H_FILE: u64 = 0x7f7f_7f7f_7f7f_7f7f;

const CORNERS: u64 = 0x8100_0000_0000_0081;
const X_SQUARES: u64 = 0x0042_0000_0000_4200;
const C_SQUARES: u64 = 0x4281_0000_0000_8142;
const EDGES: u64 = 0x3c00_8181_8181_003c;

#[inline]
fn shift(bb: u64, dir: usize) -> u64 {
    match dir {
        0 => (bb & NOT_H_FILE) << 1,  // East
        1 => (bb & NOT_A_FILE) >> 1,  // West
        2 => bb << 8,                 // South
        3 => bb >> 8,                 // North
        4 => (bb & NOT_H_FILE) << 9,  // South-East
        5 => (bb & NOT_A_FILE) << 7,  // South-West
        6 => (bb & NOT_H_FILE) >> 7,  // North-East
        _ => (bb & NOT_A_FILE) >> 9,  // North-West
    }
}

pub fn legal_moves(mine: u64, opp: u64) -> u64 {
    let empty = !(mine | opp);
    let mut moves = 0u64;
    for dir in 0..8 {
        let mut t = shift(mine, dir) & opp;
        t |= shift(t, dir) & opp;
        t |= shift(t, dir) & opp;
        t |= shift(t, dir) & opp;
        t |= shift(t, dir) & opp;
        t |= shift(t, dir) & opp;
        moves |= shift(t, dir) & empty;
    }
    moves
}

pub fn apply_move(mine: u64, opp: u64, sq: u32) -> (u64, u64) {
    let bit = 1u64 << sq;
    let mut flips = 0u64;
    for dir in 0..8 {
        let mut line = 0u64;
        let mut cur = shift(bit, dir);
        while (cur & opp) != 0 {
            line |= cur;
            cur = shift(cur, dir);
        }
        if (cur & mine) != 0 {
            flips |= line;
        }
    }
    (mine | bit | flips, opp & !flips)
}

fn evaluate(mine: u64, opp: u64) -> i32 {
    let empties = (!(mine | opp)).count_ones();
    let disc_diff = mine.count_ones() as i32 - opp.count_ones() as i32;
    if empties <= 8 {
        return disc_diff * 100;
    }
    let pos = (mine & CORNERS).count_ones() as i32 * 100
        - (opp & CORNERS).count_ones() as i32 * 100
        - (mine & X_SQUARES).count_ones() as i32 * 45
        + (opp & X_SQUARES).count_ones() as i32 * 45
        - (mine & C_SQUARES).count_ones() as i32 * 18
        + (opp & C_SQUARES).count_ones() as i32 * 18
        + (mine & EDGES).count_ones() as i32 * 8
        - (opp & EDGES).count_ones() as i32 * 8;
    let mob = legal_moves(mine, opp).count_ones() as i32 - legal_moves(opp, mine).count_ones() as i32;
    pos + mob * 10
}

fn negamax(mine: u64, opp: u64, depth: u8, mut alpha: i32, beta: i32, passed: bool) -> i32 {
    let mut moves = legal_moves(mine, opp);
    if moves == 0 {
        if passed {
            return (mine.count_ones() as i32 - opp.count_ones() as i32) * 10_000;
        }
        return -negamax(opp, mine, depth, -beta, -alpha, true);
    }
    if depth == 0 {
        return evaluate(mine, opp);
    }
    let mut best = i32::MIN + 1;
    while moves != 0 {
        let sq = moves.trailing_zeros();
        moves &= moves - 1;
        let (next_mine, next_opp) = apply_move(mine, opp, sq);
        let score = -negamax(next_opp, next_mine, depth - 1, -beta, -alpha, false);
        if score > best {
            best = score;
        }
        if best > alpha {
            alpha = best;
        }
        if alpha >= beta {
            break;
        }
    }
    best
}

pub fn pick_best_move(mine: u64, opp: u64, depth: u8) -> i32 {
    let mut moves = legal_moves(mine, opp);
    if moves == 0 {
        return -1;
    }
    let mut best_sq = moves.trailing_zeros() as i32;
    let mut best_score = i32::MIN + 1;
    let d = depth.clamp(1, 10);
    while moves != 0 {
        let sq = moves.trailing_zeros();
        moves &= moves - 1;
        let (next_mine, next_opp) = apply_move(mine, opp, sq);
        let score = -negamax(next_opp, next_mine, d - 1, i32::MIN + 2, i32::MAX - 1, false);
        if score > best_score {
            best_score = score;
            best_sq = sq as i32;
        }
    }
    best_sq
}

/// JS-friendly WASM export (splits 64-bit bitboards into two u32s so BigInt is optional).
#[wasm_bindgen]
pub fn best_move_u32(mine_lo: u32, mine_hi: u32, opp_lo: u32, opp_hi: u32, depth: u8) -> i32 {
    let mine = (mine_lo as u64) | ((mine_hi as u64) << 32);
    let opp = (opp_lo as u64) | ((opp_hi as u64) << 32);
    pick_best_move(mine, opp, depth)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn opening_has_four_legal_moves() {
        let black = (1u64 << 28) | (1u64 << 35);
        let white = (1u64 << 27) | (1u64 << 36);
        assert_eq!(legal_moves(black, white).count_ones(), 4);
        let mv = pick_best_move(black, white, 4);
        assert!(matches!(mv, 19 | 26 | 37 | 44));
    }

    #[test]
    fn prefers_available_corner() {
        let black = (1u64 << 2) | (1u64 << 18);
        let white = 1u64 << 1;
        assert_eq!(pick_best_move(black, white, 4), 0);
    }
}
