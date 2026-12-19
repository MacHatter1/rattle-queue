# Use Diamondback in a Rattle application

Diamondback stores job IDs in an in-memory FIFO. A worker receives a lease when it claims a job. If the worker disappears, the job returns to the tail when its deadline passes. Every delivery increments the attempt number, so an old receipt stays invalid even if the same worker gets the same job again at the same tick.

## Run the external consumer

Follow the [toolchain setup](toolchain.md) for x86-64 Linux with AVX2, GCC and Bazel 9.3.1. Set `RATTLE_HOME` to the absolute path containing `rattle/MODULE.bazel`. Start in a fresh directory.

```sh
git clone https://github.com/MacHatter1/rattle-queue.git
cp -R rattle-queue/examples/consumer lease-example
cd lease-example
bazel build --override_module="rattle=$RATTLE_HOME/rattle" \
  //:lease_example @rattle_queue//:rattle_queue
./bazel-bin/lease_example
```

The proof-enabled Linux build of the external project succeeded and printed

```text
job 101 completed on attempt 2. Stale receipt rejected.
```

The [consumer](../examples/consumer/src/main.rt) has its own Bazel module, target and source. The library stays in the sibling checkout. The simulator's Bytes, Parse and CLI dependencies are only needed for development in the queue repository.

## Add the queue to an existing project

Place these entries in [`MODULE.bazel`](../examples/consumer/MODULE.bazel), adjusting the sibling path as needed. Keep one declaration of `rattle` if your project already has one.

```python
bazel_dep(name = "rattle")
bazel_dep(name = "rattle_queue", version = "0.1.0")
local_path_override(module_name = "rattle_queue", path = "../rattle-queue")
```

A minimal [`BUILD.bazel`](../examples/consumer/BUILD.bazel) for a binary using the public library looks like this.

```python
load("@rattle//bazel:rules.bzl", "rattle_binary")

rattle_binary(
    name = "lease_example",
    deps = [
        "@rattle_queue//:rattle_queue",
        "@rattle//library/std",
    ],
)
```

In `src/main.rt`, keep the receipt returned by `claim`. Each acknowledgement must present that original receipt.

```rust
#![dialect(Rust)]

use rattle_queue::{Phase, Queue};

fn main() {
    let mut q = Queue::with_limits(3, 2).unwrap();
    assert!(q.enqueue(101));

    let original = q.claim(1).unwrap();
    assert!(q.fail(original));
    let retry = q.claim(1).unwrap();

    // Identical worker, job and deadline. Only the attempt changed.
    assert_eq!(original.deadline, retry.deadline);
    assert_eq!(retry.attempt, 2);
    assert!(!q.ack(original));
    assert!(q.ack(retry));
    assert_eq!(q.job(101).unwrap().phase, Phase::Done);
    assert!(q.valid());
}
```

Build and run the example with the same Bazel commands above. This shorter version exits silently on success.

## Queue operations

| Call | Behavior |
| --- | --- |
| `Queue::new()` | Start empty at tick 0, with three ticks per lease and three attempts per job. |
| `Queue::with_limits(ticks, attempts)` | Return `None` if either limit is zero. The first delivery counts as attempt 1. |
| `enqueue(id)` | Append a new `u32` ID, including zero. Return `false` for any ID previously admitted, including terminal jobs. |
| `claim(worker)` | Return `Some(Lease)` for the oldest ready job. Worker IDs run from 1 to 255. A busy or invalid worker, empty FIFO or overflowing deadline returns `None`. |
| `ack(receipt)` | Move the matching live attempt to `Done`. Return `false` on stale, mismatched or duplicate acknowledgement. |
| `fail(receipt)` | Release a matching live attempt. Append to the ready tail if attempts remain, otherwise move to `Dead`. |
| `tick()`, `step()`, `advance(to)` | Read logical time, increment it by one, or advance to an absolute `u32` tick. Reject overflow and non-increasing moves. |
| `expire_next()` | Jump to the earliest active deadline and expire all leases due there. Return `false` when there are no leases. |
| `jobs()`, `job(id)`, `ready()` | Inspect all records sorted by ID, a single copied row, or the ready IDs in dispatch order. |
| `lease(worker)`, `job.lease()` | Inspect a current worker receipt or the receipt captured in a job snapshot. Snapshots can go stale. |
| `valid()` | Audit accounting, phase fields, attempt limits, unexpired leases and worker exclusivity at runtime. |

