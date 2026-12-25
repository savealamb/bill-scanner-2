# How well it works

## The test
300 photos the serial reader had never seen, put through the finished page one by one, exactly as a person would open them. The build was frozen first and nothing was changed until all 300 were done. Then Claude, the AI that wrote most of this version, looked at every photo and compared every serial with the picture the page cut out. No second person has repeated the check.

The photos are one session (`s3`) of a public set taken by UNC Charlotte students. 202 show US bills: on wood, blankets and carpet, in poor light, held in a hand, under pens. The other 98 show only coins and clutter.

| | Result |
| --- | ---: |
| Face-up bills in the photos | 141 |
| Serial read correctly | **124** (88%) |
| Serial read **wrongly** | **0** |
| Left unread | 17 |

| | Result |
| --- | ---: |
| Bills in the photos, face up or down | 234 |
| Bills outlined with the right value | 231 |
| Bills missed | 3 |
| Extra outlines, a second one on the same bill | 6 |
| Outlines on the 98 photos without bills | 0 |

Median time per photo was 8 seconds on a busy two-core computer.

## What went wrong
- **11 serials: the page knew the bill but not exactly where it lay.** A few reference pictures are close-up crops whose place on the bill is unknown. When one of those matched, the outline sat crooked and the serial was not tried. Nine were new-style $100 bills, two were $50s.
- **5 serials were cut out but too blurred or covered to trust,** so they were left blank.
- **1 serial belonged to a bill the scanner missed.**
- **6 bills were outlined twice.** The total is then too high until you tap the extra outline and choose **Not a bill**. This is the failure to watch for.

## After the fix
This page is a later build. Two of the faults above had a known cause, so they were fixed and the same 300 photos were run again. The photos were no longer unseen, so read this as a check of the fix, not as a second test.

| Same 300 photos | Unseen test | After the fix |
| --- | ---: | ---: |
| Serials read correctly, of 141 | 124 | **133** |
| Serials read wrongly | 0 | 0 |
| Bills outlined with the right value, of 234 | 231 | 231 |
| Extra outlines | 6 | **0** |

- The eight close-up reference pictures of today's bills now have a known place on the bill.
- Two outlines that cover the same bill become one.
- A serial that would read almost as well one place to the side is now left blank. Before that change, 2 of 205 readings on the photos used for building were wrong this way, a letter taken for a digit. The build that was tested made the same two mistakes. An earlier edition of this page said there were none. After the fix it reads 198 on those photos, all correct by eye. It gave up 5 correct readings to be rid of the 2 wrong ones.

## Very dark photos
In five of the photos used for building, taken in near darkness, the page outlined bills that were not there. One showed a single $100 as three bills, $205. Those five are the darkest of all 532 photos: average brightness 19 to 30 on a scale of 0 to 255. Every photo below 36 now has each bill put to you as a question. That line was chosen on these photos, so it has not been tested on new ones. None of the 300 test photos is that dark (the darkest is 42), so the figures above are unchanged and say nothing about counting in the dark.

## What this means for repeats
A repeat is caught only when both photos of the bill are read. If misses are unrelated, the unseen test's 88% twice is about 77%: roughly three in four face-up bills photographed twice would be recognized by number. That is arithmetic, not a separate test. The December version caught none, because it read no serials and remembered nothing.

The rest are no longer added quietly. If a serial is too unclear to read but looks like one already counted, the page shows both and asks. If there is nothing to compare and an earlier photo holds bills of the same value, the page asks whether the bill is new. A bill lying face down always ends in that question. In a first photo there is nothing to compare with, so no question is asked, and the page notes how many bills have no readable serial.

The two sample photos show why. Claude read every bill in both full-size pictures by eye: seven different bills, **$20**, three of them in both photos. An earlier build counted $21, because one repeated $1 had an unclear serial and was added without a word. `test/sample_check.py` now holds the page to the count made by eye. That count is the authority in the test; it was not taken from the page.

## Read these numbers with care
- The 124 readings come from 14 different bills photographed again and again, not 124 different bills.
- The reference pictures from December were partly made from this same public set. So **finding** bills here is not an independent test. **Reading serials** is: the digit shapes and all settings came from other sessions.
- Finding bills works as it did in December. See [RESULTS-SCANNER.md](RESULTS-SCANNER.md).
- Nobody has yet used it at a real event, and it has not been tried on a physical phone's camera with real bills.
