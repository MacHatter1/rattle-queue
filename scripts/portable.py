"""Run the queue's executable bodies with rustc. This never checks Rattle proofs."""

from pathlib import Path
import re
import subprocess
import tempfile


ROOT = Path(__file__).resolve().parents[1]
RUSTC = ("rustc", "--edition=2024", "-Dwarnings", "-C", "overflow-checks=yes")


def portable(source, expected):
    """Only strip the specific Rattle annotations used in this queue."""
    counts = []
    for pattern in (
        r"^#!\[dialect\(Rust\)\]\n",
        r"^#\[total\]\n",
        r"^    ensures(?: \w+)? \{[^{}]+\}\n",
    ):
        source, count = re.subn(pattern, "", source, flags=re.MULTILINE)
        counts.append(count)
    if tuple(counts) != expected:
        raise ValueError(
            f"Expected {expected} dialect, totality and contract counts, got {counts}. "
            "Review the Rattle annotations before updating this check."
        )
    return source


def main():
    print("Portable Rust checks only. Rattle verification requires Bazel.", flush=True)
    with tempfile.TemporaryDirectory(prefix="diamondback-") as directory:
        work = Path(directory)

        def run(*args):
            subprocess.run(args, cwd=work, check=True)

        for filename, counts in (("lib", (0, 6, 12)), ("queue", (1, 0, 0))):
            text = (ROOT / f"src/{filename}.rt").read_text(encoding="utf-8")
            (work / f"{filename}.rs").write_text(portable(text, counts), encoding="utf-8")
        run(*RUSTC, "--crate-type=lib", "--crate-name=rattle_queue", "lib.rs")

        def exercise(name, source):
            run(*RUSTC, "--extern", "rattle_queue=librattle_queue.rlib", source, "-o", name)
            run(f"./{name}")

        project = ROOT / "examples/consumer"
        consumer = (project / "src/main.rt").read_text(encoding="utf-8")
        guide = (ROOT / "docs/core.md").read_text(encoding="utf-8")
        flags = re.DOTALL | re.MULTILINE
        module, build = re.findall(r"^```python\n(.*?)^```$", guide, flags)
        for filename, block in (("MODULE.bazel", module), ("BUILD.bazel", build)):
            if block.strip() not in (project / filename).read_text(encoding="utf-8"):
                raise ValueError(f"Guide and external consumer disagree on {filename}")
        (example,) = re.findall(r"^```rust\n(.*?)^```$", guide, flags)
        for name, text in (("consumer", consumer), ("guide", example)):
            path = work / f"{name}.rs"
            path.write_text(portable(text, (1, 0, 0)), encoding="utf-8")
            exercise(name, path)
        exercise("model", ROOT / "scripts/model.rs")


if __name__ == "__main__":
    main()
