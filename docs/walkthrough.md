# Figureproof in under a minute

[Watch the English demo](https://raw.githubusercontent.com/chenruixu728-wq/figure-proof/main/docs/walkthrough.mp4) · [Timed captions](walkthrough.en.vtt) · [Hands-on guide](handoff.md) · [Repository](../README.md)

The opening uses two original maps from a fictional tram guide. A passenger from Mill can change lines for Market only where there is a shared station. The other route carries them straight to Pier. The recording combines local browser actions and data from the CLI with explanatory cards, highlights and synthetic English narration.

## Transcript

| Time | Narration |
| --- | --- |
| 0:00.00 | Every picture loads. So why did we miss our train? |
| 0:03.64 | Look closely. On the left, the tracks cross on a bridge. |
| 0:07.48 | Only the white ring means you can transfer. |
| 0:10.56 | Figureproof checks the pictures against an approved guide. |
| 0:14.12 | A pinned Knolo pack pairs each heading with the right image. |
| 0:18.56 | Two fixes look right. |
| 0:20.68 | Change the shared definitions, and every picture lands in place. |
| 0:24.48 | But click the transfer map, and you’ll download the bridge. |
| 0:28.28 | Change just the image labels, and every download stays intact. |
| 0:32.20 | We tested all one hundred and forty-four arrangements across two guides. |
| 0:37.04 | Here’s the same problem in our own manual. |
| 0:40.16 | The author swaps two screenshots, keeping the same file names. |
| 0:44.72 | Both Knolo receipts still verify. |
| 0:47.32 | But the old fix would now break the guide. |
| 0:50.40 | Figureproof stops the edit. |
| 0:52.52 | You can replay these checks offline. |

## Reproduce the scenes

1. Open `proof.html` offline and select **Change lines**. The submitted column lacks the white ring. **Check evidence** shows the [approved V5 pin](../pack/pin.json) and records.
2. Open `handoff.html`. Select **Tram guide**, then **What if I edit the definitions?** The transfer and bridge downloads on line 37 trade places under the alternative. [The comparison](../handoff/comparison.json) covers all 120 orders of the five diagrams and all 24 orders of the four manual screenshots.
3. Select **User manual** and **Swap two files**. Original references now lead to the correct screenshots. The old proposal is withheld. **Open evidence** shows the approved card and the two queries recorded at export.
4. After installing the locked dependencies, run `npm run reproduce`. The [receiving workflow](handoff.md) checks both native receipts and reads the current inputs. The standalone browser demo itself only compares local names and bytes.

The figures, recording, supporting code and examples were created for this entry with OpenAI Codex. The voiceover uses a synthetic catalog voice from OpenAI Sound.
