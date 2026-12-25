// The cash box: review each photo, keep a running count, catch bills already counted.
const money=(cents,options)=>CashBox.formatMoney(cents,options);
const dollars=cents=>'$'+(cents/100).toLocaleString('en-US');
const plural=(n,one,many=one+'s')=>n+' '+(n===1?one:many);
const NOTES=[100,200,500,1000,2000,5000,10000];
const STORE='bill-scanner-box';
let uid=0;
const newId=()=>Date.now().toString(36)+'-'+(uid++).toString(36);
function make(tag,props={},...children){
 const node=document.createElement(tag);
 for(const [key,value] of Object.entries(props)){
  if(key==='class')node.className=value;
  else if(key.startsWith('on'))node[key]=value;
  else if(value===true)node.setAttribute(key,'');
  else if(value!==false && value!=null)node.setAttribute(key,value);
 }
 node.append(...children.filter(child=>child!=null));
 return node;
}

let box=CashBox.newBox(),photos={},storing=true,lastShot=null;
function restore(){try{
 const saved=JSON.parse(localStorage.getItem(STORE)),clean=saved&&CashBox.validate(saved.box);
 if(clean){
  box=clean;
  for(const {id} of box.handfuls){
   const src=saved.photos?.[id];if(typeof src==='string' && src.startsWith('data:image/jpeg;base64,'))photos[id]=src;
  }
 }
}catch{}}
restore();
function save(){
 // Pictures of removed handfuls stay in memory for Undo, but are not stored.
 const kept=Object.fromEntries(box.handfuls.filter(h=>photos[h.id]).map(h=>[h.id,photos[h.id]]));
 try{localStorage.setItem(STORE,JSON.stringify({box,photos:kept}));storing=true}
 catch{
  // Thumbnails are the bulky part. The count itself matters more, so try again without them.
  try{localStorage.setItem(STORE,JSON.stringify({box,photos:{}}));storing=true}catch{storing=false}
 }
 byId('kept').textContent=storing?'This count stays in this browser until you start a new box.':
  'This browser is not saving the count. Finish before closing the page.';
}
function change(edit){edit(box);save();renderBox();CloseView.render()}

