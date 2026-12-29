# VLM Judge Leaderboard

Serve the project page root (the parent of this directory) with
`python3 -m http.server 8765 --bind 127.0.0.1` and open
[the leaderboard](http://localhost:8765/leaderboard/). No build step is required.

## Publish a monthly snapshot

1. Add a versioned JSON file here, for example `results/2027-01.json`. Include the full cohort for that release, not just the new rows. Use only completed, verified results.
2. Prepend an object to [releases.json](releases.json) with a unique `id` such as `2027-01`, a short `label`, the relative `file` path and the HTTPS `source` of the results. For locally scored runs, set `source` to the same path as `file`. The first entry is the default. The date selector appears when there is more than one release.
3. Check every release using the snippet below. Verify the task names, sample counts and scoring protocol before publishing the snapshot and manifest together.

Treat release IDs and files as immutable. A shared link pins its release, view, sort order, search, page and selected models. A corrected snapshot needs a new ID. Do not fill gaps with scores from another release.

The [December 2026 snapshot](results/2026-12.json) includes the ten paper models and [six new MiniGrid evaluations](./?release=2026-12&view=overview&q=2026-12). The optional `cohort` field identifies the original evaluation in search and CSV exports. Task E uses the native parser without JSON repairs.

## Results format

[paper.json](paper.json) is the reference. The root object has a `models` array. Each row needs `model` (display name), `provider` and at least one measured score. Set a stable, unique `id` for a particular model version; it defaults to `model`. New providers display their initial unless registered in [table.js](table.js).

| Scope | Fields within each model | Units |
| --- | --- | --- |
| MiniGrid A, B, E | `A`, `B`, `E` | Accuracy (%) |
| MiniGrid C | `C.composite` and/or `C.split`: `idr`, `jacc`, `active`; optional `C.vcc` with both formats | Percent (%) |
| MiniGrid D | `D`: `idr`, `active`, `ci` | Percent (%) |
| MiniWorld | `world`: `A`, `C`, `D`, `deltaC`, `deltaD` | Accuracy (%); framing changes in percentage points |
| Habitat | `habitat.A`; `habitat.C` and `habitat.D`: `accuracy`, `idr`, `active`, `cf`, `ci` | Percent (%) |
| Scale-2 | `scaleC` and `scaleD`: `idr`, `active`, `cf`, `ci` | Percent (%) |

Use numbers from 0 to 100, not fractions or strings. The table displays one decimal. Use `null` or omit an unreported score; zero is a measurement. A `ci` is a two-number 95% interval for raw IDR, ordered low to high. Framing changes are alternative minus neutral (−100 to 100). The MiniGrid C difference is derived as Split minus Composite.

Ranks use the selected metric in descending order before search and pagination, with competition ranking (1, 1, 3). Profile medians and ranks use only models reporting the metric. CSV contains the full filtered view, JSON the unfiltered release. If the tasks, support or protocol change, add a distinct view in [metrics.js](metrics.js); do not relabel old results.

All Tasks defaults to Overall Score, a leaderboard-only summary:
`(A + B + (C Composite + C Split) / 2 + D + E) / 5`.
A, B and E use accuracy; C and D use raw IDR. The browser computes Overall from the
published scores and rounds to one decimal before ranking. Missing inputs leave
Overall unranked. The CSV includes Overall; release JSON retains the source metrics.

## Preflight

Run in the browser console on the leaderboard page. The same loader validates IDs, scores, formats and intervals on page load.

```js
const { readManifest, readRelease } = await import('./releases.js');
for (const entry of await readManifest()) {
  const { models, available } = await readRelease(entry);
  console.log(entry.id, models.length, available.flatMap(b => b.views));
}
```

Check that [the paper overview](./?release=paper-2026&view=overview) still shows 10 models, and that a copied comparison link reopens the same models after refreshing.
