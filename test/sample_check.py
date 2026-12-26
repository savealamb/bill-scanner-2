"""Both sample photos against a table read from the full-size pictures by eye. sample_check.py [page]

The table is the authority. It must never be filled in from what the page says.
"""
from pathlib import Path
import sys
from playwright.sync_api import sync_playwright

page_file = Path(sys.argv[1]).resolve() if len(sys.argv) > 1 else Path(__file__).resolve().parent.parent/'dist/index.html'
# value in cents, serial digits (as far as they show), and the middle of the bill as a share of the photo's width and height
TRUTH = [
    [(100, '16885877', .44, .23), (100, '91938425', .16, .61), (100, '70676617', .76, .51), (100, '07806841', .57, .71)],
    [(100, '16885877', .17, .33), (100, '70676617', .41, .17), (100, '61930', .58, .36), (500, '09838193', .43, .64),
     (1000, '75450816', .82, .44), (100, '07806841', .85, .64)]]
FIRST = {serial for _, serial, _, _ in TRUTH[0]}
REPEATS = [b for b in TRUTH[1] if b[1] in FIRST]
TOTAL = sum(b[0] for b in TRUTH[0])+sum(b[0] for b in TRUTH[1] if b[1] not in FIRST)
assert len(REPEATS) == 3 and TOTAL == 2000

fails = 0
def check(name, ok, seen=''):
    global fails
    fails += not ok
    print(('PASS ' if ok else 'FAIL ')+name+('' if ok else ': '+str(seen)), flush=True)

with sync_playwright() as pw:
    browser = pw.chromium.launch()
    page = browser.new_page(reduced_motion='reduce')
    page.set_default_timeout(240000)
    page.goto(page_file.as_uri(), timeout=240000)
    for n, truth in enumerate(TRUTH):
        if n:
            check('the button says how many bills repeat', 'three bills repeat' in page.locator('#sample').inner_text(), page.locator('#sample').inner_text())
        page.click('#sample')
        while not page.evaluate('!!review?.serialsDone'):
            page.wait_for_timeout(200)
        bills = page.evaluate("""review.bills.map(b=>({id:b.id,cents:b.cents,serial:b.serial?.digits||null,counted:counted(b),
          x:(b.box[0]+b.box[2]/2)/view.width,y:(b.box[1]+b.box[3]/2)/view.height}))""")
        match = {}
        for b in bills:
            near = min(truth, key=lambda t: abs(t[2]-b['x'])+abs(t[3]-b['y']))
            match[b['id']] = near
        photo = f'photo {n+1}: '
        check(photo+'every bill is outlined once', sorted(match.values()) == sorted(truth) and len(bills) == len(truth), bills)
        check(photo+'every value is right', all(b['cents'] == match[b['id']][0] for b in bills), bills)
        check(photo+'no serial is misread', all(b['serial'] is None or b['serial'] == match[b['id']][1] for b in bills), bills)
        if n:
            quiet = [match[b['id']] for b in bills if b['counted'] and match[b['id']][1] in FIRST]
            check(photo+'no repeat is counted without asking', not quiet, quiet)
        while True:
            ask = page.evaluate("""(()=>{const open=openQuestions()[0],b=open||review.bills.find(unsure);
              return b&&{id:b.id,blind:!open}})()""")
            if not ask:
                break
            repeat = n and match[ask['id']][1] in FIRST
            name = ('Yes, leave it out' if repeat else 'No, count it') if ask['blind'] else \
                ('Same bill, leave it out' if repeat else 'Different bill, count it')
            page.get_by_role('button', name=name).click()
        page.click('#add')
        page.reload()
        if not n:
            check('reload keeps the second sample ready', 'three bills repeat' in page.locator('#sample').inner_text())
            if fails:
                sys.exit(1)
    amount = page.locator('#amount').inner_text()
    check(f'the box holds ${TOTAL//100}, as counted by eye', amount == f'${TOTAL//100}', amount)
    out = page.evaluate('box.handfuls[1].bills.filter(b=>b.repeatOf).length')
    check(f'{len(REPEATS)} repeats are left out', out == len(REPEATS), out)
    # A sample handful that was added wrongly can be removed and tried again.
    check('no sample is left', page.locator('#sample').is_hidden())
    page.get_by_role('button', name='Remove handful 2').click()
    check('removing the second offers it again', 'three bills repeat' in page.locator('#sample').inner_text() and page.locator('#sample').is_visible())
    page.click('#undo')
    check('undo takes the offer back', page.locator('#sample').is_hidden() and page.locator('#amount').inner_text() == f'${TOTAL//100}')
    browser.close()
sys.exit(bool(fails))