// One photo under review. Nothing reaches the box until the person adds it.
let review=null,shutterLabel='';
const reviewing=()=>!!review;
const sameValue=cents=>box.handfuls.flatMap(h=>h.bills).filter(b=>b.cents===cents && !b.repeatOf);
// No serial to compare, and an earlier photo holds bills of this value: only the person can say whether it is new.
const unsure=bill=>review.serialsDone && !bill.gone && !bill.ask && !bill.serial && !bill.repeat && !bill.vouched && sameValue(bill.cents).length>0;
const counted=bill=>!bill.gone && !bill.ask && bill.repeat?.state!=='same' && bill.repeat?.state!=='ask' && !unsure(bill);
const openQuestions=()=>review.bills.filter(b=>!b.gone && (b.ask || b.repeat?.state==='ask'));
// Bills without a serial share one question, unless the person wants to go through them.
const questionCount=()=>{const n=review.bills.filter(unsure).length;return openQuestions().length+(review.singly?n:Math.min(1,n))};
function thumbnailOf(canvas,longest=520){
 const scale=Math.min(1,longest/Math.max(canvas.width,canvas.height)),small=document.createElement('canvas');
 small.width=Math.round(canvas.width*scale);small.height=Math.round(canvas.height*scale);
 const layer=small.getContext('2d');layer.imageSmoothingQuality='high';layer.drawImage(canvas,0,0,small.width,small.height);
 return small.toDataURL('image/jpeg',.72);
}
// The whole bill, even when a finger or another bill hides part of it.
function outlineOf({box,corners,flat}){
 if(!flat)return {box,corners};
 const xs=flat.corners.map(p=>p[0]),ys=flat.corners.map(p=>p[1]),x=Math.min(...xs),y=Math.min(...ys);
 return {box:[x,y,Math.max(...xs)-x,Math.max(...ys)-y],corners:flat.corners};
}
// In a very dark photo the scanner finds bills that are not there, so every one has to be confirmed.
const DARK=36;
function tooDark(canvas){
 const small=document.createElement('canvas');small.width=small.height=64;
 const layer=small.getContext('2d');layer.drawImage(canvas,0,0,64,64);
 const {data}=layer.getImageData(0,0,64,64);let sum=0,n=0;
 for(let i=0;i<data.length;i+=4)if(data[i+3]){sum+=.299*data[i]+.587*data[i+1]+.114*data[i+2];n++}
 return n>0 && sum/n<DARK;
}
function beginReview(hits,{sample=false}={}){
 const dark=tooDark(view);
 review={sample,dark,past:[],read:0,serialsDone:false,mirrored:hits.some(h=>h.mirrored),thumb:thumbnailOf(view),
  // Unnamed regions are usually table clutter. They are left out here; a missed bill can be added by hand.
  bills:hits.filter(h=>h.value && NOTES.includes(h.value*100)).map((h,i)=>({
   id:newId(),index:hits.indexOf(h),cents:h.value*100,how:'read',...outlineOf(h),flat:h.flat,down:h.flat?.kind===0,
   ask:dark || !h.accepted || !!h.crop || !!h.doubt,gone:false,serial:null,repeat:null}))};
 drawReview();
}
function takeSerial(index,read){
 if(!review)return;
 review.read=index+1;
 const bill=review.bills.find(b=>b.index===index);
 if(bill && read){
  const canvas=document.createElement('canvas');canvas.width=read.picture.width;canvas.height=read.picture.height;
  canvas.getContext('2d').putImageData(read.picture,0,0);
  const picture=canvas.toDataURL('image/jpeg',.8);
  if(read.text)bill.serial={digits:read.text,picture};else bill.faint={rows:read.faint,picture};
  findRepeat(bill);
 }
 drawReview();
}
function finishSerials(){if(review){review.serialsDone=true;drawReview();announce.textContent=speechText}}
function findRepeat(bill){
 const digits=bill.serial?.digits;
 if(!digits){findLikely(bill);return}
 const here=review.bills.find(b=>b!==bill && !b.gone && b.index<bill.index && b.serial?.digits===digits);
 if(here){
  bill.repeat={state:'ask',of:here.repeat?.of||here.id,place:'another outline in this photo',cents:here.cents,picture:here.serial.picture};return;
 }
 for(const [n,handful] of box.handfuls.entries())for(const old of handful.bills)if(old.serial?.digits===digits){
  bill.repeat={state:'ask',of:old.repeatOf||old.id,place:'handful '+(n+1),cents:old.cents,picture:old.serial.picture};return;
 }
 findLikely(bill);
}
// One of the two serials was too unclear to read. If the other explains what can be seen of it, ask.
const LIKELY={fit:.60,gap:.03};
function findLikely(bill){
 let best=null;
 for(const [n,handful] of box.handfuls.entries())for(const old of handful.bills){
  const rows=bill.serial?old.faint?.rows:bill.faint?.rows,digits=bill.serial?.digits||old.serial?.digits;
  const match=rows && digits && !(bill.serial && old.serial) && Serials.resemble(rows,digits);
  if(match && match.fit>=LIKELY.fit && match.gap<=LIKELY.gap && (!best || match.fit-match.gap>best.score))
   best={score:match.fit-match.gap,of:old.repeatOf||old.id,place:'handful '+(n+1),cents:old.cents,picture:(old.serial||old.faint).picture};
 }
 if(best)bill.repeat={state:'ask',likely:true,of:best.of,place:best.place,cents:best.cents,picture:best.picture};
}

