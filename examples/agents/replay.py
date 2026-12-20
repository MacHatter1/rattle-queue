"""Bundle native evidence with the offline replay. No browser-side queue."""
import json
from pathlib import Path
import sys

here = Path(__file__).resolve().parent
source = here / "recorded"
run = json.loads((source / "result.json").read_text())
run["early"] = [json.loads(line) for line in (source / "early.jsonl").read_text().splitlines()]
html = (here / "replay.html").read_text()
marker = '<script id="run" type="application/json">'
prefix, rest = html.split(marker)
suffix = rest.split("</script>", 1)[1]
data = json.dumps(run, separators=(",", ":")).replace("<", r"\u003c")
content = prefix + marker + data + "</script>" + suffix
if "--check" in sys.argv:
    if html != content:
        raise SystemExit("Replay data drift. Run python3 replay.py.")
else:
    (here / "replay.html").write_text(content)
