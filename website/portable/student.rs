//! Integer network, deterministic features and bounded practical estimates.
use crate::rules::*;

#[inline]
fn yes(b: bool) -> i16 {
    b as i16
}
pub fn encode(k: u64, ctx: u16, moves: &[Action]) -> [i16; 96] {
    let key = k.min(reflect(k));
    let h = hens(key);
    let f = foxes(key);
    let mut both = f;
    let (a, b) = (pop(&mut both) as usize, pop(&mut both) as usize);
    let empty = ALL ^ (h | f);
    let mut u = [0i16; 96];
    u[33 + a] = 32;
    u[33 + b] = 32;
    u[66] = yes(is_fox(k)) * 32;
    u[67] = (ctx & 32) as i16;
    u[68] = ((ctx & 64) >> 1) as i16;
    u[69] = (ctx & 31) as i16 * 4;
    u[70] = yes(ctx & 31 != 0) * 32;
    let n = h.count_ones() as i16;
    let home = (h & HOUSE).count_ones() as i16;
    let mut todo = h;
    let mut rank = 0;
    while todo != 0 {
        let i = pop(&mut todo) as usize;
        let adj = GRID[i].adj;
        let links = (adj & h).count_ones() as i16;
        u[i] = 32;
        u[81] += links;
        u[83] += 3 * yes((GRID[i].up | GRID[i].lateral) & empty != 0);
        u[86] += 8 * yes(links == 0);
        u[87] += 3 * yes(Y[i] <= 2);
        u[88] += 8 * yes((1 << i) & HOUSE == 0 && adj & empty & HOUSE != 0);
        rank += Y[i] as i16;
    }
    u[81] /= 2;
    u[71] = n;
    u[72] = home * 4;
    u[73] = rank >> 1;
    let (mut lo, mut hi) = (16u8, 0u8);
    for m in moves {
        lo = lo.min(m.takes);
        hi = hi.max(m.takes);
    }
    u[74] = hi as i16 * 8;
    u[75] = if moves.is_empty() { 0 } else { lo as i16 * 8 };
    for i in [a, b] {
        let c = &GRID[i];
        for &(over, to) in &c.jumps[..c.jumps_n as usize] {
            if h & (1 << over) != 0 && empty & (1 << to) != 0 {
                u[84] += 8;
                u[85] += 16 * yes((1 << over) & HOUSE != 0);
            }
        }
        u[80] += 2 * c.adj.count_ones() as i16;
    }
    let near = |i: usize, x: u64| (GRID[i].adj & x).count_ones() as i16;
    let (p, q) = (near(a, empty), near(b, empty));
    let (l, r) = (near(a, h), near(b, h));
    u[76] = (p + q) * 3;
    u[77] = p.min(q) * 8;
    u[78] = l.min(r) * 8;
    u[79] = (f & HOUSE).count_ones() as i16 * 16;
    u[82] = l.max(r) * 8;
    u[89] = (3 * moves.len()).min(127) as i16;
    u[90] = X[a].abs_diff(X[b]) as i16 * 8;
    u[91] = Y[a].abs_diff(Y[b]) as i16 * 8;
    u[92] = Y[a].min(Y[b]) as i16 * 8;
    u[93] = Y[a].max(Y[b]) as i16 * 8;
    u[94] = yes(p * q == 0) * 32;
    u[95] = yes(home == 8) * 32;
    u
}

#[cfg(not(all(target_arch = "wasm32", target_feature = "simd128")))]
#[inline(always)]
fn dot<const N: usize>(x: &[i16; N], w: &[u8]) -> i32 {
    x.iter()
        .zip(w.iter())
        .map(|(&a, &b)| a as i32 * b as i8 as i32)
        .sum()
}
#[cfg(all(target_arch = "wasm32", target_feature = "simd128"))]
#[inline(always)]
fn dot<const N: usize>(x: &[i16; N], w: &[u8]) -> i32 {
    use std::arch::wasm32::*;
    assert!(N % 16 == 0 && w.len() >= N);
    // Signed products. The largest possible sum is below 51 million.
    // Both slices contain N elements at entry. Loads never cross N.
    unsafe {
        let mut acc = i32x4_splat(0);
        for j in (0..N).step_by(16) {
            let v = v128_load(w.as_ptr().add(j) as *const v128);
            let a = v128_load(x.as_ptr().add(j) as *const v128);
            let b = v128_load(x.as_ptr().add(j + 8) as *const v128);
            acc = i32x4_add(acc, i32x4_dot_i16x8(a, i16x8_extend_low_i8x16(v)));
            acc = i32x4_add(acc, i32x4_dot_i16x8(b, i16x8_extend_high_i8x16(v)));
        }
        i32x4_extract_lane::<0>(acc)
            + i32x4_extract_lane::<1>(acc)
            + i32x4_extract_lane::<2>(acc)
            + i32x4_extract_lane::<3>(acc)
    }
}
#[inline(always)]
fn row<const N: usize>(x: &[i16; N], w: &[u8], rows: usize, i: usize) -> f32 {
    let f = |j| f32::from_le_bytes(w[j..j + 4].try_into().unwrap());
    let place = N * rows + i * 4;
    dot(x, &w[N * i..N * (i + 1)]) as f32 * f(place) + f(place + 4 * rows)
}
#[inline(always)]
fn layer<const N: usize, const M: usize>(x: &[i16; N], w: &[u8]) -> [i16; M] {
    let mut y = [0i16; M];
    for (i, a) in y.iter_mut().enumerate() {
        let z = row(x, w, M, i);
        *a = (z * 256.0 + 0.5).clamp(0.0, 4095.0) as i16;
    }
    y
}
// Packed network weights. Only the deployed outputs are stored.
#[inline]
pub fn value<const A: usize, const B: usize>(mut u: [i16; 96], w: &[u8]) -> f32 {
    for a in &mut u {
        *a *= 8;
    }
    let x = layer::<96, A>(&u, w);
    let y = layer::<A, B>(&x, &w[A * 104..]);
    row(&y, &w[A * 104 + B * (A + 8)..], 1, 0)
}
pub fn large(k:u64, ctx:u16, moves:&[Action])->i32{
    let z=value::<96, 64>(encode(k,ctx,moves),include_bytes!("large.q8"));
    ((z as f64).tanh() * 600000.0 + 0.5).floor() as i32
}
