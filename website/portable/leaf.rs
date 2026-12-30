//! Exact parity ports of H4 and the immutable W11 H8V scalar leaf. Scores are in millipoints.
use crate::rules::*;
use std::sync::OnceLock;
#[derive(Clone, Copy, PartialEq, Eq, Debug)]
pub enum Eval {
    H4,
    H8,
    Blend,
    Student,
}
struct Geo {
    walk: [[u64; 13]; 33],
    enter: [[u64; 13]; 11],
    gate: [u32; 33],
    near: [u64; 33],
}
static GEO: OnceLock<Geo> = OnceLock::new();
fn geometry() -> Geo {
    let mut walk = [[0; 13]; 33];
    let mut enter = [[0; 13]; 11];
    let mut gate = [12; 33];
    let mut near = [0; 33];
    for i in 0..33 {
        for j in 0..33 {
            if X[i].abs_diff(X[j]) <= 1 && Y[i].abs_diff(Y[j]) <= 1 {
                near[i] |= 1 << j;
            }
        }
        let mut shell = 1u64 << i;
        let mut seen = shell;
        for d in 0..12 {
            if shell & HOUSE != 0 {
                gate[i] = gate[i].min(d as u32)
            }
            walk[i][d] = shell;
            let mut further = 0;
            while shell != 0 {
                further |= GRID[pop(&mut shell) as usize].adj;
            }
            shell = further & !seen;
            seen |= shell;
        }
    }
    for i in 0..11 {
        let mut shell = 1u64 << i;
        let mut seen = shell;
        for d in 0..12 {
            enter[i][d] = shell;
            let mut further = 0;
            while shell != 0 {
                let c = &GRID[pop(&mut shell) as usize];
                further |= c.adj & !c.up;
            }
            shell = further & !seen;
            seen |= shell;
        }
    }
    Geo {
        walk,
        enter,
        gate,
        near,
    }
}
#[inline]
fn nearest(z: &[u64; 13], group: u64) -> u32 {
    for d in 1..12 {
        if z[d] & group != 0 {
            return d as u32;
        }
    }
    12
}
struct Network {
    w: [[f64; 24]; 132],
    bias: [f64; 24],
    out: [[f64; 24]; 4],
    baseline: [f64; 4],
}
static NET: OnceLock<Network> = OnceLock::new();
fn network() -> Network {
    let data = include_bytes!("h8v.bin");
    let at = |i: usize| f32::from_le_bytes(data[i * 4..4 * i + 4].try_into().unwrap()) as f64;
    let mut n = Network {
        w: [[0.; 24]; 132],
        bias: [0.; 24],
        out: [[0.; 24]; 4],
        baseline: [0.; 4],
    };
    for i in 0..132 {
        for j in 0..24 {
            n.w[i][j] = at(j * 132 + i)
        }
    }
    for j in 0..24 {
        n.bias[j] = at(3168 + j);
        for q in 0..4 {
            n.out[q][j] = at(3192 + 24 * q + j)
        }
    }
    for i in 0..4 {
        n.baseline[i] = at(3288 + i)
    }
    n
}
fn infer(x: &[f64; 132]) -> i32 {
    let n = NET.get_or_init(network);
    let mut a = n.bias;
    for i in 0..132 {
        if x[i] == 0. {
            continue;
        }
        let row = &n.w[i];
        for j in 0..24 {
            a[j] += row[j] * x[i];
        }
    }
    let mut y = n.baseline;
    for j in 0..24 {
        let h = a[j].tanh();
        for q in 0..4 {
            y[q] += n.out[q][j] * h
        }
    }
    let (a, d, f) = (y[2].exp(), y[1].exp(), y[0].exp());
    let scale = 1. - 0.18 / (1. + (-y[3]).exp());
    round((600. * scale * (a - f)) / (a + f + d))
}
#[inline]
fn round(v: f64) -> i32 {
    (v * 1000. + 0.5).floor() as i32
}
#[inline]
fn wide(b: bool) -> f64 {
    (b as u8) as f64
}
pub fn evaluate(k: u64, prior: u16, moves: &[Action], mode: Eval) -> i32 {
    match mode {
        Eval::H4 => inner::<false>(k, prior, moves, mode),
        _ => inner::<true>(k, prior, moves, mode),
    }
}
fn inner<const DEEP: bool>(k: u64, prior: u16, moves: &[Action], mode: Eval) -> i32 {
    let geo = GEO.get_or_init(geometry);
    let h = hens(k);
    let f = foxes(k);
    let hen = !is_fox(k);
    let empty = ALL ^ (h | f);
    let n = h.count_ones();
    let filled = (h & HOUSE).count_ones();
    let locked = if h & 7 != 7 {
        0.
    } else if h & 63 == 63 {
        6.
    } else {
        3.
    };
    let mut forward = 0;
    let mut lateral = 0;
    let mut loose = 0;
    let mut immediate = false;
    let mut jumps = 0;
    let mut steps = 0;
    let mut length = 0;
    let mut victims = 0;
    let mut access = 0;
    let mut distance = 0;
    let mut gated = 0;
    let mut progress = 0;
    let mut mass = 0;
    let mut linked = 0;
    let mut central = 0;
    let mut mobile = 0;
    let mut isolated = 0;
    let mut junction = 0;
    let mut rows = [0; 7];
    let mut clear = 0;
    let mut lat_safe = 0;
    let mut adjacent = 0;
    let mut tight = 9;
    let mut active = 0;
    let mut inner = 0;
    let mut insert = 0;
    let mut outer = 0;
    let mut touch = 0;
    let mut trap = 0;
    let mut release = 0;
    let mut gaps = 0;
    let mut guards = 0;
    let mut uncovered = 0;
    let a = f.trailing_zeros() as usize;
    let b = (63 - f.leading_zeros()) as usize;
    let near = geo.near[a] | geo.near[b];
    let mut walk = h;
    while walk != 0 {
        let j = pop(&mut walk) as usize;
        let cell = &GRID[j];
        progress += 6 - Y[j] as u32;
        let allies = cell.adj & h;
        loose += (allies == 0) as u32;
        let free = cell.up & empty;
        forward += free.count_ones();
        let side = cell.lateral & empty;
        lateral += side.count_ones();
        if filled == 8 && hen && (1 << j) & HOUSE == 0 && (free | side) & HOUSE != 0 {
            immediate = true
        }
        if DEEP {
            let y = Y[j];
            mass += 3 - X[j].abs_diff(3) as u32;
            linked += allies.count_ones();
            rows[y as usize] += 1;
            junction += (cell.adj.count_ones() > 5) as u32;
            if (2..=4).contains(&y) && allies != 0 {
                central += 1
            }
            if y >= 4 {
                isolated += (allies == 0) as u32;
                mobile += ((free | side) != 0) as u32;
            }
            clear += (free & !near).count_ones();
            let mut lat = side;
            while lat != 0 {
                if GRID[pop(&mut lat) as usize].adj & f == 0 {
                    lat_safe += 1
                }
            }
        }
    }
    for j in [a, b] {
        let freedom = (GRID[j].adj & empty).count_ones();
        let interior = (1 << j) & HOUSE != 0;
        steps += freedom;
        if mode != Eval::H8 {
            distance += nearest(&geo.walk[j], h);
            gated += geo.gate[j];
        }
        if DEEP {
            let adj = (GRID[j].adj & h).count_ones();
            tight = tight.min(freedom);
            adjacent += adj;
            active += (freedom != 0) as u32;
            if interior {
                inner += freedom;
                insert += 1
            } else {
                outer += freedom;
                touch += adj;
                trap += (freedom <= 1) as u32;
            }
        }
        for &(over, to) in &GRID[j].jumps[..GRID[j].jumps_n as usize] {
            if (1 << over) & h == 0 {
                continue;
            }
            if (1 << to) & empty != 0 {
                jumps += 1;
                if DEEP && interior {
                    release += 1
                }
            } else if DEEP && interior && (1 << to) & h != 0 {
                let c = &GRID[to as usize];
                gaps += ((c.up | c.lateral) & empty).count_ones()
            }
        }
    }
    let mut vacancies = HOUSE & !h;
    while vacancies != 0 {
        let i = pop(&mut vacancies);
        let d = nearest(&geo.enter[i as usize], h & !HOUSE);
        access += d;
        if DEEP {
            if (1 << i) & near != 0 {
                guards += 1
            } else if d == 1 {
                uncovered += 1
            }
        }
    }
    if !hen && moves[0].takes != 0 {
        let mut taken = 0u64;
        for m in moves {
            length = length.max(m.takes as u32);
            for &j in &m.victims[..m.takes as usize] {
                taken |= 1 << j
            }
        }
        victims = taken.count_ones();
    }
    let t = if hen { 1. } else { -1. };
    let cramped = wide(jumps == 0 && steps <= 2);
    let risk = wide(n - length < 9);
    let mut linear = 0;
    if mode != Eval::H8 {
        const WEIGHTS: [f64; 21] = [
            -345., 265., -75., 185., 158., -104., -370., -60., -60., -540., -32., -12., 70., 80.,
            30., 6., 62., 12., 220., -68., 12.,
        ];
        const SCALES: [f64; 21] = [
            1., 11., 1., 9., 60., 30., 4., 6., 3., 1., 6., 12., 8., 8., 12., 10., 6., 1., 1., 1.,
            1.,
        ];
        const SLOPE: [f64; 21] = [
            0., 0., 0., 0.4, 0.15, 0.65, 0.25, 0., 0., 0., 0., 0., 0.55, 0.5, 0.5, 0.25, 0.3, 1.,
            0., 0., 0.,
        ];
        let raw = [
            1.,
            (n - 9) as f64,
            1. / (n - 8) as f64,
            filled as f64,
            progress as f64,
            access as f64,
            length as f64,
            victims as f64,
            if hen { jumps as f64 } else { 0. },
            risk,
            loose as f64,
            if jumps == 0 { steps as f64 } else { 0. },
            distance as f64,
            gated as f64,
            forward as f64,
            lateral as f64,
            locked,
            t,
            wide(immediate),
            wide(hen && forward + lateral == 1),
            cramped,
        ];
        let phase = (1. - raw[1] / 11. + raw[3] / 9.) / 2.;
        let mut score = 0.;
        for i in 0..21 {
            score += WEIGHTS[i] * raw[i] / SCALES[i] * (1. + phase * SLOPE[i]);
        }
        linear = round(score).clamp(-9_000_000, 9_000_000);
    }
    if !DEEP {
        return linear;
    }
    let mut x = [0.; 132];
    let protected = locked / 6.;
    x[..33].copy_from_slice(&[
        1.,
        (n - 9) as f64 / 11.,
        wide(n == 9),
        wide(n == 10),
        filled as f64 / 9.,
        access as f64 / 30.,
        progress as f64 / 60.,
        protected,
        mass as f64 / 36.,
        linked as f64 / 66.,
        steps as f64 / 12.,
        tight as f64 / 6.,
        cramped,
        adjacent as f64 / 10.,
        X[a].abs_diff(X[b]).max(Y[a].abs_diff(Y[b])) as f64 / 6.,
        guards as f64 / 6.,
        forward as f64 / 12.,
        lateral as f64 / 10.,
        jumps as f64 / 4.,
        length as f64 / 4.,
        if length > 0 {
            moves.len().min(6) as f64 / 6.
        } else {
            0.
        },
        if moves.len() == 1 { -t } else { 0. },
        risk,
        wide(immediate),
        t,
        uncovered as f64 / 4.,
        victims as f64 / 6.,
        loose as f64 / 6.,
        clear as f64 / 12.,
        active as f64 / 2.,
        (access * filled) as f64 / 180.,
        protected * jumps as f64 / 4.,
        length as f64 / (n - 8) as f64,
    ]);
    let add = [
        x[25] * x[9],
        x[7] * (1. - x[10]),
        mobile as f64 / 12.,
        x[18] / (1. + 11. * x[1]),
        x[28] * (1. - x[11]),
        x[18] * x[24],
        x[9] * x[5],
        x[25] * x[28],
        lat_safe as f64 / 12.,
        central as f64 / 12.,
        isolated as f64 / 6.,
        junction as f64 / 10.,
        x[1] * x[1],
    ];
    x[33..46].copy_from_slice(&add);
    for j in 0..7 {
        x[j + 46] = rows[j] as f64 / 7.
    }
    let canon = reflect(k).min(k);
    let mut hs = hens(canon);
    let mut fs = foxes(canon);
    while hs != 0 {
        x[53 + pop(&mut hs) as usize] = 1.
    }
    while fs != 0 {
        x[86 + pop(&mut fs) as usize] = 1.
    }
    let control = [
        insert,
        inner,
        outer,
        release,
        (empty & HOUSE).count_ones(),
        gaps,
        touch,
        trap,
        filled,
        n - 9,
    ];
    for j in 0..10 {
        x[119 + j] = control[j] as f64 / 8.
    }
    x[129] = wide(prior&32!=0);
    x[130] = wide(prior&96!=0);
    x[131] = ((prior&31)+1).min(16) as f64 / 16.;
    let score = infer(&x);
    if mode == Eval::H8 {
        score
    } else {
        (score * 2 + linear) / 3
    }
}
