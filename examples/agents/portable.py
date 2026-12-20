"""Build the same executable bodies locally, without checking Rattle contracts."""
from pathlib import Path
import subprocess
import sys
import tempfile

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[1]
sys.path.insert(0, str(ROOT / "scripts"))
from portable import RUSTC, portable

with tempfile.TemporaryDirectory() as d:
    for name, src, counts in [
        ("lib", ROOT / "src/lib.rt", (0, 6, 12)),
        ("queue", ROOT / "src/queue.rt", (1, 0, 0)),
        ("main", HERE / "src/main.rt", (1, 0, 0)),
    ]:
        Path(d, name + ".rs").write_text(portable(src.read_text(), counts))
    subprocess.run([*RUSTC, "--crate-type=lib", "--crate-name=rattle_queue", "lib.rs"], cwd=d, check=True)
    subprocess.run([*RUSTC, "--extern", "rattle_queue=librattle_queue.rlib", "main.rs",
                    "-o", HERE / "agent_gate"], cwd=d, check=True)
print("Built portable agent_gate with rustc. No Rattle proofs run.")