// When a bill turns out not to be one, its repeats have to be compared again with what is left.
function forget(gone){
 gone.gone=true;
 for(const bill of [...review.bills].sort((a,b)=>a.index-b.index))if(bill.repeat?.of===gone.id){bill.repeat=null;findRepeat(bill)}
}
// Answering can remove the button that had focus. Move on to whatever comes next.
function focusNext(){
 (questions.querySelector('.answers button')||(addButton.disabled?marks.querySelector('button'):addButton)||byId('discard')).focus({preventScroll:true});
}
const marks=byId('marks'),questions=byId('questions'),addButton=byId('add'),picker=byId('picker');
function drawReview(){
 if(!review)return;
 const open=openQuestions(),asked=open.length?open.slice(0,1):review.singly?review.bills.filter(unsure).slice(0,1):review.bills.filter(unsure);
 paint(review.bills.filter(b=>!b.gone && b.box).map(b=>({box:b.box,corners:b.corners,accepted:counted(b),tentative:!counted(b),asked:asked.includes(b),
  label:dollars(b.cents)+(b.repeat?.state==='same'?' · left out':b.repeat?.state==='ask'?' · repeat?':b.ask?'?':unsure(b)?' · new?':'')})));
 drawMarks();drawQuestions();drawTally();
}
function drawMarks(){
 const focused=document.activeElement?.dataset?.bill;
 marks.replaceChildren(...review.bills.filter(b=>!b.gone && b.box).map((b,i)=>{
  const [x,y,w,h]=b.box,left=Math.max(0,x),top=Math.max(0,y),right=Math.min(view.width,x+w),bottom=Math.min(view.height,y+h);
  const button=make('button',{type:'button','data-bill':b.id,'aria-label':'Bill '+(i+1)+', '+dollars(b.cents)+
   (b.repeat?.state==='same'?', left out as a repeat':b.ask?', not sure':unsure(b)?', serial not readable':'')+'. Change.',onclick:()=>pick(b)});
  button.style.cssText=`left:${100*left/view.width}%;top:${100*top/view.height}%;width:${100*Math.max(20,right-left)/view.width}%;height:${100*Math.max(20,bottom-top)/view.height}%`;
  return button;
 }));
 if(focused)marks.querySelector(`[data-bill="${focused}"]`)?.focus({preventScroll:true});
}
// A picture of one bill, turned upright, cut from the photo on screen.
function pictureOf(bill){
 if(!bill.box)return null;
 const canvas=make('canvas',{class:'cut','aria-hidden':'true'}),layer=canvas.getContext('2d');
 canvas.width=360;
 if(bill.corners){
  const [a,b,,d]=bill.corners,w=Math.hypot(b[0]-a[0],b[1]-a[1]),h=Math.hypot(d[0]-a[0],d[1]-a[1]);
  canvas.height=Math.round(360*h/w);layer.scale(360/w,360/w);layer.rotate(-Math.atan2(b[1]-a[1],b[0]-a[0]));layer.translate(-a[0],-a[1]);
 }else{const [x,y,w,h]=bill.box;canvas.height=Math.round(360*h/w);layer.scale(360/w,360/w);layer.translate(-x,-y)}
 layer.drawImage(view,0,0);return canvas;
}
function drawQuestions(){
 const blind=review.bills.filter(unsure);
 const key=openQuestions().map(b=>b.id+(b.ask?'a':'r'+b.repeat.of)).join()+'|'+(review.singly?'1':'')+blind.map(b=>b.id+b.cents).join()+'|'+review.past.length;
 // Leave the buttons alone while nothing about the questions has changed, so focus survives progress updates.
 if(questions.dataset.key===key)return;
 questions.dataset.key=key;
 const next=openQuestions()[0];
 const again=review.past.length?make('button',{type:'button',class:'again',onclick:()=>{review.past.pop()();drawReview();showQuestion()}},'Change last answer'):null;
 if(!next && !blind.length){questions.replaceChildren(...(again?[again]:[]));return}
 const left=questionCount(),answer=(label,main,act,back)=>make('button',{type:'button',class:main?'main':'',onclick:()=>{act();review.past.push(back);drawReview();focusNext()}},label);
 if(!next)drawBlind(blind,answer);
 else if(next.ask){
  questions.replaceChildren(make('div',{class:'ask'},make('p',{},'Is this a '+dollars(next.cents)+' bill?'),pictureOf(next),
   make('div',{class:'answers'},answer('Yes, '+dollars(next.cents),true,()=>{next.ask=false},()=>{next.ask=true}),
    make('button',{type:'button',onclick:()=>pick(next)},'Something else'))));
 }else{
  const strip=(label,src)=>make('figure',{},make('img',{src,alt:'Serial number, '+label}),make('figcaption',{},label));
  questions.replaceChildren(make('div',{class:'ask twin'},make('p',{},next.repeat.likely?'Already counted? One of these serials is hard to read, but this '+dollars(next.cents)+' looks like one in '+next.repeat.place+'.':
    'Already counted? This '+dollars(next.cents)+' has the same serial digits as one in '+(next.repeat.place.startsWith('another')?'this photo':next.repeat.place)+'.'),
   strip('This photo',(next.serial||next.faint).picture),strip(next.repeat.place.startsWith('another')?'Same photo':next.repeat.place[0].toUpperCase()+next.repeat.place.slice(1),next.repeat.picture),
   next.repeat.cents===next.cents?null:make('p',{class:'clash'},'It was counted there as '+dollars(next.repeat.cents)+'. If it is the same bill, one of the two values is wrong: '+
    (next.repeat.place.startsWith('another')?'tap the outline that is wrong first.':'tap this outline, or remove '+next.repeat.place+' later and photograph it again.')),
   make('div',{class:'answers'},answer('Same bill, leave it out',true,()=>{next.repeat.state='same'},()=>{next.repeat.state='ask'}),
    answer('Different bill, count it',false,()=>{next.repeat.state='different'},()=>{next.repeat.state='ask'}))));
 }
 if(again)questions.append(again);
 if(left>1)questions.firstChild.append(make('p',{class:'more'},plural(left-1,'more question')+' after this'));
}
// No serial, so no evidence either way. Neither answer is suggested.
function drawBlind(bills,answer){
 const cut=b=>b.how==='added'?null:pictureOf(b),one=bills.length===1||review.singly,first=bills[0];
 // Each left-out bill stands for a different counted one, or removing a handful would lose money.
 const taken=new Set(review.bills.filter(b=>!b.gone && b.repeat?.state==='same').map(b=>b.repeat.of));
 const leave=()=>{const all=sameValue(first.cents),free=all.filter(b=>!taken.has(b.id)),old=free.length?free:all,of=old.filter(b=>!b.serial).pop()||old.pop();first.repeat={state:'same',of:of.id}};
 questions.replaceChildren(one?
  make('div',{class:'ask'},make('p',{},'The serial on this '+dollars(first.cents)+' cannot be read. Was the bill in an earlier photo?'),cut(first),
   make('div',{class:'answers'},answer('No, count it',false,()=>{first.vouched=true},()=>{first.vouched=false}),answer('Yes, leave it out',false,leave,()=>{first.repeat=null}))):
  make('div',{class:'ask'},make('p',{},'The serials on '+bills.length+' bills cannot be read. Were any of them in an earlier photo?'),
   make('div',{class:'cuts'},...bills.map(cut)),
   make('div',{class:'answers'},answer('No, count all '+bills.length,false,()=>{for(const b of bills)b.vouched=true},()=>{for(const b of bills)b.vouched=false}),
    answer('Go one by one',false,()=>{review.singly=true},()=>{review.singly=false}))));
}
let picking=null;
function pick(bill){
 picking=bill;
 byId('picker-title').textContent=bill.fresh?'Which bill did the scanner miss?':'What is this bill?';
 const picture=pictureOf(bill);byId('picker-picture').replaceChildren(...(picture&&!bill.fresh?[picture]:[]));
 for(const button of picker.querySelectorAll('[data-cents]'))button.setAttribute('aria-pressed',String(!bill.fresh && Number(button.dataset.cents)===bill.cents));
 byId('not-a-bill').hidden=!!bill.fresh;
 picker.showModal();picker.querySelector('[aria-pressed="true"]')?.focus();
}
picker.addEventListener('click',event=>{if(event.target===picker)picker.close()});
picker.addEventListener('close',()=>{
 const bill=picking,answer=picker.returnValue;picking=null;picker.returnValue='';
 if(!review || !bill)return;
 const cents=Number(answer);
 if(answer==='remove' || NOTES.includes(cents))review.past=[]; // Earlier answers may no longer fit.
 if(answer==='remove')forget(bill);
 else if(NOTES.includes(cents)){
  if(bill.fresh){delete bill.fresh;review.bills.push(bill)}
  if(cents!==bill.cents && bill.how==='read')bill.how='fixed';
  bill.cents=cents;bill.ask=false;
  // Naming a bill that was left out says it is a bill to count.
  if(bill.repeat?.state==='same')bill.repeat.state='different';
 }
 drawReview();
 if(document.activeElement===document.body)focusNext();
});
for(const button of picker.querySelectorAll('button'))button.onclick=()=>picker.close(button.dataset.cents||button.value);
const missed=box=>({id:newId(),index:-1,cents:0,how:'added',box,corners:null,ask:false,gone:false,serial:null,repeat:null,fresh:true});
// Outlines overlap, so a tap goes to the bill whose outline holds the point and whose middle is nearest.
function billAt(x,y){
 let best=null,near=Infinity;
 for(const bill of review.bills){
  if(bill.gone || !bill.box)continue;
  const [l,t,w,h]=bill.box,quad=bill.corners||[[l,t],[l+w,t],[l+w,t+h],[l,t+h]],long=Math.max(w,h);
  // A little slack helps fingers on small bills.
  const inside=quad.every(([u,v],i)=>{const [p,q]=quad[(i+1)%4];return ((p-u)*(y-v)-(q-v)*(x-u))/Math.hypot(p-u,q-v)>-10});
  const gap=Math.hypot(x-l-w/2,y-t-h/2)/long;
  if(inside && gap<near){near=gap;best=bill}
 }
 return best;
}
marks.addEventListener('click',event=>{
 if(event.target!==marks || !review)return;
 // Give a hand-placed bill the size of its neighbours.
 const near=review.bills.find(b=>b.box&&!b.gone)?.box,w=near?near[2]:view.width*.24,h=near?near[3]:w*.43,area=marks.getBoundingClientRect();
 const x=(event.clientX-area.left)/area.width*view.width,y=(event.clientY-area.top)/area.height*view.height;
 pick(billAt(x,y)||missed([x-w/2,y-h/2,w,h]));
});
// Without a tap to go by, the outline is parked along the bottom edge, where it can still be tapped and changed.
byId('add-missed').onclick=()=>{
 const w=view.width*.24,h=w*.43,n=review.bills.filter(b=>b.how==='added' && !b.gone).length;
 pick(missed([8+(n%4)*(w+4),view.height-h-8-Math.floor(n/4)%3*(h+30),w,h]));
};

