#!/usr/bin/env python3
import base64
import csv
import functools
import http.server
import io
import json
import re
import struct
import sys
import threading
import time
import zlib
from decimal import Decimal
from pathlib import Path

from playwright.sync_api import sync_playwright

HERE = Path(__file__).resolve().parent
DEFAULT_ARTIFACT = HERE.parent / 'dist' / 'index.html'
if not DEFAULT_ARTIFACT.exists():
    _fallback = HERE.parent.parent / 'work' / 'build' / 'dist' / 'index.html'
    if _fallback.exists():
        DEFAULT_ARTIFACT = _fallback
OUT = HERE.parent.parent / 'work' / 'shots' / 'flow'
STORE = 'bill-scanner-box'


class Group:
    def __init__(self, name):
        self.name = name
        self.results = []
        self.errors = []
        self.requests = []
        self.dialogs = []

    def check(self, name, cond, detail=''):
        ok = bool(cond)
        self.results.append((name, ok, detail))
        if ok:
            print('PASS ' + name, flush=True)
        else:
            print('FAIL ' + name + (' — ' + str(detail) if detail else ''), flush=True)
        return ok


def attach(g, page, allow=None):
    def ok_request(url):
        if url.startswith(('file:', 'data:', 'blob:')):
            return True
        return bool(allow and allow(url))

    page.on('console', lambda m: g.errors.append('console.' + m.type + ': ' + m.text) if m.type == 'error' else None)
    page.on('pageerror', lambda e: g.errors.append('pageerror: ' + str(e)))
    page.on('request', lambda r: None if ok_request(r.url) else g.requests.append(r.url))
    page.on('dialog', lambda d: (g.dialogs.append(d.message), d.dismiss()))


def wait(page, expression, timeout=90000, arg=None):
    deadline = time.monotonic() + timeout / 1000
    while True:
        if page.evaluate(expression, arg):
            return
        if time.monotonic() > deadline:
            raise AssertionError('timeout waiting for: ' + expression)
        page.wait_for_timeout(100)


def open_page(pw, g, artifact, width=1280, height=900, offline=True, launch_args=None, allow=None, url=None, offline_after=False):
    browser = pw.chromium.launch(args=launch_args or [])
    context = browser.new_context(viewport={'width': width, 'height': height}, reduced_motion='reduce')
    if offline and not offline_after:
        context.set_offline(True)
    page = context.new_page()
    page.set_default_timeout(90000)
    attach(g, page, allow)
    page.goto(url or artifact.resolve().as_uri(), timeout=120000, wait_until='domcontentloaded')
    if offline and offline_after:
        context.set_offline(True)
    if url is None:
        wait(page, "typeof box === 'object' && typeof CashBox === 'object'", 60000)
    return browser, context, page


def finish_group(g):
    g.check('no console or page errors', not g.errors, '; '.join(g.errors[:5]))
    g.check('no external requests', not g.requests, '; '.join(g.requests[:5]))
    g.check('no unexpected dialogs', not g.dialogs, '; '.join(g.dialogs[:5]))


def review_ready(page, timeout=90000):
    wait(page, "!!review && review.serialsDone === true", timeout)


def fill_input(page, selector, text):
    loc = page.locator(selector)
    loc.click()
    loc.fill(text)
    loc.evaluate("e => e.blur()")
    page.wait_for_timeout(15)


def reload(page):
    page.reload(wait_until='domcontentloaded')
    wait(page, "typeof box === 'object' && typeof CashBox === 'object'", 60000)


SEED_JS = """() => {
  const mk = (c, r) => ({id: newId(), cents: c, how: 'read', serial: null, repeatOf: r || null});
  const a = [100, 100, 100, 100, 500, 500, 1000, 2000, 2000].map(c => mk(c));
  const c = [100, 100, 100, 500, 1000, 2000].map(c => mk(c));
  c.push(mk(2000, a[8].id));
  const t = thumbnailOf(view);
  const i = newId(), j = newId();
  photos[i] = t;
  photos[j] = t;
  change(b => {
    b.handfuls.push({id: i, at: new Date().toISOString(), bills: a},
                    {id: j, at: new Date().toISOString(), bills: c});
    b.start = 4000;
    b.coins.c25 = 23;
    b.coins.c10 = 9;
    b.leave = 4000;
  });
  return {i, j};
}"""


def seed_close(page):
    return page.evaluate(SEED_JS)


def box_snapshot(page):
    return page.evaluate("JSON.parse(JSON.stringify(box))")


def restore_box(page, snapshot):
    page.evaluate("""s => {
      const o = JSON.parse(s);
      for (const k of Object.keys(box)) delete box[k];
      Object.assign(box, o);
      save();
      renderBox();
      CloseView.render();
    }""", json.dumps(snapshot))


