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
    page = browser.new_context(reduced_motion='reduce').new_page()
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
    # A bill with no readable serial is never added in silence once it could be a repeat.
    page.click('#go-count'); page.reload()
    page.evaluate('''()=>{
      window.start=(...bills)=>{mode='photo';stage.classList.add('photo');view.width=800;view.height=600;
        beginReview(bills.map(([v],i)=>({value:v,accepted:true,label:'',box:[20+190*i,100,150,70],corners:null,flat:null})));
        bills.forEach(([v,read],i)=>takeSerial(i,read&&{...read,picture:new ImageData(20,6)}));finishSerials()};
      // A row in which each digit shows at .8 and the runner-up at .78.
      window.row=t=>[...t].map(c=>Array.from({length:10},(_,d)=>d===+c?'80':d===(+c+2)%10?'78':'30').join('')).join('');
      window.unread=t=>({text:null,faint:[row(t)]});window.clear=t=>({text:t})}''')
    ask = lambda: page.locator('#questions p').first.inner_text() if page.locator('#questions p').count() else ''
    page.evaluate("start([1,clear('11112222')],[1,null],[5,unread('16885877')])")
    check('a first photo needs no answers', not ask() and amount() == '$7', (ask(), amount()))
    add.click()
    check('the box says two bills have no serial', '2 bills have no readable serial' in page.locator('#running').inner_text(), page.locator('#running').inner_text())
    page.reload()
    page.evaluate('''()=>{
      window.start=(...bills)=>{mode='photo';stage.classList.add('photo');view.width=800;view.height=600;
        beginReview(bills.map(([v],i)=>({value:v,accepted:true,label:'',box:[20+190*i,100,150,70],corners:null,flat:null})));
        bills.forEach(([v,read],i)=>takeSerial(i,read&&{...read,picture:new ImageData(20,6)}));finishSerials()};
      window.row=t=>[...t].map(c=>Array.from({length:10},(_,d)=>d===+c?'80':d===(+c+2)%10?'78':'30').join('')).join('');
      window.unread=t=>({text:null,faint:[row(t)]});window.clear=t=>({text:t})}''')
    page.evaluate("start([5,clear('16885877')])")
    check('a clear serial is matched to an earlier unclear one, even after a reload', 'hard to read' in ask() and amount() == '$0', (ask(), amount()))
    page.click('#discard')
    page.evaluate("start([1,unread('11112222')])")
    check('an unclear serial is matched to an earlier clear one', 'hard to read' in ask() and amount() == '$0', (ask(), amount()))
    page.click('#discard')
    page.evaluate("start([1,unread('55667788')],[1,null],[20,null])")
    check('bills with nothing to go by share one question', '2 bills cannot be read' in ask() and amount() == '$20' and 'answer first' in add.inner_text(), (ask(), amount()))
    page.get_by_role('button', name='Go one by one').click()
    page.get_by_role('button', name='Yes, leave it out').click()
    check('one can be left out', amount() == '$20' and 'cannot be read' in ask(), (ask(), amount()))
    page.get_by_role('button', name='No, count it').click()
    check('and the other counted', amount() == '$21' and not ask() and add.is_enabled(), (ask(), amount()))
    page.click('#discard')
    page.evaluate("start([1,null],[1,null])")
    page.get_by_role('button', name='No, count all 2').click()
    check('or all counted at once', amount() == '$2' and not ask(), (ask(), amount()))
    page.click('#discard')
    page.evaluate("start([20,clear('99998888')])")
    page.click('#add-missed'); page.click('#picker [data-cents="100"]'); settle()
    check('a bill added by hand is asked about too', 'cannot be read' in ask() and amount() == '$20', (ask(), amount()))
    page.click('#discard')
    # Two values on one bill: the weaker one has to be confirmed. Bills side by side are not questioned.
    doubt = page.evaluate('''()=>{
      const hit=(value,support,x,y)=>{const w=300,h=129,corners=[[x,y],[x+w,y],[x+w,y+h],[x,y+h]];
        return {value,support,accepted:true,box:[x,y,w,h],corners,flat:{kind:1,corners}}};
      const marked=(...hits)=>settle(hits).filter(h=>h.doubt).map(h=>h.value).join();
      return {one:marked(hit(10,9,100,100),hit(1,8,180,100)),two:marked(hit(10,9,100,100),hit(1,8,400,100)),same:marked(hit(1,9,100,100),hit(1,8,180,100))}}''')
    check('a second value on one bill has to be confirmed', doubt == dict(one='1', two='', same=''), doubt)
    # Small stand-in reviews: value, serial digits or None, and how bright the photo is.
    show = """([bills,grey])=>{stopScan();mode='photo';stage.classList.add('photo');view.width=800;view.height=600;
      const g=view.getContext('2d');g.fillStyle=`rgb(${grey},${grey},${grey})`;g.fillRect(0,0,800,600);
      beginReview(bills.map(([v],i)=>({value:v,accepted:true,label:'',box:[40+150*i,100,140,60],corners:null,flat:null})));
      bills.forEach(([v,t],i)=>takeSerial(i,t?{text:t,picture:new ImageData(20,6)}:null));finishSerials()}"""
    question = lambda: page.locator('#questions').inner_text()
    new_box()
    page.evaluate(show, [[[100, None], [5, None]], 28])
    check('every bill in a very dark photo is a question', page.evaluate('openQuestions().length') == 2 and 'answer first' in add.inner_text(), question())
    check('and the page says why', 'very dark' in page.locator('#message').inner_text(), page.locator('#message').inner_text())
    page.evaluate(show, [[[100, None], [5, None]], 45])
    check('a dim photo is not questioned', page.evaluate('openQuestions().length') == 0 and add.inner_text().startswith('Add'), question())
    page.click('#go-close')
    check('closing the box keeps a photo that is not added yet', page.evaluate('!!review') and page.locator('#count-view').is_visible() and
          'Add or discard' in page.locator('#message').inner_text(), page.locator('#message').inner_text())
    page.click('#discard'); page.click('#go-close')
    check('and works once it is settled', page.locator('#close-view').is_visible())
    page.click('#go-count')
    # Two repeats without serials must stand for two different bills.
    page.evaluate(show, [[[20, None], [20, None]], 120]); add.click()
    page.evaluate(show, [[[20, None], [20, None]], 120])
    page.get_by_role('button', name='Go one by one').click()
    for _ in range(2):
        page.get_by_role('button', name='Yes, leave it out').click()
    page.evaluate("addButton.disabled=false;addButton.onclick()")
    check('two unreadable repeats are left out', amount() == '$40', amount())
    page.evaluate('removeHandful(box.handfuls[0].id)')
    check('removing their originals loses no money', amount() == '$40', amount())
    new_box()
    page.evaluate(show, [[[1, '55555555']], 120]); add.click()
    page.evaluate(show, [[[10, '55555555']], 120])
    check('a repeat with another value says so', 'counted there as $1' in question(), question())
    page.get_by_role('button', name='Different bill').click(); add.click()
    # Another tab adds a handful; this one must take it over, not write over it.
    twin = page.context.new_page(); twin.goto(page.url, timeout=120000)
    page.evaluate(show, [[[50, '66666666']], 120])
    twin.evaluate("change(b=>b.handfuls.push({id:'other',at:new Date().toISOString(),bills:[{id:'o1',cents:500,how:'read',serial:null,faint:null,repeatOf:null}]}))")
    for _ in range(100):
        if page.evaluate('box.handfuls.length') == 3: break
        page.wait_for_timeout(50)
    check('a count from another tab is taken over', page.evaluate('[box.handfuls.length,!!review]') == [3, True], page.evaluate('box.handfuls.length'))
    add.click()
    check('and both are kept', amount() == '$66', amount())
    twin.close()
    # Demo bills can never be photographed into the box.
    page.evaluate("sampleScene=true;mode='camera';drawTally()")
    check('the live demo has no Take photo', page.locator('#shutter').is_hidden())
    page.evaluate("sampleScene=false;drawTally()")
    check('the camera does', page.locator('#shutter').is_visible())
    page.evaluate("liveControls()")
    check('the camera starts at $0, not at the money in the box', amount() == '$0' and not page.locator('#items').inner_text(), (amount(), page.locator('#items').inner_text()))
    page.evaluate("mode='idle';drawTally()")
    # Before the bills are added, the button leads to the question and answers can be taken back.
    new_box(); page.evaluate("stopScan()")
    page.set_viewport_size(dict(width=1280, height=800))
    page.evaluate(show, [[[1, '11111111'], [1, None]], 120]); add.click()
    page.evaluate(show, [[[1, '11111111'], [1, None], [5, '22222222']], 120])
    page.evaluate("scrollTo(0,0)")
    add.click()
    seen = page.locator('.answers').bounding_box()
    check('the button brings the question into view and adds nothing', page.evaluate('box.handfuls.length') == 1 and
          seen['y'] >= 0 and seen['y']+seen['height'] <= 800 and page.evaluate("!!document.activeElement.closest('.answers')"), seen)
    change = page.get_by_role('button', name='Change last answer')
    check('there is nothing to take back at first', change.count() == 0)
    page.get_by_role('button', name='Same bill').click(); page.get_by_role('button', name='Yes, leave it out').click()
    check('after the last answer, focus is on Add', page.evaluate("document.activeElement===addButton") and amount() == '$5', amount())
    change.click()
    check('the last answer can be changed', 'cannot be read' in question() and amount() == '$5' and 'answer first' in add.inner_text(), question())
    page.get_by_role('button', name='No, count it').click()
    check('and the new one counts', amount() == '$6', amount())
    change.click(); change.click()
    check('so can the one before', 'Already counted' in question() and change.count() == 0, question())
    page.click('#discard'); new_box()
    check('no page errors', not errors, errors)
    browser.close()
sys.exit(bool(fails))
