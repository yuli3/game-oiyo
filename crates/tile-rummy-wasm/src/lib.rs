//! Tile Rummy (Rummikub) fast meld validator & points scorer for WebAssembly.
//!
//! Tile encoding per byte (`u8`):
//! - `0` = Joker
//! - `1..=52` = `(color * 13) + value` where `color in 0..4`, `value in 1..=13`.

use wasm_bindgen::prelude::*;

pub fn decode(tile: u8) -> Option<(u8, u8)> {
    if tile == 0 {
        return None; // Joker
    }
    let idx = tile - 1;
    let color = idx / 13;
    let value = (idx % 13) + 1;
    if color < 4 && (1..=13).contains(&value) {
        Some((color, value))
    } else {
        None
    }
}

pub fn meld_points(tiles: &[u8]) -> u16 {
    if tiles.len() < 3 {
        return 0;
    }
    let mut normals: Vec<(u8, u8)> = Vec::with_capacity(tiles.len());
    let mut jokers = 0usize;
    for &t in tiles {
        if t == 0 {
            jokers += 1;
        } else if let Some(pair) = decode(t) {
            normals.push(pair);
        } else {
            return 0;
        }
    }
    if normals.is_empty() {
        return (tiles.len() as u16) * 30;
    }

    // Group: 3 or 4 tiles, same value, distinct colors
    if tiles.len() <= 4 {
        let v = normals[0].1;
        let mut color_mask = 0u8;
        let mut group_ok = true;
        for &(c, val) in &normals {
            if val != v || (color_mask & (1 << c)) != 0 {
                group_ok = false;
                break;
            }
            color_mask |= 1 << c;
        }
        if group_ok {
            return (v as u16) * (tiles.len() as u16);
        }
    }

    // Run: same color, strictly increasing values with gaps fillable by jokers
    let color = normals[0].0;
    if !normals.iter().all(|&(c, _)| c == color) {
        return 0;
    }
    let mut vals: Vec<u8> = normals.iter().map(|&(_, v)| v).collect();
    vals.sort_unstable();
    for w in vals.windows(2) {
        if w[0] == w[1] {
            return 0;
        }
    }
    let span = (vals[vals.len() - 1] - vals[0] + 1) as usize;
    if span > tiles.len() {
        return 0;
    }
    let needed = span - normals.len();
    if needed > jokers {
        return 0;
    }
    let mut start = vals[0] as u16;
    let len = tiles.len() as u16;
    if start + len - 1 > 13 {
        if 13 + 1 < len {
            return 0;
        }
        start = 14 - len;
    }
    (0..len).map(|i| start + i).sum()
}

#[wasm_bindgen]
pub fn validate_meld_points(tiles: &[u8]) -> u16 {
    meld_points(tiles)
}

#[cfg(test)]
mod tests {
    use super::*;

    fn encode(color: u8, value: u8) -> u8 {
        color * 13 + value
    }

    #[test]
    fn validates_group_and_run_with_joker() {
        assert_eq!(meld_points(&[encode(0, 10), encode(1, 10), encode(2, 10)]), 30);
        assert_eq!(meld_points(&[encode(3, 9), 0, encode(3, 11)]), 30);
        assert_eq!(meld_points(&[encode(0, 5), encode(0, 5), encode(1, 5)]), 0);
    }
}
