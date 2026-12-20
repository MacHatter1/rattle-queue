import json
import os
from pathlib import Path
import tempfile
import unittest
from contextlib import redirect_stdout
import io

from run import Gate, HERE, run_demo
from worker import checked_line

BINARY = Path(os.environ.get("AGENT_GATE", HERE / "agent_gate")).resolve()
RECORD = HERE / "recorded"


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
        for bad in ["return True", "import os", "return subtotal_cents >= 0 or True",
                    "return subtotal_cents >= 0; print(2)"]:
            with self.assertRaises(ValueError):
                checked_line(bad)
        self.assertEqual(checked_line("import os\nreturn 5000 <= subtotal_cents"),
                         "    return 5000 <= subtotal_cents")


if __name__ == "__main__":
    unittest.main()
