//! Audited cross33-v1 D/R primitives for use on validated positions.
//! Packed key = 33-bit hens + 2^33 * (two times unordered pair rank + fox turn).
#![allow(dead_code)]
pub const RADIX: u64 = 1 << 33;
pub const OPENING: u64 = 106 * RADIX + 0x1ffffe000;
pub const HOUSE: u64 = 0x73f;
pub const ALL: u64 = RADIX - 1;
pub const X: [u8; 33] = [
    2, 3, 4, 2, 3, 4, 0, 1, 2, 3, 4, 5, 6, 0, 1, 2, 3, 4, 5, 6, 0, 1, 2, 3, 4, 5, 6, 2, 3, 4, 2, 3,
    4,
];
pub const Y: [u8; 33] = [
    0, 0, 0, 1, 1, 1, 2, 2, 2, 2, 2, 2, 2, 3, 3, 3, 3, 3, 3, 3, 4, 4, 4, 4, 4, 4, 4, 5, 5, 5, 6, 6,
    6,
];
pub const FLIP: [u8; 33] = [
    2, 1, 0, 5, 4, 3, 12, 11, 10, 9, 8, 7, 6, 19, 18, 17, 16, 15, 14, 13, 26, 25, 24, 23, 22, 21,
    20, 29, 28, 27, 32, 31, 30,
];
#[derive(Copy, Clone, Default, PartialEq, Eq, Debug)]
pub struct Action {
    pub from: u8,
    pub len: u8,
    pub takes: u8,
    pub path: [u8; 12],
    pub victims: [u8; 12],
    pub next: u64,
}
impl Action {
    #[inline]
    pub fn to(&self) -> u8 {
        self.path[self.len as usize - 1]
    }
    pub fn code(&self) -> String {
        let mut s = self.from.to_string();
        for &x in &self.path[..self.len as usize] {
            s.push('>');
            s.push_str(&x.to_string());
        }
        s.push('|');
        for (j, &x) in self.victims[..self.takes as usize].iter().enumerate() {
            if j > 0 {
                s.push(',')
            }
            s.push_str(&x.to_string());
        }
        s
    }
}
#[derive(Copy, Clone)]
pub struct Cell {
    pub adj: u64,
    pub up: u64,
    pub lateral: u64,
    pub jumps: [(u8, u8); 8],
    pub jumps_n: u8,
}
const fn build() -> [Cell; 33] {
    let mut t = [Cell {
        adj: 0,
        up: 0,
        lateral: 0,
        jumps: [(0, 0); 8],
        jumps_n: 0,
    }; 33];
    let mut i = 0;
    while i < 33 {
        let mut j = 0;
        while j < 33 {
            let dx = X[i].abs_diff(X[j]);
            let dy = Y[i].abs_diff(Y[j]);
            if dx + dy == 1 || (dx == 1 && dy == 1 && (X[i] + Y[i]) % 2 == 0) {
                t[i].adj |= 1 << j;
                if Y[j] < Y[i] {
                    t[i].up |= 1 << j;
                }
                if Y[j] == Y[i] {
                    t[i].lateral |= 1 << j;
                }
                let mut dst = 0;
                while dst < 33 {
                    if X[dst] + X[i] == 2 * X[j] && Y[dst] + Y[i] == 2 * Y[j] {
                        t[i].jumps[t[i].jumps_n as usize] = (j as u8, dst as u8);
                        t[i].jumps_n += 1;
                    }
                    dst += 1;
                }
            }
            j += 1;
        }
        i += 1;
    }
    t
}
pub static GRID: [Cell; 33] = build();
const fn pairs() -> [u64; 528] {
    let mut a = [0; 528];
    let mut i = 0;
    let mut b = 1;
    while b < 33 {
        let mut j = 0;
        while j < b {
            a[i] = (1 << b) | (1 << j);
            j += 1;
            i += 1;
        }
        b += 1;
    }
    a
}
static PAIRS: [u64; 528] = pairs();
#[inline]
pub fn hens(k: u64) -> u64 {
    k & ALL
}
#[inline]
pub fn foxes(k: u64) -> u64 {
    PAIRS[(k >> 34) as usize]
}
#[inline]
pub fn is_fox(k: u64) -> bool {
    k & RADIX != 0
}
#[inline]
pub fn pack(h: u64, a: u8, b: u8, fox: bool) -> u64 {
    let (lo, hi) = (a.min(b) as u64, a.max(b) as u64);
    ((hi * (hi - 1) + 2 * lo + fox as u64) << 33) | h
}
#[inline]
pub fn pop(mask: &mut u64) -> u8 {
    let i = mask.trailing_zeros() as u8;
    *mask &= *mask - 1;
    i
}
pub fn reflect(k: u64) -> u64 {
    let mut h = hens(k);
    let mut f = foxes(k);
    let mut hr = 0;
    while h != 0 {
        hr |= 1 << FLIP[pop(&mut h) as usize];
    }
    pack(
        hr,
        FLIP[pop(&mut f) as usize],
        FLIP[pop(&mut f) as usize],
        is_fox(k),
    )
}
pub fn potential(k: u64) -> u32 {
    let mut h = hens(k);
    let mut p = 0;
    while h != 0 {
        p += Y[pop(&mut h) as usize] as u32;
    }
    p
}
#[inline]
pub fn irreversible(k: u64, m: &Action) -> bool {
    m.takes != 0 || (!is_fox(k) && Y[m.from as usize] != Y[m.to() as usize])
}
#[inline]
fn step(from: u8, to: u8, next: u64) -> Action {
    let mut m = Action {
        from,
        len: 1,
        next,
        ..Action::default()
    };
    m.path[0] = to;
    m
}
fn jump(h: u64, at: u8, other: u8, a: &mut Action, out: &mut Vec<Action>) {
    let start = out.len();
    let i = a.takes as usize;
    if h.count_ones() >= 9 {
        let cell = &GRID[at as usize];
        for &(over, to) in &cell.jumps[..cell.jumps_n as usize] {
            if h & (1 << over) == 0 || to == other || h & (1 << to) != 0 {
                continue;
            }
            a.victims[i] = over;
            a.path[i] = to;
            a.takes += 1;
            jump(h ^ (1 << over), to, other, a, out);
            a.takes -= 1;
            a.path[i] = 0;
            a.victims[i] = 0;
        }
    }
    if i > 0 && start == out.len() {
        let mut m = *a;
        m.len = m.takes;
        m.next = pack(h, at, other, false);
        out.push(m);
    }
}
// 0 live, +1 hen win, -1 fox win. No history is used in this function.
pub fn generate(k: u64, out: &mut Vec<Action>) -> i8 {
    out.clear();
    let mut h = hens(k);
    if h.count_ones() < 9 {
        return -1;
    }
    if h & HOUSE == HOUSE {
        return 1;
    }
    let mut f = foxes(k);
    let empty = ALL ^ (h | f);
    if !is_fox(k) {
        while h != 0 {
            let a = pop(&mut h);
            let c = &GRID[a as usize];
            let mut land = empty & (c.up | c.lateral);
            while land != 0 {
                let b = pop(&mut land);
                out.push(step(a, b, k ^ RADIX ^ (1 << a) ^ (1 << b)));
            }
        }
        if out.is_empty() {
            -1
        } else {
            0
        }
    } else {
        let x = pop(&mut f);
        let y = pop(&mut f);
        jump(
            h,
            x,
            y,
            &mut Action {
                from: x,
                ..Action::default()
            },
            out,
        );
        jump(
            h,
            y,
            x,
            &mut Action {
                from: y,
                ..Action::default()
            },
            out,
        );
        if !out.is_empty() {
            return 0;
        }
        for (a, other) in [(x, y), (y, x)] {
            let mut land = empty & GRID[a as usize].adj;
            while land != 0 {
                let b = pop(&mut land);
                out.push(step(a, b, pack(h, b, other, false)));
            }
        }
        if out.is_empty() {
            1
        } else {
            0
        }
    }
}
#[inline]
pub fn repeated(k: u64, prior: &[u64]) -> bool {
    if prior.len() < 2 {
        return false;
    }
    let mut count = 0;
    for &x in prior {
        if x == k {
            count += 1;
            if count == 2 {
                return true;
            }
        }
    }
    false
}
// Standard R. prior excludes the current occurrence. Draw 2 follows all
// physical terminals. There are no intermediate-jump history entries.
#[inline]
pub fn inspect(k: u64, prior: &[u64], out: &mut Vec<Action>) -> i8 {
    let end = generate(k, out);
    if end == 0 && repeated(k, prior) {
        out.clear();
        return 2;
    }
    end
}
