#!/usr/bin/env python3
"""Replay the simulator, check every preset row and optionally export the demo fixture."""

import argparse
from copy import deepcopy
import json
import os
from pathlib import Path
import subprocess

PRESETS = {
    "crash": "C1 C2 K1 A2 E C2 A2 C2 S101 A2",
    "retry": "C1 F1 C1 A1 C1 A1 C1 F1 C2 F2 S101",
    "expiry": "C1 T T T A1 C2 C1 E S101",
    "clean": "C1 C2 A1 A2 C1 A1",
}


def expected(words, ids=(101, 102, 103)):
    """Independent ledger for the short test scripts. No token implementation.

    A replay must always fail because it uses a released receipt. We check that
    outcome here. The native tests also inspect the actual saved receipts.
    """
    tick, online, ready = 0, [True, True], list(ids)
    jobs = {i: dict(id=i, phase="ready", attempt=0, worker=0, deadline=0)
            for i in sorted(ids)}
    rows = []

    def record(word, accepted):
        rows.append(deepcopy(dict(command=word, accepted=accepted, tick=tick,
                                  online=online, ready=ready, jobs=list(jobs.values()))))

    def release(job, done=False):
        state = "done" if done else ("dead" if job["attempt"] == 3 else "ready")
        job.update(phase=state, worker=0, deadline=0)
        if state == "ready":
            ready.append(job["id"])

    record("", True)
    for word in words:
        op, ok = word[0], False
        if op in ("T", "E"):
            times = [j["deadline"] for j in jobs.values() if j["worker"]]
            if op == "T" or times:
                tick = tick + 1 if op == "T" else min(times)
                for job in jobs.values():
                    if job["worker"] and job["deadline"] <= tick:
                        release(job)
                ok = True
        elif op != "S":
            worker = int(word[1:])
            active = next((j for j in jobs.values() if j["worker"] == worker), None)
            if op in ("R", "K"):
                ok = online[worker - 1] != (op == "R")
                online[worker - 1] = op == "R"
            elif online[worker - 1]:
                if op == "C" and ready and active is None:
                    job = jobs[ready.pop(0)]
                    job.update(phase="leased", attempt=job["attempt"] + 1,
                               worker=worker, deadline=tick + 3)
                    ok = True
                elif op in ("A", "F") and active is not None:
                    release(active, done=(op == "A"))
                    ok = True
        record(word, ok)
    return rows


def invoke(binary, *args, error=None):
    run = subprocess.run([binary, *args], capture_output=True, timeout=15)
    if error is None:
        if run.returncode or run.stderr:
            raise AssertionError(f"{args} failed ({run.returncode}): {run.stderr!r}")
    elif run.returncode != 1 or run.stdout or error.encode() not in run.stderr:
        raise AssertionError(f"{args} expected error {error!r}, got {run!r}")
    return run.stdout


def compact(data):
    return json.dumps(data, separators=(",", ":"), allow_nan=False).encode("ascii")


def validate(binary, args, words, ids=(101, 102, 103)):
    output = invoke(binary, *args)
    observed = json.loads(output)
    ledger = expected(words, ids)
    if output != compact(ledger) + b"\n":
        for index, (got, want) in enumerate(zip(observed, ledger)):
            if compact(got) != compact(want):
                raise AssertionError(f"{args}, step {index}: expected {want}, observed {got}")
        raise AssertionError(f"{args}: trace length, field order or JSON encoding changed")
    return observed


def check_byte_ids(binary):
    """Exercise every byte ID in each FIFO position, including decimal replay."""
    for first in range(256):
        ids = (first, (first + 85) % 256, (first + 170) % 256)
        packet = bytes([68, 81, 1, 0, 3, *ids]).hex()
        words = ["C1", "C2", "E", "C1", "F1"]
        for job in sorted(ids[:2]) + [ids[2]]:
            words.extend(["C1", f"S{job}", "A1", f"S{job}"])
        validate(binary, ["--trace", "--jobs", packet, *words], words, ids)
    print("256 packets passed with every byte ID in each of the three FIFO positions")


