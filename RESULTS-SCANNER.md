# Recognition checks

On 34 comparison photos the scanner located **109 of 120 labeled bills**, up from 107. It found every bill with no extras on **24 photos**, up from 22. On horizontally flipped copies of those same pictures, it located **95 of 120 bills**, up from 72.

Some original photos already contain reversed lettering. Both runs use the images as supplied for the original comparison. The second run flips every image and maps detections back to the original annotation coordinates. These are two views of the same material. The UNCC photos have been used in previous comparisons and contain only $1, $5 and $10 bills.

| Photo set | Version | Located | Missed | Unmatched detections | Exact photos |
| --- | --- | ---: | ---: | ---: | ---: |
| Original photos | Previous | 107 | 13 | 2 | 22 / 34 |
| Original photos | Updated | 109 | 11 | 3 | 24 / 34 |
| Flipped copies | Previous | 72 | 48 | 0 | 12 / 34 |
| Flipped copies | Updated | 95 | 25 | 0 | 21 / 34 |
| Development photos | Previous | 81 | 15 | 2 | 14 / 24 |
| Development photos | Updated | 84 | 12 | 2 | 16 / 24 |
| Flipped development copies | Previous | 57 | 39 | 1 | 9 / 24 |
| Flipped development copies | Updated | 75 | 21 | 2 | 15 / 24 |

Both versions use the same photo groups, five reviewed annotation corrections, fitted reference banks and scan scales. Each annotation receives credit once when the denomination matches and the detected center lands inside its box. An unannotated bill can count as an extra. A correct match on one part of a photo does not guarantee a correct total.

The added unmatched detection on the originals came from a partially visible $1 bill at the left edge. The predicted center of the full bill fell outside the picture. The scene contained three $1 bills and the scanner returned three, but only two predictions qualified under the center rule.

The scanner checks the reverse orientation of ambiguous stills. It requires at least 12 agreeing print features on a reflected bill and twice the strongest initial support before changing orientation. Only one orientation contributes to the total. Live video keeps its existing scan schedule.

## Reading the labels

The percentages use only the 24 development photos. Standard mode returned 20 correct matches out of 21 with five to seven print features and 56 out of 57 with eight or more. Thorough mode returned 20 correct matches out of 21 with five to seven print features and 57 out of 58 with eight or more. These figures summarize groups of ordinary print matches. They cannot tell whether the scanner missed another bill. Crop estimates use separate validation bins. Reflected matches display feature counts and are excluded from the percentage estimates.

## Scope of the checks

All 47 transformed official US designs returned the expected denomination in each orientation. The previous release got 38 of the 47 mirrored designs right. Eight Canadian banknotes and 24 US coin images returned no US bills in either orientation. These are known designs and selected distractors. The offline Chromium tests use a simulated camera and mock speech voices. They also check that a delayed camera result encounters a newly blank frame even after the thumbnail history fills. A physical phone, a screen reader with an actual user and a real speech engine remain untested.
