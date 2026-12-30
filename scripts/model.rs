//! Differential tests for the portable (contract-stripped) queue bodies.
//! Run with python3 -B scripts/portable.py from the repository root.

use rattle_queue::{self as queue, Job, Lease, Phase, Queue};
use std::collections::BTreeMap;

const COUNTS: [u8; 6] = [0, 1, 2, 3, 254, 255];
const TIMES: [u32; 6] = [0, 1, 2, 3, u32::MAX - 1, u32::MAX];

// Exercise each transition with invalid inputs too. Some rows in this
// sweep cannot be constructed by the high-level Queue interface.
fn transitions() -> usize {
    let mut checks = 0;
    for phase in [Phase::Ready, Phase::Leased, Phase::Dead, Phase::Done] {
        for attempt in COUNTS {
            let job = Job {
                id: 0,
                phase,
                attempt,
                worker: 255,
                deadline: 2,
            };
            for now in TIMES {
                for limit in COUNTS {
                    let failed = Job {
                        worker: 0,
                        deadline: 0,
                        phase: if attempt < limit {
                            Phase::Ready
                        } else {
                            Phase::Dead
                        },
                        ..job
                    };
                    assert_eq!(queue::after_failure(attempt, limit), failed.phase);
                    let overdue = phase == Phase::Leased && now >= job.deadline;
                    let mut after = job;
                    assert_eq!(queue::expire(&mut after, now, limit), overdue);
                    assert_eq!(after, if overdue { failed } else { job });
                    checks += 2;
                    checks += check_grants(job, now, limit);
                    checks += check_receipts(job, now, limit, failed);
                }
            }
        }
    }
    checks
}

fn check_grants(job: Job, now: u32, limit: u8) -> usize {
    let mut checks = 0;
    for ttl in TIMES {
        for worker in [0, 1, 255] {
            for busy in [false, true] {
                let allowed = job.phase == Phase::Ready
                    && worker != 0
                    && !busy
                    && job.attempt < limit
                    && ttl != 0
                    && now.checked_add(ttl).is_some();
                let expected = if allowed {
                    Job {
                        id: job.id,
                        phase: Phase::Leased,
                        worker,
                        attempt: job.attempt + 1,
                        deadline: now + ttl,
                    }
                } else {
                    job
                };
                let mut after = job;
                assert_eq!(
                    queue::grant(&mut after, worker, busy, now, ttl, limit),
                    allowed
                );
                assert_eq!(after, expected);
                checks += 1;
            }
        }
    }
    checks
}

fn check_receipts(job: Job, now: u32, limit: u8, failed: Job) -> usize {
    let mut checks = 0;
    // Flip any subset of the four receipt fields, including none.
    for errors in 0..16 {
        let receipt = Lease {
            id: job.id ^ (errors & 1),
            worker: job.worker ^ ((errors >> 1) & 1) as u8,
            attempt: job.attempt ^ ((errors >> 2) & 1) as u8,
            deadline: job.deadline ^ ((errors >> 3) & 1),
        };
        if errors == 0 {
            assert_eq!(job.lease(), (job.phase == Phase::Leased).then_some(receipt));
        }
        let matches = errors == 0 && job.phase == Phase::Leased && now < job.deadline;
        assert_eq!(queue::authorizes(job, receipt, now), matches);
        checks += 1;
        for success in [false, true] {
            let mut after = job;
            let expected = if !matches {
                job
            } else if success {
                Job {
                    phase: Phase::Done,
                    ..failed
                }
            } else {
                failed
            };
            assert_eq!(
                queue::settle(&mut after, receipt, now, success, limit),
                matches
            );
            assert_eq!(after, expected);
            checks += 1;
        }
    }
    checks
}

// Model ready time by an admission number, independent of the real FIFO.
// Ownership exists only in the enum while a row is active.
#[derive(Copy, Clone)]
enum State {
    Pending(u64),
    Active(u8, u32),
    Completed,
    Abandoned,
}
use State::*;

struct Reference {
    now: u32,
    next: u64,
    ttl: u32,
    max: u8,
    jobs: BTreeMap<u32, (u8, State)>,
}

impl Reference {
    fn new(ttl: u32, max: u8) -> Self {
        Self {
            now: 0,
            next: 0,
            ttl,
            max,
            jobs: BTreeMap::new(),
        }
    }

    fn pending(&self) -> Vec<u32> {
        let mut list = self
            .jobs
            .iter()
            .filter_map(|(&id, &(_, st))| {
                if let Pending(n) = st {
                    Some((n, id))
                } else {
                    None
                }
            })
            .collect::<Vec<_>>();
        list.sort_unstable();
        list.into_iter().map(|(_, id)| id).collect()
    }

