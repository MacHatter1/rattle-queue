"""Two processes, one ticket. Only the coordinator can publish a result."""
import argparse
import difflib
import hashlib
import json
import os
from pathlib import Path
import select
import shutil
import signal
import subprocess
import sys
import tempfile

from worker import HERE, MODEL, patched, test

FIXTURE = HERE / "fixture"


def require(ok, reason):
    if not ok:
        raise RuntimeError(reason)


class Gate:
    """This tiny single-writer log reconstructs the same queue on each call."""

    def __init__(self, binary):
        self.binary = Path(binary).resolve()
        self.events = []
        self.states = []

    def apply(self, event):
        events = self.events + [event]
        output = subprocess.check_output([self.binary, *events], text=True, timeout=30)
        states = [json.loads(line) for line in output.splitlines()]
        require(len(states) == len(events) and states[:-1] == self.states, "Queue history diverged")
        self.events, self.states = events, states
        print(f"{event:18} {states[-1]}", flush=True)
        return states[-1]

    def claim(self, worker):
        s = self.apply(f"claim:{worker}")
        require(s["accepted"] is True and s["phase"] == "leased" and s["worker"] == worker,
                "Claim failed")
        return ":".join(str(s[f]) for f in ("job", "worker", "attempt", "deadline"))


def candidate(run, who, mode, ticket, processes):
    folder = run / who
    shutil.copytree(FIXTURE, folder, ignore=shutil.ignore_patterns("__pycache__"))
    p = subprocess.Popen([sys.executable, "-B", HERE / "worker.py", who, mode, ticket],
                         cwd=folder, stdin=subprocess.PIPE, stdout=subprocess.PIPE, text=True)
    processes.append(p)
    require(select.select([p.stdout], [], [], 180)[0], f"{who} timed out")
    require(p.stdout.readline().strip() == "prepared", f"{who} failed to prepare a patch")
    return p


def receive(run, who, process, ticket):
    message, _ = process.communicate("send\n", timeout=20)
    require(process.returncode == 0, "Worker failed")
    payload = json.loads(message)
    require(payload["receipt"] == ticket, "Worker submitted a different lease")
    # Rebuild the patch from the restricted proposal, then independently retest it.
    folder = run / who
    session = json.loads((folder / "session.json").read_text())
    original = (FIXTURE / "shipping.py").read_text()
    src = patched(original, session["turns"][-1]["response"])
    diff = "".join(difflib.unified_diff(original.splitlines(True), src.splitlines(True),
                                         "a/shipping.py", "b/shipping.py"))
    require(payload["patch"] == diff, "Unrecognized patch")
    check = run / ("review-" + who)
    check.mkdir()
    (check / "shipping.py").write_text(src)
    shutil.copyfile(FIXTURE / "test_shipping.py", check / "test_shipping.py")
    ok, log = test(check)
    (check / "tests.log").write_text(log)
    require(ok, "Independent tests failed")
    return {"worker": who, "receipt": ticket, "tests": 5, "patch": diff,
            "sha256": hashlib.sha256(src.encode()).hexdigest()}


def execute(run, gate, mode, processes):
    ok, log = test(FIXTURE)
    (run / "baseline.log").write_text(log)
    require(not ok and "FAIL: test_threshold" in log and "failures=1)" in log, "Unexpected baseline")
    a = gate.claim(1)
    first = candidate(run, "A", mode, a, processes)
    # Inject the outage after tests but before delivery. Wait for an actual OS stop.
    first.send_signal(signal.SIGSTOP)
    _, status = os.waitpid(first.pid, os.WUNTRACED)
    require(os.WIFSTOPPED(status), "Worker A did not stop")
    print("Agent A suspended before delivery", flush=True)
    for _ in range(3):
        gate.apply("tick")
    require(gate.states[-1]["phase"] == "ready", "Lease failed to expire")
    b = gate.claim(2)
    active = gate.states[-1]
    second = candidate(run, "B", mode, b, processes)
    first.send_signal(signal.SIGCONT)
    print("Agent A resumed", flush=True)

    def submit(who, process, receipt):
        result = receive(run, who, process, receipt)
        state = gate.apply("ack:" + result["receipt"])
        require(isinstance(state["accepted"], bool), "Invalid gate decision")
        result["accepted"] = state["accepted"]
        return result, state

    stale, state = submit("A", first, a)
    require(state == dict(active, accepted=False), "Stale submission did not preserve B's lease")
    winner, state = submit("B", second, b)
    require(state == dict(active, phase="done", worker=0, deadline=0), "Final completion failed")

    # Publish only after the gate rejected A and completed B's exact attempt.
    with (run / "accepted.patch").open("x") as f:
        f.write(winner["patch"])
    (run / "owner.txt").write_text(winner["worker"] + "\n")
    report = {"mode": mode, "model": MODEL[0], "revision": MODEL[1],
              "baseline": "test_threshold", "events": gate.events,
              "states": gate.states, "results": [stale, winner]}
    (run / "result.json").write_text(json.dumps(report, indent=2) + "\n")
    return report


def run_demo(root, binary, mode):
    root.mkdir(parents=True, exist_ok=True)
    run = Path(tempfile.mkdtemp(prefix="ticket-101-", dir=root)).resolve()
    print("Run directory", run, flush=True)
    processes = []
    try:
        execute(run, Gate(binary), mode, processes)
        print("Agent A rejected. Agent B accepted.", run / "accepted.patch")
        return run
    finally:
        for p in processes:
            if p.poll() is None:
                p.kill()
            p.wait()
            p.stdin.close()
            p.stdout.close()


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--live", action="store_true", help="Use the locally cached MLX model")
    parser.add_argument("--gate", type=Path, default=HERE / "agent_gate")
    parser.add_argument("--out", type=Path, default=HERE / "runs")
    args = parser.parse_args()
    run_demo(args.out, args.gate, "live" if args.live else "recorded")
