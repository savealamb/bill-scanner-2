#!/usr/bin/env python3
"""Browser checks for the close screen. Development only.

Run `python3 test/make-close-harness.py` first, then this file with Playwright installed.
Screenshots and the sample PDF go to ../work/close-shots/.
"""
import re
from datetime import date
from pathlib import Path

from playwright.sync_api import sync_playwright

HERE = Path(__file__).resolve().parent
ROOT = HERE.parent
HARNESS = HERE / 'close-harness.html'
OUT = ROOT.parent / 'work' / 'close-shots'
OUT.mkdir(parents=True, exist_ok=True)

CONSOLE = []
DIALOGS = []
CHECKS = []


def attach(page):
    page.on('console', lambda m: CONSOLE.append(f'{m.type}: {m.text}') if m.type == 'error' else None)
    page.on('pageerror', lambda e: CONSOLE.append(f'pageerror: {e}'))
    page.on('dialog', lambda d: (DIALOGS.append(d.message), d.dismiss()))


def ok(cond, msg):
    if not cond:
        raise AssertionError(msg)
    CHECKS.append(msg)


def snapshot(page):
    return page.evaluate('JSON.stringify(window.closeHarness.box)')


def restore(page, snap):
    page.evaluate(
        """s => {
          if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
          const b = window.closeHarness.box, o = JSON.parse(s);
          for (const k of Object.keys(b)) delete b[k];
          Object.assign(b, o);
          CloseView.render();
        }""",
        snap,
    )


def type_into(page, sel, text):
    loc = page.locator(sel)
    loc.click()
    loc.press('Control+a')
    page.keyboard.type(text)
    return loc


LAYOUT_JS = """() => {
  const view = document.getElementById('close-view');
  const W = window.innerWidth;
  const vis = el => {
    if (!el) return false;
    const s = getComputedStyle(el);
    if (s.display === 'none' || s.visibility === 'hidden') return false;
    const r = el.getBoundingClientRect();
    return r.width > 0.5 && r.height > 0.5;
  };
  const rectOf = el => { const r = el.getBoundingClientRect(); return {l:r.left, t:r.top, r:r.right, b:r.bottom, w:r.width, h:r.height}; };
  const hit = (a, b) => Math.min(a.r, b.r) - Math.max(a.l, b.l) > 0.6 && Math.min(a.b, b.b) - Math.max(a.t, b.t) > 0.6;
  const overlaps = [];
  const name = el => (el.id || el.className || el.tagName) + '';
  const group = (sel, label) => {
    const els = Array.from(view.querySelectorAll(sel)).filter(vis);
    for (let i = 0; i < els.length; i++) for (let j = i + 1; j < els.length; j++) {
      if (els[i].contains(els[j]) || els[j].contains(els[i])) continue;
      if (hit(rectOf(els[i]), rectOf(els[j]))) overlaps.push(label + ': ' + name(els[i]) + ' vs ' + name(els[j]));
    }
  };
  group('.cv-coins, .cv-money, .cv-result, .cv-leave, .cv-split, .cv-actions', 'blocks');
  group('.cv-row', 'rows');
  group('.cv-field', 'fields');
  group('.cv-col', 'cols');
  group('.cv-buttons button', 'buttons');
  group('.cv-top > *', 'top');
  for (const el of view.querySelectorAll('.cv-row, .cv-field, .cv-result, .cv-top, .cv-actions, .cv-buttons, .cv-cols, .cv-split, .cv-figs')) {
    const kids = Array.from(el.children).filter(vis);
    for (let i = 0; i < kids.length; i++) for (let j = i + 1; j < kids.length; j++) {
      if (hit(rectOf(kids[i]), rectOf(kids[j]))) overlaps.push('inside ' + name(el) + ': ' + name(kids[i]) + ' vs ' + name(kids[j]));
    }
  }
  const out = [], smallText = [], smallInputs = [], smallButtons = [], poking = [];
  for (const el of view.querySelectorAll('*')) {
    if (!vis(el)) continue;
    const r = rectOf(el), s = getComputedStyle(el);
    if (el.parentElement && view.contains(el.parentElement)) {
      const pr = rectOf(el.parentElement);
      if (r.l < pr.l - 0.6 || r.r > pr.r + 0.6) poking.push(name(el) + ' ' + Math.round(r.l) + '..' + Math.round(r.r) + ' in ' + name(el.parentElement) + ' ' + Math.round(pr.l) + '..' + Math.round(pr.r));
    }
    if (r.l < -0.5 || r.r > W + 0.5) out.push(name(el) + ' ' + Math.round(r.l) + '..' + Math.round(r.r));
    const hasText = Array.from(el.childNodes).some(n => n.nodeType === 3 && n.textContent.trim());
    if (hasText && parseFloat(s.fontSize) < 12.99) smallText.push(name(el) + ' ' + s.fontSize);
    if (el.tagName === 'INPUT' && (parseFloat(s.fontSize) < 15.99 || r.h < 43.9)) smallInputs.push(name(el) + ' ' + s.fontSize + '/' + r.h);
    if (el.tagName === 'BUTTON' && r.h < 43.9) smallButtons.push(name(el) + ' ' + r.h);
  }
  const tracks = sel => {
    const el = view.querySelector(sel);
    return el ? getComputedStyle(el).gridTemplateColumns.split(' ').filter(x => x).length : 0;
  };
  return {
    W,
    docW: Math.max(document.documentElement.scrollWidth, document.body.scrollWidth),
    out, overlaps, poking, smallText, smallInputs, smallButtons,
    bodyCols: tracks('.cv-body'), splitCols: tracks('.cv-cols'), topCols: tracks('.cv-top'),
  };
}"""


