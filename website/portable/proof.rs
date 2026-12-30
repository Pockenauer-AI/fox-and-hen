//! Bounded forced wins. The witness contains one action at an attacking
//! node, every child at a defending node, and only terminal or ranked exits.
use super::rules::*;
use super::{expired, table, valid, IO, MAX_PRIOR};
use std::cell::RefCell;
const ALL_MOVES: u32 = 1 << 31;
const TERMINAL: u32 = u32::MAX;
const TABLE: u32 = 1 << 30;
const SPACE: usize = 65536;
const HEAD: usize = 8;
#[derive(Default, Clone, Copy)]
struct Refuted {
    k: u64,
    sequence: [u64; 2],
    search: u32,
    remaining: u8,
    len: u8,
}
struct Solver {
    dead: Vec<Refuted>,
    path: Vec<u64>,
    frames: Vec<Vec<Action>>,
    trace: Vec<u32>,
    phase: u32,
    nodes: u32,
    hits: u32,
    exits: u32,
    tables: u32,
    max: u32,
    until: f64,
    repeat: bool,
    fixed: bool,
    fox: bool,
    armed: bool,
}
impl Solver {
    fn new() -> Self {
        Self {
            dead: vec![Refuted::default(); 16384],
            path: Vec::with_capacity(256),
            frames: (0..34).map(|_| Vec::with_capacity(32)).collect(),
            trace: Vec::with_capacity(SPACE),
            phase: 0,
            nodes: 0,
            hits: 0,
            exits: 0,
            tables: 0,
            max: 0,
            until: 0.,
            repeat: true,
            fixed: true,
            fox: true,
            armed: false,
        }
    }
    fn push(&mut self, k: u64, first: usize, m: Action) -> usize {
        if !self.repeat {
            return 0;
        }
        if !irreversible(k, &m) {
            self.path.push(k);
            return first;
        }
        let end = self.path.len();
        if !self.fixed {
            let n = hens(m.next).count_ones();
            let power = potential(m.next);
            for j in first..end {
                let q = self.path[j];
                if hens(q).count_ones() <= n && potential(q) <= power {
                    self.path.push(q)
                }
            }
        }
        end
    }
    #[inline]
    fn compatible(&self, first: usize, k: u64) -> bool {
        let seq = &self.path[first..];
        for j in 1..seq.len() {
            if seq[j] != k && seq[..j].contains(&seq[j]) {
                return false;
            }
        }
        true
    }
    fn write(&mut self, w: u32) -> Option<()> {
        if self.trace.len() >= SPACE {
            return None;
        }
        self.trace.push(w);
        Some(())
    }
    fn visit(&mut self, k: u64, first: usize, ply: usize, left: u8) -> Option<bool> {
        if self.nodes >= self.max
            || (self.nodes & 127 == 0 && self.until > 0. && expired(self.until))
        {
            return None;
        }
        self.nodes += 1;
        let index = ((k.wrapping_mul(11400714819323198485)) >> 50) as usize;
        let len = self.path.len() - first;
        if ply > 0 && len <= 2 {
            let z = &self.dead[index];
            if z.k == k
                && z.search == self.phase
                && z.remaining >= left
                && z.len as usize == len
                && z.sequence[..len] == self.path[first..]
            {
                self.hits += 1;
                return Some(false);
            }
        }
        let end = inspect(k, &self.path[first..], &mut self.frames[ply]);
        if end != 0 {
            if end == if self.fox { -1 } else { 1 } {
                self.write(TERMINAL)?;
                return Some(true);
            }
            return Some(false);
        }
        if left == 0 {
            return Some(false);
        }
        if self.armed && ply != 0 && (k & 7 == 7 || hens(k).count_ones() <= 13) {
            self.tables += 1;
            let b = table(k);
            if b > 0 && self.compatible(first, k) {
                if b == 1 || (b >= 128) != self.fox {
                    return Some(false);
                }
                let d = b - if b >= 128 { 128 } else { 2 };
                if d > 0 && d <= left as i32 {
                    self.exits += 1;
                    self.write(TABLE + b as u32)?;
                    return Some(true);
                }
                return Some(false);
            }
        }
        let mine = is_fox(k) == self.fox;
        let count = self.frames[ply].len();
        let at = self.trace.len();
        if !mine {
            self.write(ALL_MOVES | count as u32)?
        }
        let mut answer = !mine;
        for i in 0..count {
            let m = self.frames[ply][i];
            let before = self.path.len();
            let mark = self.trace.len();
            if mine {
                self.write(i as u32)?
            }
            let start = self.push(k, first, m);
            let v = self.visit(m.next, start, ply + 1, left - 1)?;
            self.path.truncate(before);
            if mine && v {
                answer = true;
                break;
            }
            if !v {
                self.trace.truncate(mark)
            }
            if !mine && !v {
                answer = false;
                break;
            }
        }
        if !answer {
            self.trace.truncate(at);
            if len <= 2 {
                let mut sequence = [0; 2];
                sequence[..len].copy_from_slice(&self.path[first..]);
                self.dead[index] = Refuted {
                    k,
                    sequence,
                    search: self.phase,
                    remaining: left,
                    len: len as u8,
                }
            }
        }
        Some(answer)
    }
    fn solve(
        &mut self,
        k: u64,
        prev: &[f64],
        flags: u32,
        limit: u32,
        depth: u8,
        until: f64,
    ) -> usize {
        self.phase = self.phase.wrapping_add(1);
        if self.phase == 0 {
            self.dead.fill(Refuted::default());
            self.phase = 1
        }
        self.nodes = 0;
        self.hits = 0;
        self.exits = 0;
        self.tables = 0;
        self.max = limit;
        self.until = until;
        self.repeat = flags & 16 == 0;
        self.armed = flags & 8 != 0;
        self.fox = is_fox(k);
        let n = hens(k).count_ones();
        let power = potential(k);
        self.path.clear();
        self.fixed = true;
        if self.repeat {
            for &v in prev {
                let j = v as u64;
                let nj = hens(j).count_ones();
                let p = potential(j);
                if nj <= n && p <= power {
                    if nj != n || p != power {
                        self.fixed = false
                    }
                    self.path.push(j)
                }
            }
        }
        self.trace.clear();
        self.trace.resize(HEAD, 0);
        let mut d = 1;
        let mut solved = 0;
        let mut completed = 0;
        let mut interrupted = 0;
        // Nonterminal roots only. A complete move changes the turn once. A
        // decisive terminal can only have been created by the winner.
        if inspect(k, &self.path, &mut self.frames[0]) != 0 {
            return 0;
        }
        while d <= depth {
            let z = self.visit(k, 0, 0, d);
            if z.is_none() {
                self.trace.truncate(HEAD);
                interrupted = 1;
                break;
            }
            completed = d;
            if z == Some(true) {
                solved = d;
                break;
            }
            assert_eq!(self.trace.len(), HEAD);
            d += 2
        }
        let len = self.trace.len() as u32 - HEAD as u32;
        self.trace[..HEAD].copy_from_slice(&[
            solved as u32,
            completed as u32,
            self.nodes,
            self.hits,
            self.tables,
            self.exits,
            len,
            interrupted,
        ]);
        self.trace.as_ptr() as usize
    }
}
thread_local! {static SOLVER:RefCell<Solver>=RefCell::new(Solver::new());}
#[no_mangle]
pub extern "C" fn prove(k: f64, n: usize, flags: u32, limit: u32, depth: u32, until: f64) -> usize {
    if !valid(k) || n > MAX_PRIOR || depth == 0 || depth > 31 || limit > 1_000_000_000 {
        return 0;
    }
    IO.with(|q| {
        SOLVER.with(|x| {
            let io = q.borrow();
            if !io.prior[..n].iter().all(|&x| valid(x)) {
                return 0;
            }
            x.borrow_mut()
                .solve(k as u64, &io.prior[..n], flags, limit, depth as u8, until)
        })
    })
}