Rejected operations leave the queue unchanged. A lease is valid strictly **before** its deadline. Time advances only on explicit clock operations. Moving across several deadlines processes them chronologically, breaking ties by increasing job ID. Expiry consumes the same retry budget as an explicit failure. A successful acknowledgement on the last attempt still completes the job.

The implementation favors small batches. A lookup by job ID uses binary search. Admission can move existing rows, and finding a worker scans the job table. A clock advance scans the table for each distinct deadline it crosses. The optional `valid()` audit can take quadratic time when most jobs are ready.

## What the contracts cover

The [transition functions](../src/lib.rt) use [AnTT predicates](../specs/Lib.antt) on one job at a time. They can also be imported directly when an application maintains its own storage.

| Function | Contract |
| --- | --- |
| `fresh` | Preserve the supplied ID and start ready, with zero attempts, worker and deadline. |
| `grant` | Succeed exactly for a ready job with an available nonzero worker, remaining budget and a positive representable lease. Increment the attempt once and set the exact owner and deadline. |
| `authorizes` | Require a leased job, an exact match on ID, worker, attempt and deadline, and a tick strictly below the deadline. |
| `settle` | Accept exactly the authorized receipts. Keep ID and attempt, clear ownership and select completion, retry or dead letter. |
| `expire` | Release a leased job exactly when due, preserving its ID and attempt and clearing ownership. |
| `after_failure` | Return `Ready` below the limit and `Dead` at or beyond it. |

The contracts on `grant`, `settle` and `expire` require the **entire job** to stay unchanged after rejection. Callers of these low-level functions supply the worker's busy flag, clock, limits and records. Use `Queue` for a consistent owner of those values.

The [collection code](../src/queue.rt) composes these transitions in Rattle's Rust dialect. FIFO order, ID lookup, detection of busy workers, expiration scheduling and accounting across jobs rely on implementation and runtime checks. The [simulator tests](simulator.md) enumerate all 50,625 four-command histories over the demo's 15 commands. That bounded check makes no claim about longer histories.

### Try breaking the deadline rule

Use a disposable checkout beside `rattle-bytes`, `rattle-parse` and `rattle-cli` as in the [simulator setup](simulator.md). First build the original library from the queue repository root.

```sh
bazel build --override_module="rattle=$RATTLE_HOME/rattle" //:rattle_queue
```

Change only the last comparison in [`authorizes`](../src/lib.rt#L82). Keep the contract and the `owns` predicate unchanged, then rerun the same build.

```diff
-        now < job.deadline
+        now <= job.deadline
```

The original built successfully. Rattle rejected the edit at `authorizes-returns` with “The hypotheses hold, and the goal fails”. Its witness set both `now` and `job.deadline` to 0. At equality the edited function accepts a matching receipt while the contract forbids it. This witness concerns a single job passed directly to `authorizes`. A queue created through the public API cannot issue a lease with deadline 0.

## Cross-check the implementation locally

The portable check uses Python 3 and a Rust compiler supporting edition 2024. From the repository root run

```sh
python3 -B scripts/portable.py
```

The [driver](../scripts/portable.py) removes Rattle annotations in a temporary directory and uses `rustc` with overflow checks enabled. It runs the external example and this guide's shorter snippet, then compares the executable bodies with a [separate queue model](../scripts/model.rs). That model assigns sequence numbers to waiting jobs and sorts active leases by expiration. The library maintains a FIFO and advances one deadline at a time.

- 74,304 transition checks cover selected counter boundaries, all four phases and all 16 combinations of matching or mismatched receipt fields. Some inputs deliberately describe states that `Queue` itself cannot produce.
- Boundary cases include a full 255 workers, 255 immediate attempts and the last representable clock tick.
- 300 deterministic schedules of 300 operations each compare return values, clock, job records, FIFO order and ownership after every operation.

The portable suite samples behavior and never checks any Rattle proof. Use the Bazel build above for native verification.

## Failure model

- One owner serializes queue operations. Killing a worker leaves its lease intact until the deadline. The application tracks worker availability and advances time.
- A receipt identifies a delivery within **one queue lifetime**. Fields are public and predictable. Authenticate callers separately. Never fetch a fresh receipt on behalf of an old acknowledgement.
- Keep payloads outside the queue, keyed by job ID. Terminal rows stay in memory to prevent ID reuse. Restarting loses all queue state. Independent queues can issue identical receipts.
- A worker may complete an external write and then disappear before acknowledging it. A retry may repeat that write. Use durable deduplication or an idempotent operation when effects matter.
- Logical time never wraps. Near `u32::MAX`, a ready job can outlive the last representable lease deadline. Plan an application boundary before that point.
