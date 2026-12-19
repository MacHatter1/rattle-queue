#!/usr/bin/env python3
"""Exercise the same queue, companion packages and simulator under rustc.

Only the executable bodies run. Use Rattle to check contracts and Bazel imports.
"""

import argparse
import os
from pathlib import Path
import re
import subprocess
from tempfile import TemporaryDirectory

from replay import verify

ROOT = Path(__file__).resolve().parents[1]


def rust_source(path):
    """Remove only the Rattle declarations in these four checkouts."""
    text = path.read_text(encoding="utf-8").replace("#![dialect(Rust)]\n", "")
    text = re.sub(r"^#\[total\]\n", "", text, flags=re.M)
    text = re.sub(r"^ghost \{ [^{}\n]+ \};\n", "", text, flags=re.M)
    text = re.sub(r"^    ensures(?: \w+)? \{[^{}]+\}\n", "", text, flags=re.M)
    if any(line.lstrip().startswith(("ensures ", "requires ", "ghost ")) for line in text.splitlines()):
        raise ValueError(f"Unexpected contract format in {path}")
    return text


def compile_crate(out, name, folder, deps=(), *, binary=False):
    src = folder / "src"
    crate = out / name
    crate.mkdir()
    entry = "main" if binary else "lib"
    if not (src / (entry + ".rt")).is_file():
        raise FileNotFoundError(f"Missing {name} sources at {src}. See docs/simulator.md.")
    for path in src.glob("*.rt"):
        (crate / (path.stem + ".rs")).write_text(rust_source(path), encoding="utf-8")

    flags = [
        os.environ.get("RUSTC", "rustc"), "--edition=2024", "-Dwarnings",
        "-C", "overflow-checks=yes", "-C", "opt-level=1",
        "--crate-name", name, "-L", f"dependency={out}",
    ]
    for dep in deps:
        flags.extend(["--extern", f"{dep}={out / ('lib' + dep + '.rlib')}"])
    if binary:
        target = crate / (name + (".exe" if os.name == "nt" else ""))
    else:
        flags.append("--crate-type=lib")
        target = out / ("lib" + name + ".rlib")
    subprocess.run([*flags, crate / (entry + ".rs"), "-o", target], cwd=out, check=True)
    return target


def build(out):
    for stem in ("bytes", "parse", "cli"):
        compile_crate(out, f"rattle_{stem}", ROOT.parent / f"rattle-{stem}")
    compile_crate(out, "rattle_queue", ROOT)
    compile_crate(out, "queue_protocol", ROOT / "simulator/protocol",
                  ("rattle_queue", "rattle_bytes", "rattle_parse"))
    simulator = compile_crate(out, "diamondback", ROOT / "simulator",
                              ("queue_protocol", "rattle_cli"), binary=True)
    tests = compile_crate(out, "failure_tests", ROOT / "tests",
                          ("queue_protocol", "rattle_queue"), binary=True)
    return simulator, tests


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--check", type=Path, help="compare with a native traces.js file")
    parser.add_argument("--all-ids", action="store_true", help="exercise 256 more packet scripts")
    args = parser.parse_args()
    with TemporaryDirectory(prefix="diamondback-") as tmp:
        simulator, tests = build(Path(tmp))
        subprocess.run([tests], check=True, timeout=60)
        verify(simulator, check=args.check, all_ids=args.all_ids)
    print("Portable Rust replay passed. Use Bazel and Rattle for native verification.")


if __name__ == "__main__":
    main()
