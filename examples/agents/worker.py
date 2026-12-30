"""A bounded coding worker. Generated text never runs as arbitrary Python."""
import difflib
import json
import os
from pathlib import Path
import re
import subprocess
import sys

HERE = Path(__file__).resolve().parent
MODEL = ("Llama-3.2-3B-Instruct-4bit", "7f0dc925e0d0afb0322d96f9255cfddf2ba5636e")
# Only emit syntax valid in Python, including the spaces and decimal literal.
INTEGER = r"(?:0|[1-9][0-9]{0,5})"
OPERATOR = r"[ \t]*[<>]=?[ \t]*"
EXPRESSION = re.compile(
    rf"(?:return[ \t]+)?(subtotal_cents{OPERATOR}{INTEGER}|{INTEGER}{OPERATOR}subtotal_cents)"
)


def checked_line(raw):
    # No generated imports, calls, comments, dunder access or test edits.
    for line in raw.splitlines():
        m = EXPRESSION.fullmatch(line.strip(" `\t"))
        if m:
            return "    return " + m.group(1)
    raise ValueError("Expected one integer comparison")


def patched(original, raw):
    return original[:original.index("    return ")] + checked_line(raw) + "\n"


def test(path):
    p = subprocess.run([sys.executable, "-B", "test_shipping.py", "-v"],
                       cwd=path, text=True, capture_output=True, timeout=10)
    if "Ran 5 tests" not in p.stderr or p.returncode not in (0, 1):
        raise RuntimeError(p.stderr)
    return p.returncode == 0, p.stderr


def prompt(original):
    return ("Fix one off-by-one error in the following Python function. "
            "The function returns True for every subtotal at or above 5000 cents. "
            "Examples: 4999 -> False, 5000 -> True, 5001 -> True.\n" + original +
            "\nReply with ONE return statement only. Use a single integer comparison. ")


def local_model():
    os.environ["HF_HUB_OFFLINE"] = "1"
    import mlx.core as mx
    from mlx_lm import load, generate
    from mlx_lm.sample_utils import make_sampler
    name, revision = MODEL
    default = Path.home() / ".cache/huggingface/hub"
    model_dir = Path(os.getenv("HF_HUB_CACHE", default)) / ("models--mlx-community--" + name)
    model, tok = load(str(model_dir / "snapshots" / revision))
    mx.random.seed(101)

    def answer(text):
        rendered = tok.apply_chat_template([{"role": "user", "content": text}],
                                           tokenize=False, add_generation_prompt=True)
        return generate(model, tok, prompt=rendered, max_tokens=96,
                        sampler=make_sampler(temp=0.0), verbose=False)
    return answer


def main(who, mode, receipt):
    original = Path("shipping.py").read_text()
    request = prompt(original)
    if mode == "live":
        answer = local_model()
    else:
        record = json.loads((HERE / "recorded" / (who + ".json")).read_text())
        responses = iter(record["turns"])

        def answer(text):
            turn = next(responses)
            if turn["prompt"] != text:
                raise RuntimeError("Prompt drift. Regenerate the recorded run.")
            return turn["response"]

    turns = []
    for _ in range(3):
        raw = answer(request)
        turns.append({"prompt": request, "response": raw})
        Path("session.json").write_text(json.dumps({"model": MODEL[0],
            "revision": MODEL[1], "mode": mode, "turns": turns}, indent=2) + "\n")
        try:
            src = patched(original, raw)
        except ValueError as e:
            request = prompt(original) + "\n" + str(e) + ". No prose or markdown."
            continue
        Path("shipping.py").write_text(src)
        passed, log = test(".")
        Path("tests.log").write_text(log)
        if passed:
            break
        request = prompt(src) + "\nThese tests still fail. Try again.\n" + log
    else:
        raise RuntimeError("No passing patch after three tries")
    diff = "".join(difflib.unified_diff(original.splitlines(True), src.splitlines(True),
                                         "a/shipping.py", "b/shipping.py"))
    Path("change.patch").write_text(diff)
    print("prepared", flush=True)
    if input() == "send":
        print(json.dumps({"receipt": receipt, "patch": diff}), flush=True)


if __name__ == "__main__":
    main(*sys.argv[1:])