    fn active(&self) -> Vec<Lease> {
        self.jobs
            .iter()
            .filter_map(|(&id, &(attempt, st))| {
                if let Active(worker, deadline) = st {
                    Some(Lease {
                        id,
                        attempt,
                        worker,
                        deadline,
                    })
                } else {
                    None
                }
            })
            .collect()
    }

    fn push(&mut self, id: u32) -> bool {
        if self.jobs.contains_key(&id) {
            return false;
        }
        self.jobs.insert(id, (0, Pending(self.next)));
        self.next += 1;
        true
    }

    fn take(&mut self, worker: u8) -> Option<Lease> {
        if worker == 0 || self.active().iter().any(|l| l.worker == worker) {
            return None;
        }
        let id = *self.pending().first()?;
        let deadline = self.now.checked_add(self.ttl)?;
        let attempt = self.jobs[&id].0 + 1;
        self.jobs.insert(id, (attempt, Active(worker, deadline)));
        Some(Lease {
            id,
            worker,
            deadline,
            attempt,
        })
    }

    fn finish(&mut self, r: Lease, ok: bool) -> bool {
        if !self.active().contains(&r) {
            return false;
        }
        let result = if ok {
            Completed
        } else if r.attempt == self.max {
            Abandoned
        } else {
            self.next += 1;
            Pending(self.next - 1)
        };
        self.jobs.insert(r.id, (r.attempt, result));
        true
    }

    fn advance(&mut self, to: u32) -> bool {
        if to <= self.now {
            return false;
        }
        let mut leases = self.active();
        leases.sort_by_key(|l| (l.deadline, l.id));
        for r in leases {
            if r.deadline <= to {
                assert!(self.finish(r, false));
            }
        }
        self.now = to;
        true
    }

    fn expire_next(&mut self) -> bool {
        let due = self.active().iter().map(|l| l.deadline).min().unwrap_or(0);
        self.advance(due)
    }

    fn check(&self, q: &Queue) {
        assert!(q.valid());
        assert_eq!(q.tick(), self.now);
        assert_eq!(q.ready(), self.pending());
        assert_eq!(q.jobs().len(), self.jobs.len());
        for ((&id, &(attempt, st)), &found) in self.jobs.iter().zip(q.jobs()) {
            let (phase, worker, deadline) = match st {
                Pending(_) => (Phase::Ready, 0, 0),
                Active(w, d) => (Phase::Leased, w, d),
                Completed => (Phase::Done, 0, 0),
                Abandoned => (Phase::Dead, 0, 0),
            };
            let expected = Job {
                id,
                attempt,
                phase,
                worker,
                deadline,
            };
            assert_eq!(found, expected);
            assert_eq!(q.job(id), Some(expected));
        }
        let mut owners = [None; 256];
        for lease in self.active() {
            owners[lease.worker as usize] = Some(lease);
        }
        for worker in 0..=u8::MAX {
            assert_eq!(q.lease(worker), owners[worker as usize]);
        }
    }
}

fn boundaries() {
    assert!(Queue::with_limits(0, 1).is_none());
    assert!(Queue::with_limits(1, 0).is_none());

    // A deadline equal to MAX is legal. A later deadline must be rejected.
    let mut q = Queue::with_limits(u32::MAX, 255).unwrap();
    assert!(q.enqueue(0));
    assert!(q.enqueue(u32::MAX));
    let first = q.claim(255).unwrap();
    assert_eq!(first.deadline, u32::MAX);
    assert!(q.step());
    assert!(q.claim(1).is_none());
    assert_eq!(q.ready(), &[u32::MAX]);
    assert!(q.expire_next());
    assert!(!q.step());
    assert!(!q.ack(first));
    assert!(!q.expire_next());
    assert!(q.valid());

    // Same owner at the same tick. Every stale attempt must still fail.
    let mut q = Queue::with_limits(1, 255).unwrap();
    assert!(q.enqueue(42));
    let mut prev = None;
    for attempt in 1..=255 {
        let l = q.claim(255).unwrap();
        assert_eq!(l.attempt, attempt);
        if let Some(stale) = prev {
            assert!(!q.ack(stale));
            assert!(!q.fail(stale));
        }
        assert!(q.fail(l));
        assert!(q.valid());
        prev = Some(l);
    }
    assert!(q.ready().is_empty());
    assert!(q.claim(255).is_none());
    assert!(!q.enqueue(42));
    assert_eq!(q.job(42).unwrap().phase, Phase::Dead);

    // Reverse admission order. A simultaneous expiration sorts by job ID.
    let mut q = Queue::new();
    for id in (0..255).rev() {
        assert!(q.enqueue(id));
    }
    for worker in 1u8..=255 {
        assert_eq!(q.claim(worker).unwrap().id, 255 - worker as u32);
    }
    assert!(q.valid());
    assert!(q.expire_next());
    assert!(q.valid());
    assert_eq!(q.ready(), (0u32..255).collect::<Vec<_>>());
}

