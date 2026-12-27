# Figureproof workbench

[Open the English demo](https://chenruixu728-wq.github.io/figure-proof/workbench.html) or open [index.html](index.html) from an extracted copy. No account, upload or install is needed. Use a browser with Web Crypto on HTTPS or in a local file.

## One minute with the tram guide

1. **Swapped maps.** The bridge is under “Change lines”. The files are all there. Save the proposed Markdown or choose **Test proposal**. The download links stay put.
2. **Wrong downloads.** All five images now match. The editor changed the shared definitions, so two ordinary download links lead to the other drawing. The page withholds the proposal.
3. **Missing file.** One reference has no file. The workbench cannot invent a replacement.
4. **Approved copy.** Edit a heading or alt text. Check the draft again. The previous result disappears as soon as you edit the input.

The draft is editable. The sample reference comes from the five plate records retrieved from the [Knolo pack](../pack). Inspect any finding for the expected and observed file digests and the retrieved object ID.

## Your own files

Choose **My own files**. For each version, select a small folder containing the Markdown and assets. Choose the correct document if several are present. When the images sit beside the document, you can also select them together with **Choose files**. Opening a folder exposes its file list to this page. Make a small, clean copy first.

Use UTF-8, unique level-two headings and meaningful alt text. A heading may cover a gallery. Use a separate line and distinct alt text for each image. The order of pictures within that section matters. A caption change or extra picture blocks automatic relinking. Paths start at the folder containing each selected Markdown file. A copied file with a new name can still match. Keeping an old name does not hide changed bytes.

The page reads Markdown and referenced picture bytes on this device. User images are hashed without being rendered. No remote image is fetched. The JSON report can include file names, link targets, headings, alt text and hashes. The proposed Markdown contains your original content. Treat both as private if the source is private.

The workbench accepts 512 entries per selection, 256 KiB of Markdown per document, and up to 64 MiB of referenced images per document with a limit of 16 MiB per file. It cannot inspect symbolic links or prove that two selected copies came from independent sources. For release work, use the [CLI and handoff procedure](../README.md#review-another-guide) with an independently supplied pin.

## When a gallery changes length

For a shorter section, Figureproof can identify omitted references if each remaining picture matches a distinct approved caption and file digest in order. It never fills the gap. A different path to the same bytes is fine. A new picture, a reordered pair, changed bytes, unreadable files or an edited caption can leave the correspondence uncertain. Review the whole group in that case.

The exported comparison keeps the original position in `slot` and the new position in `draftSlot` for each retained picture in an aligned group. The list of omitted references describes that section. A picture may still be on disk or appear elsewhere. The CLI uses the same explanation. Portable v1 review records keep the literal position checks so earlier readers can replay them.

The [gallery tests](../test/gallery.test.mjs) cover all 205 nonempty shorter sequences drawn from five distinct figures without repetition. All 30 that keep their relative order identify the missing captions. The other 175 request group review. None offers a rewrite. These are constructed cases.

## What was verified

The build mounts the V5 image over MCP, checks both saved bundles with the Knolo CLI, replays the searches and retrieves each card. It refuses to build if the sample source, plate records or image bytes disagree. See the [edition](../edition.json), [sheet verification](../pack/evidence/sheet.verify.json), [desk verification](../pack/evidence/desk.verify.json) and [how the records are checked](../lib/knolo.mjs).

For a quick integrity check, expand **How the sample uses Knolo** and select an original [image](../pack/sheet.v5), [sheet bundle](../pack/evidence/sheet.receipt.json) or [desk bundle](../pack/evidence/desk.receipt.json). Try the [other reference](../control/self-approved/sheet.v5) too. Its bytes differ even though the file name is identical. This optional browser check compares exact file hashes. Native verification still runs in the CLI. Pin the application independently if tampering is a concern.

With your own copies the page compares the second document against the first directly. No Knolo receipt is issued for them. In both modes a successful comparison depends on the quality of the reference.

## Reproduce the checks

Run from the project root. The first command installs the locked packages.

```sh
npm ci --ignore-scripts --no-audit --no-fund
npm run verify
node --test test/workbench.test.mjs
```

The [tests](../test/workbench.test.mjs) use the same [Markdown reader](../lib/read.mjs), [comparison and edit guards](../lib/compare.mjs) as the CLI. They compare every report across the 120 permutations of the tram guide and 24 of the manual. All 142 nonidentity repairs reproduced the approved source, with 696 ordinary link checks across the 144 cases. The fixtures are two documents with repeated permutations. They say little about coverage on other Markdown styles.

The standalone bundle was exercised in Chrome and Edge with those same 144 permutations. Separate checks covered the missing file, shared definitions, a changed file at the same path, an outside URL, nested folders, a UTF-8 BOM, CRLF, saved output and a deliberately different sample pack. The page is an aid to editorial review. It does not decode arbitrary user images or establish that any map is correct.

## Optional browser build

The standalone file is ready to use. Only rebuilders need the second, isolated lockfile.

```sh
npm ci --prefix workbench --ignore-scripts --no-audit --no-fund
node workbench/build.mjs --check
```

Run the build without `--check` to regenerate [index.html](index.html). The browser uses the same parser and rules, Web Crypto for SHA-256, and a selected-file adapter. It also compares ordinary Markdown link targets between editions before offering a repair. The build substitutes a synchronous source-digest check for the CLI helper and refuses to include Node filesystem operations. Third-party license notices are embedded in the page. The project remains under [Apache-2.0](../LICENSE).
