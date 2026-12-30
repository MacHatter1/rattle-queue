# Break the queue

[Open the control room](https://machatter1.github.io/rattle-queue/) or open [index.html](../index.html) directly from a checkout. The browser uses local JavaScript, SVG and four recorded native traces. It needs no server, build step or network connection.

## Catch a late acknowledgement

Start in **Worker crash**, paused after two claims at tick zero. Worker 1 has job 101. Worker 2 has job 102. Job 103 is next in line.

1. **Kill worker** with worker 1 selected. Its lease survives the crash.
2. Select **Worker 2** and press **Complete**. Job 102 moves to Done.
3. Press **Expire lease**. Time jumps to tick 3. Job 101 goes to the back, behind 103.
4. Press **Claim next**, **Complete**, then **Claim next** again. Worker 2 now has job 101 on attempt 2.
5. Press **Replay stale ACK** for 101. The receipt from attempt 1 cannot complete attempt 2. Select **#101** in the history to inspect the surviving lease.
6. Press **Complete**. The current receipt works.

Follow these steps with the controls or press **Play**. Both paths execute the same commands. **Step** advances one event. Only **+1 tick** and **Expire lease** advance queue time, even during playback. Selecting a different worker pauses playback.

## Four places to test a rule

| Jump to a paused event | What happened | Try next |
| --- | --- | --- |
| [Worker crash · 9](https://machatter1.github.io/rattle-queue/#crash/9) | The previous owner's receipt was rejected. | Select worker 2 and complete the new attempt. |
| [Retry limit · 10](https://machatter1.github.io/rattle-queue/#retry/10) | Three failed deliveries parked 101 in dead letter. | Try claiming it again. |
| [Lease timeout · 5](https://machatter1.github.io/rattle-queue/#expiry/5) | A completion at the deadline arrived too late. | Step forward three times to expire two leases together. |
| [Clean run · 6](https://machatter1.github.io/rattle-queue/#clean/6) | Every job finished at tick zero. | Replay the receipt for 101 to test a duplicate completion. |

Click a history entry or move the slider to revisit an event. An action different from the next recorded command starts a branch and replaces the remaining events. A replay holds up to 100 commands. **Reset** restores the selected scenario's starting frame. A shared free-play link resets to the default worker crash.

Use Tab to reach controls, arrow keys on the slider to move one event, and Home or End to reach either end. Escape closes a dialog. The parcel animations respect reduced-motion settings.

## Read the evidence

Expand any check to see its rule. The five checks examine every browser snapshot through the selected event. They cover job accounting, command outcomes, FIFO order, exclusive leases, the attempt limit, stale receipts and dead-letter routing.

- **Native trace matched** means all fields of every row through this event match the corresponding prefix of a [recorded Rattle run](../web/traces.js). Open the label to see which runs agree.
- **Free play · No native comparison** means this sequence falls outside the recordings. **Native trace unavailable** means the browser has no corresponding recording loaded.
- **Native trace mismatch** pauses playback and shows the first divergent event. If you branch into free play after that event, the warning stays visible. Rewind past the event to clear it. Open the label to inspect the browser and native rows.

The [native contracts](core.md#what-the-contracts-cover) cover individual job transitions. The browser checks observe one bounded history. No proof runs in the browser. The [simulator](simulator.md) models sequential commands and worker crashes while a single in-memory queue remains available. A worker can perform an external write and crash before acknowledging it. Protect external effects with durable deduplication or idempotency.

## Reproduce a result

**Share replay** gives a link to the full command sequence paused at the selected event. **Download JSON** saves the browser rows from the initial state through that event. For a nonempty prefix, the dialog also supplies a matching native command.

After [building the native simulator](simulator.md#build-the-native-driver), compare the download for [event 9](https://machatter1.github.io/rattle-queue/#crash/9) with a fresh run. Run this in the repository root, adjusting the download path as needed.

```sh
python3 - <<'PYTHON'
import json
from pathlib import Path
from subprocess import check_output

browser = json.loads((Path.home() / "Downloads" / "diamondback-crash-9.json").read_text())
native = json.loads(check_output([
    "bazel-bin/simulator/diamondback", "--trace", *"C1 C2 K1 A2 E C2 A2 C2 S101".split()
]))
if browser != native:
    raise SystemExit("Browser and native rows differ")
print(len(browser), "matching snapshots")
PYTHON
```

The browser uses only the default packet and jobs 101, 102 and 103. The native simulator also accepts custom packets. See the [recording checks](simulator.md#check-the-evidence) to verify all four traces independently.

## Run the browser tests

Use Node.js 24 or later from the repository root.

```sh
npm ci
npx playwright install chromium firefox webkit
BROWSER=chromium npm run test:browser
BROWSER=firefox npm run test:browser
BROWSER=webkit npm run test:browser
```

The [offline suite](../test/browser.cjs) exercises all 40 preset snapshots, custom commands, timing, keyboard and touch controls, links, JSON exports, narrow layouts, accessibility scans and intentionally corrupted or missing recordings. Fixture corruption is confined to a disposable browser context.
