//! Prefix accelerator for search-local history statistics. Exact sorted
//! physical keys, never reflected or compressed to a hash. The current
//! occurrence is excluded. No learned value enters terminal detection.
#[derive(Default)]
pub struct Head {
    n: usize,
    seen: Vec<u64>,
    twice: Vec<u64>,
}
impl Head {
    pub fn reset(&mut self, prior: &[u64]) {
        self.n = 0;
        self.seen.clear();
        self.twice.clear();
        if prior.len() >= 12 {
            self.n = prior.len();
            self.seen.extend_from_slice(prior);
            self.seen.sort_unstable();
            for x in self.seen.windows(2) {
                if x[0] == x[1] && self.twice.last() != Some(&x[0]) {
                    self.twice.push(x[0]);
                }
            }
            self.seen.dedup()
        }
    }
    /// True iff a *different* prior physical key has already occurred twice.
    /// For incompatible constructed contexts a new suffix starts when an
    /// irreversible action changes the survivable set.
    pub fn summary(&self, k: u64, all: &[u64], start: usize) -> u16 {
        let initial = start == 0 && self.n != 0;
        let extra = &all[if initial { self.n } else { start }..];
        let mut many =
            initial && (self.twice.len() > 1 || self.twice.first().is_some_and(|&x| x != k));
        let mut here = initial && self.seen.binary_search(&k).is_ok();
        let mut unique = if initial {
            self.seen.len() - (here as usize)
        } else {
            0
        };
        for (j, &z) in extra.iter().enumerate() {
            if z == k {
                here = true
            } else if (initial && self.seen.binary_search(&z).is_ok()) || extra[..j].contains(&z) {
                many = true
            } else {
                unique += 1
            }
        }
        (if many { 64 } else { 0 }) | (if here { 32 } else { 0 }) | (unique.min(24) as u16)
    }
    pub fn repeated(&self, k: u64, all: &[u64], start: usize) -> bool {
        if start != 0 || self.n == 0 {
            return crate::rules::repeated(k, &all[start..]);
        }
        if self.twice.binary_search(&k).is_ok() {
            return true;
        }
        let extra = &all[self.n..];
        let Some(i) = extra.iter().position(|&x| x == k) else {
            return false;
        };
        extra[i + 1..].contains(&k) || self.seen.binary_search(&k).is_ok()
    }
}