fn dense_schedules() {
    // Grow through every size with leases already live. Each new admission
    // moves all existing rows. Deadlines range from all distinct to all tied.
    for batch in [1, 16, 255] {
        let mut q = Queue::with_limits(256, 2).unwrap();
        let mut m = Reference::new(256, 2);
        for worker in 1..=u8::MAX {
            let id = 256 - u32::from(worker);
            assert_eq!(q.enqueue(id), m.push(id));
            m.check(&q);
            assert_eq!(q.claim(worker), m.take(worker));
            m.check(&q);
            if worker % batch == 0 {
                assert_eq!(q.step(), m.advance(m.now + 1));
                m.check(&q);
            }
        }
        assert_eq!(q.enqueue(0), m.push(0));
        m.check(&q);
        assert_eq!(q.claim(255), m.take(255));
        m.check(&q);

        // Punch holes in each batch. Reuse the failed workers immediately
        // while their earlier receipts are still within the original TTL.
        for old in m.active().into_iter().step_by(3) {
            if old.worker % 2 == 0 {
                assert_eq!(q.ack(old), m.finish(old, true));
            } else {
                assert_eq!(q.fail(old), m.finish(old, false));
                m.check(&q);
                assert_eq!(q.claim(old.worker), m.take(old.worker));
                m.check(&q);
                assert_eq!(q.ack(old), m.finish(old, true));
            }
            m.check(&q);
        }
        assert_eq!(q.expire_next(), m.expire_next());
        m.check(&q);
        for target in [384, 511] {
            assert_eq!(q.advance(target), m.advance(target));
            m.check(&q);
        }
        assert_eq!(q.expire_next(), m.expire_next());
        m.check(&q);
    }
}

fn schedules() -> usize {
    // Fixed xorshift seed makes failures replayable without dependencies.
    let mut rng: u64 = 123456789;
    let mut random = |bound: u32| {
        rng ^= rng << 13;
        rng ^= rng >> 7;
        rng ^= rng << 17;
        (rng as u32) % bound
    };
    let mut checks = 0;
    for case in 0..300 {
        let ttl = [1, 2, 3, 4, 100, u32::MAX][random(6) as usize];
        let max = [1, 2, 3, 8, 255][random(5) as usize];
        let mut q = Queue::with_limits(ttl, max).unwrap();
        let mut m = Reference::new(ttl, max);
        let mut history = Vec::<Lease>::new();
        for step in 0..300 {
            let id = [0, 10, 1, 2, 3, 4, 5, u32::MAX, 30, 33, 500][random(11) as usize];
            let worker = [0, 1, 2, 3, 4, 5, 255][random(7) as usize];
            // Print the exact inputs if the state or operation diverges.
            let operation = random(15);
            let result = std::panic::catch_unwind(std::panic::AssertUnwindSafe(|| {
                match operation {
                    0..=2 => assert_eq!(q.enqueue(id), m.push(id)),
                    3..=6 => {
                        let l = m.take(worker);
                        assert_eq!(q.claim(worker), l);
                        if let Some(l) = l {
                            history.push(l);
                        }
                    }
                    7 => assert_eq!(q.step(), m.advance(m.now.saturating_add(1))),
                    8 => assert_eq!(q.expire_next(), m.expire_next()),
                    9 => {
                        let to = m.now.saturating_add(random(10)).saturating_sub(2);
                        assert_eq!(q.advance(to), m.advance(to));
                    }
                    choice => {
                        let candidates = if choice == 10 {
                            history.clone()
                        } else {
                            m.active()
                        };
                        let mut r = candidates
                            .get(random(1 + candidates.len() as u32) as usize)
                            .copied()
                            .unwrap_or(Lease {
                                id,
                                worker,
                                deadline: m.now,
                                attempt: 0,
                            });
                        if choice == 11 {
                            r.deadline = r.deadline.wrapping_add(1);
                        }
                        let success = random(2) == 0;
                        assert_eq!(
                            if success { q.ack(r) } else { q.fail(r) },
                            m.finish(r, success)
                        );
                    }
                }
                m.check(&q);
            }));
            if let Err(error) = result {
                eprintln!(
                    "case {case}, step {step}, operation {operation}, id {id}, worker {worker}, ttl {ttl}, max {max}"
                );
                std::panic::resume_unwind(error);
            }
            checks += 1;
        }
    }
    checks
}

fn main() {
    println!("{} transition checks passed", transitions());
    boundaries();
    println!("u32 clock, 255 workers, 255 attempts passed");
    println!("{} reference-checked queue steps passed", schedules());
    dense_schedules();
    println!("255-worker schedules with batches of 1, 16 and 255 passed");
}
