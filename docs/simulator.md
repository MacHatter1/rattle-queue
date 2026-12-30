# Reproduce a lost worker

Worker 1 claims job 101 and disappears. Worker 2 finishes the other jobs and picks up 101. Now deliver worker 1's old acknowledgement. Can it finish worker 2's job?

## Build the native driver

Use x86-64 Linux with AVX2, GCC, Bazel 9.3.1 and a built [Rattle checkout at 3237c14](https://github.com/anthropics/rattle/tree/3237c1496bb7566637d2bacf51c67d8c984d4e56). Set `RATTLE_HOME` to the absolute directory containing `rattle/MODULE.bazel`. Start with an empty working directory.

```sh
git clone https://github.com/MacHatter1/rattle-queue.git
git clone https://github.com/MacHatter1/rattle-cli.git
git clone https://github.com/MacHatter1/rattle-parse.git
git clone https://github.com/MacHatter1/rattle-bytes.git
cd rattle-queue
bazel build --override_module="rattle=$RATTLE_HOME/rattle" \
  //:rattle_queue //simulator:diamondback //tests:failure_tests
bazel-bin/simulator/diamondback --scenario crash
```

[The module](../MODULE.bazel) uses sibling checkouts for the simulator's dependencies. A project that only [imports the queue](core.md) can skip all three companion repositories.

The last three lines of the crash replay show the rejected acknowledgement and the one that succeeds.

```text
tick 3  C2 ok  | worker 1 offline | 101 leased W2 #2 until 6 | 102 done | 103 done | ready
tick 3  S101 rejected  | worker 1 offline | 101 leased W2 #2 until 6 | 102 done | 103 done | ready
tick 3  A2 ok  | worker 1 offline | 101 done | 102 done | 103 done | ready
```

At tick 3, job 101 belongs to worker 2 on attempt 2. The old receipt names worker 1, attempt 1 and deadline 3. Its rejection leaves the newer lease intact. Only the current owner completes the job.

## Write a failure script

```sh
bazel-bin/simulator/diamondback C1 C2 K1 A2 E C2 A2 C2 S101 A2
bazel-bin/simulator/diamondback --trace C1 K1 T T T A1 R1 C1
bazel-bin/simulator/diamondback -t -s retry
```

Each invocation starts with two workers online, jobs 101, 102 and 103 ready in that order, and the clock at zero. The default lease lasts three ticks. Each job has three attempts, including the first claim. Commands are case-sensitive.

| Command | Effect |
| --- | --- |
| `C1`, `C2` | Claim the first ready job for an online, idle worker. A successful claim consumes one attempt. |
| `K1`, `K2` | Take a worker offline. Its lease remains active until expiry. |
| `R1`, `R2` | Bring a worker back online. A worker returning before expiry can finish its current lease. |
| `A1`, `A2` | Acknowledge the online worker's current lease. |
| `F1`, `F2` | Fail that lease. Requeue the job at the tail or park it in `dead` after the last attempt. |
| `T` | Advance one tick and expire due leases. Receipt validity ends exactly at the deadline. |
| `E` | Jump to the earliest outstanding deadline. Simultaneous expirations rejoin the FIFO in increasing job ID order. With no leases, reject the jump. |
| `S101` | Resend job 101's most recently released receipt, including one already acknowledged. Use any decimal byte ID without leading zeroes. An absent receipt is rejected. |

Time advances only on `T` and `E`. Expiry spends the same attempt budget as an explicit failure. The queue retains terminal records. Commands never implicitly dispatch or revive a job.

### Is the attempt number necessary?

```sh
bazel-bin/simulator/diamondback C1 F1 C1 A1 C1 A1 C1 S101 A1 S101
```

Here the clock stays at zero. Worker 1 fails job 101, completes the other two jobs and immediately claims 101 again. Both receipts say **job 101, worker 1, deadline 3**. Only the attempt number distinguishes them. The first `S101` tests the stale receipt during attempt 2. After `A1` succeeds, the final `S101` tests a duplicate acknowledgement. Both replays must fail.

### Built-in scripts

Choose a script with `--scenario NAME` or supply positional commands. Both routes use [the same event handler](../simulator/protocol/src/lib.rt).

| Preset | What to inspect |
| --- | --- |
| `crash` (default) | A delayed receipt arrives during another worker's attempt. |
| `retry` | The third failure of job 101 parks it in the dead-letter state. |
| `expiry` | An acknowledgement at the deadline fails. Two later leases expire together. |
| `clean` | All three jobs finish on their first attempt at tick zero. |

## Replace the job packet

```sh
bazel-bin/simulator/diamondback --jobs 4451010003676566 C1 C2 E
```

The first claim is job 103. The second is 101. Both expire at tick 3, leaving the ready order **102, 101, 103**. This separates packet order, existing ready work and the tie-break for simultaneous expirations.

The [command-line program](../simulator/src/main.rt) uses **Coachwhip** (`rattle_cli`) for options and operands. The [protocol library](../simulator/protocol/BUILD.bazel) uses **Ribbon** (`rattle_parse`) to decode complete event words and hexadecimal bytes. **Krait** (`rattle_bytes`) reads the resulting eight-byte packet with a cursor.

| Offset | Default hex | Field |
| --- | --- | --- |
| 0–1 | `44 51` | ASCII `DQ` |
| 2 | `01` | Format version |
| 3–4 | `00 03` | Big-endian job count, fixed at three |
| 5–7 | `65 66 67` | Three distinct unsigned byte IDs in admission order |

Supply exactly 16 hexadecimal characters without spaces or a prefix. Custom packets change only the admitted IDs. A preset's literal `S101` still targets 101. The browser presets use the default packet.

## Check the evidence

```sh
bazel-bin/tests/failure_tests
python3 -B tests/replay.py bazel-bin/simulator/diamondback --all-ids --check web/traces.js
```

- [Native runtime tests](../tests/src/main.rt) cover malformed records, identity mismatches, duplicate operations, exact deadlines, killed and restarted workers, the attempt limit, dead letters and clock overflow. They enumerate all 50,625 four-command histories over the 15 default commands. An independent ledger predicts the decision, clock, worker availability, ordered FIFO, job fields and saved receipts after each of the 202,500 steps, including repeated prefixes. It also checks the exact receipt submitted to the queue for each acknowledgement. A longer script covers simultaneous expiry, reassignment and receipt replacement with IDs 0 and 255.
- [The process tests](../tests/replay.py) compare all 40 preset snapshots and additional scripts against an independent Python ledger. They check that a named preset and its explicit command sequence emit identical JSON. They also check exit codes, standard error and empty standard output on malformed inputs. The optional `--all-ids` pass places every byte ID in each FIFO position across 256 packets and exercises stale and duplicate decimal replay commands.
- [Rattle contracts](core.md#what-the-contracts-cover) cover the per-job transitions. The simulator, command loop and cross-job checks rely on executable tests. A bounded replay cannot establish correctness for arbitrary histories.

For a portable replay with Python 3.10+ and Rust 2024, run `python3 -B tests/portable.py --check web/traces.js` from the same four-checkout layout. It strips Rattle-only declarations in a temporary directory and compiles each crate separately with overflow checks. Only a native build exercises the Bazel dependencies and Rattle proofs.

## Trace format and regeneration

`--trace` emits a single JSON array followed by a newline. The initial row has `command: ""` and `accepted: true`. Each subsequent row describes the state **after** that command. A syntactically valid but refused command returns a row with `accepted: false` and leaves the process successful. A malformed option, packet or command exits with status 1 and writes a diagnostic to standard error before emitting any rows.

`online` lists workers 1 and 2 in order. `ready` is in FIFO order. `jobs` is sorted by numeric ID. Each job has `id`, `phase`, `attempt`, `worker` and absolute `deadline`. The last two fields are zero outside `leased`.

After an intentional protocol change, rebuild with Rattle and regenerate the [browser fixture](../web/traces.js) from that native binary.

```sh
python3 -B tests/replay.py bazel-bin/simulator/diamondback --write web/traces.js
python3 -B tests/replay.py bazel-bin/simulator/diamondback --check web/traces.js
```

The exporter writes only observed preset rows after all its checks succeed. The browser runs a local JavaScript simulation and compares matching histories with those records. A free-form trace outside the presets has no recorded native result.

**Failure boundary.** This is a single in-memory owner with serialized commands. A worker crash leaves queue memory intact. Restarting the queue itself loses the records. Receipts identify deliveries within one queue lifetime and are not authentication credentials. A worker may perform an external write and disappear before acknowledging it. Make such writes idempotent or deduplicate them durably.
