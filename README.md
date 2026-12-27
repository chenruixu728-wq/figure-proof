# Figureproof

**All three screenshots load. All three are in the wrong place.**

[Try a real README repair](https://chenruixu728-wq.github.io/figure-proof/gallery.html) · [Watch the 56-second demo](https://chenruixu728-wq.github.io/figure-proof/) · [Read the transcript](docs/walkthrough.md) · [Download the ZIP](https://github.com/chenruixu728-wq/figure-proof/archive/refs/heads/main.zip)

The [TRACE maintainer](https://github.com/kushagrathisside/TRACE/commit/8f2589621268b4c4c27cb196bfb33bbf5bfc6355) corrected three screenshot paths. Using a Knolo pack made from the later edition, a second editor can reproduce the exact 17,070-byte README from the earlier folder. Replace an image under the same name and the tool refuses the old repair. [See what the two receipts establish and repeat the comparison](gallery/README.md).

| What do you have? | Try this |
| --- | --- |
| A first draft with no approved copy | [Match five maps to their captions](https://chenruixu728-wq.github.io/figure-proof/first.html). Inspect a disagreement, a correction and a mistake both readers share. Then review your own PNG screenshots. |
| Two editions of a guide | [Compare them offline](https://chenruixu728-wq.github.io/figure-proof/workbench.html). Try **Wrong downloads**. The illustrations are correct, yet the transfer link leads to a bridge. |
| A handoff from another editor | [Recreate the TRACE fix](https://chenruixu728-wq.github.io/figure-proof/gallery.html) and test what happens when a screenshot changes. |
| A gallery that got shorter | [Remove one line from the repaired copy](https://chenruixu728-wq.github.io/figure-proof/gallery.html#omit). The editor sees which caption is missing even though the PNG is still on disk. |

![The white transfer ring is missing from the submitted diagram. Both files open.](docs/review.png)

## Try it offline

Extract the ZIP and open [first/index.html](first/index.html), [workbench/index.html](workbench/index.html) or [gallery/index.html](gallery/index.html) in a browser. Your files stay on your device. [Make a first edition](first/README.md) or [compare two guides](workbench/README.md).

Two short walkthroughs explain why the source of the approved edition matters.

1. In **[proof.html](proof.html)** choose **Try a bad baseline**. The submitted guide becomes its own reference. The misplaced figures now pass and both Knolo lookups still verify. A reviewer needs an independently chosen edition.
2. In **[handoff.html](handoff.html)** choose **What if I edit the definitions?** Both repairs fix every picture. One quietly redirects two text links. Switch to **User manual**, then **Swap two files**. The old edit would now undo a correction.

![Changing two shared definitions redirects the transfer and bridge downloads. Editing the two image labels leaves every text link intact.](docs/downloads.png)

## Replay the evidence

Tested on Windows x64 with Node 20.20.2, 22.14.0 and 26.13.1. The first command installs the locked dependencies. The other commands run locally.

```sh
npm ci --ignore-scripts --no-audit --no-fund
npm run gallery
npm run first
npm run reproduce
npm test
```

`gallery` rechecks the recorded TRACE lookups offline. To also compare the real files from GitHub, opt in with `npm run gallery -- --public`. The [local option](gallery/README.md#repeat-it) accepts two folders instead.

`first` [replays two first editions](first/README.md#replay-both-examples) without using a prior guide to choose the edits. Scripted Chrome and Edge exports restore this project's four-screenshot manual and its Knolo pack. The tram exercise includes a shared mistake. A receipt can verify retrieval even when two people picked the wrong picture.

`reproduce` verifies the [V5 edition and two native receipt bundles](pack), repeats the [bad baseline control](control/comparison.json), compares both repair strategies and checks a handoff in a fresh directory. It also tests changed prose and images. No model or remote index is involved.

| Shared-reference fixture | Possible orders | Exact repairs needed | Download targets changed by editing definitions | By editing image labels |
| --- | ---: | ---: | ---: | ---: |
| [Tram guide](sample/references-swapped.md) | 120 | 119 | 480 / 600 | 0 / 600 |
| [This project's manual](docs/submission.md) | 24 | 23 | 72 / 96 | 0 / 96 |

Both methods restore every figure in every order. These totals count repeated link checks in two constructed examples, each with one text link per picture. [Method, measured output and limitations](docs/handoff.md#compare-two-fixes).

## Review another guide

Use unique level-two headings. For several pictures under a heading, put each on its own line with distinct alt text. Their positions count. Keep the images beneath each Markdown file's own directory. Freeze a trusted edition and record its printed SHA-256 separately. For the sample below, the expected value is [already recorded](edition.json).

```sh
node figure.mjs freeze sample/approved.md runs/my-edition
node figure.mjs check sample/references-swapped.md --pack runs/my-edition --pin 63927c3169411c80dfe5188447c1130f097c44127e7bd9b9baac4c5ab6f1d023 --preview sample/proposal.md
node figure.mjs check sample/proposal.md --json
```

The middle command intentionally exits **1** because the original needs review. The last one uses the equivalent bundled edition and exits **0**. With your own guide, supply both `--pack` and `--pin` to every check. Use new output names.

- `match` means each heading, position within a gallery, parsed alt text and local image digest agrees. Whole sections may move.
- `relink` means there is one unambiguous repair. Only inline URL spans or supported image labels change. A second parse rechecks every figure, every ordinary link destination and each definition.
- `review` leaves the decision to an editor. Both `review` and `relink` exit 1. Input, verification or export errors exit **2**.

## What the receipt establishes

The CLI mounts a pinned Knolo V5 image through MCP. Two searches retrieve the figure bindings and editorial guidance. It reads each authorized card with `knolo_get` and checks the recorded query plan, result and object IDs. The CLI works without the loose source cards. Figureproof separately checks the local files. Choosing a trustworthy baseline and judging the meaning of a picture remain editorial decisions.

[Official CLI commands, pins and scope](docs/proof.md) · [Hand a review to another editor](docs/handoff.md) · [Source cards](pack/cards) · [Verification and citations](pack/evidence)

Keep private material local. An approved pack contains headings, captions, relative names and digests. The handoff HTML also includes full submitted and proposed text and local image bytes. Review only trusted files.

## License and authorship

[Apache-2.0](LICENSE). Individual entry for the [Knolo Open-Source Challenge, Lane 3](https://github.com/HiveForensics-AI/knolo-core/issues/294). The account holder authorized this submission. OpenAI Codex wrote the implementation, drew the original diagrams in code, ran the tests and prepared the documentation and recording. The English voiceover uses a synthetic catalog voice from OpenAI Sound.
