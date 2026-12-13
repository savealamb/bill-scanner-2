# Bill scanner

A single offline web page that recognises US banknotes from the camera, a photo or a built-in sample, outlines each bill and adds up the total. Everything runs in the browser: no server, account or network access.

It comes in four switchable styles. Banknote is the default.

| Banknote | Glass |
| --- | --- |
| ![Banknote style](docs/styles/banknote.jpg) | ![Glass style](docs/styles/glass.jpg) |

| Night | Plain |
| --- | --- |
| ![Night style](docs/styles/night.jpg) | ![Plain style](docs/styles/plain.jpg) |

![The four styles on a phone](docs/styles/phones.jpg)

This is a recognition prototype. It cannot authenticate currency, and it can miss, misread or double-count a bill. [RESULTS-SCANNER.md](RESULTS-SCANNER.md) gives the measured scope.

## Build and check

Needs Python 3.11 or newer. Only the browser check needs Playwright.

```sh
python3 build.py                                  # writes index.html and dist/index.html (about 21 MB)
python3 -m pip install playwright==1.60.0
python3 -m playwright install chromium
python3 test_browser.py dist/index.html
```

Open `index.html` in a recent browser. [START.md](START.md) is the user guide.

## What is here

| Path | What it holds |
| --- | --- |
| `template.html`, `scanner.css`, `scanner.js` | Page layout, the default style and the controls |
| `themes.css`, `themes.js` | The Glass, Night and Plain styles and the style picker |
| `wallpaper.js`, `twilight.webp` | The animated lake wallpaper and the still backdrop for Glass |
| `prints.js`, `camera-matcher.js`, `camera-loop.js`, `rescue.js` | Recognition: feature matching, live tracking and confirmation |
| `*-model.json`, `camera-prints.json`, `*-calibration.json`, `scan-policy.json` | Fitted reference banks and settings, checked by `model.sha256` |
| `examples.json` | The two marked specimen images used by the sample |
| `build.py`, `render_prints.py` | Fold everything into one page |
| `test_browser.py` | Offline browser check of scanning, camera handling, speech, styles and layout |
| `HANDOFF.md`, `ARTWORK.md`, `NOTICE.md` | Editing notes, wallpaper source, credits and licences |

The built page is not committed; `build.py` recreates it in about a second. Training photographs, source manifests and evaluation records are kept in a separate training workspace and are not part of this repository.

Licensed under Apache 2.0. See [NOTICE.md](NOTICE.md) for third-party credits.