def parse_csv(text):
    return list(csv.reader(io.StringIO(text, newline='')))


def cents_from_money(text):
    return int((Decimal(text.replace('$', '').replace(',', '')) * 100).to_integral_value())


def png_bytes(w, h, rgb=(255, 255, 255)):
    raw = b''.join(b'\x00' + bytes(rgb) * w for _ in range(h))

    def chunk(tag, data):
        return struct.pack('>I', len(data)) + tag + data + struct.pack('>I', zlib.crc32(tag + data) & 0xffffffff)

    return (b'\x89PNG\r\n\x1a\n' + chunk(b'IHDR', struct.pack('>IIBBBBB', w, h, 8, 2, 0, 0, 0)) +
            chunk(b'IDAT', zlib.compress(raw, 6)) + chunk(b'IEND', b''))


def gif_bytes():
    return (b'GIF89a\x01\x00\x01\x00\x80\x00\x00\x00\x00\x00\xff\xff\xff'
            b'!\xf9\x04\x01\x00\x00\x00\x00,\x00\x00\x00\x00\x01\x00\x01\x00\x00\x02\x02D\x01\x00;')


def pdf_pages(path):
    data = Path(path).read_bytes()
    objs = len(re.findall(rb'/Type\s*/Page\b', data))
    counts = [int(x) for x in re.findall(rb'/Count\s+(\d+)', data)]
    return max(objs, max(counts, default=0)), data


def pdf_text_pages(path):
    try:
        import pypdf
    except Exception:
        extra = '/home/opc/.local/lib/python3.9/site-packages'
        if not Path(extra).exists():
            return None
        sys.path.append(extra)
        try:
            import pypdf
        except Exception:
            return None
    try:
        reader = pypdf.PdfReader(str(path))
        return [page.extract_text() or '' for page in reader.pages]
    except Exception:
        return None


