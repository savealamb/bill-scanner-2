"""Verify the distributed HTML offline with Playwright Chromium."""
from pathlib import Path
from time import monotonic
import sys
from playwright.sync_api import sync_playwright

here = Path(__file__).resolve().parent
with sync_playwright() as pw:
    browser = pw.chromium.launch(args=['--no-sandbox'])
    page = browser.new_page()
    page.set_default_timeout(90000)
    errors, requests = [], []
    page.on('pageerror', lambda error: errors.append(str(error)))
    page.on('request', lambda request: requests.append(request.url.split(':')[0]))
    page.context.set_offline(True)

    # Playwright's wait_for_function uses eval, disabled by the shipping page's CSP.
    def wait(expression, arg=None, timeout=90000):
        deadline = monotonic()+timeout/1000
        while not page.evaluate(expression, arg):
            if errors or monotonic() > deadline:
                raise AssertionError((expression, errors, page.evaluate(
                    "[mode, statusLine.textContent, readout.textContent, detectors.length]")))
            page.wait_for_timeout(100)

    artifact = Path(sys.argv[1]).resolve() if len(sys.argv)>1 else here/'dist/index.html'
    page.emulate_media(reduced_motion='reduce')
    page.goto(artifact.as_uri(), timeout=120000)
    wallpaper = page.locator('.wallpaper')
    motion = page.locator('#motion')
    assert page.evaluate("document.querySelector('.wallpaper').classList.contains('still')")
    assert motion.get_attribute('aria-label') == 'Play wallpaper'
    assert page.evaluate('''async () => {
        const lake = document.querySelector('.plate img');
        await lake.decode();
        const sky = document.querySelector('#atmosphere');
        window.moonlight = () => sky.getContext('2d').getImageData(350,109,1,1).data[3];
        return moonlight()>0 && lake.naturalWidth===sky.width && lake.naturalHeight===sky.height;
    }''')
    paused_light = page.evaluate('moonlight()')
    assert page.evaluate("""async () => {
      await document.fonts.ready;
      return [...document.fonts].some(f=>f.family.includes('Source Serif 4') && f.status==='loaded');
    }""")
    page.emulate_media(reduced_motion='no-preference')
    wait("!document.querySelector('.wallpaper').classList.contains('still')")
    wait("start => moonlight()!==start", paused_light)
    motion.click()
    assert 'still' in wallpaper.get_attribute('class')
    paused_light = page.evaluate("moonlight()")
    page.wait_for_timeout(300)
    assert page.evaluate("moonlight()")==paused_light
    motion.click()
    assert 'still' not in wallpaper.get_attribute('class')
    assert page.evaluate("getComputedStyle(document.querySelector('.wallpaper')).pointerEvents==='none'")

    # Small reference sets can use more descriptor keys without relaxing verification.
    geometry = page.evaluate("""
    () => {
      // Six distinct copies of one synthetic face. Each mark is seen twice at
      // nearby coordinates, as it might be at two image pyramid levels.
      let seed=5;
      const bytes=[],query=[];
      const marks=[[45,50],[110,45],[210,55],[52,186],[126,191],[190,174],[131,106]];
      for(const [x,y] of marks){
        const d=Uint8Array.from({length:32},()=>{
          seed=(Math.imul(seed,1664525)+1013904223)>>>0;
          return seed>>>24;
        });
        bytes.push(x,y,0,...d);
        for(let n=0;n<6;n++)for(const shift of [0,.3]){
          query.push({x:20+125*n+110*x/255+shift,y:65+45*y/255,turn:0,d});
        }
      }
      const model=[[1,45/110,btoa(String.fromCharCode(...bytes)),0,110]];
      const db=Prints.index(model,decodePrints,{dense:true,keyBits:12});
      const result=Prints.locate(db,query);
      const centers=result.map(hit=>Math.round(hit.center[0])).sort((a,b)=>a-b);
      const votes=result.map(hit=>hit.count);
      // Corrupt one bit in every original hash key. The complementary keys still
      // retrieve each candidate, and the full descriptor has to agree.
      const damaged=query.map(q=>({...q,d:q.d.map((v,i)=>i%4===1?v^1:v)}));
      const distractors=damaged.map(q=>({...q,d:q.d.map((v,i)=>i%4<2?v^255:v)}));
      return {centers,votes,damaged:Prints.locate(db,damaged).length,
              fast:Prints.locate(db,damaged,{fast:true}).length,
              unrelated:Prints.locate(db,distractors).length};
    }""")
    assert geometry == dict(centers=[75,200,325,450,575,700], votes=[7]*6,
                            damaged=6, fast=0, unrelated=0), geometry

    # A result delayed by more than 60 thumbnails must see a bill leave the scene.
    assert page.evaluate("""() => {
      const w=200,h=112,gray=Uint8Array.from({length:w*h},(_,i)=>i*47%251);
      const frame={w,h,gray},blank={w,h,gray:new Uint8Array(w*h)},history=[];
      for(let i=0;i<90;i++)rememberThumbnail(history,frame);
      rememberThumbnail(history,blank);
      const hit=plant({box:[80,80,320,140]},frame);
      return history.length===60 && history[59]===blank &&
        history.slice(0,59).every(f=>pursue(hit,f)) && !pursue(hit,history[59]);
    }""")

    # The buttons are wired before the reference prints at the end of the page are parsed.
    assert page.evaluate("document.querySelector('#main-prints').compareDocumentPosition(document.querySelector('#demo'))&Node.DOCUMENT_POSITION_PRECEDING")
    page.click('#demo')
    assert motion.is_disabled() and 'still' in wallpaper.get_attribute('class')
    wait("readout.textContent==='2 identified · $21 total'", timeout=120000)
    # The sample scene plays through the background recognition workers, like the camera.
    assert page.evaluate("mode==='camera' && detectors.length>0 && detectors.every(worker=>worker instanceof Worker)")
    assert page.locator('#status').inner_text().startswith('Sample scene')
    page.click('#stop')
    assert motion.is_enabled() and 'still' not in wallpaper.get_attribute('class')
    assert not page.locator('#thorough').is_checked()
    page.check('#thorough')
    # The page-thread fallback: freeze the scene at its overlapping phase and verify the total.
    page.evaluate("mode='demo'; started=performance.now()-8000; tick(); clearTimeout(timer); mode='idle'")
    assert page.locator('#readout').inner_text()=='2 identified · $21 total'
    assert page.evaluate("[...items.children].map(chip=>chip.textContent)")==['1 × $1','1 × $20']
    # Two overlapping copies of the same denomination count as separate bills.
    page.evaluate("""() => {
      ctx.fillStyle='#233c31';ctx.fillRect(0,0,800,450);
      ctx.drawImage(sampleImages[1],75,125,310,138);
      ctx.drawImage(sampleImages[1],370,195,310,138);
      mode='demo';analyze();mode='idle';
    }""")
    assert page.locator('#readout').inner_text()=='2 identified · $40 total'
    # A bill that runs past the frame edge is still identified, and its label says so.
    partial=page.evaluate("""() => {
      ctx.fillStyle='#233c31';ctx.fillRect(0,0,800,450);
      ctx.drawImage(sampleImages[1],625,150,310,138);
      mode='demo';const found=analyze();mode='idle';
      return found.filter(h=>h.accepted).map(h=>[h.value,h.partial,h.label,h.box[0]+h.box[2]]);
    }""")
    assert len(partial)==1 and partial[0][0]==20 and partial[0][1] and 'partial' in partial[0][2], partial
    assert partial[0][3]>800, partial
    # Stopping goes back to what is in the box (the button is already disabled, so call it directly).
    page.evaluate('stopScan()')
    assert page.locator('#readout').inner_text()=='Bills in the box: $0, 0 bills'
    page.uncheck('#thorough')
    # Exercise getUserMedia, video decoding and cleanup with a canvas camera.
    page.evaluate("""() => {
      const source=document.createElement('canvas');source.width=800;source.height=450;
      const c=source.getContext('2d');
      window.drawCameraFrame=()=>{c.fillStyle='#233c31';c.fillRect(0,0,800,450);
        if(!window.emptyFrame)c.drawImage(sampleImages[1],210+(window.moveX||0),150,310,138)};
      drawCameraFrame();
      Object.defineProperty(navigator.mediaDevices,'getUserMedia',{configurable:true,value:async()=>{
        window.testStream=source.captureStream(6);window.cameraFeed=setInterval(drawCameraFrame,120);return testStream;
      }});
    }""")
    page.evaluate('dropWarm();scanWorkers=1')
    page.click('#camera')
    wait("readout.textContent==='1 identified · $20 total'")
    assert page.evaluate("detectors.length===1 && detectors[0] instanceof Worker")
    origin,track=page.evaluate("[tracks[0].box[0],tracks[0].id]")
    page.evaluate("window.moveX=25;drawCameraFrame()")
    wait("x=>tracks.length && tracks[0].box[0]>x+12",arg=origin)
    # The moved bill is the same track, and the scan rate is reported.
    assert page.evaluate("tracks[0].id")==track
    wait("statusLine.textContent.includes('scans per second')")
    # Weak evidence is shown as a possible bill and counted only after it repeats.
    promoted=page.evaluate("""() => {
      const saved=tracks.slice(),cycle=scanCycle;
      tracks=[];
      const weak={box:[100,100,200,90],corners:[[100,100],[300,100],[300,190],[100,190]],value:5,support:6,
                  accepted:false,tentative:true,label:'$5? · 6 print matches'};
      mergeTracks([{...weak}],true);
      const first=[tracks.length,tracks[0].accepted,tracks[0].tentative];
      mergeTracks([{...weak}],true);
      const second=[tracks.length,tracks[0].accepted,tracks[0].label];
      for(let i=0;i<4;i++)mergeTracks([],true);
      const kept=tracks.length;
      mergeTracks([],true);
      const gone=tracks.length;
      tracks=saved;scanCycle=cycle;
      return {first,second,kept,gone};
    }""")
    assert promoted['first']==[1,False,True], promoted
    assert promoted['second'][:2]==[1,True] and 'seen in 2 scans' in promoted['second'][2], promoted
    assert promoted['kept']==1 and promoted['gone']==0, promoted
    page.evaluate("window.emptyFrame=true;drawCameraFrame()")
    wait("readout.textContent==='0 identified · $0 total'")
    page.click('#stop')
    page.evaluate('clearInterval(cameraFeed)')
    assert page.evaluate("testStream.getTracks().every(t=>t.readyState==='ended')")
    # Two recognition workers share the scans on devices with spare cores.
    page.evaluate("window.emptyFrame=false;window.moveX=0;drawCameraFrame();dropWarm();scanWorkers=2")
    page.click('#camera')
    # Two fresh workers index the reference prints first, which is slow on a busy machine.
    wait("readout.textContent==='1 identified · $20 total'", timeout=180000)
    assert page.evaluate("detectors.length===2 && detectors.every(worker=>worker instanceof Worker)")
    # Outlines are drawn on the overlay at screen resolution, not on the recognition canvas.
    assert page.evaluate("overlay.width===Math.round(stage.clientWidth*unit) && ink.getImageData(0,0,overlay.width,overlay.height).data.some(v=>v)")
    page.click('#stop')
    page.evaluate('clearInterval(cameraFeed);scanWorkers=0')
    assert page.evaluate("!ink.getImageData(0,0,overlay.width,overlay.height).data.some(v=>v)")
    page.evaluate("""Object.defineProperty(navigator.mediaDevices,'getUserMedia',{
       value:async()=>{throw new DOMException('Denied','NotAllowedError')}})""")
    page.click('#camera')
    wait("document.querySelector('#status').textContent.startsWith('Camera unavailable')")
    # The full print matcher is exercised by evaluate_tables.py and test_designs.py.
    print('Early buttons, sample scene in workers, offline fallback, overlap, partial bill, denomination totals, camera stream, tracking, confirmation, two workers, overlay, stop and denial passed.')
    # Two results for one frame cannot confirm each other, including for crop-only hits.
    for crop in [False, True]:
        votes = page.evaluate("""crop=>{
          const hit={box:[20,20,80,35],value:10,crop,accepted:crop,tentative:!crop,label:'$10'};
          const results=[];
          for(const frame of [41,41,40,42]){
            mergeTracks([{...hit}],true,frame);
            results.push([tracks[0].accepted,tracks[0].votes]);
          }
          stopScan();
          return results;
        }""", crop)
        assert votes == [[False,1],[False,1],[False,1],[True,2]], votes

    # File decoding and the worker should work for the extracted release with no dataset.
    sample = page.evaluate("""()=>{
      const surface=document.createElement('canvas');surface.width=800;surface.height=450;
      drawScene(surface.getContext('2d'),5);
      return surface.toDataURL('image/jpeg',.93).split(',')[1];
    }""")
    import base64
    jpeg=dict(name='specimens.jpg', mimeType='image/jpeg', buffer=base64.b64decode(sample))
    # The wallpaper picker must not feed even a recognizable picture to the scanner.
    page.set_input_files('#wallpaper-file',jpeg)
    wait("!document.querySelector('#custom-wallpaper').hidden")
    assert page.evaluate("""mode==='idle' && !shown.length && !fileInput.value &&
        !document.querySelector('#wallpaper-file').value && document.querySelector('#custom-wallpaper').width===800""")
    assert motion.is_hidden() and 'still' in wallpaper.get_attribute('class')
    page.set_input_files('#wallpaper-file',dict(name='bad.jpg',mimeType='image/jpeg',buffer=b'broken'))
    wait("document.querySelector('#wallpaper-error').textContent.includes('Could not open')")
    assert page.evaluate("document.querySelector('#custom-wallpaper').width===800")
    page.click('#restore-wallpaper')
    assert motion.is_visible() and 'still' not in wallpaper.get_attribute('class')
    assert page.evaluate("document.querySelector('#custom-wallpaper').width===1")
    print('Local wallpaper, invalid image, restore and separation from photo recognition passed.')
    # A photo is held for review. Nothing reaches the box until it is added.
    done="review && review.serialsDone"
    def photo(file):
        page.set_input_files('#file',file)
        wait(done)
    photo(jpeg)
    assert page.evaluate("[mode,readout.textContent,detectors.length,box.handfuls.length]")==['photo','This handful: $21, 2 bills',0,0]
    assert page.locator('#amount').inner_text()=='$21'
    wait("announce.textContent.includes('21 US dollars')")
    assert page.locator('#thorough').is_hidden()
    page.click('#discard')
    assert page.evaluate("view.width===800 && fileInput.value==='' && !stream && !detectors.length && !review && !box.handfuls.length")
    page.check('#thorough')
    photo(jpeg)
    assert page.locator('#amount').inner_text()=='$21'
    page.click('#discard')
    page.uncheck('#thorough')
    mirror = page.evaluate("""()=>{
      const surface=document.createElement('canvas');surface.width=800;surface.height=450;
      const g=surface.getContext('2d');
      g.setTransform(-1,0,0,1,800,0);drawScene(g,5);
      return surface.toDataURL('image/jpeg',.93).split(',')[1];
    }""")
    flipped=dict(name='mirror.jpg',mimeType='image/jpeg',buffer=base64.b64decode(mirror))
    for harder in (False,True):
        page.set_checked('#thorough',harder)
        photo(flipped)
        assert page.evaluate("""readout.textContent==='This handful: $21, 2 bills' && review.mirrored &&
            message.textContent.includes('mirrored') && review.bills.every(b=>!b.serial) &&
            review.bills.every(b=>(b.box[0]+b.box[2]/2>400)===(b.cents===100))"""), page.evaluate('review.bills')
        page.click('#discard')
    page.uncheck('#thorough')
    print('Mirrored two-bill photo, original coordinates and the closer look passed.')
    page.set_input_files('#file',dict(name='broken.jpg',mimeType='image/jpeg',buffer=b'broken'))
    wait("message.textContent.includes('could not be opened')")
    assert page.evaluate("mode==='idle' && readout.textContent==='Bills in the box: $0, 0 bills'")
    # Without workers the same local file goes through the synchronous matcher.
    page.evaluate('window.savedWorker=window.Worker;window.Worker=undefined')
    photo(jpeg)
    assert page.locator('#amount').inner_text()=='$21'
    page.evaluate('() => {window.Worker=window.savedWorker}')
    # Simulate remote and local voices. A remote voice must never receive the total.
    page.evaluate("""() => {
      window.spoken=[];
      const synth={getVoices:()=>[{lang:'en-US',localService:false}],cancel:()=>{},
                   speak:u=>spoken.push([u.text,u.voice.localService])};
      Object.defineProperty(window,'speechSynthesis',{configurable:true,value:synth});
      Object.defineProperty(window,'SpeechSynthesisUtterance',{configurable:true,
        value:class {constructor(text){this.text=text}}});
    }""")
    page.click('#speak')
    assert page.evaluate("!spoken.length && message.textContent.includes('No local English voice')")
    page.evaluate("speechSynthesis.getVoices=()=>[{lang:'en-CA',localService:true}]")
    page.click('#speak')
    assert page.evaluate("spoken.length===1 && spoken[0][1] && spoken[0][0].includes('21 US dollars')")
    # A short overlay must retain the denomination and uncertainty or partial marker.
    assert page.evaluate("""() => [
        overlayLabel('$20? · 6 print matches',false,90),
        overlayLabel('$1 · 18 print matches · partial',true,90),
        overlayLabel('$5 · 14 print matches',false,600)
    ]""") == ['$20?', '$1 · partial', '$5 · 14 print matches']
    # Stress a grouped total in portrait, landscape and around the column breakpoint.
    page.click('#discard')
    page.evaluate("""mode='demo';paint(Array.from({length:10},()=>({
        value:100,box:[10,10,80,35],accepted:true,label:'$100'
    })));mode='idle'""")
    assert page.locator('#amount').inner_text()=='$1,000'
    # Every page style keeps the same layout guarantees at every size.
    picker = "[...document.querySelectorAll('.styles button')].filter(b=>b.getAttribute('aria-pressed')==='true').map(b=>b.value)"
    assert page.evaluate(picker)==['banknote'] and page.evaluate("!document.documentElement.dataset.style")
    for style in ('glass','night','plain','banknote'):
        page.set_viewport_size({'width':1280,'height':800})
        page.click(f'.styles button[value={style}]')
        assert page.evaluate(picker)==[style]
        assert page.evaluate("document.documentElement.dataset.style||'banknote'")==style
        assert page.evaluate("localStorage.getItem('bill-scanner-style')")==style
        for w,h in ((320,568),(366,750),(375,667),(390,844),(768,1024),(844,390),(891,700),(1280,800)):
            page.set_viewport_size({'width':w,'height':h})
            assert page.evaluate("""() => {
              const box=selector=>document.querySelector(selector).getBoundingClientRect();
              const area=box('#view'), ink=box('#overlay'), amount=box('#amount');
              const title=document.createRange();
              title.selectNodeContents(document.querySelector('h1'));
              const separate=other=>amount.right<=other.left || amount.bottom<=other.top;
              return document.documentElement.scrollWidth<=innerWidth
                && title.getClientRects().length===1 && box('#motion').right<box('main').right-10
                && ['width','height','x','y'].every(k=>Math.abs(area[k]-ink[k])<1)
                && box('#status').top>=area.bottom && box('#demo').top>=area.bottom
                && separate(box('.lens')) && separate(box('#speak'))
                && box('#stop').bottom<=innerHeight;
            }"""), (style,w,h)
        # Only Glass draws the still frosted copy of the wallpaper behind the card.
        frosted = page.evaluate("""() => {
          const frost=document.querySelector('#frost');
          return frost.width>1 && frost.getContext('2d').getImageData(0,0,frost.width,frost.height).data.some(v=>v);
        }""")
        assert frosted==(style=='glass'), style
        # Plain has no wallpaper, so its animation is held and its controls are gone.
        assert page.evaluate("getComputedStyle(document.querySelector('.wallpaper')).display==='none'")==(style=='plain')
        assert motion.is_hidden()==(style=='plain')
        if style=='plain':
            assert 'still' in wallpaper.get_attribute('class')
    assert page.evaluate("!document.documentElement.dataset.style && document.querySelector('meta[name=\"theme-color\"]').content==='#092b25'")
    print('Banknote, Glass, Night and Plain styles passed the layout checks at eight screen sizes.')
    page.evaluate('stopScan()')
    # A permission request can complete after the user has already stopped scanning.
    motion.click()
    page.evaluate("""Object.defineProperty(navigator.mediaDevices,'getUserMedia',{configurable:true,
      value:()=>new Promise(resolve=>{window.permission=resolve})})""")
    page.click('#camera')
    page.click('#stop')
    page.evaluate("window.late=scene.captureStream(5);permission(late)")
    wait("late.getTracks().every(track=>track.readyState==='ended')")
    assert page.evaluate("!stream && mode==='idle' && !video.srcObject")
    assert motion.is_enabled() and 'still' in wallpaper.get_attribute('class')
    print('Wallpaper pause and resume, reduced motion and camera priority passed.')
    print('Distinct frames, local photos, rescan, stop, fallback, speech, small screens and late permission passed.')
    linked = browser.new_page()
    linked.on('pageerror', lambda error: errors.append(str(error)))
    linked.goto(artifact.as_uri()+'#style=night', timeout=120000)
    assert linked.evaluate("document.documentElement.dataset.style")=='night'
    assert linked.evaluate(picker)==['night']
    linked.evaluate("setStyle('unknown')")
    assert linked.evaluate(picker)==['banknote'] and linked.evaluate("!document.documentElement.dataset.style")
    linked.close()
    print('Style from the address and unknown style fallback passed.')
    assert not errors, errors
    assert not set(requests) - {'file', 'blob', 'data'}, requests
    browser.close()
