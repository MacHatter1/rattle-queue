# Two agents. One fix.

A $50 order should get free shipping. The checkout code charges for it anyway. Two local AI workers independently wrote the same patch.

```diff
-    return subtotal_cents > 5000
+    return subtotal_cents >= 5000
```

Both passed five tests. **Only B’s completion counted.** The deciding factor was the receipt that came back with the patch.

[**Play the interactive demo on GitHub Pages ↗**](https://machatter1.github.io/rattle-queue/examples/agents/replay.html) or open [replay.html](replay.html) from the checkout. Press **Play**, or walk through the handoff one step at a time. At **Reconnect A**, look at the receipt table. Switch to **Earlier · tick 2** to see how the outcome changes. The page reads captured native results offline. It runs neither the models nor the Rattle verifier.

## Run the handoff without model downloads

From the root of the Diamondback repository, use macOS or Linux, Python 3.10+ and a Rust compiler supporting edition 2024.

```sh
python3 -B examples/agents/portable.py
python3 -B examples/agents/run.py
python3 -B examples/agents/test_handoff.py -v
python3 -B examples/agents/replay.py --check
```

The default run reuses the two recorded model answers. It creates new worker processes, prepares and tests the patches, suspends and resumes A, and sends each receipt to the compiled gate. The portable build uses Diamondback’s executable Rust bodies with Rattle annotations stripped. It checks no proofs.

Every run prints a fresh directory under `examples/agents/runs/`. Compare `A/change.patch` with `B/change.patch`. Check `owner.txt` for the worker that supplied `accepted.patch`. The per-worker directories include model transcripts and test logs. The coordinator retests each proposed change in a fresh review directory with the original tests. No changes are applied to your checkout.

## Run with native Rattle

Use the [Linux toolchain](../../docs/toolchain.md) and the same sibling checkouts as the [simulator](../../docs/simulator.md#build-the-native-driver). From the queue repository root, with `RATTLE_HOME` set to the parent of the Rattle module directory, run

```sh
bazel build --override_module="rattle=$RATTLE_HOME/rattle" //examples/agents:agent_gate
export AGENT_GATE="$PWD/bazel-bin/examples/agents/agent_gate"
python3 -B examples/agents/run.py --gate "$AGENT_GATE"
python3 -B examples/agents/test_handoff.py -v
```

The [gate](src/main.rt) imports the repository’s queue library. Each call replays the single coordinator’s event log through a fresh queue. This keeps the example small and lets you reproduce a decision using just its prefix. The Python coordinator checks that earlier decisions stay the same.

```sh
"$AGENT_GATE" claim:1 tick tick tick claim:2 ack:101:1:1:3 ack:101:2:2:6
"$AGENT_GATE" claim:1 tick tick ack:101:1:1:3 claim:2
```

| When A responds | Receipt | Native decision | What happens next |
| --- | --- | --- | --- |
| Tick 2, before expiry | 101:1:1:3 | Accepted | B cannot claim a completed ticket |
| Tick 3, after reassignment | 101:1:1:3 | Rejected | Attempt 2 stays leased to B |
| B responds at tick 3 | 101:2:2:6 | Accepted | B’s patch becomes the output |

The first line of the table is a separate [queue-only run](recorded/early.jsonl). The other two lines are from the [two-worker run](recorded/result.json). The receipt fields are job, worker, attempt and exclusive deadline. A separate regression test also checks rejection at the deadline before reassignment.

## Generate fresh patches

The captured run used two independent instances of [Llama 3.2 3B Instruct, MLX 4-bit](https://huggingface.co/mlx-community/Llama-3.2-3B-Instruct-4bit/tree/7f0dc925e0d0afb0322d96f9255cfddf2ba5636e) on Apple silicon. Both used MLX LM 0.32.2, greedy decoding, seed 101, a 96-token limit per turn and at most three turns. Both solved this fixture on their first turn. [A’s prompt and reply](recorded/A.json) and [B’s prompt and reply](recorded/B.json) are available for inspection.

For local inference, use Apple silicon and a Python environment with MLX LM. If you need the model, review its license and download the pinned snapshot first. The following setup requires network access during installation and download. Inference uses the local cache.

```sh
python3 -m venv .venv
. .venv/bin/activate
python -m pip install mlx-lm==0.32.2
hf download mlx-community/Llama-3.2-3B-Instruct-4bit --revision 7f0dc925e0d0afb0322d96f9255cfddf2ba5636e
python -B examples/agents/portable.py
python -B examples/agents/run.py --live
```

The recorded run used a Mac coordinator with a local wrapper invoking the Linux Rattle binary through `--gate`. The wrapper forwards event arguments and returns the program’s JSON lines unchanged. The portable gate works directly on the Mac. Fresh generation can fail. In an early prompt trial the 1B variant reversed the comparison and failed tests. Both workers in the included run use the same 3B model.

## What actually failed

1. The [baseline](recorded/baseline.log) fails only at 5,000 cents. A edits its own copy and passes [five tests](recorded/A.log).
2. The coordinator stops A with POSIX `SIGSTOP` before it can deliver its answer and waits for confirmation. Three explicit logical ticks expire its lease.
3. B claims attempt 2 in another directory and passes [the same tests](recorded/B.log). The coordinator resumes A with `SIGCONT` and requests A’s result first.
4. A’s original receipt fails. B’s succeeds. The coordinator writes the [accepted patch](recorded/accepted.patch) once. [The owner record](recorded/owner.txt) distinguishes the two identical fixes.

## Boundaries

This is a controlled process outage and a single-writer, in-memory example. There is no wall-clock timeout or real network partition. Each worker can propose one integer comparison. Only an allowlisted expression is inserted into the trusted fixture. Local processes share an OS user and are not a security boundary.

Rattle checks [per-job contracts](../../docs/core.md#what-the-contracts-cover), including receipt authorization and preservation of a rejected job. The demo tests the Python coordinator, FIFO behavior and shipping fix at runtime. Receipts are identifiers, not credentials. A production service needs authenticated workers, trusted storage and atomic or idempotent publication. A crash between acknowledging the job and writing the file could lose the output. Nothing here guarantees exactly-once external effects.