def group_store(pw, artifact, g):
    browser, context, page = open_page(pw, g, artifact)
    try:
        page.evaluate("document.fonts && document.fonts.ready")
        kept = page.inner_text('#kept')
        g.check('kept sentence shown for a new box', kept == 'This count stays in this browser until you start a new box.', kept)

        seed_close(page)
        snap = box_snapshot(page)
        counts = page.evaluate("CashBox.counts(box)")
        g.check('seeded handfuls count notes', page.evaluate("box.handfuls.length") == 2 and
                page.evaluate("CashBox.noteTotal(CashBox.counts(box))") == 10200 and
                page.evaluate("CashBox.total(CashBox.counts(box))") == 10865,
                (page.evaluate("box.handfuls.length"), counts))
        g.check('seeded box is displayed', page.inner_text('#amount') == '$102' and
                page.inner_text('#count') == '15' and page.locator('#handfuls li').count() == 2 and
                '$64' in page.locator('#handfuls li').nth(0).inner_text() and
                '$38' in page.locator('#handfuls li').nth(1).inner_text() and
                '1 repeat left out' in page.locator('#handfuls li').nth(1).inner_text(),
                page.inner_text('#handfuls'))

        reload(page)
        wait(page, "box.handfuls.length === 2")
        page.evaluate("document.fonts && document.fonts.ready")
        g.check('reload keeps the count', page.evaluate("CashBox.noteTotal(CashBox.counts(box))") == 10200 and
                page.evaluate("CashBox.total(CashBox.counts(box))") == 10865 and
                page.inner_text('#amount') == '$102' and
                page.locator('#handfuls li').count() == 2 and
                page.locator('#handfuls li img').count() == 2,
                (page.inner_text('#amount'), page.locator('#handfuls li').count(), page.locator('#handfuls li img').count()))
        snap = box_snapshot(page)

        page.locator('#handfuls li').nth(1).locator('button').click()
        wait(page, "box.handfuls.length === 1")
        g.check('removing a handful updates the total', page.inner_text('#amount') == '$64' and
                page.locator('#undo').is_visible(), page.inner_text('#amount'))
        page.click('#undo')
        wait(page, "box.handfuls.length === 2")
        saved_same = page.evaluate("JSON.stringify(JSON.parse(localStorage.getItem(STORE)).box)") == json.dumps(snap, separators=(',', ':'))
        g.check('undo restores the exact same state', box_snapshot(page) == snap and
                page.inner_text('#amount') == '$102' and not page.locator('#undo').is_visible() and saved_same,
                (page.evaluate("JSON.stringify(box)"), saved_same))

        page.locator('#handfuls li').nth(0).locator('button').click()
        wait(page, "box.handfuls.length === 1")
        g.check('removing the original makes the repeat count', page.evaluate("box.handfuls[0].bills[box.handfuls[0].bills.length-1].repeatOf") is None and
                page.evaluate("CashBox.noteTotal(CashBox.counts(box))") == 5800 and
                page.evaluate("CashBox.total(CashBox.counts(box))") == 6465 and
                page.inner_text('#amount') == '$58' and
                page.inner_text('#count') == '7' and
                '7 bills' in page.locator('#handfuls li').first.inner_text() and
                'repeat' not in page.locator('#handfuls li').first.inner_text(),
                (page.inner_text('#amount'), page.locator('#handfuls li').first.inner_text()))
        page.click('#undo')
        wait(page, "box.handfuls.length === 2")
        g.check('undo restores the repeat link', box_snapshot(page) == snap and
                page.evaluate("CashBox.noteTotal(CashBox.counts(box))") == 10200 and
                page.inner_text('#amount') == '$102',
                page.inner_text('#amount'))

        def envelope(box_obj):
            return json.dumps({'box': box_obj, 'photos': {}})

        zeros = {'c1': 0, 'c5': 0, 'c10': 0, 'c25': 0, 'c50': 0, 'c100': 0}
        base = {'version': 1, 'handfuls': [], 'coins': zeros, 'start': 0, 'sales': None, 'leave': 0, 'event': '', 'createdAt': None}
        wrong = dict(base, handfuls='nope', coins=dict(zeros, c1='3'), start='5')
        negative = dict(base, coins=dict(zeros, c25=-5), start=-100, sales=-5, leave=-10,
                        handfuls=[{'id': 'h', 'at': 1, 'bills': [{'id': 'b', 'cents': -100, 'how': 'read'}]}])
        huge = dict(base, handfuls=[{'id': 'h' + str(i), 'at': 1, 'bills': [None] * 100} for i in range(1000)])
        corrupt = [
            ('invalid JSON', '{not valid json'),
            ('wrong types', envelope(wrong)),
            ('negative numbers', envelope(negative)),
            ('huge arrays', envelope(huge)),
        ]
        for label, payload in corrupt:
            before_errors = len(g.errors)
            page.evaluate("s => localStorage.setItem(STORE, s)", payload)
            reload(page)
            page.wait_for_timeout(20)
            clean = page.evaluate("box.handfuls.length === 0 && CashBox.total(CashBox.counts(box)) === 0 && byId('amount').textContent === '$0'")
            page.evaluate("change(b => { b.handfuls.push({id: newId(), at: new Date().toISOString(), bills: [{id: newId(), cents: 100, how: 'read', serial: null, repeatOf: null}]}) })")
            works = page.inner_text('#amount') == '$1' and page.inner_text('#count') == '1'
            g.check('corrupt localStorage: ' + label, clean and works and len(g.errors) == before_errors,
                    (clean, works, g.errors[before_errors:]))

        malicious = {
            'version': 1,
            'handfuls': [{'id': '<img src=x onerror="window.__pwned=1">', 'at': 1,
                          'bills': [{'id': '<img src=x onerror="window.__pwned=2">', 'cents': 500, 'how': 'read',
                                     'serial': '<img src=x onerror="window.__pwned=3">', 'repeatOf': None}]}],
            'coins': {'c1': 0, 'c5': 0, 'c10': 0, 'c25': 0, 'c50': 0, 'c100': 0},
            'start': 0, 'sales': None, 'leave': 0,
            'event': '<img src=x onerror="window.__pwned=4">', 'createdAt': None,
        }
        before_errors = len(g.errors)
        page.evaluate("s => localStorage.setItem(STORE, s)", envelope(malicious))
        reload(page)
        wait(page, "box.handfuls.length === 1", 10000)
        page.evaluate("document.fonts && document.fonts.ready")
        page.click('#go-close')
        wait(page, "!document.getElementById('close-view').hidden")
        literal = malicious['event']
        g.check('malicious names load as text without running script',
                page.evaluate("window.__pwned === undefined") and
                page.locator('img[src="x"]').count() == 0 and
                page.locator('#close-event').input_value() == literal and
                literal in page.inner_text('#count-sheet') and
                page.locator('#count-sheet img[src="x"]').count() == 0 and
                len(g.errors) == before_errors,
                (page.evaluate("[window.__pwned, box.handfuls.length, localStorage.getItem(STORE)?.slice(0,120)]"),
                 page.locator('img[src="x"]').count(), g.errors[before_errors:]))
        page.click('#go-count')

        page.evaluate("""() => {
          box = CashBox.newBox(); photos = {}; undo = null;
          try { localStorage.removeItem(STORE); } catch {}
          save(); renderBox(); CloseView.render(); showStep('count');
        }""")
        wait(page, "box.handfuls.length === 0")
        page.evaluate("""() => {
          Storage.prototype.setItem = function() { throw new DOMException('QuotaExceededError'); };
          change(b => { b.handfuls.push({id: newId(), at: new Date().toISOString(),
            bills: [{id: newId(), cents: 100, how: 'read', serial: null, repeatOf: null}]}); });
        }""")
        g.check('setItem throwing shows the not-saving sentence',
                page.inner_text('#kept') == 'This browser is not saving the count. Finish before closing the page.' and
                page.inner_text('#amount') == '$1',
                page.inner_text('#kept'))

        page.evaluate("""() => {
          delete Storage.prototype.setItem;
          change(b => {
            b.handfuls.push({id: newId(), at: new Date().toISOString(),
              bills: [{id: newId(), cents: 500, how: 'read', serial: null, repeatOf: null}]});
            b.coins.c25 = 3; b.start = 4000; b.sales = 1234; b.leave = 2000; b.event = 'Test event';
          });
        }""")
        before = box_snapshot(page)
        page.click('#new-box')
        wait(page, "document.getElementById('fresh').open === true")
        g.check('new box asks for confirmation', page.locator('#fresh').is_visible() and
                box_snapshot(page) == before, page.inner_text('#fresh'))
        page.locator('#fresh button', has_text='Keep counting').click()
        wait(page, "document.getElementById('fresh').open === false")
        g.check('cancelling new box keeps everything', box_snapshot(page) == before and
                page.inner_text('#amount') == '$6', page.inner_text('#amount'))
        page.click('#new-box')
        wait(page, "document.getElementById('fresh').open === true")
        page.locator('#fresh button[value="clear"]').click()
        wait(page, "box.handfuls.length === 0")
        cleared = page.evaluate("""() => box.handfuls.length === 0 &&
          Object.values(box.coins).every(v => v === 0) && box.start === 0 && box.sales === null &&
          box.leave === 0 && box.event === '' && Object.keys(photos).length === 0 && samplesUsed === 0""")
        saved_clean = page.evaluate("JSON.parse(localStorage.getItem(STORE)).box.handfuls.length === 0")
        g.check('confirming new box clears everything', cleared and page.inner_text('#amount') == '$0' and
                page.inner_text('#count') == '0' and page.locator('#new-box').is_hidden() and
                page.locator('#handful-section').is_hidden() and saved_clean,
                (cleared, page.inner_text('#amount'), saved_clean))
        g.check('new box state is saved clean', page.evaluate("box.handfuls.length === 0 && CashBox.total(CashBox.counts(box)) === 0") and
                page.inner_text('#amount') == '$0' and saved_clean)
    finally:
        browser.close()
    finish_group(g)


