# Figureproof

**Five images load. A rider still misses the connection.**

In this fictional tram guide, the transfer diagram shows a bridge. The diagram about the bridge shows a transfer. Every link resolves and the set of image bytes is identical. A check that stops at file existence, or even compares an unordered list of digests, passes both guides.

Figureproof gives a documentation editor a second check. Freeze an approved guide into a local Knolo V5 Knowledge Image. Check each later export against the figure that belongs under each heading. A reversible repair is offered only for an unambiguous rearrangement.

[Download the offline demo](https://raw.githubusercontent.com/chenruixu728-wq/figure-proof/main/proof.html) · [ZIP with sample and CLI](https://github.com/chenruixu728-wq/figure-proof/archive/refs/heads/main.zip) · [中文](docs/zh.md) · [Verification notes](docs/proof.md)

![The same crossing, with and without the white transfer ring. Both files load.](docs/review.png)

## A one-minute walkthrough

Download the ZIP, extract it and open **[proof.html](proof.html)** locally. The single file contains both languages, images and recorded results. No install, service, upload or external font is needed.

1. Compare the crossing under **Change lines**. Look for the white ring. **Preview changes** shows the two URL edits at lines 15 and 21. Save the proposal alongside [the submitted guide](sample/swapped.md) to resolve the relative image links.
2. Select **Try a bad baseline**. The input stays byte-identical. A second, independently built image accepted the erroneous submission as its own reference. The two lookups verify and the wrong guide now passes. Select **Check evidence** for the two pins and receipt IDs.
3. Select **Use reviewed baseline**, then **Mixed faults**. A remote URL, missing file and different capitalization block the repair, even though the two swapped diagrams are still identifiable.
4. Select **Explore 120 orders**. Choose any recorded permutation of the five diagrams. Each digit identifies the figure at that position. Only 12345 matched immediately.

## Run it locally

Tested on Windows x64 with Node 20.20.2, 22.14.0 and 26.13.1. Node and npm are required only for a live check. The initial installation fetches pinned npm dependencies. Thereafter these commands run locally.

```sh
npm ci --ignore-scripts --no-audit --no-fund
npm run verify
npm run check
npm run control
npm test
```

- `verify` remounts the delivered V5 file, replays the exported records and compares the live MCP results with the recorded object IDs.
- `check` starts a second run, exports two fresh bundles into a new `runs/replay-*` directory, runs five named cases and checks all 120 permutations.
- `control` verifies the two reference editions against the same Markdown. `test` includes a clean rebuild, a cross-query receipt mix-up and non-overwrite checks.
- `npm run demo` regenerates the standalone report from the packs and sample files.

## Use your own guide

Choose a trusted, reviewed file and a separate candidate. Put one image per unique level-two heading, with nonempty alt text. Keep the image files under each Markdown file's own directory. Pass an unused output directory to `freeze`.

```sh
node figure.mjs freeze sample/approved.md runs/my-edition
```

Keep the **printed SHA-256** with the editorial approval. For the unmodified sample, the following commands use that independently recorded value. Replace it with your own when using a different edition.

```sh
node figure.mjs check sample/swapped.md --pack runs/my-edition --pin 63927c3169411c80dfe5188447c1130f097c44127e7bd9b9baac4c5ab6f1d023 --html my-review.html
node figure.mjs check sample/swapped.md --preview sample/proposed.md
node figure.mjs check sample/proposed.md --json
```

The last two commands use the included edition. For a custom edition, supply both `--pack` and `--pin` every time. The first two checks intentionally exit **1** while the input still needs review. The third exits **0**. Delete nothing to retry. Choose fresh output names. **2** means the input, requested export or verification could not be completed.

| Decision | What the editor receives |
| --- | --- |
| `match` | The file contents and alt text agree under each heading. Moving a file or reordering entire sections is fine. |
| `relink` | Exactly one placement per distinct file is possible. Only simple inline URL spans change. The proposal is parsed again and checked before delivery. |
| `review` | No automatic edits. The report identifies missing, renamed-with-wrong-case, changed, ambiguous or unsupported material. |

The report checks byte identity, placement and alt text. It cannot tell whether the diagram is true, legible, or an approved design. See [supported Markdown and limits](docs/proof.md#scope).

## What Knolo contributes

The review machine gets the approved bindings through an actual local MCP session. The `figureproof binding` query retrieves an index and five separate plate records. `figureproof guidance` retrieves the three editorial instructions. For each receipt we compare the plan, result and authorized object IDs, then use `knolo_get` to read those objects from the pinned mount. The check command never consults `sample/approved.md` or the loose source cards to decide a match.

The reviewed [pin](pack/pin.json), [V5 image](pack/sheet.v5), [source cards](pack/cards), [portable receipts and CLI outputs](pack/evidence) and [intentionally wrong edition](control/comparison.json) are included. [See raw verify and cite commands](docs/proof.md#verify-with-the-official-cli).

**Privacy.** The tool uses a temporary local home with explicit empty memory, transcript and file roots. The pack contains headings, local reference names, captions and digests. HTML exports can also include local images and proposed Markdown. Keep private source material and its exports private. The public example contains only original fictional transit diagrams and text.

## License and authorship

Apache-2.0. [License](LICENSE) · [Scope, reproduction and credits](docs/proof.md)

Individual submission for [Knolo Open-Source Challenge #294, Lane 3](https://github.com/HiveForensics-AI/knolo-core/issues/294). The account holder set the objective and authorized this public Apache-2.0 entry. OpenAI Codex developed the application, drew the original SVG diagrams in code, ran the experiments and prepared the documentation. No contest result or endorsement is implied.