function reviewCounts(){
 const counts=new Map();
 for(const b of review.bills)if(counted(b))counts.set(b.cents,(counts.get(b.cents)||0)+1);
 return counts;
}
// Between photos the frame shows the last handful counted, never the example bills beside a real total.
function drawLast(){
 const n=box.handfuls.length,last=box.handfuls[n-1],picture=byId('last-photo'),idle=mode==='idle' && !review;
 const src=last && (lastShot?.id===last.id?lastShot.src:photos[last.id]);
 stage.classList.toggle('kept',n>0);
 picture.hidden=!idle || !src;
 if(src && picture.getAttribute('src')!==src)picture.src=src;
 picture.alt=src?'Photo of handful '+n:'';
 if(idle && /^(Ready|Handful)/.test(statusLine.textContent))statusLine.textContent=n?'Handful '+n+', counted. Ready for the next.':'Ready';
}
function chip(text,kind){return make('span',{class:kind||null},text)}
function drawTally(){
 drawLast();
 const boxed=CashBox.counts(box),inBox=CashBox.noteTotal(boxed),amount=byId('amount');
 const counts=review?reviewCounts():new Map(NOTES.map(c=>[c,boxed['n'+c]]).filter(([,n])=>n));
 const cents=[...counts].reduce((sum,[c,n])=>sum+c*n,0),bills=[...counts].reduce((sum,[,n])=>sum+n,0);
 byId('totalLabel').textContent=review?'This handful':'Bills in the box';
 amount.textContent=dollars(cents);amount.classList.toggle('long',cents>=100000);
 byId('count').textContent=bills;byId('billLabel').textContent=bills===1?'Bill':'Bills';
 document.querySelector('.lens').classList.toggle('active',bills>0);
 items.replaceChildren(...[...counts].sort((a,b)=>a[0]-b[0]).map(([c,n])=>chip(n+' × '+dollars(c))));
 const blind=box.handfuls.flatMap(h=>h.bills).filter(b=>!b.repeatOf && !b.serial).length;
 byId('running').textContent=review?box.handfuls.length?'In the box so far: '+dollars(inBox):'':
  blind?plural(blind,'bill has','bills have')+' no readable serial, so the page may not notice '+(blind===1?'it':'them')+' in another photo.':'';
 readout.textContent=(review?'This handful: ':'Bills in the box: ')+dollars(cents)+', '+plural(bills,'bill');
 speechText=(review?'This handful, ':'Bills in the box, ')+(cents/100)+' US dollar'+(cents===100?'':'s')+'. '+
  [...counts].sort((a,b)=>a[0]-b[0]).map(([c,n])=>n+' '+c/100+' dollar bill'+(n===1?'':'s')).join(', ')+(bills?'.':'');
 byId('to-close').hidden=!!review || mode!=='idle' || !box.handfuls.length;
 const open=review?questionCount():0,busy=review && !review.serialsDone;
 document.body.classList.toggle('reviewing',!!review);
 for(const id of ['camera','photo','sample'])byId(id).hidden=!!review || mode==='camera' || (id==='sample' && samplesUsed>=samplePhotos.length);
 byId('shutter').hidden=mode!=='camera' || sampleScene; // Demo bills must never reach the box.
 byId('intro').hidden=!!review || mode!=='idle' || box.handfuls.length>0;
 byId('sample').textContent=samplesUsed?'Try the next one: three bills repeat':'Try a sample photo';
 addButton.hidden=byId('discard').hidden=byId('add-missed').hidden=!review;
 if(!review)return;
 addButton.disabled=busy || !open && !bills;addButton.classList.toggle('jump',!busy && open>0);
 const total=review.bills.filter(b=>b.index>=0).length;
 addButton.textContent=busy?'Checking serials, '+Math.min(review.read,total)+' of '+total:open?plural(open,'question')+' to answer first':
  bills?'Add '+plural(bills,'bill')+' · '+dollars(cents):'Nothing to add';
 const seen=review.bills.filter(b=>!b.gone),read=seen.filter(b=>b.serial||b.repeat?.likely).length,out=seen.filter(b=>b.repeat?.state==='same').length;
 message.textContent=busy?'':!seen.length?'No bills found. Tap a bill in the photo to add it yourself, or take another photo closer up.':
  (review.dark?'This photo is very dark. Check every bill, or retake it with more light. ':'')+(out?plural(out,'repeat')+' left out. ':'')+(review.mirrored?'This photo is mirrored, so serials were not checked.':
  read===seen.length?'Every serial was checked for repeats.':
  'Serials checked on '+read+' of '+plural(seen.length,'bill')+'. '+unread(seen));
}
// Say why a serial is missing, since the person can fix it.
function unread(seen){
 const blank=seen.filter(b=>!b.serial && !b.repeat?.likely),down=blank.filter(b=>b.down).length,rest=blank.length-down;
 return (down?plural(down,'bill is','bills are')+' face down. ':'')+(rest?plural(rest,'serial is','serials are')+' covered or unclear. ':'')+
  'To check for repeats, retake the photo with '+(down?'every bill face up.':'the serials showing.');
}
// The question can lie below the fold.
function showQuestion(){
 questions.scrollIntoView({block:'center',behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth'});focusNext();
}
addButton.onclick=()=>{
 if(questionCount()){showQuestion();return}
 const bills=review.bills.filter(b=>!b.gone).map(b=>({id:b.id,cents:b.cents,how:b.how,serial:b.serial,faint:b.serial?null:b.faint||null,repeatOf:b.repeat?.state==='same'?b.repeat.of:null}));
 const id=newId(),thumb=review.thumb,added=bills.filter(b=>!b.repeatOf);
 if(review.sample)sampleOf.set(id,samplesUsed);
 lastShot={id,src:thumbnailOf(view,1200)};
 review=null;
 if(!box.createdAt)box.createdAt=new Date().toISOString();
 photos[id]=thumb;stopScan();
 change(b=>b.handfuls.push({id,at:new Date().toISOString(),bills}));
 announce.textContent='Added '+plural(added.length,'bill')+'. Bills in the box: '+dollars(CashBox.noteTotal(CashBox.counts(box)))+'.';
 if(!storing)message.textContent='Not saved: this browser has no room left. Finish and print the count before closing the page.';
 (byId('camera').hidden?byId('photo'):byId('camera')).focus({preventScroll:true});
};
byId('discard').onclick=()=>{stopScan('Photo discarded. Nothing was added.')};

// Counted handfuls. Removing one can be undone until the next change.
let undo=null;
function drawHandfuls(){
 const list=byId('handfuls');byId('handful-section').hidden=!box.handfuls.length && !undo;
 list.replaceChildren(...box.handfuls.map((handful,n)=>{
  const kept=handful.bills.filter(b=>!b.repeatOf),sum=kept.reduce((s,b)=>s+b.cents,0),out=handful.bills.length-kept.length;
  const name='Handful '+(n+1);
  return make('li',{},photos[handful.id]?make('img',{src:photos[handful.id],alt:''}):make('span',{class:'no-photo'}),
   make('div',{},make('strong',{},name),make('span',{class:'sum'},dollars(sum)),
    make('span',{},plural(kept.length,'bill')+(out?', '+plural(out,'repeat')+' left out':''))),
   make('button',{type:'button','aria-label':'Remove handful '+(n+1),onclick:()=>removeHandful(handful.id)},'Remove'));
 }));
 byId('undo').hidden=!undo;
}
function removeHandful(id){
 const index=box.handfuls.findIndex(h=>h.id===id),gone=box.handfuls[index],ids=new Set(gone.bills.map(b=>b.id)),links=[];
 // A repeat elsewhere whose original has just been removed becomes the counted one.
 change(b=>{
  b.handfuls.splice(index,1);const heir=new Map();
  for(const h of b.handfuls)for(const bill of h.bills)if(ids.has(bill.repeatOf)){
   links.push([bill,bill.repeatOf]);
   if(heir.has(bill.repeatOf))bill.repeatOf=heir.get(bill.repeatOf);
   else{heir.set(bill.repeatOf,bill.id);bill.repeatOf=null}
  }
 });
 undo=()=>{for(const [bill,of] of links)bill.repeatOf=of;box.handfuls.splice(index,0,gone)};
 drawHandfuls();announce.textContent='Handful '+(index+1)+' removed.';byId('undo').focus();
}
byId('undo').onclick=()=>{const restore=undo;undo=null;change(restore);announce.textContent='Handful restored.';byId('handfuls').querySelector('li:last-child button')?.focus()};
// Removing a sample handful offers that sample again.
const sampleOf=new Map();
function renderBox(){
 const used=box.handfuls.map(h=>sampleOf.get(h.id)),next=samplePhotos.findIndex((_,i)=>!used.includes(i));
 samplesUsed=next<0?samplePhotos.length:next;
 undo=null;drawHandfuls();if(!review && mode!=='camera')drawTally();
 const total=CashBox.total(CashBox.counts(box)),any=box.handfuls.length||total;
 byId('new-box').hidden=!any;
}
const fresh=byId('fresh');
byId('new-box').onclick=()=>fresh.showModal();
for(const button of fresh.querySelectorAll('button'))button.onclick=()=>fresh.close(button.value);
fresh.addEventListener('close',()=>{
 if(fresh.returnValue!=='clear')return;fresh.returnValue='';
 samplesUsed=0;photos={};stopScan();box=CashBox.newBox();save();renderBox();CloseView.reset();showStep('count');
 announce.textContent='New box started.';
});

// Two steps on one page.
function showStep(step){
 const closing=step==='close';
 if(closing && (review || mode==='photo')){message.textContent=announce.textContent='Add or discard this photo first.';message.scrollIntoView({block:'nearest'});return}
 if(closing && mode!=='idle')stopScan();
 document.querySelector('#count-view').hidden=closing;byId('close-view').hidden=!closing;
 for(const [id,on] of [['go-count',!closing],['go-close',closing]])if(on)byId(id).setAttribute('aria-current','step');else byId(id).removeAttribute('aria-current');
 if(!closing)fitOverlay();else CloseView.render();
 scrollTo({top:0});
}
byId('go-count').onclick=()=>showStep('count');
byId('go-close').onclick=byId('to-close').onclick=()=>showStep('close');
// Another tab changed the count. Take it over, or this tab would save an old copy on top of it.
addEventListener('storage',event=>{
 if(event.key!==STORE && event.key!==null)return;
 if(!review && mode==='idle'){location.reload();return}
 box=CashBox.newBox();photos={};restore();renderBox();if(review)drawReview();
});
CloseView.init({getBox:()=>box,change,photoOf:id=>photos[id]||null,goCount:()=>showStep('count')});
save();renderBox();
