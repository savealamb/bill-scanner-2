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

## What this means for repeats
A repeat is caught only when both photos of the bill are read. If misses are unrelated, 88% twice is about 77%: roughly three in four face-up bills photographed twice would be caught. That is arithmetic, not a separate test. The December version caught none, because it read no serials and remembered nothing.

A bill lying face down cannot be checked. The page says how many serials it could not check.

## Read these numbers with care
- The 124 readings come from 14 different bills photographed again and again, not 124 different bills.
- The reference pictures from December were partly made from this same public set. So **finding** bills here is not an independent test. **Reading serials** is: the digit shapes and all settings came from other sessions.
- Finding bills works as it did in December. See [RESULTS-SCANNER.md](RESULTS-SCANNER.md).
- On the photos used while building the reader, it read 180 of 205 face-up bills it had located, none wrongly.
- Nobody has yet used it at a real event, and it has not been tried on a physical phone's camera with real bills.
