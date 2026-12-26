# Bill Scanner

Photograph a fundraiser's cash box a handful at a time. Get a count two people can sign.

One offline web page. It outlines and adds up US bills, keeps a running total, compares serial numbers and asks when a bill may already be counted, and closes the box: coins, over or short, next time's float and a printed count sheet. No server, account or network access.

![Counting: a bill from the first handful turns up again](docs/count.jpg)

| Close the box | Phone-sized browser window |
| --- | --- |
| ![Coins, over or short, and the float split](docs/close.jpg) | ![The same question at phone width](docs/phone.jpg) |

The narrow screenshots show Chromium at phone width. Camera tests used a simulated feed. We have not tested on a physical phone or counted cash at an event.

The same two photos in the 13 December version and now:

![December forgets the first photo; now both photos make one count of $20](docs/before-and-now.jpg)

New in this version: [PATCH-NOTES.md](PATCH-NOTES.md). How well it works: [RESULTS.md](RESULTS.md). How to use it: [START.md](START.md).

It comes in four switchable styles. Banknote is the default.

| Banknote | Glass |
| --- | --- |
| ![Banknote style](docs/styles/banknote.jpg) | ![Glass style](docs/styles/glass.jpg) |

| Night | Plain |
| --- | --- |
| ![Night style](docs/styles/night.jpg) | ![Plain style](docs/styles/plain.jpg) |

![The four styles at phone width](docs/styles/phones.jpg)

It cannot tell a real bill from a fake one, and it can miss or misread a bill. Check the outlines before you add a handful.

## Build and check

Needs Python 3.11 or newer. The browser checks need Playwright, the arithmetic check Node.

```sh
python3 build.py                                  # writes index.html and dist/index.html (about 24 MB)
python3 -m pip install playwright==1.60.0
python3 -m playwright install chromium
python3 test_browser.py dist/index.html           # scanner, styles, camera
python3 test/flow_check.py dist/index.html        # saving, closing the box, bad files
python3 test/review_check.py dist/index.html      # correcting, removing and repeated bills
python3 test/sample_check.py dist/index.html      # both sample photos against a count made by eye
node --test test/cashbox.test.js                  # cash arithmetic
```

Open `index.html` in a recent browser. [START.md](START.md) is the user guide.

## What is here

| Path | What it holds |
| --- | --- |
| `template.html`, `scanner.css`, `scanner.js` | Page layout, the default style and the controls |
| `box-ui.js`, `box.css` | Reviewing a photo, the running box, repeat questions |
| `serials.js`, `serial-digits.json` | Reading serial numbers |
| `cashbox.js` | Money arithmetic, float split, CSV. No page code |
| `close.html`, `close.css`, `close-ui.js` | The Close screen and the printed sheet |
| `poses.json`, `tools/` | Where each reference sits on the official design, and the scripts that worked it out |
| `themes.css`, `themes.js` | The Glass, Night and Plain styles and the style picker |
| `wallpaper.js`, `twilight.webp` | The animated lake wallpaper and the still backdrop for Glass |
| `prints.js`, `camera-matcher.js`, `camera-loop.js`, `rescue.js` | Recognition: feature matching, live tracking and confirmation |
| `*-model.json`, `camera-prints.json`, `*-calibration.json`, `scan-policy.json` | Fitted reference banks and settings, checked by `model.sha256` |
| `samples/`, `examples.json` | Two sample photos and the specimen images in the live demo |
| `build.py`, `render_prints.py` | Fold everything into one page |
| `test_browser.py` | Offline browser check of scanning, camera handling, speech, styles and layout |
| `HANDOFF.md`, `ARTWORK.md`, `NOTICE.md` | Editing notes, wallpaper source, credits and licences |

The built page is not committed; `build.py` recreates it in about a second. Training photographs, source manifests and evaluation records are kept in a separate training workspace and are not part of this repository.

Licensed under Apache 2.0. See [NOTICE.md](NOTICE.md) for third-party credits.