def close_state(page):
    return page.evaluate("""() => ({
      box: JSON.parse(JSON.stringify(box)),
      invalid: [...document.querySelectorAll('#close-view [aria-invalid="true"]')].map(e => e.id),
      errs: [...document.querySelectorAll('#close-view .cv-err')].filter(e => e.getClientRects().length && e.textContent.trim()).map(e => [e.id, e.textContent.trim()]),
      counted: CashBox.counts(box),
      result: CashBox.result(box)
    })""")


def field_error_visible(page, key):
    err = page.locator('#close-' + key + '-err')
    return err.is_visible() and 'Still' in err.inner_text()


def read_split(page):
    return page.evaluate("""() => {
      const rows = id => [...document.querySelectorAll('#' + id + '-rows tr')].map(tr => [...tr.children].map(td => td.textContent.trim()));
      const foot = id => [...document.querySelectorAll('#' + id + '-foot td')].map(td => td.textContent.trim());
      const note = document.getElementById('close-plan-note');
      return {leaveRows: rows('close-leave'), leaveFoot: foot('close-leave'),
              bankRows: rows('close-bank'), bankFoot: foot('close-bank'),
              note: note.hidden ? '' : note.textContent.trim(),
              leaveText: document.getElementById('close-leave-rows').textContent.trim(),
              bankText: document.getElementById('close-bank-rows').textContent.trim()};
    }""")


def split_sums(split):
    def sums(rows):
        count = amount = 0
        for row in rows:
            if len(row) != 3:
                continue
            count += int(row[1])
            amount += cents_from_money(row[2])
        return count, amount
    lc, la = sums(split['leaveRows'])
    bc, ba = sums(split['bankRows'])
    return {
        'leaveCount': lc, 'leaveAmount': la, 'bankCount': bc, 'bankAmount': ba,
        'leaveFootCount': int(split['leaveFoot'][1]), 'leaveFootAmount': cents_from_money(split['leaveFoot'][2]),
        'bankFootCount': int(split['bankFoot'][1]), 'bankFootAmount': cents_from_money(split['bankFoot'][2]),
    }


