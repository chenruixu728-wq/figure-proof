# Another editor gets the files

[Overview](../README.md) · [Native Knolo evidence](proof.md) · [Screencast and transcript](walkthrough.md) · [中文](zh.md)

A reviewer suggests changing two labels. The author then replaces the two screenshots without changing their filenames. The old correction now puts them back in the wrong places. The two query receipts still replay successfully. A handoff needs to check both the approved edition and the current submission.

![The approval and Markdown stay the same, but two local files change and the old correction is withheld.](stale.png)

## Receive a review

After `npm ci --ignore-scripts --no-audit --no-fund`, try `npm run handoff`. It starts with an empty temporary working directory on the same computer and copies in exactly six files. The application and dependencies remain installed outside that directory.

- [submission.md](submission.md) and the four PNGs referenced there
- [review.json](../handoff/review.json), a 29,698-byte review containing an approved V5 edition, two caller-redacted Knolo bundles, native verification and citation outputs, and a comparison record

The receiving side has no loose source cards, approved Markdown or original query logs in the working directory. The [verifier](../lib/handoff.mjs) recreates a temporary mount using its own read-only policy, checks the two receipts with the official CLI, repeats both searches over MCP, reads all authorized objects and recomputes the local decision. A new proposal changes lines 15 and 21. The submitted sentence about Chinese remains in place. Compare the [approved edition](field-guide.md) with the [actual proposal](proposed.md).

To verify the supplied proposal directly, run the command below from the repository root. Compare its output with [verified.json](../handoff/verified.json).

```sh
node handoff.mjs verify docs/submission.md --review handoff/review.json --pin 5c6fb72a3d92e1b78741d164e3f0bbbaf265ef9fee31103e134b55a14c886d2a --digest 4a5229d6bdc87795f3dbaaddb3d07cf367bc4fdd7d8577030fb04b3d9c7ca80b --proposal docs/proposed.md
```

With no output flag, success means that the original decision was reproduced. Inspect `decision` even when exit status is 0. A reproducible decision may still be `review` or `relink`. With `--proposal`, success additionally requires a byte-exact proposed copy whose local images pass another check relative to its own location. A refusal exits 2.

| Change one thing | Result of the receiving check |
| --- | --- |
| Use [the alternative correction](definitions-edited.md) with `--proposal` | All four illustrations match, but two ordinary links at line 31 change. Hold. |
| Add one sentence to the submitted text | The reviewed Markdown digest differs. Hold. |
| Swap the bytes of two images while keeping their names | The submitted text is identical, but the recorded placements differ. Hold. |

The browser version in [handoff.html](../handoff.html) compares file names and SHA-256 digests locally. It displays the evidence verified at export. It has no access to parent directories and cannot run Knolo. Its two demonstration buttons simulate changes in memory. **Check my files** uses only the chosen files. For path resolution and a fresh Knolo check, run the CLI.

## Compare two fixes

In [the tram submission](../sample/references-swapped.md), both an illustration and a text download share the same Markdown definition. On line 15 the image needs the transfer map. Its label currently selects the bridge.

```diff
-![A shared white ring connects the teal and orange lines][bridge]
+![A shared white ring connects the teal and orange lines][transfer]
```

One could change the two definitions at lines 40 and 41 instead. That makes every illustration match. It also changes the destinations of **Transfer map** and **Bridge map** on line 37. Compare [the image-only edit](../sample/references-approved.md) and [the definition edit](../sample/definitions-edited.md).

![Both corrections pass the picture test. Only the label edits preserve the text downloads.](downloads.png)

Run `npm run compare` to repeat the [paired experiment](../scripts/compare-repairs.mjs) and compare it byte-for-byte with [the recorded summary](../handoff/comparison.json). For fresh JSON on stdout, run `node scripts/compare-repairs.mjs --json`.

1. Verify the two delivered editions over Knolo. Keep each set of returned cards fixed while testing its document.
2. Enumerate all assignments of existing labels to image positions. Keep the headings, prose, captions, file bytes and download links fixed. Allow unchanged orders too.
3. Change just the misplaced image labels. Separately, give the alternative method the correct picture for each slot and let it change only the definitions.
4. Reparse both outputs, read the local files, compare each picture with its approved card and count ordinary links with a different destination. The label edit must also reproduce the entire intended source, including unrelated prose changes.

| Document | Orders | Already right | Restored exactly by label edits | Changed download targets with label edits | With definition edits |
| --- | ---: | ---: | ---: | ---: | ---: |
| Tram guide | 120 | 1 | 119 | 0 / 600 | 480 / 600 |
| User manual | 24 | 1 | 23 | 0 / 96 | 72 / 96 |

