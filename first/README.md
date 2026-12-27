# A first edition with no approved copy

[Match the maps yourself](https://chenruixu728-wq.github.io/figure-proof/first.html) · [Open the offline file](index.html) · [Existing reference? Compare two editions instead](../workbench/README.md)

A transfer map belongs beside **Change lines**. An overpass belongs beside **Cross without changing**. Both files load, so a link checker has no reason to complain. If the editor freezes the first draft immediately, the pack will faithfully preserve the mistake.

Here two readers choose pictures separately before the editor creates a pack. The page hides filenames, original positions and the other review during selection. A mismatch gives the editor line numbers and the two choices side by side. The copy stays unavailable until every selection agrees and the proposed change passes a second parse.

**Try the failure first.** Choose **See a disagreement**. Inspect the white ring and the bridge gap at lines 15 and 21. Then try **Both correct** and **Same mistake**. The scripted examples have an answer key. A real first draft has none. Matching choices justify another look, especially when a caption is ambiguous.

## Use your own screenshots

1. Make a small copy of the Markdown and all its local PNG files. Give both readers the same bytes. Each opens **My files** in a separate session, selects the folder and chooses the draft. Individual file selection works when pictures sit beside the Markdown.
2. Select one picture per caption. Each session shuffles the pictures. Click the arrow to enlarge one. Selecting a used picture moves it. Use **Clear choice** for an uncertain caption. Resolve ambiguous wording with the author before finishing.
3. Each reader selects **Finish my review** and **Save my review**. Exchange only those JSON files through a channel you trust. One reader selects **Open second review**. Do this only after both reviews are complete.
4. If the choices agree, inspect **every** caption and picture. Confirm the check, save the Markdown copy and put it beside the original so relative links work. The browser leaves the original files alone. If anything changed, start again.
5. Recheck the actual files on disk and create a Knolo pack only after editorial approval. In the commands below, give the two downloads the names `one.json` and `two.json`. Use an unused sibling path for the output and a new pack directory.

```sh
npm ci --ignore-scripts --no-audit --no-fund
node first/check.mjs draft.md one.json two.json
node first/check.mjs draft.md one.json two.json --save-as agreed.md
node figure.mjs freeze agreed.md new-pack
```

Run from the extracted repository. The first check is a dry run. Exit codes are 0 for agreement, 1 for a hold and 2 for invalid input or a write error. The CLI refuses overwrite. Keep the printed pack SHA-256 separately. To check a later revision, follow [Review another guide](../README.md#review-another-guide).

## Replay both examples

After the root install, run `npm run first`. The command uses temporary folders and the installed Knolo CLI and MCP server. It downloads nothing. Both replays reparse the result and verify two Knolo queries. The two source documents each exercise different Markdown syntax.

| Input | Outcome | Independent check |
| --- | --- | --- |
| [Tram draft](../sample/swapped.md) and two different scripted selections | Hold at lines 15 and 21 | No output file, so the next trial can use the same name |
| Same draft and two correct selections | Two image paths change | Exact [original guide](../sample/approved.md) and [five-card pin](../edition.json) |
| Same draft and two identical mistakes | The general comparison accepts the wrong order | Only the practice answer key exposes the error |
| [Screenshot manual](../docs/first-draft.md) and scripted [Chrome](example/chrome.json) and [Edge](example/edge.json) exports | Two image labels change and four download targets stay fixed | Exact [manual](../docs/field-guide.md) and prior [four-card pack pin](../docs/handoff.md) |

The manual is a complete exercise for **My files**. Select `docs/first-draft.md`, `review.png`, `control.png`, `shared-labels.png` and `orders.png` together, or select the entire `docs` folder and choose `first-draft.md`. Try a fresh review against either browser export. Both stored sessions used scripted choices based on the known manual. Their display orders differed.

The [test suite](../test/first.test.mjs) enumerates all **120 × 120** ordered pairs of possible selections for the tram guide. All 14,280 differing pairs produce holds. The other 120 reproduce the agreed assignments, including 119 orders that differ from the original. These counts test the comparison rule. They say nothing about how often people choose the right map.

## What gets checked

- A review is short JSON with a format version, a random session ID, the draft SHA-256 and two ordered lists of image SHA-256 values. One records the original placements and the other records the choices. Exchanging two pictures under the same filenames invalidates an old review even if every file digest is still present.
- The browser reads selected files locally and checks them again before export. A file picker can supply snapshots. There is no filesystem lock. Use the CLI with the current files after moving or updating anything.
- The comparator accepts original, distinct session records of at most 4 KiB. Keep the downloaded bytes intact, including the final LF. A session ID detects an accidental self-comparison. It cannot authenticate a person, prevent fabrication or prove independence. Digests can identify known files.
- The editor can exchange simple inline image paths or full reference labels. It leaves definitions and ordinary Markdown links intact. An already incorrect text link can therefore stay incorrect. Mixing the two syntaxes in a swap, complex titles or ambiguous labels can require manual work.
- The pack contains headings, alt text, image paths and digests. Private drafts, reviews and packs should stay private. The receipts verify retrieval of recorded bindings. They cannot establish the meaning of a picture.

## Limits and rebuild

Use trusted UTF-8 Markdown, descriptive alt text and 1–24 distinct pictures below H2 headings. In a gallery, use one image per line and distinct captions. For browser imports, use still PNG files only. The five built-in SVG diagrams are checked at build time. Selected folders may contain up to 512 files. Limits are 256 KiB of Markdown, 16 MiB and 6 million pixels per image, 8,192 pixels per side, and 64 MiB and 30 million pixels for the full set.

The page shares the Markdown parser and repair rules with the CLI. It has no network requests or persistent storage. The build uses the optional toolchain in `workbench`. From the root, after the normal install, run the following to compare the generated page with the checked-in file.

```sh
npm ci --prefix workbench --ignore-scripts --no-audit --no-fund
node workbench/build-first.mjs --check
```

Omit `--check` to regenerate. [Apache-2.0](../LICENSE). See the [project credits](../README.md#license-and-authorship).
