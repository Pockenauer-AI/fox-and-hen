//! Synchronous worker ABI. The JavaScript caller validates inputs, legal
//! actions and committed iterations. A trapped or late kernel is optional.
mod kernel;
mod leaf;
mod rules;
mod proof;
mod timeline;
mod student;
use kernel::*;
use leaf::Eval;
use rules::*;
use std::cell::RefCell;
pub const MAX_MOVES: usize = 2048;
const MAX_PRIOR: usize = 512;
#[link(wasm_import_module = "env")]
extern "C" {
    fn overdue(until: f64) -> i32;
    fn notify(offset: usize);
    fn probe(k: f64) -> i32;
}
#[inline]
fn expired(deadline: f64) -> bool {
    unsafe { overdue(deadline) != 0 }
}
#[inline]
fn publish(offset: usize) {
    unsafe { notify(offset) }
}
#[inline]
fn table(k: u64) -> i32 {
    unsafe { probe(k as f64) }
}
#[repr(C)]
pub struct Packet {
    pub score: i32,
    depth: i32,
    nodes: i32,
    hits: i32,
    leaves: i32,
    cached: i32,
    probes: i32,
    exact: i32,
    retries: i32,
    cut: i32,
    n: i32,
    choices: i32,
    lines: [[i32; 4]; MAX_MOVES],
}
impl Packet {
    fn save(&mut self, engine: &Engine) {
        self.score = engine.lines.first().map_or(0, |x| x.score);
        self.depth = engine.depth as i32;
        self.nodes = engine.nodes as i32;
        self.hits = engine.hits as i32;
        self.leaves = engine.leaves as i32;
        self.cached = engine.cached as i32;
        self.probes = engine.probes as i32;
        self.exact = engine.exact as i32;
        self.retries = engine.retries as i32;
        self.cut = engine.cut as i32;
        self.n = engine.lines.len() as i32;
        self.choices = engine.rank.len() as i32;
        for (i, x) in engine.lines.iter().enumerate() {
            let id = engine.rank.iter().position(|&y| y == x.m).unwrap();
            self.lines[i] = [id as i32, x.score, x.bound as i32, x.work as i32];
        }
    }
}
#[repr(C)]
struct Io {
    prior: [f64; MAX_PRIOR],
    priors: [i32; MAX_MOVES],
    packet: Packet,
    trail: [[i32; 29]; MAX_MOVES],
}
thread_local! {
 static IO:RefCell<Box<Io>>=RefCell::new(Box::new(unsafe{std::mem::zeroed()}));
 static CORE:RefCell<Engine>=RefCell::new(Engine::new(16));
}
#[no_mangle]
pub extern "C" fn slot() -> usize {
    IO.with(|q| q.borrow().prior.as_ptr() as usize)
}
#[no_mangle]
pub extern "C" fn outcome() -> usize {
    IO.with(|q| &q.borrow().packet as *const Packet as usize)
}
#[no_mangle]
pub extern "C" fn inspect_actions() -> usize {
    IO.with(|q| {
        CORE.with(|c| {
            let mut io = q.borrow_mut();
            let engine = c.borrow();
            if engine.rank.len() > MAX_MOVES {
                return 0;
            }
            for (i, m) in engine.rank.iter().enumerate() {
                let x = &mut io.trail[i];
                x[0] = m.from as i32;
                x[1] = m.len as i32;
                x[2] = m.takes as i32;
                x[3] = m.next as u32 as i32;
                x[4] = (m.next >> 32) as i32;
                for j in 0..m.len as usize {
                    x[5 + j] = m.path[j] as i32;
                    x[17 + j] = m.victims[j] as i32
                }
            }
            io.trail.as_ptr() as usize
        })
    })
}
fn valid(x: f64) -> bool {
    if x < 0. || x >= 1056. * RADIX as f64 || x != x.trunc() {
        return false;
    }
    let k = x as u64;
    hens(k).count_ones() <= 20 && (hens(k) & foxes(k)) == 0
}
#[no_mangle]
pub extern "C" fn decide(
    key: f64,
    n: usize,
    mode: u32,
    flags: u32,
    limit: u32,
    depth: u32,
    until: f64,
    n_prior: usize,
) -> i32 {
    if !valid(key)
        || n > MAX_PRIOR
        || n_prior > MAX_MOVES
        || depth > 72
        || limit > 1_000_000_000
        || mode > 3
    {
        return 8;
    }
    IO.with(|q| {
        CORE.with(|c| {
            let io = &mut **q.borrow_mut();
            let engine = &mut *c.borrow_mut();
            let mut previous = [0u64; MAX_PRIOR];
            for (i, x) in io.prior[..n].iter().enumerate() {
                if !valid(*x) {
                    return 8;
                }
                previous[i] = *x as u64;
            }
            let m = match mode {
                0 => Eval::H4,
                1 => Eval::H8,
                2 => Eval::Blend,
                3 => Eval::Student,
                _ => return 8,
            };
            io.packet.n = 0;
            io.packet.score = 0;
            io.packet.depth = 0;
            io.packet.choices = 0;
            let result = engine.run(
                key as u64,
                &previous[..n],
                m,
                flags,
                limit,
                depth as u8,
                until,
                &io.priors[..n_prior],
                &mut io.packet,
            );
            io.packet.choices = engine.rank.len() as i32;
            result
        })
    })
}
