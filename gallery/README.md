# Three screenshots in the wrong places

[Try the case in a browser](https://chenruixu728-wq.github.io/figure-proof/gallery.html) · [Inspect the upstream change](https://github.com/kushagrathisside/TRACE/commit/8f2589621268b4c4c27cb196bfb33bbf5bfc6355) · [Open the recorded checks](verified.json)

In the [earlier TRACE README](https://github.com/kushagrathisside/TRACE/blob/cbe6cdab52416c8edf6a1ec7e4ac854d2ca8a52f/README.md#L60-L72), two student views and an admin view share a section. All three PNG files open. The author [changed only three image paths on July 10, 2026](https://github.com/kushagrathisside/TRACE/commit/8f2589621268b4c4c27cb196bfb33bbf5bfc6355). Could another editor reproduce that exact patch from the old folder and a compact set of approved bindings?

| Original line | Caption | Earlier file | Approved file |
| ---: | --- | --- | --- |
| 60 | Student Interface 1 | screenshot1.png | screenshot2.png |
| 61 | Student Interface 2 | screenshot2.png | screenshot3.png |
| 72 | Admin Interface | screenshot3.png | screenshot1.png |

This is a retrospective test. We used the later edition to make the reference pack. The receiver gets the earlier files and a review containing that pack. The test checks whether the handoff is sufficient to reconstruct the known change. It cannot tell which screenshot depicts a student without the reference.

## Remove a line

[Try the omission exercise](https://chenruixu728-wq.github.io/figure-proof/gallery.html#omit). Start with the corrected edition and remove the reference on line 61. Both remaining pictures open. The old position labels change from 1/3 and 3/3 to 1/2 and 2/2. A literal comparison reports all three old positions as absent.

Figureproof checks the surviving caption and file pairs against the cards retrieved from the verified pack. They occur in the same order under the same heading. The local report identifies **Student Interface 2** and its approved path, `screenshots/screenshot3.png`. An editor still needs to decide whether to restore it.

This is a simulated omission. The upstream fix and the downloadable review cover the original swap. The offline exercise checks three one-line deletions using the recorded captions and file digests. The optional two-folder replay repeats them on temporary copies of the actual corrected README and local images.

## Repeat it

From the project root with Node 20.20.2 or newer, install the locked dependencies once.

```sh
npm ci --ignore-scripts --no-audit --no-fund
npm run gallery
```

This offline command checks the image pin, replays Knolo CLI `receipt verify` and `receipt cite` for each redacted receipt, then queries the local MCP server and reads the matching objects. The binding query has four hits, including an index. The guidance query has three. [review.json](review.json) contains the native V5 bytes in `image` and the original CLI results in `queries.sheet` and `queries.desk`. Without the old files the positions are claims from the review.

To compare the actual files as well, choose **one** of the following.

- `npm run gallery -- --public` reads the old README, three PNGs and the corrected README from GitHub by revision or blob ID. Each file is checked against its expected SHA-256. GitHub API limits apply.
- `npm run gallery -- --local BEFORE_DIR AFTER_DIR` uses two existing folders. Supply the [earlier tree](https://github.com/kushagrathisside/TRACE/tree/cbe6cdab52416c8edf6a1ec7e4ac854d2ca8a52f) with its `screenshots` directory, and the [later tree](https://github.com/kushagrathisside/TRACE/tree/8f2589621268b4c4c27cb196bfb33bbf5bfc6355) with its README. Preserve the original bytes, including LF line endings. No network access is needed.

The receiver writes a proposal in a fresh temporary directory before opening the later README. It checks the proposal, compares all 17,070 bytes against the later file, rechecks the five ordinary link destinations and verifies that only the three paths changed. It then replaces one PNG in the temporary copy with another under the same filename. The review must fail. Both input folders stay untouched.

```text
Recreated TRACE 8f25896 byte for byte. { changes: [ 60, 61, 72 ], links: 5, bytes: 17070, stale: 'refused' }
```

## Reuse in a receiving host

The generic command below returns JSON. With only the packet, the scope is `receipts-only` and `candidateChecked` stays false. For your own handoff, get the edition pin from the approver and the packet digest from the sender separately. [Verify a draft or proposed edit](../docs/handoff.md).

```sh
node handoff.mjs evidence gallery/review.json --pin 5d5a2a898db34d7df8a80b6e0b0c45f73c9258cbf14a9d0f8968583bba2b3d00 --digest efa45eea0daeb70dc9436064174f678e4555c79ec1877e21bf1fc7fc8d965a17
```

| Stored reference | Value |
| --- | --- |
| V5 SHA-256 | `5d5a2a898db34d7df8a80b6e0b0c45f73c9258cbf14a9d0f8968583bba2b3d00` |
| V5 stateRoot | `sha256-78700567457554c4af8b9e1ca8bb4f964b075e3c3f52089876e2dce6f1d3b454` |
| Review SHA-256 | `efa45eea0daeb70dc9436064174f678e4555c79ec1877e21bf1fc7fc8d965a17` |
| Proposed README SHA-256 | `6cbf8129e3ced44450894785cff8cd059b9eae61e5c0f29029ba3cf3cacd7b15` |

The [standalone page](index.html) shows recorded evidence. It can check the original four files and apply this one patch locally. The CLI runs Knolo. Rebuild the page with `node gallery/build.mjs`, or compare it to the checked-in copy with `node gallery/build.mjs --check`.

**Scope and credit.** This independent replay uses short captions, paths and file digests from [kushagrathisside/TRACE](https://github.com/kushagrathisside/TRACE/tree/8f2589621268b4c4c27cb196bfb33bbf5bfc6355) under its [Apache-2.0 license](https://github.com/kushagrathisside/TRACE/blob/8f2589621268b4c4c27cb196bfb33bbf5bfc6355/LICENSE). The upstream documents and images stay with their author. The pack, validation code and interactive illustration are part of Figureproof. No upstream participation or endorsement is implied.
