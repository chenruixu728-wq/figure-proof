# Reproduce the review

[Walkthrough](../README.md) · [Delivered edition](../pack) · [Negative control](../control/comparison.json) · [Portable reviews](handoff.md)

## Verify with the official CLI

Run the following from the repository root. The dependency lock selects @knolo/cli 6.2.11, @knolo/mcp 0.2.4, @knolo/box 0.1.2 and @knolo/core 6.2.4. After installing packages the evidence checks work offline.

```sh
npm ci --ignore-scripts --no-audit --no-fund
node node_modules/@knolo/cli/bin/knolo.mjs receipt verify pack/evidence/sheet.receipt.json --pack pack/sheet.v5
node node_modules/@knolo/cli/bin/knolo.mjs receipt cite pack/evidence/sheet.receipt.json --pack pack/sheet.v5
```

The [approved pin](../edition.json) is also printed here so a reviewer can compare it with the one posted to the challenge.

| Field | Value |
| --- | --- |
| sha256 | `63927c3169411c80dfe5188447c1130f097c44127e7bd9b9baac4c5ab6f1d023` |
| stateRoot | `sha256-1fb0f0c43e4dfe8dc977c08016691626c6d4463f5981d5e4923b2d27e85ef7e0` |
| receiptId | `qr_7b60c46026d8412ba9d32745` |
| bundleSha256 | `sha256-81112b52a386fee85fce041f6b39c25370f1591ce8e7d26428afe9dc0149365a` |

| Local query | Expected records | Redacted export | CLI verification | CLI citation |
| --- | --- | --- | --- | --- |
| `figureproof binding` | An index and five bindings | [sheet](../pack/evidence/sheet.receipt.json) | [verify](../pack/evidence/sheet.verify.json) | [cite](../pack/evidence/sheet.cite.json) |
| `figureproof guidance` | Three editorial decisions | [desk](../pack/evidence/desk.receipt.json) | [verify](../pack/evidence/desk.verify.json) | [cite](../pack/evidence/desk.cite.json) |

For the second row, substitute `desk.receipt.json` in both commands. For a live end-to-end check, run `npm run verify` and `npm run check`. The first command compares both saved outputs with fresh CLI results. The second also makes fresh queries and writes new bundles and six review reports under `runs/replay-*/`.

## How the decision is made

1. [Freeze](../scripts/build.mjs) builds one card per figure, an index with the expected count and three guidance cards. The sample uses only the original [Harbour Lines guide](../sample/approved.md) and its local files. The box export must return exactly one skills image, zero findings and zero overrides. Each card must fit in one chunk.
2. [Mount and read](../lib/knolo.mjs) checks the supplied digest, starts a local stdio MCP server, calls `knolo_status` and `knolo_verify`, then runs `knolo_search` twice. A fresh export uses `receipt export` with `--redact`. Each replay checks the pack identity, query, authorization, plan, result and ordered object IDs. Run IDs and wall-clock times can change. `knolo_get` supplies the exact objects used for comparison.
3. [Decode](../lib/cards.mjs) expects one `FP1` JSON record on its own line in each retrieved chunk. The index, numbered plates and three decisions must be complete. The loose source cards are provided for inspection. A check works without them.
4. [Compare](../lib/compare.mjs) binds each figure to a heading, its parsed alt text and the digest of the file at its current location. A possible repair requires a one-to-one permutation of distinct figures and an exact URL or reference label span for each edit. The [report](../lib/report.mjs) rechecks the proposed figures, ordinary link destinations and original definition text.

## What if a caption mentions guidance?

In a tram guide, a heading such as *Guidance on staying aboard* can put a figure in both searches. A caption can do the same. The [overlap test](../test/pack.test.mjs) changes one heading and a different caption. The binding query now returns six hits and the guidance query returns five. Two hits are shared, leaving nine distinct cards. The editor sees five figures and three instructions plus the index.

Both receipts retain every hit in order. After the CLI verifies the receipts and the reader retrieves each object, the decoder counts a repeated binding once only if its object ID and full content agree in both results. A missing binding, an unexpected overlap or a repeated hit within one result stops the review. The test also swaps two images and checks that the proposal restores the entire revised source.

Run just this case after installing dependencies.

```sh
node --test --test-name-pattern="containing guidance" test/pack.test.mjs
```

## Can a verified lookup still approve a mistake?

Run `npm run control`. Both trials read the same [swapped Markdown](../sample/swapped.md), whose SHA-256 is `3fce0db39485079864725316c0754b372060c482aa0efdd733a4d7df00dbd726`. Only the choice of edition changes.

