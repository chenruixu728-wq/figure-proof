# Figureproof

**Five images load. A rider still misses the connection.**

The transfer map in a fictional tram guide shows a bridge. The same five files are present in the approved and submitted editions. Which two references should the editor change, and can someone else check the fix before publishing?

[Watch the 56-second demo](https://raw.githubusercontent.com/chenruixu728-wq/figure-proof/main/docs/walkthrough.mp4) · [Read the transcript](docs/walkthrough.md) · [Download the ZIP](https://github.com/chenruixu728-wq/figure-proof/archive/refs/heads/main.zip)

**[Open the English workbench](https://chenruixu728-wq.github.io/figure-proof/workbench.html)** · Choose **Wrong downloads**. The illustrations are now correct, yet the transfer download still leads to a bridge. Choose **Swapped maps** and test the proposed edit. Then compare two Markdown guides of your own, entirely in your browser. The [standalone file](workbench/index.html) in the ZIP works offline.

The bundled guide uses five records checked against Knolo during the build. Your own guides use a reference you choose. [What each check means and how to reproduce it](workbench/README.md).

![The white transfer ring is missing from the submitted diagram. Both files open.](docs/review.png)

## Try it offline

Extract the ZIP and open `workbench/index.html` for the live comparison. Two earlier walkthroughs explain why a pin and an independent review both matter.

1. In **[proof.html](proof.html)** choose **Try a bad baseline**. The submitted guide becomes its own reference. The misplaced figures now pass and both Knolo lookups still verify. A reviewer needs an independently chosen edition.
2. In **[handoff.html](handoff.html)** choose **What if I edit the definitions?** Both repairs fix every picture. One quietly redirects two text links. Switch to **User manual**, then **Swap two files**. The old edit would now undo a correction.

![Changing two shared definitions redirects the transfer and bridge downloads. Editing the two image labels leaves every text link intact.](docs/downloads.png)

## Replay the evidence

Tested on Windows x64 with Node 20.20.2, 22.14.0 and 26.13.1. The first command installs the locked dependencies. The other commands run locally.

```sh
npm ci --ignore-scripts --no-audit --no-fund
npm run reproduce
npm test
```

`reproduce` verifies the [V5 edition and two native receipt bundles](pack), repeats the [bad baseline control](control/comparison.json), compares both repair strategies and checks a handoff in a fresh directory. It also tests changed prose and images. No model or remote index is involved.

| Shared-reference fixture | Possible orders | Exact repairs needed | Download targets changed by editing definitions | By editing image labels |
| --- | ---: | ---: | ---: | ---: |
| [Tram guide](sample/references-swapped.md) | 120 | 119 | 480 / 600 | 0 / 600 |
| [This project's manual](docs/submission.md) | 24 | 23 | 72 / 96 | 0 / 96 |

Both methods restore every figure in every order. These totals count repeated link checks in two constructed examples, each with one text link per picture. [Method, measured output and limitations](docs/handoff.md#compare-two-fixes).

## Review another guide

Use one picture per unique level-two heading. Keep the images beneath each Markdown file's own directory. Freeze a trusted edition and record its printed SHA-256 separately. For the sample below, the expected value is [already recorded](edition.json).

```sh
node figure.mjs freeze sample/approved.md runs/my-edition
node figure.mjs check sample/references-swapped.md --pack runs/my-edition --pin 63927c3169411c80dfe5188447c1130f097c44127e7bd9b9baac4c5ab6f1d023 --preview sample/proposal.md
node figure.mjs check sample/proposal.md --json
```

The middle command intentionally exits **1** because the original needs review. The last one uses the equivalent bundled edition and exits **0**. With your own guide, supply both `--pack` and `--pin` to every check. Use new output names.

- `match` means each heading, parsed alt text and local image digest agrees. Whole sections may move.
- `relink` means there is one unambiguous repair. Only inline URL spans or supported image labels change. A second parse rechecks every figure, every ordinary link destination and each definition.
- `review` leaves the decision to an editor. Both `review` and `relink` exit 1. Input, verification or export errors exit **2**.

## What the receipt establishes

The CLI mounts a pinned Knolo V5 image through MCP. Two searches retrieve the figure bindings and editorial guidance. It reads each authorized card with `knolo_get` and checks the recorded query plan, result and object IDs. The CLI works without the loose source cards. Figureproof separately checks the local files. Choosing a trustworthy baseline and judging the meaning of a picture remain editorial decisions.

[Official CLI commands, pins and scope](docs/proof.md) · [Hand a review to another editor](docs/handoff.md) · [Source cards](pack/cards) · [Verification and citations](pack/evidence)

Keep private material local. An approved pack contains headings, captions, relative names and digests. The handoff HTML also includes full submitted and proposed text and local image bytes. Review only trusted files.

## License and authorship

[Apache-2.0](LICENSE). Individual entry for the [Knolo Open-Source Challenge, Lane 3](https://github.com/HiveForensics-AI/knolo-core/issues/294). The account holder authorized this submission. OpenAI Codex wrote the implementation, drew the original diagrams in code, ran the tests and prepared the documentation and recording. The English voiceover uses a synthetic catalog voice from OpenAI Sound.
