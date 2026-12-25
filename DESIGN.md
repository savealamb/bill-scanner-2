# Next version: close the box

At kickoff the scanner showed one estimated total for whatever was in view. Nothing could be corrected, added up across photos, or kept. This version turns that reading into a checked count of a fundraiser's cash box.

## Flow
1. **Count.** Photograph the bills a handful at a time. Every outline can be tapped to fix its value or remove it; tapping bare table adds a missed bill. A value guessed from a small piece, the weaker of two values on one bill, and everything in a very dark photo has to be answered before the handful can be added.
2. **Repeat check.** Each face-up bill's printed serial is compared with the bills already counted. A likely repeat shows both serials side by side and the person decides. A serial too unclear to read is still compared with the known ones, and a likeness is only a reason to ask. A bill with no serial to compare has to be confirmed once the box holds bills of its value.
3. **Close.** Type the coins, the starting cash and the recorded sales. See over or short, which bills to leave as the next float, and what goes to the bank. Print a count sheet with two signature lines, or save a CSV.

## Files
- `cashbox.js` — arithmetic and state only. No DOM. Runs in Node for tests.
- `serials.js` — flattens a bill from the full-size photo and compares serials. No DOM beyond canvases passed in.
- `box-ui.js`, `box.css` — the screens.
- `test/` — `node --test test/cashbox.test.js`

## Rules
- Money is integer cents everywhere in `cashbox.js`.
- No network, no dependency, no build step beyond `build.py`.
- The person has the last word on every bill. The scanner never silently removes one.
