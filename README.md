# <img src="docs/icon.svg" width="42" alt=""> Diamondback · Rattle Queue

**Kill a worker halfway through a job. Give the job to someone else. What happens when the first worker says “done”?**

Diamondback is a native [Rattle](https://github.com/anthropics/rattle) library for small, in-memory work queues. Each delivery has its own receipt. Workers can fail, leases can expire and late acknowledgements can arrive. A stale receipt cannot complete a later attempt.

**[Try to break it ↗](https://machatter1.github.io/rattle-queue/)** &nbsp;·&nbsp; **[Two AI agents, one fix ↗](https://machatter1.github.io/rattle-queue/examples/agents/replay.html)** &nbsp;·&nbsp; [Exhaust the retries](https://machatter1.github.io/rattle-queue/#retry/10) &nbsp;·&nbsp; [Import the queue](#import-diamondback)

[![Two workers sort parcels. The first crashes, its lease expires and a stale acknowledgement is blocked while the second holds a new lease.](docs/demo.gif)](https://machatter1.github.io/rattle-queue/)

## Two AI agents. One fix.

A checkout charged shipping on orders of exactly $50. Two independent workers running Llama 3.2 3B made the same one-character fix. **Both passed all five tests. Only one could close the ticket.**

[![Agent A’s late result is rejected while Agent B holds the lease for checkout bug 101](docs/agents.png)](https://machatter1.github.io/rattle-queue/examples/agents/replay.html)

[**Play the interactive handoff ↗**](https://machatter1.github.io/rattle-queue/examples/agents/replay.html) · [Run it locally](examples/agents/README.md) · [Inspect the native decisions](examples/agents/recorded/result.json)

We suspended A before it could report success. At tick 3 its lease expired and B took over. When A resumed, Diamondback rejected its old receipt and accepted B’s. Select **Earlier · tick 2** in the replay to see A finish before the deadline and prevent reassignment.

The browser replays recorded queue decisions. The [local example](examples/agents/README.md) runs two worker processes with saved model replies or fresh local inference. The coordinator saves one accepted patch. It does not commit or deploy code.

## Break it in the browser

Open the [control room](https://machatter1.github.io/rattle-queue/) or open [index.html](index.html) offline. Press **Play** for the guided replay, or use the controls yourself.

1. **Kill worker** while Worker 1 holds job 101. Killing the worker leaves its lease intact.
2. Select **Worker 2**, then **Complete** and **Expire lease**. Job 101 goes to the tail behind 103.
3. **Claim next**, **Complete**, then **Claim next**. Worker 2 gets job 101 on attempt 2.
4. **Replay stale ACK**. The receipt from attempt 1 fails. Press **Complete** to see the current owner succeed.

Pause, rewind to any event and try a different action. Select a job to inspect its history. Open **Share replay** to copy a link or download the full state history as JSON. [Read the control room guide](docs/demo.md).

The browser runs a JavaScript model. It compares each matching prefix against [recorded native results](web/traces.js). Custom branches outside those recordings show **Free play**. The browser performs five runtime checks and never runs the proof checker.

## The tricky case

Even the same worker can reclaim a job with the same deadline. Here the clock never advances. Only the attempt number changes.

```rust
#![dialect(Rust)]

use rattle_queue::{Phase, Queue};

fn main() {
    let mut q = Queue::with_limits(3, 2).unwrap();
    assert!(q.enqueue(101));

    let original = q.claim(1).unwrap();
    assert!(q.fail(original));
    let retry = q.claim(1).unwrap();

    assert_eq!(original.deadline, retry.deadline);
    assert_eq!(retry.attempt, 2);
    assert!(!q.ack(original));
    assert!(q.ack(retry));
    assert_eq!(q.job(101).unwrap().phase, Phase::Done);
    assert!(q.valid());
}
```

A receipt names the job, worker, attempt and exclusive deadline. Diamondback checks all four fields and requires a tick strictly before the deadline. The low-level [authorization contract](src/lib.rt#L73) states this as an equivalence. In a disposable checkout we changed only `now < job.deadline` to `now <= job.deadline`. **Rattle rejected the build.** [Reproduce that proof failure](docs/core.md#try-breaking-the-deadline-rule).

## Import Diamondback

Use a trusted x86-64 Linux environment with AVX2, GCC, Bazel 9.3.1 and the [pinned Rattle toolchain](docs/toolchain.md). Set `RATTLE_HOME` to the directory containing `rattle/MODULE.bazel`. In an empty directory run

```sh
git clone https://github.com/MacHatter1/rattle-queue.git
cp -R rattle-queue/examples/consumer lease-example
cd lease-example
bazel build --override_module="rattle=$RATTLE_HOME/rattle" //:lease_example @rattle_queue//:rattle_queue
./bazel-bin/lease_example
```

The example prints `job 101 completed on attempt 2. Stale receipt rejected.` It copies only [the application](examples/consumer). The public library is imported from the sibling checkout. **No companion packages are required to import the queue.**

For your own app, add the following in `MODULE.bazel`. Keep one declaration of `rattle`.

```python
bazel_dep(name = "rattle")
bazel_dep(name = "rattle_queue", version = "0.1.1")
local_path_override(module_name = "rattle_queue", path = "../rattle-queue")
```

Add `"@rattle_queue//:rattle_queue"` to your binary’s `deps` alongside `"@rattle//library/std"`. Import `Queue`, `Lease` and `Phase` as needed. [See the complete BUILD file](examples/consumer/BUILD.bazel) and [API guide](docs/core.md#queue-operations).

## Run the native control room

The simulator brings together three other native libraries. [Krait](https://github.com/MacHatter1/rattle-bytes) reads binary job packets. [Ribbon](https://github.com/MacHatter1/rattle-parse) decodes commands and hexadecimal bytes. [Coachwhip](https://github.com/MacHatter1/rattle-cli) separates simulator options from event words.

Start beside the `rattle-queue` checkout with the same toolchain.

```sh
git clone https://github.com/MacHatter1/rattle-bytes.git
git clone https://github.com/MacHatter1/rattle-parse.git
git clone https://github.com/MacHatter1/rattle-cli.git
cd rattle-queue
bazel build --override_module="rattle=$RATTLE_HOME/rattle" \
  //:rattle_queue //simulator:diamondback //tests:failure_tests
bazel-bin/simulator/diamondback --scenario crash
bazel-bin/simulator/diamondback --trace C1 C2 K1 A2 E C2 A2 C2 S101 A2
```

See the [event vocabulary and packet format](docs/simulator.md). For an exact replay use the sibling revisions pinned in [CI](.github/workflows/check.yml).

## What the evidence covers

| Evidence | Scope |
| --- | --- |
| **Rattle proofs** | Seven [per-job functions](src/lib.rt) specify admission state, grant, receipt construction, owner checks, settlement, expiry and retry routing. Receipt construction and authorization share the same four-field predicate. Rejected transitions preserve the full job. |
| **Exhaustive bounded tests** | All 50,625 four-command histories over the simulator’s 15 commands. The 202,500 steps include repeated prefixes. The checks cover accounting, exclusive leases, retries, rejection and terminal jobs. |
| **Native replay** | Four scenarios with 40 recorded snapshots, 256 additional job packets covering every byte ID in each FIFO position, custom scripts and 25 invalid invocations. |
| **Sampled comparisons** | 256 seeded histories of 64 events each. All 16,640 snapshots, including initial states, matched the native simulator. 99 histories ended with at least one dead-letter job. |
| **Portable checks** | Rust replay against a separate model, including 74,304 transition checks, 90,000 randomized operations and three schedules with 255 workers. These checks omit Rattle proof syntax. |

After the native build above, use Python 3.10+ and Node.js 24+ to replay the evidence.

```sh
bazel-bin/tests/failure_tests
python3 -B tests/replay.py bazel-bin/simulator/diamondback --all-ids --check web/traces.js
node scripts/crosscheck.cjs
npm test
```

With a Rust compiler supporting edition 2024, run `python3 -B scripts/portable.py` and `python3 -B tests/portable.py --all-ids --check web/traces.js` for the portable checks. [Run the browser suite](docs/demo.md#run-the-browser-tests) to test the controls, evidence labels, mobile layouts and accessibility.

## Failure model

One owner serializes operations in memory. Time advances explicitly. A failed or expired delivery returns to the FIFO tail unless it exhausted its attempts. Completed and dead-letter IDs are retained. Restarting loses the queue. The [collection](src/queue.rt), scheduling across jobs, simulator and external I/O rely on tests.

**An acknowledgement does not guarantee exactly-once external effects.** A worker can make a payment or write a file and then crash before acknowledging it. Use idempotent operations or durable deduplication. Receipts identify attempts within one queue lifetime and do not authenticate a caller. [Read the limits](docs/core.md#failure-model).

An independent community project under the [MIT license](LICENSE). Rattle is a research preview. Use trusted code, tools and private proof caches.

---

[Three-step tour](https://machatter1.github.io/rattle-arcade/guide/#queue/1) · [Rattle Field Guide](https://machatter1.github.io/rattle-arcade/guide/)
