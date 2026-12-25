const video=document.querySelector('#video'),statusLine=document.querySelector('#status');
const examples=SAMPLES_JSON;
const sampleImages=examples.map(e=>{const img=new Image();img.src=e.src;return img});
const byId=id=>document.getElementById(id);
const demoLabel=byId('demo').querySelector('span');
const readout=byId('readout'),items=byId('items'),camera=byId('camera'),stopButton=byId('stop');
const message=byId('message'),announce=byId('announce'),fileInput=byId('file');
const samplePhotos=SAMPLE_PHOTOS;
let samplesUsed=0,photoSource=null;
document.querySelector('.preview').append(...sampleImages);
let speechText='',announceTimer;
let stream=null,timer=null,version=0,mode='idle',started=0,sceneFrame=0,liveLabel='Camera live';
// Workers read the reference prints from the end of the page, once it has been parsed.
const pageParsed=new Promise(resolve=>{
 if(document.readyState!=='loading')resolve();else document.addEventListener('DOMContentLoaded',resolve,{once:true});
});
// The sample scene is painted on its own canvas and played as a video stream through the camera
// pipeline, so recognition runs in the background workers and the page stays responsive.
const scene=document.createElement('canvas');scene.width=800;scene.height=450;
const sceneContext=scene.getContext('2d');
function drawScene(target,t){
 target.fillStyle='#143c32';target.fillRect(0,0,800,450);
 sampleImages.forEach((img,i)=>{
  if(i && t%12<3)return;
  const portrait=img.height>img.width,w=310,h=w*Math.min(img.height,img.width)/Math.max(img.height,img.width);
  target.save();target.translate(75+i*(t%12<7?365:265)+5*Math.round(2*Math.sin(t)),195-h/2+i*70);
  if(portrait){target.translate(w,0);target.rotate(Math.PI/2);target.drawImage(img,0,0,h,w)}
  else target.drawImage(img,0,0,w,h);
  target.restore();
 });
}
// Outlines are drawn on their own canvas at screen resolution, so labels stay readable
// on a phone and the recognition canvas is never repainted for them.
const stage=view.parentElement,overlay=document.querySelector('#overlay'),ink=overlay.getContext('2d');
let shown=[],unit=1,shownRatio=0,chipKey='';
function fitOverlay(){
 unit=Math.min(3,window.devicePixelRatio||1);
 const w=Math.max(1,Math.round(stage.clientWidth*unit)),h=Math.max(1,Math.round(stage.clientHeight*unit));
 if(overlay.width!==w || overlay.height!==h){overlay.width=w;overlay.height=h;paint(shown)}
}
if(typeof ResizeObserver!=='undefined')new ResizeObserver(fitOverlay).observe(stage);
else window.addEventListener('resize',fitOverlay);
function clearView(){
 view.width=800;view.height=450;
 paint([]);
}
function setActive(active){
 const previous=active?camera:stopButton,next=active?stopButton:camera;
 const focused=document.activeElement===previous;
 camera.hidden=active;stopButton.hidden=stopButton.disabled=!active;
 if(focused)next.focus({preventScroll:true});
}
function stopScan(reason=''){
 version++;
 stopCameraLoop();
 clearTimeout(timer);
 cancelAnimationFrame(sceneFrame);
 if(stream)stream.getTracks().forEach(track=>track.stop());
 stream=null;video.srcObject=null;pendingCamera=false;
 frameSource=null;fileInput.value='';
 motionCanvas.width=1;
 stage.classList.remove('live','photo','busy');
 mode='idle';setActive(false);
 statusLine.textContent=reason.startsWith('Camera')?'Camera unavailable':'Ready';
 message.textContent=reason;
 sampleScene=false;chipKey='';readout.textContent='';
 demoLabel.textContent='Live demo';
 review=null;questions.dataset.key='';questions.replaceChildren();marks.replaceChildren();
 photoSource?.close?.();photoSource=null;
 clearView();
 clearTimeout(announceTimer);speechText='';announce.textContent='';
 drawTally();
 if(window.speechSynthesis?.speaking)window.speechSynthesis.cancel();
}
function startScan(label){
 stopScan();
 setActive(true);
 statusLine.textContent=label;
 announce.textContent=label;
 return version;
}
function analyze(policy=scanPolicy){
 const base=recognize(policy);
 const found=mode==='camera'?combineHits(base,quickBills()):base;
 return paint(found);
}
const labelWidths=new Map();
function labelWidth(label){
 const key=unit+':'+label;
 if(!labelWidths.has(key)){
  if(labelWidths.size>300)labelWidths.clear();
  labelWidths.set(key,ink.measureText(label).width);
 }
 return labelWidths.get(key)+16*unit;
}
// Shorten the evidence string when it would cover a neighboring bill.
// Keep the denomination, any question mark and the partial-bill warning.
function overlayLabel(label,partial,available){
 if(labelWidth(label)<=available)return label;
 const short=label.split(' · ')[0];
 return partial?short+' · partial':short;
}
function paint(found){
 shown=found;
 const ratio=view.width/view.height;
 if(ratio!==shownRatio){shownRatio=ratio;stage.style.setProperty('--ratio',ratio)}
 const kx=overlay.width/view.width,ky=overlay.height/view.height;
 ink.clearRect(0,0,overlay.width,overlay.height);
 ink.lineJoin='round';ink.font='600 '+13*unit+'px system-ui,sans-serif';
 const trace=points=>{
  ink.beginPath();points.forEach(([px,py],i)=>i?ink.lineTo(px*kx,py*ky):ink.moveTo(px*kx,py*ky));ink.closePath();
 };
 // Outlines first, so no label is crossed by a neighbour's outline.
 const labels=[];
 for(const {box,label,accepted,tentative,corners,seen,partial,asked} of found){
  const [x,y,w,h]=box,outline=corners||[[x,y],[x+w,y],[x+w,y+h],[x,y+h]];
  const color=accepted?'#8ff4d4':'#f4d191';
  ink.fillStyle=color;
  // Solid outlines are counted. Dashed outlines are possible bills and uncertain regions.
  ink.setLineDash(accepted?[]:[8*unit,6*unit]);
  trace(outline);
  if(accepted || tentative){ink.globalAlpha=.13;ink.fill();ink.globalAlpha=1}
  // A dark outer keyline keeps the mint and gold visible over white paper.
  ink.strokeStyle='#061a2abf';ink.lineWidth=(asked?8:4.5)*unit;ink.stroke();
  ink.strokeStyle=color;ink.lineWidth=(asked?4.5:2.5)*unit;ink.stroke();ink.setLineDash([]);
  if(partial && seen){
   // Shade the part of the design that was actually matched.
   trace(seen);ink.globalAlpha=.22;ink.fill();ink.globalAlpha=1;ink.lineWidth=1.25*unit;ink.stroke();
  }
  labels.push({label,partial,outline,color});
 }
 for(const {label,partial,outline,color} of labels){
  // Keep the label on screen when the bill runs past the frame edge.
  const part=clipPolygon(outline,viewQuad()),visible=part.length?part:outline;
  const left=Math.min(...visible.map(q=>q[0]))*kx,top=Math.min(...visible.map(q=>q[1]))*ky;
  const right=Math.max(...visible.map(q=>q[0]))*kx;
  const text=overlayLabel(label,partial,Math.min(overlay.width*.6,right-left+8*unit));
  const width=Math.min(overlay.width,labelWidth(text)),height=24*unit;
  const lx=Math.max(0,Math.min(left,overlay.width-width)),ly=Math.max(0,Math.min(top-height,overlay.height-height));
  ink.beginPath();
  if(ink.roundRect)ink.roundRect(lx,ly,width,height,5*unit);
  else ink.rect(lx,ly,width,height);
  ink.fillStyle=color;ink.fill();
  ink.fillStyle='#071c2a';ink.fillText(text,lx+8*unit,ly+16.5*unit,Math.max(1,width-16*unit));
 }
 if(!reviewing() && (mode==='camera' || mode==='demo'))showLive(found);
 return found;
}
// The live camera shows an estimate for what is in view. It never changes the box.
function showLive(found){
 const bills=found.filter(f=>f.accepted);
 // The page is only touched when the text changes.
 const sum=bills.reduce((a,b)=>a+b.value,0);
 const total=bills.length+' identified · $'+sum+' total';
 if(readout.textContent!==total){
  readout.textContent=total;
  byId('amount').textContent='$'+sum.toLocaleString('en-US');
  byId('amount').classList.toggle('long',sum>=1000);
  byId('count').textContent=bills.length;
  byId('billLabel').textContent=bills.length===1?'Bill':'Bills';
  document.querySelector('.lens').classList.toggle('active',bills.length>0);
 }
 const counts=new Map();
 for(const bill of bills)counts.set(bill.value,(counts.get(bill.value)||0)+1);
 const chips=[...counts].sort((a,b)=>a[0]-b[0]).map(([value,n])=>[n+' × $'+value,'']);
 const possible=found.filter(f=>f.tentative).length,unsure=found.length-bills.length-possible;
 if(possible)chips.push([possible+' possible','maybe']);
 if(unsure)chips.push([unsure+' uncertain','maybe']);
 const key=chips.join('|');
 if(key!==chipKey){
  chipKey=key;
  items.replaceChildren(...chips.map(([text,kind])=>{
   const chip=document.createElement('span');chip.textContent=text;if(kind)chip.className=kind;return chip;
  }));
 }
 const summary=bills.length?
  'Estimated total, '+sum+' US dollar'+(sum===1?'':'s')+'. '+[...counts].map(([value,n])=>
   n+' '+value+' dollar bill'+(n===1?'':'s')).join(', ')+'.':'No US bills identified.';
 const spoken=(sampleScene?'Sample. ':'')+summary+
  (possible+unsure?' Some areas are unconfirmed.':'');
 if(spoken!==speechText){
  speechText=spoken;
  clearTimeout(announceTimer);
  announceTimer=setTimeout(()=>{announce.textContent=spoken},650);
 }
}
function tick(){
 if(mode==='idle')return;
 if(!document.getElementById('extra-prints')){timer=setTimeout(tick,100);return}
 if(mode==='camera'){
  if(!video.videoWidth){timer=setTimeout(tick,100);return}
  view.width=800;view.height=Math.round(800*video.videoHeight/video.videoWidth);
  ctx.drawImage(video,0,0,view.width,view.height);
  // Keep the same evidence thresholds even without worker support.
  const hits=cameraScan(scanCycle);
  mergeTracks(hits,true,frameNumber());
  paint(tracks);
 }else{
  view.width=800;view.height=450;drawScene(ctx,(performance.now()-started)/1000);
  analyze();
 }
 timer=setTimeout(tick,180);
}
CAMERA_LOOP
stopButton.onclick=()=>{stopScan();announce.textContent='Scan stopped.'};
window.addEventListener('pagehide',()=>stopScan());
document.addEventListener('visibilitychange',()=>{
 if(document.hidden && (mode==='camera' || stream || pendingCamera))stopScan();
});
let pendingCamera=false;
camera.onclick=async()=>{
 const id=startScan('Waiting for camera permission…');
 pendingCamera=true;
 try{
  if(!navigator.mediaDevices?.getUserMedia){
   stopScan('Camera unavailable. Open over HTTPS or localhost, or choose a photo.');
   return;
  }
  const media=await navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:'environment'},width:{ideal:1920},height:{ideal:1080}},audio:false});
  if(id!==version){media.getTracks().forEach(t=>t.stop());return}
  stream=media;video.srcObject=media;
  media.getVideoTracks()[0].onended=()=>{if(id===version)stopScan('Camera disconnected.')};
  await video.play();if(id!==version)return;
  mode='camera';liveLabel='Camera live';stage.classList.add('live');statusLine.textContent=liveLabel;liveControls();
  announce.textContent=liveLabel;startCameraLoop();
 }catch(e){
  if(id===version)stopScan('Camera unavailable. Check camera access in your browser, or choose a photo.');
 }finally{if(id===version)pendingCamera=false}
};
byId('demo').onclick=async()=>{
 const id=startScan('Loading sample scene…');
 sampleScene=true;
 demoLabel.textContent='Replay';
 try{await Promise.all(sampleImages.map(i=>i.decode()))}
 catch(e){if(id===version)stopScan('Sample images unavailable. Try reopening the scanner.');return}
 if(id!==version)return;
 started=performance.now();
 const paintScene=()=>{
  if(id!==version)return;
  drawScene(sceneContext,(performance.now()-started)/1000);sceneFrame=requestAnimationFrame(paintScene);
 };
 try{
  if(!scene.captureStream)throw new Error('No canvas streams');
  paintScene();
  const media=scene.captureStream(30);stream=media;video.srcObject=media;await video.play();
  if(id!==version)return;
  mode='camera';liveLabel='Sample scene';stage.classList.add('live');statusLine.textContent=liveLabel;liveControls();startCameraLoop();
 }catch(e){
  // Without canvas streams the scene is scanned on the page thread, as before.
  if(id!==version)return;
  cancelAnimationFrame(sceneFrame);if(stream)stream.getTracks().forEach(track=>track.stop());stream=null;video.srcObject=null;
  mode='demo';stage.classList.add('photo');statusLine.textContent='Sample scene · moving photographs';tick();
 }
};