def verify(binary, *, check=None, write=None, all_ids=False):
    binary = Path(binary).resolve()
    traces = {}
    for name, script in PRESETS.items():
        words = script.split()
        traces[name] = validate(binary, ["--trace", "--scenario", name], words)
        validate(binary, ["--trace", *words], words)

    validate(binary, ["--trace"], PRESETS["crash"].split())
    validate(binary, ["-tsretry"], PRESETS["retry"].split())
    validate(binary, ["-t", "--scenario=clean"], PRESETS["clean"].split())
    custom = "R1 E C1 C1 K1 K1 A1 T R1 A1 S101 C2 T C1 E S102 T S103".split()
    validate(binary, ["-t", "--", *custom], custom)
    # Same job, same worker, same tick and therefore the same deadline.
    # Only the attempt number can distinguish these two receipts.
    same_owner = "C1 F1 C1 A1 C1 A1 C1 S101 A1 S101".split()
    validate(binary, ["--trace", *same_owner], same_owner)
    # Both workers disappear. Expiry, recovery and a final attempt all
    # run through the public CLI without a synthetic clock or saved lease.
    recovery = "C1 C2 K1 K2 E R1 R2 C1 A1 C2 F2 C2 A2 C1 E S101 C2".split()
    validate(binary, ["--trace", *recovery], recovery)
    # Packet order determines the FIFO. Ties at expiry use numeric ID order.
    tied = "C1 C2 E S103 C2 S101".split()
    validate(binary, ["--jobs=4451010003676566", "-t", *tied], tied, (103, 101, 102))
    edges = "C2 F2 C1 A1 C2 E S0 S255 S10 C1 S0 A1".split()
    validate(binary, ["-t", "-j", "445101000300Ff0a", *edges], edges, (0, 255, 10))
    if b"--jobs" not in invoke(binary, "--help"):
        raise AssertionError("help does not document the packet option")
    if b"S101 rejected" not in invoke(binary):
        raise AssertionError("the default text replay should show a rejected stale ack")

    invalid = [
        (["--unknown"], "unknown option"),
        (["--trace=yes"], "flag does not accept a value"),
        (["-s"], "missing value"),
        (["--scenario", "unknown"], "unknown scenario"),
        (["-s", "crash", "-s", "retry"], "at most once"),
        (["--scenario", "clean", "C1"], "either"),
        (["--jobs", "4451010003656667", "-j", "4451010003676566"], "at most once"),
    ]
    invalid.extend((["--jobs", packet], "invalid jobs packet") for packet in (
        "44510100036566", "445101000365666700", "4451010003656665",
        "445101000365666Z", "4451010300656667", "4442010003656667", "4451000003656667",
    ))
    invalid.extend((["C1", "T", bad], "invalid command at position 3") for bad in (
        "", "C0", "A3", "T1", "E ", "S01", "S256", "S１２", 'S1"', "K1\n",
    ))
    if os.name == "posix":
        invalid.append((["C1", b"\xff"], "expected UTF-8 text"))
    for args, error in invalid:
        invoke(binary, "--trace", *args, error=error)
    if all_ids:
        check_byte_ids(binary)

    # Export only rows obtained from the supplied executable after all checks.
    # Keep the browser fixture readable independently of the compact CLI protocol.
    recording = json.dumps(traces, indent=2, allow_nan=False).encode("ascii")
    data = b"globalThis.QUEUE_TRACES = " + recording + b";\n"
    if check is not None and check.read_bytes() != data:
        raise AssertionError(f"{check} differs from the simulator replay")
    if write is not None:
        write.write_bytes(data)
    count = sum(map(len, traces.values()))
    print(f"{len(traces)} presets, {count} preset snapshots, custom scripts and "
          f"{len(invalid)} invalid invocations passed")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("binary", type=Path, help="path to the compiled diamondback simulator")
    parser.add_argument("--all-ids", action="store_true", help="exercise 256 more packet scripts")
    mode = parser.add_mutually_exclusive_group()
    mode.add_argument("--write", type=Path, help="write a new browser fixture after all checks")
    mode.add_argument("--check", type=Path, help="require a byte-for-byte match to this fixture")
    args = parser.parse_args()
    verify(args.binary, check=args.check, write=args.write, all_ids=args.all_ids)


if __name__ == "__main__":
    main()
