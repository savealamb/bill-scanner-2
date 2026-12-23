# US bill scanner handoff

The standalone scanner and its editable source are separate archives. Work in a clean scanner directory. The paper texture, typeface, engraved artwork and wallpaper are all embedded in the page. Keep the scanner on its own origin and out of other repositories. No account, API credentials, recordings or server process are required to build it.

## Build and check

Extract the source archive. Run the following in its root with Python 3.11 or newer. Only the browser check needs Playwright.

```sh
sha256sum --check SHA256SUMS
python3 build.py
python3 -m pip install playwright==1.60.0
python3 -m playwright install chromium
python3 test_browser.py dist/index.html
python3 test/sample_check.py dist/index.html   # both sample photos against a count made by eye
```

The two generated HTML files are identical. The runtime archive includes the ready-to-open page and a short guide. The browser needs camera permission and may require HTTPS or localhost. The sample and photo modes work offline.

## Editing guide

- `DESIGN.md` explains the counting flow. `cashbox.js` holds every sum in whole cents and has its own tests. `box-ui.js` never adds a photo to the box until the person presses Add.
- A photo's worker sends the bills first, then one serial at a time. `Serials.decide` returns nothing unless the reading is trustworthy. Do not loosen it without the check in `RESULTS.md`. `Serials.resemble` compares an unclear row with a known serial; a match may only ever lead to a question.
- `poses.json` belongs to the exact reference banks beside it. Refit it with `tools/` if a bank changes.

- Change the layout and controls in `template.html`, `scanner.css` and `scanner.js`. Rebuild after edits.
- `themes.css` holds the three alternate styles (Glass, Night, Plain) and `themes.js` the picker in the footer. Banknote is `scanner.css` on its own. A style sets colours, type, corners and shadows through the variables in its first rule; sizes and breakpoints stay in `scanner.css`, with `--title-scale` and `--amount-scale` for wider typefaces. Add `#style=glass` to the address to open the page in a style. The browser check runs the layout assertions in every style, so add a new style's name to that loop.
- Glass does not blur the live wallpaper. `wallpaper.js` draws a small still copy of what lies behind the card into `#frost` whenever the layout or wallpaper changes, and dims it for bright wallpapers so light text keeps at least 4.5:1 contrast. Keep it that way: blurring behind an animating canvas is slow on phones.
- `wallpaper.js` animates light and birds over `twilight.webp`. The moon position, waterline, shoreline and overlay dimensions correspond to this artwork. See `ARTWORK.md` for its source. The custom wallpaper picker uses its own canvas and discards the file after loading. Keep its input separate from the scanner.
- The still-photo matcher can retry ambiguous scenes in reverse. Preserve the single-orientation total, clockwise outlines and evidence counts for mirrored matches.
- `camera-loop.js` handles worker startup, motion tracking and confirmation. Preserve the rule that two passes on one video frame cannot confirm a weak match.
- `camera-matcher.js` and `prints.js` match features against the fitted banks. Photos and thorough scans use the small-scale references across the full frame. Ordinary camera passes use them on enlarged crops. Any change to descriptor extraction requires a refit in the training workspace.
- Keep the local speech check, screen-reader updates, clear sample label and Stop behavior. Test denied permissions, closing during camera startup, switching to photos and the no-worker fallback.
- Keep the network policy intact. The package contains the fitted descriptors, deployment settings, calibration summaries and two marked demo specimens. The full training and evaluation collections stay separate.

See `RESULTS-SCANNER.md` for the measured scope. There is no physical-device accuracy claim. A useful next test is a labeled phone-camera trial with separated and overlapping bills, glare, motion and empty scenes.