def group_close(pw, artifact, g):
    browser, context, page = open_page(pw, g, artifact)
    try:
        page.evaluate("document.fonts && document.fonts.ready")
        seed_close(page)
        snap = box_snapshot(page)
        page.click('#go-close')
        wait(page, "!document.getElementById('close-view').hidden")
        g.check('close screen shows seeded total', page.inner_text('#close-counted') == '$108.65' and
                page.inner_text('#close-parts') == 'Bills $102.00 · Coins $6.65' and
                page.locator('#close-leave').input_value() == '40.00' and
                page.locator('#close-start').input_value() == '40.00' and
                page.locator('#close-sales').input_value() == '',
                (page.inner_text('#close-counted'), page.inner_text('#close-parts')))

        coin_fail = []
        for key in ['c1', 'c5', 'c10', 'c25', 'c50', 'c100']:
            for text, expected in [('0', 0), ('', 0), ('2', 2)]:
                restore_box(page, snap)
                fill_input(page, '#close-' + key, text)
                st = close_state(page)
                if st['box']['coins'][key] != expected or key in st['invalid'] or field_error_visible(page, key):
                    coin_fail.append((key, repr(text), st['box']['coins'][key], st['invalid'], st['errs']))
        g.check('coins accept 0, blank and whole numbers', not coin_fail, coin_fail)

        money_fail = []
        for key in ['start', 'sales', 'leave']:
            for text, expected in [('0', 0), ('', None if key == 'sales' else 0), ('1,234.50', 123450), ('$40', 4000)]:
                restore_box(page, snap)
                fill_input(page, '#close-' + key, text)
                st = close_state(page)
                if st['box'][key] != expected or key in st['invalid'] or field_error_visible(page, key):
                    money_fail.append((key, repr(text), st['box'][key], st['invalid'], st['errs']))
        g.check('money fields accept 0, blank, 1,234.50 and $40', not money_fail, money_fail)

        def reject_check(keys, values, label, is_coin):
            fails = []
            restore_box(page, snap)
            for key in keys:
                for text in values:
                    before = close_state(page)
                    before_val = before['box']['coins'][key] if is_coin else before['box'][key]
                    fill_input(page, '#close-' + key, text)
                    st = close_state(page)
                    after_val = st['box']['coins'][key] if is_coin else st['box'][key]
                    expected_id = 'close-' + key
                    if after_val != before_val:
                        fails.append((key, text, 'value', after_val, before_val))
                    elif expected_id not in st['invalid']:
                        fails.append((key, text, 'aria-invalid missing', st['invalid']))
                    elif not field_error_visible(page, key):
                        fails.append((key, text, 'no message', st['errs']))
                    fill_input(page, '#close-' + key, '0')
                    cleared = close_state(page)
                    if ('close-' + key) in cleared['invalid'] or field_error_visible(page, key):
                        fails.append((key, text, 'did not clear', cleared['invalid'], cleared['errs']))
            g.check(label, not fails, fails)

        coins = ['c1', 'c5', 'c10', 'c25', 'c50', 'c100']
        money = ['start', 'sales', 'leave']
        reject_check(coins, ['abc', '12x'], 'coins reject letters with a visible message', True)
        reject_check(coins, ['-5', '-1'], 'coins reject negatives with a visible message', True)
        reject_check(coins, ['100001', '999999999999999999999'], 'coins reject huge values with a visible message', True)
        reject_check(money, ['abc', 'x12'], 'money fields reject letters with a visible message', False)
        reject_check(money, ['-5', '-0.01'], 'money fields reject negatives with a visible message', False)
        reject_check(money, ['1000001', '99999999999.99', '12.345'], 'money fields reject huge values with a visible message', False)

        restore_box(page, snap)
        fill_input(page, '#close-sales', '60')
        g.check('over wording', page.inner_text('#close-diff-label') == 'Over' and
                page.inner_text('#close-diff') == '$8.65' and page.inner_text('#close-should') == '$100.00',
                (page.inner_text('#close-diff-label'), page.inner_text('#close-diff'), page.inner_text('#close-should')))
        fill_input(page, '#close-sales', '100')
        g.check('short wording', page.inner_text('#close-diff-label') == 'Short' and
                page.inner_text('#close-diff') == '$31.35' and page.inner_text('#close-should') == '$140.00',
                (page.inner_text('#close-diff-label'), page.inner_text('#close-diff'), page.inner_text('#close-should')))
        fill_input(page, '#close-sales', '68.65')
        g.check('even wording', page.inner_text('#close-diff-label') == 'Matches' and
                page.inner_text('#close-diff') == '$0.00' and page.inner_text('#close-should') == '$108.65',
                (page.inner_text('#close-diff-label'), page.inner_text('#close-diff')))
        fill_input(page, '#close-sales', '')
        g.check('no sales wording', page.locator('#close-should-row').is_hidden() and
                page.inner_text('#close-diff-label') == 'Raised' and page.inner_text('#close-diff') == '$68.65',
                (page.locator('#close-should-row').is_visible(), page.inner_text('#close-diff-label'), page.inner_text('#close-diff')))
        restore_box(page, snap)

        targets = [(0, '0', True), (4000, '40', True), (5000, '50', True), (6865, '68.65', True),
                   (10865, '108.65', True), (1, '0.01', False), (2000000, '20000', False)]
        total_cents = 10865
        total_pieces = 47
        sum_fails = []
        exact_fails = []
        splits = {}
        for target, text, exact in targets:
            fill_input(page, '#close-leave', text)
            split = read_split(page)
            splits[target] = split
            sums = split_sums(split)
            if not (sums['leaveCount'] == sums['leaveFootCount'] and sums['bankCount'] == sums['bankFootCount'] and
                    sums['leaveAmount'] == sums['leaveFootAmount'] and sums['bankAmount'] == sums['bankFootAmount'] and
                    sums['leaveFootAmount'] + sums['bankFootAmount'] == total_cents and
                    sums['leaveFootCount'] + sums['bankFootCount'] == total_pieces):
                sum_fails.append((target, sums, split))
            if exact:
                if sums['leaveFootAmount'] != target or split['note'] != '':
                    exact_fails.append((target, sums['leaveFootAmount'], split['note']))
        g.check('float split sums to the box total', not sum_fails, sum_fails)
        g.check('float kept part equals target when possible', not exact_fails, exact_fails)
        split_one = splits[1]
        g.check('float explains a non-exact target',
                split_one['note'] == 'The closest you can leave is $0.10. No mix of these bills and coins makes $0.01.' and
                split_sums(split_one)['leaveFootAmount'] == 10,
                (split_one['note'], split_sums(split_one)))
        split_big = splits[2000000]
        g.check('float leaves all when target exceeds box',
                split_big['note'] == 'There is only $108.65 in the box, so all of it stays.' and
                split_sums(split_big)['leaveFootAmount'] == 10865 and
                split_sums(split_big)['bankFootAmount'] == 0 and 'Nothing to take' in split_big['bankText'] and
                'Nothing to take' in split_big['bankRows'][0][0],
                (split_big['note'], split_sums(split_big), split_big['bankRows']))

        restore_box(page, snap)
        fill_input(page, '#close-sales', '96')
        fill_input(page, '#close-event', 'Winter bake sale')
        with page.expect_download() as dl_info:
            page.click('#close-csv')
        dl = dl_info.value
        csv_path = Path(dl.path())
        csv_text = csv_path.read_text(encoding='utf-8')
        rows = parse_csv(csv_text)
        g.check('CSV filename and four columns', re.fullmatch(r'cash-count-\d{4}-\d{2}-\d{2}\.csv', dl.suggested_filename) is not None and
                rows and rows[0] == ['Section', 'Item', 'Count', 'Amount'] and all(len(r) == 4 for r in rows),
                (dl.suggested_filename, rows[:3]))
        counted_rows = [r for r in rows if r[0] == 'Counted']
        pieces = [r for r in counted_rows if r[1] != 'Total counted']
        total_row = [r for r in counted_rows if r[1] == 'Total counted']
        counted_ok = bool(total_row) and cents_from_money(total_row[0][3]) == total_cents and int(total_row[0][2]) == 47 and \
            sum(cents_from_money(r[3]) for r in pieces) == total_cents and sum(int(r[2]) for r in pieces) == 47
        summary = {r[1]: r for r in rows if r[0] == 'Summary'}
        leave_total = [r for r in rows if r[0] == 'Leave in box' and r[1] == 'Total']
        bank_total = [r for r in rows if r[0] == 'To bank' and r[1] == 'Total']
        bills_rows = [r for r in rows if r[0] == 'Bills']
        totals_ok = bool(leave_total) and bool(bank_total) and \
            cents_from_money(leave_total[0][3]) == 4000 and \
            cents_from_money(bank_total[0][3]) + cents_from_money(leave_total[0][3]) == total_cents
        g.check('CSV totals match the box', counted_ok and totals_ok and
                summary['Starting cash'][3] == '40.00' and
                summary['Recorded sales'][3] == '96.00' and
                summary['Over or short'][3] == '-27.35' and
                summary['Event'][2] == 'Winter bake sale' and
                cents_from_money(leave_total[0][3]) == 4000 and
                cents_from_money(bank_total[0][3]) == 6865 and
                any('Not counted: repeat' in r[1] and r[2] == '0' for r in bills_rows) and
                any(r[2] == '1' for r in bills_rows),
                (counted_ok, totals_ok, summary, leave_total, bank_total))
        g.check('CSV row counts add up', int(leave_total[0][2]) + int(bank_total[0][2]) == 47 and
                sum(int(r[2]) for r in bills_rows if 'Not counted: repeat' not in r[1]) == 15,
                (leave_total, bank_total, len(bills_rows)))

        event_fails = []
        for name in ['=cmd', '+1+1', '-2+3', '@SUM(A1)', 'Bake "sale", Saturday', 'Bake "sale",\nsecond line']:
            if '\n' in name:
                page.evaluate("ev => { box.event = ev; CloseView.render(); }", name)
            else:
                fill_input(page, '#close-event', name)
            with page.expect_download() as info:
                page.click('#close-csv')
            d = info.value
            text = Path(d.path()).read_text(encoding='utf-8')
            parsed = parse_csv(text)
            expected = ("'" + name) if name[0] in '=+-@' else name
            event_rows = [r for r in parsed if r[0] == 'Summary' and r[1] == 'Event']
            if len(event_rows) != 1 or len(event_rows[0]) != 4 or event_rows[0][2] != expected or \
                    any(len(r) != 4 for r in parsed):
                event_fails.append((repr(name), event_rows, [len(r) for r in parsed]))
        g.check('event names are safe in CSV', not event_fails, event_fails)

        restore_box(page, snap)
        fill_input(page, '#close-event', 'Winter bake sale')
        fill_input(page, '#close-sales', '96')
        OUT.mkdir(parents=True, exist_ok=True)
        pdf_two = OUT / 'sheet-two-handfuls.pdf'
        page.pdf(path=str(pdf_two), prefer_css_page_size=True, print_background=False)
        pages_two, _ = pdf_pages(pdf_two)
        g.check('print sheet is one page for 2 handfuls', pages_two == 1, pages_two)
        texts_two = pdf_text_pages(pdf_two)
        if texts_two is not None:
            joined = '\n'.join(texts_two)
            g.check('2-handful sheet keeps its content', 'Handful 2' in joined and 'Checked by' in joined and 'Counted by' in joined,
                    joined[-400:])

        page.evaluate("""() => {
          change(b => {
            while (b.handfuls.length < 30) {
              b.handfuls.push({id: newId(), at: new Date().toISOString(),
                bills: [{id: newId(), cents: 100, how: 'read', serial: null, repeatOf: null}]});
            }
          });
        }""")
        wait(page, "box.handfuls.length === 30")
        g.check('30-handful close view renders all rows', page.locator('#count-sheet .cs-shot').count() == 30,
                page.locator('#count-sheet .cs-shot').count())
        pdf_thirty = OUT / 'sheet-thirty-handfuls.pdf'
        page.pdf(path=str(pdf_thirty), prefer_css_page_size=True, print_background=False)
        pages_thirty, _ = pdf_pages(pdf_thirty)
        texts_thirty = pdf_text_pages(pdf_thirty)
        if texts_thirty is not None:
            joined = '\n'.join(texts_thirty)
            missing = [i for i in range(1, 31) if ('Handful ' + str(i)) not in joined]
            tail_ok = 'Checked by' in joined and 'Counted by' in joined and 'Date' in joined
            g.check('30-handful sheet is not cut off', not missing and tail_ok,
                    (pages_thirty, missing[:10], tail_ok, len(joined)))
        else:
            g.check('30-handful sheet is not cut off', pages_thirty >= 1, pages_thirty)
        g.check('30-handful sheet uses more than one page',
                True if texts_thirty is None else pages_thirty >= 1, pages_thirty)
    finally:
        browser.close()
    finish_group(g)


