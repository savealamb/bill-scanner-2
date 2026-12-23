"""Reviewing a photo: removing, correcting and adding bills keeps the total right. review_check.py [page]"""
from pathlib import Path
import sys
from playwright.sync_api import sync_playwright

page_file = Path(sys.argv[1]).resolve() if len(sys.argv) > 1 else Path(__file__).resolve().parent.parent/'dist/index.html'
SETUP = """()=>{
  const bill=(i,x,v,digits)=>({value:v,accepted:true,label:'',box:[x,100,150,70],corners:null,flat:null});
  mode='photo';stage.classList.add('photo');view.width=800;view.height=600;
  const pic={width:20,height:6,data:null};
  beginReview([bill(0,40,1),bill(1,240,1),bill(2,440,5)]);
  const read=t=>({text:t,picture:new ImageData(20,6)});
  takeSerial(0,read('12345678'));takeSerial(1,read('12345678'));takeSerial(2,read('87654321'));finishSerials();
}"""
fails = 0
def check(name, ok, seen=''):
    global fails
    fails += not ok
    print(('PASS ' if ok else 'FAIL ')+name+('' if ok else ': '+str(seen)))

with sync_playwright() as pw:
    browser = pw.chromium.launch()
    page = browser.new_page(reduced_motion='reduce')
    errors = []
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.goto(page_file.as_uri(), timeout=120000)
    amount = lambda: page.locator('#amount').inner_text()
    add = page.locator('#add')
    def settle():
        # The dialog reports its answer a moment after it closes.
        while page.evaluate('picking!==null'):
            page.wait_for_timeout(20)
    def choose(n, what):
        page.evaluate('n=>pick(review.bills[n])', n)
        page.click(what)
        settle()
    def new_box():
        page.click('#new-box'); page.click('#fresh button[value=clear]')
        # This dialog too answers a moment after it closes. An empty box means it has.
        while page.evaluate('box.handfuls.length>0||document.querySelector("#fresh").open'):
            page.wait_for_timeout(20)
        page.wait_for_timeout(100)
    focused = lambda: page.evaluate("document.activeElement.id||document.activeElement.textContent")

    page.evaluate(SETUP)
    check('a bill seen twice in one photo is asked about', 'question' in add.inner_text(), add.inner_text())
    page.click('.answers .main')
    check('the repeat is left out', amount() == '$6', amount())
    check('focus moves on to Add', focused() == 'add', focused())
    choose(0, '#not-a-bill')
    check('removing the original counts its repeat', amount() == '$6' and page.evaluate('review.bills[1].repeat===null'), amount())
    add.click()
    page.reload()
    check('the total is the same after a reload', amount() == '$6', amount())
    new_box()

    page.evaluate(SETUP)
    choose(0, '#not-a-bill')
    check('an open question goes when its original does', add.inner_text().startswith('Add 2 bills'), add.inner_text())
    page.click('#discard')

    page.evaluate(SETUP)
    page.click('.answers .main')
    choose(1, '#picker [data-cents="100"]')
    check('naming a bill that was left out counts it again', amount() == '$7', amount())
    page.click('#add-missed'); page.click('#picker [data-cents="2000"]'); settle()
    check('a missed bill is added with an outline', amount() == '$27' and page.locator('#marks button').count() == 4, amount())
    choose(3, '#not-a-bill')
    check('and can be taken out again', amount() == '$7', amount())
    add.click()

    page.evaluate(SETUP)
    check('handfuls cannot be removed in the middle of a review', page.locator('#handfuls button').first.is_hidden())
    check('bills from an earlier handful are asked about', page.evaluate("review.bills.every(b=>b.repeat?.state==='ask')"))
    page.click('#discard')

    page.click('#handfuls button')
    check('storage drops the picture of a removed handful', page.evaluate("Object.keys(JSON.parse(localStorage.getItem(STORE)).photos).length===0"))
    page.click('#undo')
    check('undo brings the handful and its picture back', page.evaluate("box.handfuls.length===1 && Object.keys(JSON.parse(localStorage.getItem(STORE)).photos).length===1"))
    check('focus stays in the list after undo', focused() == 'Remove', focused())

    page.evaluate("stage.classList.add('busy');stopScan()")
    check('stopping clears the reading sweep', page.locator('.stage.busy').count() == 0)
    page.click('#go-close'); page.fill('#close-start', 'abc')
    page.click('#go-count'); new_box(); page.click('#go-close')
    check('a new box forgets a mistyped amount', page.input_value('#close-start') == '', page.input_value('#close-start'))
    # Two outlines of one bill become one; two bills lying close together stay two.
    twins = page.evaluate('''()=>{
      const hit=(value,support,x,y,w=300)=>{const h=w*.429,corners=[[x,y],[x+w,y],[x+w,y+h],[x,y+h]];
        return {value,support,accepted:true,box:[x,y,w,h],corners,flat:{kind:1,corners}}};
      const left=(...hits)=>settle(hits).map(h=>h.value+':'+h.support).join(' ');
      return {same:left(hit(1,9,110,104),hit(1,30,100,100)),fanned:left(hit(1,30,100,100),hit(1,20,175,100)),
        tiny:left(hit(50,30,100,100),hit(5,8,180,130,120)),stronger:left(hit(50,8,100,100),hit(5,30,180,130,120)),
        across:left(hit(50,30,100,100),hit(5,8,340,130,120)),values:left(hit(5,30,100,100),hit(10,20,110,104))}}''')
    check('a second outline on the same bill is dropped', twins['same'] == '1:30', twins)
    check('fanned bills of one value stay two', twins['fanned'] == '1:30 1:20', twins)
    check('a tiny bill inside a surer one is dropped', twins['tiny'] == '50:30', twins)
    check('a surer small bill is never dropped', twins['stronger'] == '50:8 5:30', twins)
    check('a small bill over the edge of another stays', twins['across'] == '50:30 5:8', twins)
    check('two values in one place both stay for you to judge', twins['values'] == '5:30 10:20', twins)
    # A row that reads almost as well one place over is left blank, not guessed.
    reads = page.evaluate('''()=>{
      const option=(text,quality)=>({quality,cost:0,digits:[...text].map(c=>({digit:+c,score:.9,lead:.4,at:[0,0],
        scores:Array.from({length:10},(_,d)=>d===+c?.9:.5)}))});
      const zone=(...options)=>({text:options[0].digits.map(d=>d.digit).join(''),digits:options[0].digits,score:.9,options});
      const read=(a,b)=>Serials.decide(a,b)?.text||null;
      return {close:read(zone(option('11627475',7.1),option('16274754',6.7)),null),
        clear:read(zone(option('16274786',7.1),option('62747861',5.5)),null),
        both:read(zone(option('04484477',7),option('44844778',6.8)),zone(option('04484477',7),option('44844778',6.8)))}}''')
    check('a serial that fits one place over is left blank', reads['close'] is None, reads)
    check('a serial with no close rival is read', reads['clear'] == '16274786', reads)
    check('two copies one place apart tie, so nothing is guessed', reads['both'] is None, reads)
    check('no page errors', not errors, errors)
    browser.close()
sys.exit(bool(fails))