def main():
    with sync_playwright() as pw:
        browser = pw.chromium.launch()
        ctx = browser.new_context(viewport={'width': 1280, 'height': 900})
        page = ctx.new_page()
        attach(page)
        page.goto(HARNESS.as_uri())
        page.wait_for_load_state('load')
        page.evaluate('document.fonts ? document.fonts.ready : null')

        # ---- initial screen state ----
        ok(page.evaluate("document.getElementById('count-sheet').parentElement === document.body"), 'sheet is a direct child of body')
        ok(page.evaluate("getComputedStyle(document.getElementById('count-sheet')).display") == 'none', 'sheet is hidden on screen')
        ok(page.locator('#close-view').is_visible(), 'close view is visible in harness')
        ok(page.locator('#close-title').inner_text() == 'Close the box', 'heading text')
        ok(page.locator('#close-event').get_attribute('maxlength') == '80', 'event input maxlength 80')
        ok(page.locator('#close-counted').inner_text() == '$160.52', 'sample counted total')
        ok(page.locator('#close-parts').inner_text() == 'Bills $140.00 · Coins $20.52', 'bills and coins breakdown')
        ok(page.locator('#close-should-row').is_visible() and page.locator('#close-should').inner_text() == '$150.00', 'should be total')
        ok(page.locator('#close-diff-label').inner_text() == 'Over' and page.locator('#close-diff').inner_text() == '$10.52', 'over wording')
        ok(page.locator('#close-c25-run').inner_text() == '$10.25', '25c running value')
        ok(page.locator('#close-c1-run').inner_text() == '$0.37', '1c running value')
        ok(page.locator('#close-sales').input_value() == '100.00' and page.locator('#close-start').input_value() == '50.00', 'money inputs show amounts')
        ok(page.locator('#close-leave').input_value() == '80.00', 'leave input shows amount')
        ok(not page.locator('#close-plan-note').is_visible(), 'no plan note for exact float')
        ok('$80.00' in page.locator('#close-leave-foot').inner_text(), 'leave total $80.00')
        ok('$80.52' in page.locator('#close-bank-foot').inner_text(), 'bank total $80.52')
        ok(page.locator('#close-split').is_visible() and page.locator('#close-print').is_visible() and page.locator('#close-csv').is_visible(), 'split and print/CSV visible with a box')
        ok(not page.locator('#close-empty').is_visible(), 'empty note hidden with a box')
        snap = snapshot(page)

        # ---- typing coins updates totals ----
        c25 = type_into(page, '#close-c25', '45')
        ok(c25.input_value() == '45', 'typed coin count kept')
        ok(page.locator('#close-c25-run').inner_text() == '$11.25', 'running value follows typed coins')
        ok(page.locator('#close-counted').inner_text() == '$161.52', 'counted follows typed coins')
        ok(page.locator('#close-should').inner_text() == '$150.00' and page.locator('#close-diff-label').inner_text() == 'Over', 'verdict follows typed coins')
        ok(page.locator('#close-diff').inner_text() == '$11.52', 'over amount follows typed coins')
        restore(page, snap)

        # ---- invalid text: message, old total kept, text kept ----
        c5 = type_into(page, '#close-c5', 'abc')
        ok(c5.input_value() == 'abc', 'invalid coin text is kept')
        ok(c5.get_attribute('aria-invalid') == 'true', 'invalid coin input marked aria-invalid')
        ok('close-c5-err' in c5.get_attribute('aria-describedby'), 'invalid input described by its message')
        err = page.locator('#close-c5-err').inner_text()
        ok(page.locator('#close-c5-err').is_visible() and 'Still' in err and '12' in err, 'invalid coin message names last good count')
        ok(page.locator('#close-c5-run').inner_text() == '$0.60', 'running value keeps last good count')
        ok(page.locator('#close-counted').inner_text() == '$160.52', 'total keeps last good value')
        ok(page.locator('#close-using').is_visible(), 'result marks that typed text is not used')
        page.keyboard.type('d')
        ok(c5.input_value() == 'abcd', 'more typing keeps invalid text')
        c5.press('Control+a')
        page.keyboard.type('10')
        ok(c5.input_value() == '10' and c5.get_attribute('aria-invalid') is None, 'fixing text clears aria-invalid')
        ok(page.locator('#close-c5-err').inner_text() == '', 'fixing text clears message')
        ok(page.locator('#close-c5-run').inner_text() == '$0.50' and page.locator('#close-counted').inner_text() == '$160.42', 'fixed count updates total')
        ok(not page.locator('#close-using').is_visible(), 'result note hides when text is fixed')
        restore(page, snap)

        sales = type_into(page, '#close-sales', 'x')
        ok(sales.input_value() == 'x', 'invalid money text is kept')
        err = page.locator('#close-sales-err').inner_text()
        ok('$100.00' in err and 'Still' in err, 'invalid money message names last good amount')
        ok(page.locator('#close-should').inner_text() == '$150.00' and page.locator('#close-counted').inner_text() == '$160.52', 'invalid money keeps old totals')
        ok(page.locator('#close-using').is_visible(), 'invalid money shows result note')
        sales.press('Control+a')
        page.keyboard.type('120')
        ok(page.locator('#close-sales-err').inner_text() == '' and page.locator('#close-should').inner_text() == '$170.00', 'fixed sales updates should be')
        ok(page.locator('#close-diff-label').inner_text() == 'Short' and page.locator('#close-diff').inner_text() == '$9.48', 'short wording after sales edit')
        restore(page, snap)

        # ---- short / over / match / raised wording ----
        page.evaluate('window.closeHarness.box.sales = 20000; CloseView.render()')
        ok(page.locator('#close-diff-label').inner_text() == 'Short' and page.locator('#close-diff').inner_text() == '$89.48', 'short word and amount')
        ok(page.locator('#close-should').inner_text() == '$250.00', 'short should-be total')
        page.evaluate('window.closeHarness.box.sales = 11052; CloseView.render()')
        ok(page.locator('#close-diff-label').inner_text() == 'Matches' and page.locator('#close-diff').inner_text() == '$0.00', 'matches wording')
        page.evaluate('window.closeHarness.box.sales = null; CloseView.render()')
        ok(not page.locator('#close-should-row').is_visible(), 'should-be row hidden without sales')
        ok(page.locator('#close-diff-label').inner_text() == 'Raised' and page.locator('#close-diff').inner_text() == '$110.52', 'raised wording without sales')
        ok(page.locator('#close-sales').input_value() == '', 'blank sales input when sales is null')
        restore(page, snap)

        # ---- float split: non-exact, zero leave, short ----
        page.evaluate("""() => {
          const b = window.closeHarness.box;
          b.handfuls = [{id:'hx', at:1, bills:[{id:'bx', cents:5000, how:'read', serial:null, repeatOf:null}]}];
          b.coins = {c1:0,c5:0,c10:0,c25:0,c50:0,c100:0};
          b.start = 0; b.sales = null; b.leave = 2000; b.event = '';
          CloseView.render();
        }""")
        note = page.locator('#close-plan-note')
        ok(note.is_visible(), 'non-exact float note shown')
        ok(note.inner_text() == 'The smallest amount you can leave that covers it is $50.00. No mix of these bills and coins makes $20.00.', 'non-exact float wording')
        ok('$50.00' in page.locator('#close-leave-foot').inner_text(), 'non-exact leaves closest amount')
        ok('Nothing to take' in page.locator('#close-bank-rows').inner_text(), 'bank column says nothing to take')
        page.evaluate('window.closeHarness.box.leave = 0; CloseView.render()')
        ok(not note.is_visible(), 'plan note hidden when exact at zero')
        ok(page.locator('#close-leave-rows').inner_text().strip() == 'Nothing stays', 'zero leave says Nothing stays')
        ok('$0.00' in page.locator('#close-leave-foot').inner_text(), 'zero leave total')
        ok('$50.00' in page.locator('#close-bank-foot').inner_text(), 'zero leave moves all to bank')
        page.evaluate("""() => {
          const b = window.closeHarness.box;
          b.handfuls = [{id:'hy', at:1, bills:[{id:'by', cents:500, how:'read', serial:null, repeatOf:null}]}];
          b.leave = 2000;
          CloseView.render();
        }""")
        ok(page.locator('#close-plan-note').inner_text() == 'There is only $5.00 in the box, so all of it stays.', 'short float wording')
        ok('$5.00' in page.locator('#close-leave-foot').inner_text() and 'Nothing to take' in page.locator('#close-bank-rows').inner_text(), 'short float leaves everything')
        restore(page, snap)

        # ---- empty state ----
        page.evaluate("""() => {
          const b = window.closeHarness.box;
          b.handfuls = []; b.coins = {c1:0,c5:0,c10:0,c25:0,c50:0,c100:0};
          b.start = 0; b.sales = null; b.leave = 0; b.event = '';
          CloseView.render();
        }""")
        ok(page.locator('#close-counted').inner_text() == '$0.00', 'empty box counted zero')
        ok(not page.locator('#close-split').is_visible(), 'empty box hides split')
        ok(not page.locator('#close-print').is_visible() and not page.locator('#close-csv').is_visible(), 'empty box hides print and CSV')
        ok(page.locator('#close-empty').is_visible() and 'No bills or coins' in page.locator('#close-empty').inner_text(), 'empty box shows one sentence')
        ok(page.locator('#close-back').is_visible(), 'empty box keeps back button')
        for sel in ['#close-event', '#close-c1', '#close-c25', '#close-start', '#close-sales', '#close-leave']:
            ok(page.locator(sel).is_visible(), 'empty box keeps input ' + sel)
        restore(page, snap)

        # ---- event name is text, never markup; 80 character limit ----
        ev = type_into(page, '#close-event', '<img src=x onerror=alert(1)>')
        ok(ev.input_value() == '<img src=x onerror=alert(1)>', 'event input keeps markup as typed text')
        ok(page.evaluate('window.closeHarness.box.event') == '<img src=x onerror=alert(1)>', 'box event is the literal string')
        ok(page.locator('#count-sheet img[src="x"]').count() == 0 and page.locator('#close-view img').count() == 0, 'no element was created from event name')
        ok(page.locator('#count-sheet .cs-meta .cs-v').first.text_content() == '<img src=x onerror=alert(1)>', 'sheet shows event name as text')
        ok(not DIALOGS, 'no script ran from event name')
        page.evaluate("""() => {
          const el = document.getElementById('close-event');
          el.value = 'x'.repeat(90);
          el.dispatchEvent(new Event('input', {bubbles:true}));
          el.blur();
          CloseView.render();
        }""")
        ok(len(page.evaluate('window.closeHarness.box.event')) == 80, 'event name capped at 80 characters')
        ok(len(page.locator('#close-event').input_value()) == 80, 'event input trimmed to 80 characters after blur')
        restore(page, snap)

        # ---- focus and caret survive renders while typing ----
        c1 = type_into(page, '#close-c1', '125')
        state = page.evaluate("""() => {
          const el = document.getElementById('close-c1');
          return {active: document.activeElement === el, v: el.value, s: el.selectionStart, e: el.selectionEnd};
        }""")
        ok(state['active'], 'focus stays in coin input after renders')
        ok(state['v'] == '125' and state['s'] == 3 and state['e'] == 3, 'value and caret survive renders: ' + str(state))
        ok(page.locator('#close-counted').inner_text() == '$161.40' and page.locator('#close-c1-run').inner_text() == '$1.25', 'counted updates while typing 125')
        page.keyboard.type('6')
        state = page.evaluate("""() => {
          const el = document.getElementById('close-c1');
          return {active: document.activeElement === el, v: el.value, s: el.selectionStart};
        }""")
        ok(state == {'active': True, 'v': '1256', 's': 4}, 'caret keeps advancing on later keystrokes: ' + str(state))
        ok(page.locator('#close-counted').inner_text() == '$172.71', 'counted follows later keystrokes')
        restore(page, snap)

        # ---- CSV download ----
        with page.expect_download() as dl_info:
            page.locator('#close-csv').click()
        dl = dl_info.value
        expected_name = 'cash-count-' + date.today().isoformat() + '.csv'
        ok(dl.suggested_filename == expected_name, 'CSV filename uses local date: ' + dl.suggested_filename)
        csv = Path(dl.path()).read_text()
        ok(csv.startswith('Section,Item,Count,Amount'), 'CSV header from CashBox.toCSV')
        ok('Summary,Over or short,,10.52' in csv, 'CSV has the over amount')
        ok('Leave in box,Total,' in csv and 'To bank,Total,' in csv, 'CSV has leave and bank totals')
        (OUT / 'sample.csv').write_text(csv)

        # ---- print media shows only the sheet ----
        page.emulate_media(media='print')
        page.set_viewport_size({'width': 701, 'height': 1000})
        page.wait_for_timeout(60)
        ok(page.evaluate("getComputedStyle(document.getElementById('count-sheet')).display") == 'block', 'print shows the sheet')
        ok(page.evaluate("""() => {
          const s = document.getElementById('count-sheet');
          return s.parentElement === document.body && Array.from(document.body.children).every(e => e === s || getComputedStyle(e).display === 'none');
        }"""), 'print hides every other body child')
        ok(not page.locator('#close-view').is_visible(), 'close view is hidden in print')
        sheet_text = page.locator('#count-sheet').inner_text()
        for needle in [
            'Cash count sheet', 'Lincoln Elementary Bake Sale', 'Counted',
            'Count by piece', 'Summary', 'Starting cash', 'Recorded sales', 'Should be', 'Over', '$10.52',
            '$160.52', '$150.00', '$50.00',
            'Leave in the box', 'Take to the bank', 'Handful photos',
            'Handful 1', '$33.00', 'Handful 2', '$52.00', 'No photo', 'Handful 3', '$55.00',
            '1 bill was set aside as a repeat and not counted.',
            'Counted by', 'Checked by', 'Name', 'Signature', 'Date',
        ]:
            ok(needle in sheet_text, 'sheet includes ' + repr(needle))
        ok(page.locator('#count-sheet .cs-shot img').count() == 2, 'sheet has two photo thumbnails')
        ok(page.locator('#count-sheet .cs-noimg').count() == 1 and page.locator('#count-sheet .cs-noimg').inner_text() == 'No photo', 'missing photo gets a plain placeholder')
        colors = page.evaluate("""() => {
          const s = getComputedStyle(document.getElementById('count-sheet'));
          const b = getComputedStyle(document.body);
          const h = getComputedStyle(document.querySelector('#count-sheet .cs-title'));
          return {color: s.color, bg: s.backgroundColor, bodyBg: b.backgroundColor, head: h.fontFamily};
        }""")
        ok(colors['color'] == 'rgb(0, 0, 0)' and colors['bg'] == 'rgb(255, 255, 255)' and colors['bodyBg'] == 'rgb(255, 255, 255)', 'sheet is black on white: ' + str(colors))
        ok('serif' in colors['head'].lower() or 'Source Serif' in colors['head'], 'sheet headings use the serif display face: ' + colors['head'])
        fit = page.evaluate("""() => {
          const s = document.getElementById('count-sheet');
          const sr = s.getBoundingClientRect();
          let maxBottom = sr.bottom, overflow = [];
          for (const e of s.querySelectorAll('*')) {
            const r = e.getBoundingClientRect();
            if (r.width < 0.5 || r.height < 0.5) continue;
            if (r.bottom > maxBottom) maxBottom = r.bottom;
            if (r.left < -0.5 || r.right > sr.right + 0.5) overflow.push((e.className || e.tagName) + ' ' + Math.round(r.left) + '..' + Math.round(r.right));
          }
          return {h: sr.height, bottom: maxBottom, scrollW: s.scrollWidth, clientW: s.clientWidth, overflow};
        }""")
        print(f"print sheet at 7.3in: height {fit['h']:.1f}px, deepest edge {fit['bottom']:.1f}px of 960px, scrollW {fit['scrollW']}")
        ok(fit['scrollW'] <= fit['clientW'] + 1 and not fit['overflow'], 'sheet has no horizontal overflow: ' + str(fit))
        ok(fit['bottom'] <= 958, 'sheet content fits one Letter page height: %.1fpx' % fit['bottom'])
        pdf_path = OUT / 'close-sheet.pdf'
        page.evaluate("() => Promise.all(Array.from(document.querySelectorAll('#count-sheet img')).map(i => i.complete ? 0 : new Promise(r => { i.onload = i.onerror = r; })))")
        page.pdf(path=str(pdf_path), prefer_css_page_size=True, print_background=False)
        data = pdf_path.read_bytes()
        page_objs = len(re.findall(rb'/Type\s*/Page\b', data))
        counts = [int(x) for x in re.findall(rb'/Count\s+(\d+)', data)]
        pages = page_objs or max(counts, default=0)
        print(f'PDF: {len(data):,} bytes, page objects {page_objs}, page-tree counts {counts}')
        ok(data.startswith(b'%PDF') and pages == 1, 'sample PDF is exactly one page, got %d' % pages)
        page.emulate_media(media='screen')
        page.set_viewport_size({'width': 1280, 'height': 900})

        # ---- widths, columns, overlap and font checks in every style ----
        for style in ['banknote', 'night', 'glass', 'plain']:
            for w in [320, 390, 760, 761, 768, 1280]:
                page.set_viewport_size({'width': w, 'height': 900})
                page.evaluate("s => { if (s === 'banknote') delete document.documentElement.dataset.style; else document.documentElement.dataset.style = s; }", style)
                restore(page, snap)
                res = page.evaluate(LAYOUT_JS)
                tag = f'{style}@{w}'
                ok(res['docW'] <= w + 0.5, f'{tag}: no horizontal scroll ({res["docW"]} <= {w})')
                ok(not res['out'], f'{tag}: nothing sticks out of the viewport: {res["out"]}')
                ok(not res['overlaps'], f'{tag}: no overlapping boxes: {res["overlaps"]}')
                ok(not res['poking'], f'{tag}: no element pokes out of its parent: {res["poking"]}')
                ok(not res['smallText'], f'{tag}: text is at least 13px: {res["smallText"]}')
                ok(not res['smallInputs'], f'{tag}: inputs are at least 44px high with 16px text: {res["smallInputs"]}')
                ok(not res['smallButtons'], f'{tag}: buttons are at least 44px high: {res["smallButtons"]}')
                want = 2 if w >= 760 else 1
                ok(res['bodyCols'] == want, f'{tag}: close body has {want} column(s), got {res["bodyCols"]}')
                want_split = 2 if w >= 820 else 1
                ok(res['splitCols'] == want_split, f'{tag}: leave/bank split has {want_split} column(s), got {res["splitCols"]}')
                ok(res['topCols'] == want, f'{tag}: heading and event have {want} column(s), got {res["topCols"]}')
            print(f'{style}: layout clean at 320, 390, 760, 761, 768, 1280')

        # ---- night and banknote at 1280: heading and amount use theme type ----
        page.set_viewport_size({'width': 1280, 'height': 900})
        restore(page, snap)
        page.evaluate("delete document.documentElement.dataset.style")
        banknote_amt = page.evaluate("getComputedStyle(document.getElementById('close-counted')).fontFamily")
        page.evaluate("document.documentElement.dataset.style = 'night'")
        night_amt = page.evaluate("getComputedStyle(document.getElementById('close-counted')).fontFamily")
        ok('Source Serif' in banknote_amt and 'mono' in night_amt.lower(), 'counted amount follows theme type: ' + banknote_amt + ' / ' + night_amt)

        # ---- screenshots: banknote and night at 390 and 1280 ----
        for style in ['banknote', 'night']:
            for w, h in [(390, 844), (1280, 900)]:
                page.set_viewport_size({'width': w, 'height': h})
                restore(page, snap)
                page.evaluate("s => { if (s === 'banknote') delete document.documentElement.dataset.style; else document.documentElement.dataset.style = s; }", style)
                page.evaluate('document.fonts ? document.fonts.ready : null')
                page.wait_for_timeout(80)
                path = OUT / f'close-{w}-{style}.png'
                page.screenshot(path=str(path), full_page=True)
                box = page.evaluate("(() => { const r = document.getElementById('close-view').getBoundingClientRect(); return {w: Math.round(r.width), h: Math.round(r.height)}; })()")
                print(f'screenshot {path.name}: close view {box["w"]}x{box["h"]}')

        ctx.close()
        browser.close()

    ok(not DIALOGS, 'no dialogs appeared')
    ok(not CONSOLE, 'no console or page errors: ' + str(CONSOLE))
    print(f'close checks passed: {len(CHECKS)} assertions')
    print('outputs in', OUT)
    for p in sorted(OUT.iterdir()):
        if p.is_file():
            print(' ', p.name, f'{p.stat().st_size:,} bytes')


if __name__ == '__main__':
    try:
        main()
    except AssertionError as e:
        print('FAILED:', e)
        raise