Each fixture has one ordinary download for each definition. That design explains why every displaced label produces one redirected download under the alternative. For example, the four-link manual has 24 orders. Each of the four links is left in its original position in six of them. The total number of changed targets is 4 × (24 − 6) = 72. The experiment exercises the parser and editing logic exhaustively for this layout. It does not estimate how often a real editor makes this mistake. A plain figure check cannot detect unrelated pre-existing download errors.

## Verify the native evidence

The original [tram pack](../pack) and its [CLI evidence](../pack/evidence) are unchanged. The two handoffs contain fresh query runs. Their receipt IDs therefore differ from the first publication. Each received record uses the standard `knolo-receipt-bundle-v1` format inside the Figureproof review.

| Value | [Tram review](../handoff/tram.json) | [Manual review](../handoff/review.json) |
| --- | --- | --- |
| V5 SHA-256 | `63927c3169411c80dfe5188447c1130f097c44127e7bd9b9baac4c5ab6f1d023` | `5c6fb72a3d92e1b78741d164e3f0bbbaf265ef9fee31103e134b55a14c886d2a` |
| stateRoot | `sha256-1fb0f0c43e4dfe8dc977c08016691626c6d4463f5981d5e4923b2d27e85ef7e0` | `sha256-c3c6fed33e6a02e668c67b05ecc7fee2e6a57febe100980d75bde9c2876cfb03` |
| Review SHA-256 | `628b7da305bb1f3136bc46701f5c7895033621e49a5e3b08077366c7a461aae7` | `4a5229d6bdc87795f3dbaaddb3d07cf367bc4fdd7d8577030fb04b3d9c7ca80b` |
| Bindings | `qr_758fb6a5e2024e52aa47e210` | `qr_7e8b795d2455445ca4a1f3ba` |
| Guidance | `qr_b9d94ce054c24cf085551f08` | `qr_31c523df88ca41c8b2ed106a` |

Unpack the manual into a **new** directory. Use the published Knolo CLI directly on the restored bundle bytes. Replace `sheet` with `desk` in the last two paths to inspect the guidance lookup.

```sh
node handoff.mjs verify docs/submission.md --review handoff/review.json --pin 5c6fb72a3d92e1b78741d164e3f0bbbaf265ef9fee31103e134b55a14c886d2a --digest 4a5229d6bdc87795f3dbaaddb3d07cf367bc4fdd7d8577030fb04b3d9c7ca80b --unpack runs/manual-evidence
node node_modules/@knolo/cli/bin/knolo.mjs receipt verify runs/manual-evidence/evidence/sheet.receipt.json --pack runs/manual-evidence/sheet.v5
node node_modules/@knolo/cli/bin/knolo.mjs receipt cite runs/manual-evidence/evidence/sheet.receipt.json --pack runs/manual-evidence/sheet.v5
```

## Create a handoff

For the shipped guide, use the bundled edition and create a new file. A new export can have a different digest because it contains fresh queries.

```sh
node handoff.mjs create sample/references-swapped.md --out my-review.json
```

For another document, first freeze the editor's approved baseline using [the regular guide](../README.md#review-another-guide). Substitute the actual local paths and printed hex values for the uppercase placeholders.

```sh
node handoff.mjs create SUBMITTED.md --pack EDITION --pin APPROVED_SHA256 --out REVIEW.json
node handoff.mjs verify SUBMITTED.md --review REVIEW.json --pin APPROVED_SHA256 --digest REVIEW_SHA256 --save PROPOSED.md
node handoff.mjs desk SUBMITTED.md --review REVIEW.json --pin APPROVED_SHA256 --digest REVIEW_SHA256 --html VIEW.html
```

The sender shares the submitted Markdown and its existing image tree separately. Keep the approved V5 digest with the editor's approval and confirm the review digest independently with its sender. Neither digest identifies an author. Trusting both values from the same untrusted download removes that independent check.

Use one of `--save`, `--proposal` or `--unpack` at a time. Save only to a new Markdown file beside the original. The desk requires a unique proposed repair, unique image basenames and up to 16 MiB of combined preview data. The JSON handoff is limited to 2 MiB. [Markdown rules](proof.md#scope) also apply.

**Privacy.** The JSON comparison contains hashes, identifiers, positions and flags. It omits the submitted prose and images. The embedded V5 edition still contains the approved headings, alt text and relative paths. Caller redaction applies to the query bundles. The HTML contains both full Markdown versions, previews and the review itself. Use trusted inputs, treat exports as private and distribute them only to intended recipients.