| Reference selected | Binding receipt | Result |
| --- | --- | --- |
| [Reviewed release](../pack/pin.json) | `qr_7b60c46026d8412ba9d32745` | `relink` at lines 15 and 21 |
| [The submitted file itself](../control/self-approved/pin.json) | `qr_5e554dad9c704b3ea1636ffe` | `match` |

![Two valid queries and different decisions for one guide](control.png)

A receipt lets another reader replay the lookup. Choosing the correct reference remains an editorial decision. Preserve the digest independently when the guide is approved. A digest delivered alongside a candidate cannot establish who approved that candidate.

## Coverage

The [exhaustive run](../lib/permutations.mjs) permutes the URLs while keeping all prose, headings, file contents and captions fixed. The expected edit count is the number of displaced positions, computed directly from each permutation. All five files load in every case. Each of the 119 generated proposals exactly reproduces the original guide and passes a second parse and file check. One order already matches.

| Proposed edits | 0 | 1 | 2 | 3 | 4 | 5 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Orders | 1 | 0 | 10 | 20 | 45 | 44 |

![Explore the 120 recorded results and their changes](orders.png)

`npm test` passed all 45 tests on Windows x64 with Node 20.20.2, 22.14.0 and 26.13.1. Offline browser checks covered English and Chinese at 320, 390, 540, 768, 960, 1280 and 1536 CSS pixels, including the downloadable proposal. Those widths cover [proof.html](../proof.html). The [handoff viewer](../handoff.html) was checked at 320, 390, 540, 768, 900, 1050, 1280 and 1440 CSS pixels. The second suite exercises two languages, two editions, four scenarios, real local file selections and byte-exact Markdown and JSON downloads. It fails on remote requests.

To repeat the browser checks with a local Chrome installation and a separately installed `playwright-core` module available to Node, use `node test/browser.cjs` and `node test/desk.cjs`. Screenshots are written under `runs/screens`. Neither the review CLI nor the user-facing HTML requires Playwright.

`npm run demo` rebuilds the first viewer. `npm run desk` rebuilds the second after replaying both handoffs. [The paired comparison](handoff.md#compare-two-fixes) covers an additional 120 full-reference orders and 24 orders of the illustrated manual.

## Scope

- Use a trusted local directory with UTF-8 Markdown up to 2 MiB. Freeze 1–24 figures. A checked document may contain at most 64 figure references. Use unique top-level H2 headings and keep headings and alt text nonempty and on a single line. Within a gallery, use separate lines and distinct alt text. The slot includes the image position and group size, e.g. `Setup [figure 2/3]`. That suffix is reserved. Subheadings do not reset numbering. A new H1 ends the previous slot. Keep each slot including its suffix within 100 UTF-16 code units and alt text and URLs within 180 each.
- Use relative, case-exact file paths beneath the document directory. Supported extensions are PNG, JPG, JPEG, GIF, WebP, SVG and AVIF. Files must be nonempty and at most 16 MiB each. The HTML view embeds up to 16 MiB of unique preview data. No remote resources are fetched.
- For URL replacement use simple untitled inline images such as `![Transfer ring](art/exchange.svg)`. For a full reference such as `![Transfer ring][transfer]`, the editor changes only the use-site label. Automatic label edits require a single line, a unique untitled definition and a plain label of 1–80 Unicode letters, marks, numbers, underscores, periods or hyphens. No automatic conversion between syntaxes. Shortcuts, collapsed references, ambiguous definitions and titled references stay manual if they would need changes.
- Raw HTML image markup, ambiguous gallery captions, duplicate headings, missing sections, links outside the document tree, symbolic links, query strings and fragments require review. Custom Markdown dialects and dynamic templates are outside scope.
- Identical pictures encoded differently have different bytes and need review. Byte comparison cannot establish image validity, accessibility, accuracy or visual quality. This is an editorial check for trusted documents. It does not sandbox untrusted content. A proposal can include the entire source, and a report can include copies of local images.

## Reuse and credits

The source, text, demonstration diagrams, example editions and evidence in this repository are offered under [Apache-2.0](../LICENSE). OpenAI Codex authored the implementation, tests, original SVGs, guide, recording and captions for the submitting account. Installed libraries retain their own licenses. The implementation uses the published Knolo [pack workflow](https://github.com/HiveForensics-AI/knolo-core/blob/main/docs/guides/pack-share-mount.md) and [portable receipt workflow](https://github.com/HiveForensics-AI/knolo-core/blob/main/docs/guides/receipt-bundle.md).