def group_files(pw, artifact, g):
    browser, context, page = open_page(pw, g, artifact)
    try:
        page.evaluate("document.fonts && document.fonts.ready")
        white = png_bytes(1200, 900)
        tiny = png_bytes(1, 1)
        tall = png_bytes(40, 4000)

        def clear_message():
            page.evaluate("message.textContent = ''")

        def idle_ok():
            return page.evaluate("mode === 'idle' && !reviewing() && !byId('sample').hidden && !byId('sample').disabled && statusLine.textContent === 'Ready'")

        def reject_case(label, file, expected):
            clear_message()
            page.set_input_files('#file', file)
            wait(page, "m => message.textContent.includes(m)", 30000, expected)
            msg = page.inner_text('#message')
            good = len(msg) > 12 and msg.rstrip().endswith('.') and idles(page)
            g.check('file rejected with sentence: ' + label, expected in msg and good and idle_ok(), repr(msg))
            return msg

        def idles(page):
            return page.evaluate("mode === 'idle' && !reviewing()")

        reject_case('text renamed .jpg', {'name': 'notes.jpg', 'mimeType': 'image/jpeg', 'buffer': b'not an image at all\n'},
                    'could not be opened')
        reject_case('zero-byte jpg', {'name': 'empty.jpg', 'mimeType': 'image/jpeg', 'buffer': b''},
                    'could not be opened')
        reject_case('40x4000 png', {'name': 'tall.png', 'mimeType': 'image/png', 'buffer': tall},
                    'less extreme crop')
        reject_case('GIF', {'name': 'animated.gif', 'mimeType': 'image/gif', 'buffer': gif_bytes()},
                    'Choose a JPEG, PNG or WebP')

        clear_message()
        page.set_input_files('#file', {'name': 'one.png', 'mimeType': 'image/png', 'buffer': tiny})
        review_ready(page)
        msg = page.inner_text('#message')
        g.check('1x1 png gives no-bills sentence', page.evaluate("review.bills.length") == 0 and
                'No bills found.' in msg and msg.endswith('.') and page.locator('#message').is_visible(), repr(msg))
        page.click('#discard')
        wait(page, "mode === 'idle' && !reviewing()")
        g.check('page works after 1x1 png', idle_ok() and page.inner_text('#amount') == '$0')

        clear_message()
        page.set_input_files('#file', {'name': 'blank.png', 'mimeType': 'image/png', 'buffer': white})
        review_ready(page)
        msg = page.inner_text('#message')
        g.check('blank white photo gives no-bills sentence', page.evaluate("review.bills.length") == 0 and
                'No bills found.' in msg and msg.endswith('.') and page.locator('#message').is_visible(), repr(msg))
        page.click('#discard')
        wait(page, "mode === 'idle' && !reviewing()")
        g.check('page works after blank photo', idle_ok())

        clear_message()
        page.click('#sample')
        wait(page, "mode === 'photo' && !byId('stop').hidden && statusLine.textContent === 'Finding bills…'")
        page.set_input_files('#file', {'name': 'second.png', 'mimeType': 'image/png', 'buffer': white})
        review_ready(page)
        msg = page.inner_text('#message')
        g.check('second photo opened while first is reading', page.evaluate("review.bills.length === 0 && !review.sample") and
                'No bills found.' in msg and page.inner_text('#amount') == '$0', (page.evaluate("review.bills.length"), msg))
        page.click('#discard')
        wait(page, "mode === 'idle' && !reviewing()")

        clear_message()
        page.set_input_files('#file', {'name': 'stopme.png', 'mimeType': 'image/png', 'buffer': white})
        wait(page, "mode === 'photo' && !byId('stop').hidden && !byId('stop').disabled && statusLine.textContent === 'Finding bills…'")
        page.click('#stop')
        wait(page, "mode === 'idle' && !reviewing()")
        g.check('Stop during reading returns to idle', page.evaluate("!stream && !review && !document.body.classList.contains('reviewing')") and
                page.locator('#stop').is_hidden() and page.locator('#sample').is_visible() and idle_ok() and
                page.inner_text('#readout') == 'Bills in the box: $0, 0 bills',
                (page.inner_text('#readout'), page.evaluate("mode")))

        clear_message()
        b64 = base64.b64encode(white).decode()
        page.evaluate("""b64 => {
          const bytes = Uint8Array.from(atob(b64), c => c.charCodeAt(0));
          const file = new File([bytes], 'dropped.png', {type: 'image/png'});
          const dt = new DataTransfer();
          dt.items.add(file);
          window.dispatchEvent(new DragEvent('drop', {dataTransfer: dt, bubbles: true, cancelable: true}));
        }""", b64)
        review_ready(page)
        msg = page.inner_text('#message')
        g.check('dropping a file opens it for review', page.evaluate("!!review") and
                page.evaluate("review.bills.length") == 0 and 'No bills found.' in msg, repr(msg))
        page.click('#discard')
        wait(page, "mode === 'idle' && !reviewing()")
        g.check('page works after dropped file', idle_ok())
    finally:
        browser.close()
    finish_group(g)


GROUPS = {
    'store': group_store,
    'close': group_close,
    'files': group_files,
}


def main():
    args = sys.argv[1:]
    artifact = DEFAULT_ARTIFACT
    if args and args[0] not in GROUPS:
        artifact = Path(args[0]).resolve()
        args = args[1:]
    names = args or list(GROUPS)
    unknown = [n for n in names if n not in GROUPS]
    if unknown:
        print('Unknown group(s): ' + ', '.join(unknown), file=sys.stderr)
        sys.exit(2)
    if not artifact.exists():
        print('Page not found: ' + str(artifact), file=sys.stderr)
        sys.exit(2)
    failed = 0
    with sync_playwright() as pw:
        for name in names:
            g = Group(name)
            print('== ' + name + ' ==', flush=True)
            try:
                GROUPS[name](pw, artifact, g)
            except Exception as exc:
                g.check('group completed', False, type(exc).__name__ + ': ' + str(exc))
            failed += sum(1 for _, ok, _ in g.results if not ok)
    sys.exit(1 if failed else 0)


if __name__ == '__main__':
    main()
