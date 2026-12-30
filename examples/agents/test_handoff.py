from contextlib import contextmanager, redirect_stdout
import io
import json
import os
from pathlib import Path
import shutil
import tempfile
import unittest
from unittest.mock import patch

from run import Gate, HERE, run_demo
from worker import checked_line, main as run_worker

BINARY = Path(os.environ.get("AGENT_GATE", HERE / "agent_gate")).resolve()
RECORD = HERE / "recorded"


@contextmanager
def worker_fixture(replies):
    original = Path.cwd()
    answers = iter(replies)
    with tempfile.TemporaryDirectory() as d:
        shutil.copytree(HERE / "fixture", d, dirs_exist_ok=True)
        os.chdir(d)
        try:
            with patch("worker.local_model", return_value=lambda _: next(answers)), \
                    patch("builtins.input", return_value="send"):
                yield
        finally:
            os.chdir(original)


class Handoff(unittest.TestCase):
    def setUp(self):
        self.out = redirect_stdout(io.StringIO())
        self.out.__enter__()
        self.addCleanup(self.out.__exit__, None, None, None)
        self.gate = Gate(BINARY)

    def test_process_handoff_matches_live_evidence(self):
        with tempfile.TemporaryDirectory() as d:
            run = run_demo(Path(d), BINARY, "recorded")
            result = json.loads((run / "result.json").read_text())
            expected = json.loads((RECORD / "result.json").read_text())
            self.assertEqual(result, dict(expected, mode="recorded"))
            self.assertEqual((run / "owner.txt").read_text(), "B\n")
            self.assertEqual((run / "accepted.patch").read_bytes(), (RECORD / "accepted.patch").read_bytes())
            self.assertEqual(result["states"][4], dict(result["states"][5], accepted=True))
            self.assertEqual([x["accepted"] for x in result["results"]], [False, True])

    def test_bad_gate_decision_never_publishes(self):
        apply = Gate.apply
        for ack, change, message in [
            ("ack:101:1:1:3", {"accepted": True}, "Stale submission"),
            ("ack:101:1:1:3", {"deadline": 7}, "Stale submission"),
            ("ack:101:2:2:6", {"accepted": False}, "Final completion"),
            ("ack:101:2:2:6", {"accepted": 1}, "Invalid gate decision"),
            ("ack:101:2:2:6", {"phase": "leased"}, "Final completion"),
            ("ack:101:2:2:6", {"attempt": 1}, "Final completion"),
        ]:
            def faulty(gate, event):
                state = apply(gate, event)
                return dict(state, **change) if event == ack else state

            with self.subTest(ack=ack, change=change), tempfile.TemporaryDirectory() as d:
                with patch.object(Gate, "apply", faulty), self.assertRaisesRegex(RuntimeError, message):
                    run_demo(Path(d), BINARY, "recorded")
                run, = Path(d).glob("ticket-*")
                for name in ("accepted.patch", "owner.txt", "result.json"):
                    self.assertFalse((run / name).exists(), name)

    def test_early_return(self):
        for event in ["claim:1", "tick", "tick", "ack:101:1:1:3", "claim:2"]:
            self.gate.apply(event)
        self.assertEqual(self.gate.states, [json.loads(x) for x in (RECORD / "early.jsonl").read_text().splitlines()])
        self.assertTrue(self.gate.states[3]["accepted"])
        self.assertFalse(self.gate.states[4]["accepted"])

    def test_expiry_before_reassignment(self):
        receipt = self.gate.claim(1)
        for _ in range(3):
            self.gate.apply("tick")
        self.assertEqual(self.gate.apply("ack:" + receipt)["phase"], "ready")
        self.assertFalse(self.gate.states[-1]["accepted"])

    def test_each_receipt_field_and_duplicate(self):
        good = self.gate.claim(1)
        for invalid in ["102:1:1:3", "101:2:1:3", "101:1:2:3", "101:1:1:4"]:
            self.assertFalse(self.gate.apply("ack:" + invalid)["accepted"])
        self.assertTrue(self.gate.apply("ack:" + good)["accepted"])
        self.assertFalse(self.gate.apply("ack:" + good)["accepted"])

    def test_both_expire(self):
        for w in (1, 2):
            self.gate.claim(w)
            for _ in range(3):
                self.gate.apply("tick")
        self.assertEqual(self.gate.states[-1]["phase"], "dead")
        self.assertFalse(self.gate.apply("claim:1")["accepted"])

    def test_only_comparisons_survive(self):
        for bad in ["", "return True", "import os", "return subtotal_cents >= 0 or True",
                    "return subtotal_cents >= 0; print(2)", "return subtotal_cents >= 05000",
                    "05000 <= subtotal_cents", "return subtotal_cents\u00a0>= 5000",
                    "5000 <=\u00a0subtotal_cents", "subtotal_cents > 1000000"]:
            with self.assertRaises(ValueError):
                checked_line(bad)
        self.assertEqual(checked_line("import os\nreturn 5000 <= subtotal_cents"),
                         "    return 5000 <= subtotal_cents")
        for good in ["subtotal_cents < 0", "999999>subtotal_cents", "subtotal_cents\t>=\t5000"]:
            self.assertEqual(checked_line(good), "    return " + good)

    def test_invalid_model_turns_retry_up_to_three_times(self):
        invalid = ["return subtotal_cents >= 05000", "return subtotal_cents\u00a0>= 5000"]
        fix = "return subtotal_cents >= 5000"
        for replies in ([invalid[0], fix], [invalid[1], fix], [*invalid, fix], [*invalid, ""]):
            with self.subTest(replies=replies), worker_fixture(replies):
                if replies[-1] == fix:
                    run_worker("A", "live", "101:1:1:3")
                    self.assertIn(fix, Path("change.patch").read_text())
                else:
                    with self.assertRaisesRegex(RuntimeError, "after three tries"):
                        run_worker("A", "live", "101:1:1:3")
                    self.assertFalse(Path("change.patch").exists())
                turns = json.loads(Path("session.json").read_text())["turns"]
                self.assertEqual([t["response"] for t in turns], replies)


if __name__ == "__main__":
    unittest.main()
