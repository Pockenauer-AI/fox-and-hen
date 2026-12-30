//! Standard play kernel. Every score returned by this search is empirical.
//! Only the outer controller and independently replayed proof trees can
//! assert exact results. One complete action per ply, including all jumps.
use crate::leaf::{evaluate, Eval};
use crate::rules::*;
use crate::{expired, publish, table, Packet};
pub const MATE: i32 = 100_000_000;
const INF: i32 = 200_000_000;
const MAX: usize = 80;
#[derive(Clone, Copy, Default)]
struct Entry {
    k: u64,
    target: u64,
    earlier: [u64; 2],
    mark: u32,
    score: i32,
    ply: u8,
    depth: u8,
    bound: i8,
    len: u8,
}
#[derive(Clone, Copy, Default)]
struct Static {
    k: u64,
    score: i32,
    context: u16,
    mode: u8,
}
#[derive(Clone, Copy, Default)]
pub struct Line {
    pub m: Action,
    pub score: i32,
    pub bound: i8,
    pub work: u32,
}
struct Frame {
    moves: Vec<Action>,
    weights: Vec<(i32, usize)>,
    killers: [u16; 2],
}
pub struct Engine {
    tt: Vec<Entry>,
    evaluations: Vec<Static>,
    stack: Vec<Frame>,
    prior: Vec<u64>,
    head:crate::timeline::Head,
    uniform: bool,
    history: [[i32; 1089]; 2],
    counter: [u16; 1089],
    mark: u32,
    pub nodes: u32,
    pub leaves: u32,
    pub cached: u32,
    pub hits: u32,
    pub probes: u32,
    pub exact: u32,
    pub retries: u32,
    pub cut: bool,
    limit: u32,
    mode: Eval,
    flags: u32,
    repeat: bool,
    pub lines: Vec<Line>,
    pub depth: u8,
    pub rank: Vec<Action>,
    pub cap_ms: f64,
}
#[inline]
fn sign(k: u64) -> i32 {
    if is_fox(k) {
        -1
    } else {
        1
    }
}
#[inline]
fn token(m: Action) -> u16 {
    m.from as u16 * 33 + m.to() as u16
}
#[inline]
fn hash(k: u64) -> usize {
    (k.wrapping_mul(0x9e3779b97f4a7c15) >> 32) as usize
}
#[inline]
fn step(k: u64, m: Action) -> i32 {
    let x = m.from as usize;
    let z = m.to() as usize;
    let house = (((1 << z) & HOUSE != 0) as i32) - (((1 << x) & HOUSE != 0) as i32);
    let center = X[x].abs_diff(3) as i32 - X[z].abs_diff(3) as i32;
    let h = hens(m.next);
    if is_fox(k) {
        return 650 * m.takes as i32
            + 90 * house
            + 20 * center
            + 21 * (GRID[z].adj & h).count_ones() as i32;
    }
    let f = foxes(m.next);
    let mut adj = GRID[z].adj & f;
    let mut penalty = 0;
    while adj != 0 {
        let c = &GRID[pop(&mut adj) as usize];
        for &(over, to) in &c.jumps[..c.jumps_n as usize] {
            if over as usize == z && (h | f) & (1 << to) == 0 {
                penalty = 480;
                break;
            }
        }
    }
    115 * house
        + 38 * (Y[x] as i32 - Y[z] as i32)
        + 10 * center
        + 8 * (GRID[z].adj & h).count_ones() as i32
        - penalty
}
// bits 0 counter moves, 1 static cache, 2 aspiration, 3 table probe,
// 4 history-free D, 5 full root search, 6 principal variation search,
// 7 killer and history ordering, 8 exact-depth transposition values,
// 9 root prior, 10 previous-target order, 11 verified late probes.
impl Engine {
    pub fn new(bits: u8) -> Self {
        assert!((10..=20).contains(&bits));
        Self {
            tt: vec![Entry::default(); 1 << bits],
            evaluations: vec![Static::default(); 1 << bits],
            stack: (0..MAX)
                .map(|_| Frame {
                    moves: Vec::with_capacity(26),
                    weights: Vec::with_capacity(26),
                    killers: [u16::MAX; 2],
                })
                .collect(),
            head:Default::default(),
            prior: Vec::with_capacity(MAX + 64),
            uniform: true,
            history: [[0; 1089]; 2],
            counter: [u16::MAX; 1089],
            mark: 0,
            nodes: 0,
            leaves: 0,
            cached: 0,
            hits: 0,
            probes: 0,
            exact: 0,
            retries: 0,
            cut: false,
            limit: 0,
            mode: Eval::H4,
            flags: 0,
            repeat: true,
            lines: Vec::with_capacity(24),
            depth: 0,
            rank: Vec::with_capacity(24),
            cap_ms: 0.,
        }
    }
    #[inline]
    fn stop(&self) -> bool {
        self.nodes >= self.limit
            || (self.nodes & 255 == 0 && self.cap_ms > 0. && expired(self.cap_ms))
    }
    fn begin(&mut self, k: u64, previous: &[u64], mode: Eval, flags: u32, limit: u32, cap_ms: f64) {
        self.mark = self.mark.wrapping_add(1);
        if self.mark == 0 {
            self.tt.fill(Entry::default());
            self.mark = 1
        }
        self.nodes = 0;
        self.leaves = 0;
        self.hits = 0;
        self.cached = 0;
        self.probes = 0;
        self.exact = 0;
        self.retries = 0;
        self.cut = false;
        self.depth = 0;
        self.lines.clear();
        self.rank.clear();
        self.mode = mode;
        self.flags = flags;
        self.repeat = flags & 16 == 0;
        self.limit = limit;
        self.cap_ms = cap_ms;
        self.history = [[0; 1089]; 2];
        self.counter.fill(u16::MAX);
        for x in &mut self.stack {
            x.killers = [u16::MAX; 2]
        }
        let n = hens(k).count_ones();
        let p = potential(k);
        self.prior.clear();
        self.uniform = true;
        if self.repeat {
            for &j in previous {
                let nj = hens(j).count_ones();
                let pj = potential(j);
                if nj <= n && pj <= p {
                    if nj != n || pj != p {
                        self.uniform = false
                    }
                    self.prior.push(j)
                }
            }
        }
        self.head.reset(&self.prior);
    }
    #[inline]
    fn extend(&mut self, k: u64, start: usize, m: Action) -> usize {
        if !self.repeat {
            return 0;
        }
        if !irreversible(k, &m) {
            self.prior.push(k);
            return start;
        }
        let end = self.prior.len();
        if !self.uniform {
            let n = hens(m.next).count_ones();
            let p = potential(m.next);
            for j in start..end {
                let q = self.prior[j];
                if hens(q).count_ones() <= n && potential(q) <= p {
                    self.prior.push(q)
                }
            }
        }
        end
    }
    #[inline]
    fn lookup(&mut self, k: u64, first: usize, ply: usize) -> Option<i32> {
        // Probe only potentially resident slices. Third visits and physical
        // terminals have already been resolved. A failed transfer stays unknown.
        if self.flags & 8 == 0 || (k & 7 != 7 && hens(k).count_ones() > 13) {
            return None;
        }
        self.probes += 1;
        let b = table(k);
        if b == 0 {
            return None;
        }
        if b == 1 {
            self.exact += 1;
            return Some(0);
        }
        if self.head.summary(k,&self.prior,first)&64!=0{return None}
        self.exact+=1;
        let (v, d) = if b >= 128 { (-1, b - 128) } else { (1, b - 2) };
        Some(sign(k) * v * (MATE - d - ply as i32))
    }
    pub fn static_value(&mut self, k: u64, start: usize, ply: usize) -> i32 {
        self.leaves += 1;
        let context=if self.mode==Eval::H4{0}else{self.head.summary(k,&self.prior,start)};
        let idx = hash(k ^ ((context as u64) << 46)) & (self.evaluations.len() - 1);
        let v = &mut self.evaluations[idx];
        if self.flags & 2 != 0 && v.k == k && v.context == context && v.mode == self.mode as u8 {
            self.cached += 1;
            return v.score;
        }
        
        let moves=&self.stack[ply].moves;
        let score = match self.mode {
            Eval::Student => crate::student::large(k,context,moves),
            _ => evaluate(k,context,moves,self.mode)
        };
        if self.flags & 2 != 0 {
            *v = Static {
                k,
                score,
                context,
                mode: self.mode as u8,
            }
        }
        score
    }
    #[inline]
    fn order(&mut self, k: u64, ply: usize, goal: u64, prev: u16, priors: &[i32]) {
        let f = &mut self.stack[ply];
        let h = &self.history[is_fox(k) as usize];
        let counter = if self.flags & 1 != 0 && prev < 1089 {
            self.counter[prev as usize]
        } else {
            u16::MAX
        };
        f.weights.clear();
        for (i, &m) in f.moves.iter().enumerate() {
            let id = token(m);
            let bump = if m.next == goal && self.flags & 1024 != 0 {
                100_000_000
            } else if self.flags & 128 != 0 && id == f.killers[0] {
                4_000_000
            } else if self.flags & 128 != 0 && id == f.killers[1] {
                2_000_000
            } else if id == counter {
                1_000_000
            } else {
                0
            };
            let prior = if self.flags & 512 != 0 && !priors.is_empty() {
                priors[i].clamp(-40_000_000, 40_000_000)
            } else {
                0
            };
            let learned = if self.flags & 128 != 0 {
                h[id as usize]
            } else {
                0
            };
            f.weights.push((prior + bump + learned + step(k, m), i));
        }
    }
    #[inline]
    fn pick(&mut self, ply: usize, n: usize) -> Action {
        let f = &mut self.stack[ply];
        let w = &mut f.weights;
        let mut best = n;
        for j in n + 1..w.len() {
            if w[j].0 > w[best].0 {
                best = j
            }
        }
        w.swap(best, n);
        f.moves[w[n].1]
    }
    fn update(&mut self, k: u64, ply: usize, depth: u8, prev: u16, m: Action) {
        if depth == 0 {
            return;
        }
        let id = token(m);
        let killers = &mut self.stack[ply].killers;
        if killers[0] != id {
            killers[1] = killers[0];
            killers[0] = id
        }
        let h = &mut self.history[is_fox(k) as usize][id as usize];
        *h = (*h + 2 * (depth as i32).pow(2)).min(800_000);
        if prev < 1089 {
            self.counter[prev as usize] = id
        }
    }
    fn store(
        &mut self,
        k: u64,
        start: usize,
        ply: usize,
        depth: u8,
        score: i32,
        target: u64,
        bound: i8,
    ) {
        let i = hash(k) & (self.tt.len() - 1);
        let slot = &mut self.tt[i];
        if slot.mark == self.mark && slot.depth > depth && slot.k != k {
            return;
        }
        let seq = &self.prior[start..];
        let mut earlier = [0u64; 2];
        let mut len = 255;
        if seq.len() <= 2 {
            earlier[..seq.len()].copy_from_slice(seq);
            len = seq.len() as u8
        }
        *slot = Entry {
            k,
            target,
            earlier,
            mark: self.mark,
            score,
            ply: ply as u8,
            depth,
            bound,
            len,
        }
    }
    fn alpha(
        &mut self,
        k: u64,
        start: usize,
        ply: usize,
        d: u8,
        mut a: i32,
        b: i32,
        prev: u16,
    ) -> Option<i32> {
        if self.stop() {
            return None;
        }
        self.nodes += 1;
        let before = a;
        let old = self.tt[hash(k) & (self.tt.len() - 1)];
        let mut target = 0;
        if old.mark == self.mark && old.k == k {
            target = old.target;
            let seq = &self.prior[start..];
            if self.flags & 256 != 0
                && old.depth == d
                && old.ply as usize == ply
                && seq.len() <= 2
                && old.len as usize == seq.len()
                && seq == &old.earlier[..seq.len()]
                && (old.bound == 0
                    || old.bound < 0 && old.score <= a
                    || old.bound > 0 && old.score >= b)
            {
                self.hits += 1;
                return Some(old.score);
            }
        }
        let mut end=generate(k,&mut self.stack[ply].moves);
        if end==0 && self.head.repeated(k,&self.prior,start){
            self.stack[ply].moves.clear();
            end=2;
        }
        if end != 0 {
            return Some(if end == 2 {
                0
            } else {
                sign(k) * end as i32 * (MATE - ply as i32)
            });
        }
        if let Some(v) = self.lookup(k, start, ply) {
            return Some(v);
        }
        // No stand-pat when any fox can jump. A continuation is already one move.
        if d == 0 && self.stack[ply].moves[0].takes == 0 {
            return Some(sign(k) * self.static_value(k, start, ply));
        }
        self.order(k, ply, target, prev, &[]);
        let mut best = -INF;
        let mut found = 0;
        let next = d.saturating_sub(1);
        for j in 0..self.stack[ply].moves.len() {
            let m = self.pick(ply, j);
            let len = self.prior.len();
            let first = self.extend(k, start, m);
            let id = token(m);
            let pvs = self.flags & 64 != 0 && j != 0 && a + 1 < b;
            if self.flags & 2048 != 0 && j > 3 && d >= 4 && m.takes == 0 {
                // Ordering experiment only. A reduced probe never establishes a bound.
                // Always run the full horizon, even on a fail-low.
                let _warm = self.alpha(m.next, first, ply + 1, next - 1, -a - 1, -a, id)?;
            }
            let mut v = -self.alpha(
                m.next,
                first,
                ply + 1,
                next,
                if pvs { -a - 1 } else { -b },
                -a,
                id,
            )?;
            if pvs && v > a && v < b {
                self.retries += 1;
                v = -self.alpha(m.next, first, ply + 1, next, -b, -a, id)?
            }
            self.prior.truncate(len);
            if v > best {
                best = v;
                found = m.next
            }
            if v > a {
                a = v;
                if a >= b {
                    self.update(k, ply, d, prev, m);
                    break;
                }
            }
        }
        let bound = if best <= before {
            -1
        } else if best >= b {
            1
        } else {
            0
        };
        self.store(k, start, ply, d, best, found, bound);
        Some(best)
    }
    fn sweep(
        &mut self,
        k: u64,
        d: u8,
        low: i32,
        high: i32,
        order: &[Action],
        rows: &mut Vec<Line>,
    ) -> Option<i32> {
        if self.stop() {
            return None;
        }
        self.nodes += 1;
        rows.clear();
        let multi = self.flags & 32 != 0;
        let mut a = low;
        let mut best = -INF;
        let side = sign(k);
        for (j, &m) in order.iter().enumerate() {
            let len = self.prior.len();
            let first = self.extend(k, 0, m);
            let begin = self.nodes;
            let (left, right) = if multi { (-INF, INF) } else { (a, high) };
            let pvs = self.flags & 64 != 0 && !multi && j > 0;
            let mut v = -self.alpha(
                m.next,
                first,
                1,
                d - 1,
                if pvs { -left - 1 } else { -right },
                -left,
                token(m),
            )?;
            if pvs && v > a && v < high {
                self.retries += 1;
                v = -self.alpha(m.next, first, 1, d - 1, -high, -a, token(m))?
            }
            self.prior.truncate(len);
            let bound = if v <= left {
                -1
            } else if v >= right {
                1
            } else {
                0
            };
            rows.push(Line {
                m,
                score: side * v,
                bound: (side * bound) as i8,
                work: self.nodes - begin,
            });
            if v > best {
                best = v
            }
            if v > a {
                a = v
            }
            if !multi && a >= high {
                return Some(best);
            }
        }
        rows.sort_by_key(|r| (-side * r.score, r.bound != 0));
        Some(best)
    }
    pub fn run(
        &mut self,
        k: u64,
        previous: &[u64],
        mode: Eval,
        flags: u32,
        limit: u32,
        depth: u8,
        cap_ms: f64,
        priors: &[i32],
        packet: &mut Packet,
    ) -> i32 {
        self.begin(k, previous, mode, flags, limit, cap_ms);
        let end = inspect(k, &self.prior, &mut self.stack[0].moves);
        self.rank.clone_from(&self.stack[0].moves);
        if end != 0 {
            return end as i32;
        }
        if self.rank.len() > crate::MAX_MOVES
            || depth > 72
            || (!priors.is_empty() && priors.len() != self.rank.len())
        {
            return 9;
        }
        if limit == 0 {
            let z = self.static_value(k, 0, 0);
            packet.score = z;
            return 0;
        }
        self.order(k, 0, 0, u16::MAX, priors);
        let mut order: Vec<Action> = (0..self.rank.len()).map(|i| self.pick(0, i)).collect();
        let mut rows = Vec::with_capacity(order.len());
        let mut previous: i32 = 0;
        for d in 1..=depth {
            let narrow = self.flags & 4 != 0
                && self.flags & 32 == 0
                && d >= 3
                && previous.abs_diff(0) < 50_000_000;
            let (a, b) = if narrow {
                (previous - 55_000, previous + 55_000)
            } else {
                (-INF, INF)
            };
            let Some(mut score) = self.sweep(k, d, a, b, &order, &mut rows) else {
                self.cut = true;
                break;
            };
            if score <= a || score >= b {
                self.retries += 1;
                let Some(v) = self.sweep(k, d, -INF, INF, &order, &mut rows) else {
                    self.cut = true;
                    break;
                };
                score = v;
            }
            if rows.len() != order.len() || rows[0].bound != 0 || rows[0].score * sign(k) != score {
                return 10;
            }
            previous = score;
            for (i, line) in rows.iter().enumerate() {
                order[i] = line.m
            }
            std::mem::swap(&mut self.lines, &mut rows);
            self.depth = d;
            if cap_ms > 0. {
                packet.save(self);
                publish(packet as *const Packet as usize);
                if expired(cap_ms) {
                    self.cut = true;
                    break;
                }
            }
            if score.abs() >= MATE - d as i32 - 1 && (flags & 32 == 0 || score.abs() == MATE - 1) {
                break;
            }
        }
        packet.save(self);
        0
    }
}