byId('speak').onclick=()=>{
 const text=speechText || 'No bills yet.';
 // Remote voices may send text to a provider. Use a local English voice only.
 const synth=window.speechSynthesis;
 const voice=synth?.getVoices().find(v=>v.localService && /^en([-_]|$)/i.test(v.lang));
 const unavailable=()=>{message.textContent='No local English voice available. Use a screen reader for spoken updates.';announce.textContent=text};
 if(!voice || !window.SpeechSynthesisUtterance){unavailable();return}
 synth.cancel();
 const utterance=new SpeechSynthesisUtterance(text);
 utterance.voice=voice;utterance.lang=voice.lang;
 const id=version;
 utterance.onerror=event=>{
  if(id===version && !['interrupted','canceled'].includes(event.error))unavailable();
 };
 synth.speak(utterance);
};

byId('photo').onclick=()=>fileInput.click();
fileInput.onchange=()=>{if(fileInput.files[0])openPhoto(fileInput.files[0])};
byId('sample').onclick=()=>{
 const src=samplePhotos[samplesUsed];if(!src)return;
 const bytes=Uint8Array.from(atob(src.split(',')[1]),c=>c.charCodeAt(0));
 openPhoto(new File([bytes],'sample.jpg',{type:'image/jpeg'}),{sample:true});
};
// Photos can also be dropped or pasted anywhere on the page.
const photoIn=list=>[...list||[]].find(file=>file.type.startsWith('image/'));
addEventListener('dragover',event=>{if([...event.dataTransfer.types].includes('Files'))event.preventDefault()});
addEventListener('drop',event=>{
 if(![...event.dataTransfer.types].includes('Files'))return;
 event.preventDefault();const file=event.dataTransfer.files[0];
 if(file && !reviewing() && !byId('count-view').hidden)openPhoto(file);
});
addEventListener('paste',event=>{const file=photoIn(event.clipboardData?.files);if(file && !reviewing() && !byId('count-view').hidden)openPhoto(file)});
async function openPhoto(file,options){
 const id=startScan('Opening photo…');
 if(!['image/jpeg','image/png','image/webp'].includes(file.type) || file.size>20*1024*1024){
  stopScan('Choose a JPEG, PNG or WebP photo up to 20 MB.');return;
 }
 const url=URL.createObjectURL(file);
 try{
  const source=new Image();source.src=url;
  await source.decode();
  await pageParsed;
  if(id!==version)return;
  const w=source.naturalWidth,h=source.naturalHeight;
  if(h/w>3 || h/w<1/3 || w*h>48000000){
   stopScan('Choose a less extreme crop or a photo under 48 megapixels.');return;
  }
  await showStill(id,source,w,h,options);
 }catch(e){
  if(id===version)stopScan('This photo could not be opened. Try another JPEG, PNG or WebP.');
 }finally{URL.revokeObjectURL(url)}
}
// Hold one frame for review. The full-size pixels are kept: the serials need them.
async function showStill(id,source,w,h,options){
 const scale=Math.min(1,4096/Math.max(w,h));
 const still=window.createImageBitmap?await createImageBitmap(source,{resizeWidth:Math.round(w*scale),resizeHeight:Math.round(h*scale),resizeQuality:'high'}):source;
 if(id!==version){still.close?.();return}
 photoSource=still;stillOptions=options;
 stage.classList.add('photo');mode='photo';drawTally();
 view.width=800;view.height=Math.round(800*h/w);
 ctx.drawImage(source,0,0,view.width,view.height);
 paint([]);scanPhoto();
}
byId('shutter').onclick=async()=>{
 if(mode!=='camera' || sampleScene || !video.videoWidth)return;
 const w=video.videoWidth,h=video.videoHeight,frame=document.createElement('canvas');frame.width=w;frame.height=h;
 frame.getContext('2d').drawImage(video,0,0);
 const id=startScan('Reading photo…');
 try{await pageParsed;await showStill(id,frame,w,h)}catch(e){if(id===version)stopScan('That photo did not work. Try again.')}
};
function liveControls(){drawTally();byId('totalLabel').textContent=sampleScene?'Sample in view':'In view now';byId('running').textContent='';chipKey=null;showLive([])}
let sampleScene=false,stillOptions;
function scanPhoto(){
 stopCameraLoop();
 const id=++version;
 statusLine.textContent='Finding bills…';stage.classList.add('busy');setActive(false);
 byId('camera').hidden=byId('photo').hidden=byId('sample').hidden=true;stopButton.hidden=stopButton.disabled=false;
 function found(hits){
  if(id!==version)return;
  stopButton.hidden=stopButton.disabled=true;stage.classList.remove('busy');
  statusLine.textContent=hits.some(h=>h.accepted)?'Tap a bill to change it':'No bills found';
  beginReview(hits,stillOptions);
 }
 function finish(){if(id===version){stopCameraLoop();finishSerials()}}
 async function fallback(){
  if(id!==version)return;
  stopCameraLoop();
  // Without workers the page itself reads the photo, pausing between bills so it can redraw.
  if(!review){frameSource=photoSource;let hits;try{hits=recognize()}finally{frameSource=null}found(hits)}
  for(const bill of review?.bills.slice()||[]){
   await new Promise(done=>setTimeout(done));if(id!==version)return;
   if(bill.serial || bill.how==='added')continue;
   takeSerial(bill.index,photoSource.width?Serials.readBill({flat:bill.flat,value:bill.cents/100,accepted:true,mirrored:review.mirrored},photoSource,view.width,makeCanvas):null);
  }
  finish();
 }
 if(!window.Worker || !window.OffscreenCanvas || !window.createImageBitmap){fallback();return}
 let worker;
 try{worker=warmDetectors.pop() || makeDetector();dropWarm();detectors=[worker]}
 catch(e){fallback();return}
 worker.onerror=fallback;
 worker.onmessage=({data})=>{
  if(id!==version)return;
  if(data.hits)found(data.hits);
  else if('serial' in data)takeSerial(data.index,data.serial);
  else if(data.done)finish();
 };
 createImageBitmap(photoSource).then(bitmap=>{
  if(id!==version || !detectors.includes(worker)){bitmap.close();return}
  worker.postMessage({still:true,bitmap,width:view.width,height:view.height,thorough:thoroughScan.checked},[bitmap]);
 }).catch(fallback);
}
// A closer look replaces the current reading, so it is only offered before any answers are given.
thoroughScan.onchange=()=>{if(mode==='photo'){review=null;questions.dataset.key='';questions.replaceChildren();marks.replaceChildren();scanPhoto()}};
BOX_UI
fitOverlay();stopScan();
