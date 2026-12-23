// Recognition runs in workers, one frame each. Between results the outlines follow the video
// on the page thread, and bills persist as tracks instead of being redrawn from scratch.
let detectors=[],animation=0,tracks=[],scanCycle=0,nextTrack=1,scanRate=0,stopFrames=null;
// Set to 1 or 2 to override the automatic choice of recognition workers.
let scanWorkers=0;
const motionCanvas=document.createElement('canvas');
const motionContext=motionCanvas.getContext('2d',{willReadFrequently:true});
function frameNumber(){
 const decoded=video.getVideoPlaybackQuality?.().totalVideoFrames;
 return decoded>0?decoded:video.currentTime;
}
function thumbnail(){
 const w=200,h=Math.max(1,Math.round(w*video.videoHeight/video.videoWidth));
 if(motionCanvas.width!==w || motionCanvas.height!==h){motionCanvas.width=w;motionCanvas.height=h}
 motionContext.drawImage(video,0,0,w,h);
 const rgba=new Uint32Array(motionContext.getImageData(0,0,w,h).data.buffer),gray=new Uint8Array(w*h);
 for(let i=0;i<gray.length;i++){const p=rgba[i];gray[i]=((p&255)+2*(p>>>8&255)+(p>>>16&255))>>2}
 return {w,h,gray};
}
// Each track carries a template: brightness samples on a grid over the bill, taken from one
// thumbnail (the key). Later thumbnails are compared with the key, so slow motion accumulates
// instead of being rounded away, and the outline can also turn and change size.
function plant(hit,frame){
 const ratio=frame.w/view.width,[x,y,w,h]=hit.box,cu=(x+w/2)*ratio,cv=(y+h/2)*ratio;
 const pts=[],vals=[],g=frame.gray;let low=255,high=0;
 for(let iy=1;iy<=6;iy++)for(let ix=1;ix<=9;ix++){
  let px,py;
  if(hit.corners){
   const [a,b,,d]=hit.corners;
   px=a[0]+(b[0]-a[0])*ix/10+(d[0]-a[0])*iy/7;
   py=a[1]+(b[1]-a[1])*ix/10+(d[1]-a[1])*iy/7;
  }else{px=x+w*ix/10;py=y+h*iy/7}
  const u=Math.round(px*ratio),v=Math.round(py*ratio);
  if(u<1 || v<1 || u>frame.w-2 || v>frame.h-2)continue;
  const p=g[v*frame.w+u];
  pts.push(u-cu,v-cv);vals.push(p);low=Math.min(low,p);high=Math.max(high,p);
 }
 // A bill cut by the frame edge is followed by the part that remains in view.
 // A featureless patch cannot be followed.
 if(vals.length<(hit.partial?6:10) || high-low<12)return null;
 hit.anchor={pts,vals,cu,cv,ratio,dx:0,dy:0,rot:0,scale:1,vx:0,vy:0,age:0,
             base:{box:hit.box,corners:hit.corners,seen:hit.seen}};
 return hit;
}
const differences=new Float32Array(64);
// Mean brightness difference between the template and a frame under a shift, turn and scale.
// The average difference is removed first, so an exposure change does not count as a mismatch.
function mismatch(anchor,frame,dx,dy,cos,sin){
 const {pts,vals,cu,cv}=anchor,g=frame.gray,w=frame.w,right=w-1,bottom=frame.h-1,n=vals.length;
 let used=0,mean=0;
 for(let i=0;i<n;i++){
  const rx=pts[2*i],ry=pts[2*i+1],u=cu+dx+cos*rx-sin*ry,v=cv+dy+sin*rx+cos*ry;
  if(u<0 || v<0 || u>=right || v>=bottom)continue;
  const x0=u|0,y0=v|0,fx=u-x0,fy=v-y0,o=y0*w+x0;
  const top=g[o]+(g[o+1]-g[o])*fx,under=g[o+w]+(g[o+w+1]-g[o+w])*fx;
  mean+=differences[used++]=top+(under-top)*fy-vals[i];
 }
 if(used<Math.max(5,.35*n))return Infinity;
 mean/=used;
 let sum=0;
 for(let i=0;i<used;i++)sum+=Math.abs(differences[i]-mean);
 // Samples that left the frame cost a little, so an outline does not slide off screen.
 return sum/used+8*(1-used/n);
}
// Move the track's outline to where its template sits in this frame.
function settleOutline(track){
 const a=track.anchor,cx=a.cu/a.ratio,cy=a.cv/a.ratio,tx=a.dx/a.ratio,ty=a.dy/a.ratio;
 const c=a.scale*Math.cos(a.rot),s=a.scale*Math.sin(a.rot);
 const move=([x,y])=>[cx+tx+c*(x-cx)-s*(y-cy),cy+ty+s*(x-cx)+c*(y-cy)];
 const {box,corners,seen}=a.base;
 if(!corners){
  const [,,w,h]=box;
  track.box=[cx+tx-w*a.scale/2,cy+ty-h*a.scale/2,w*a.scale,h*a.scale];
  return;
 }
 track.corners=corners.map(move);track.seen=seen?.map(move);
 const xs=track.corners.map(p=>p[0]),ys=track.corners.map(p=>p[1]),l=Math.min(...xs),t=Math.min(...ys);
 track.box=[l,t,Math.max(...xs)-l,Math.max(...ys)-t];
}
// Follow one track into a new thumbnail. Returns false when the template is no longer there.
function pursue(track,frame){
 const a=track.anchor;
 if(!a || a.ratio!==frame.w/view.width)return false;
 const cos=a.scale*Math.cos(a.rot),sin=a.scale*Math.sin(a.rot);
 // Start where the last motion predicts, and prefer staying close to it.
 const px=a.dx+a.vx,py=a.dy+a.vy;
 let best=Infinity,bx=px,by=py;
 const probe=(dx,dy)=>{
  const error=mismatch(a,frame,dx,dy,cos,sin)+.1*(Math.abs(dx-px)+Math.abs(dy-py));
  if(error<best){best=error;bx=dx;by=dy}
 };
 probe(px,py);
 if(best>2.5){
  for(let dy=-3;dy<=3;dy++)for(let dx=-3;dx<=3;dx++)if(dx || dy)probe(px+dx,py+dy);
  if(best>9){
   // Fast motion: a wide coarse search, then the neighbors of its best cell.
   for(let dy=-20;dy<=20;dy+=2)for(let dx=-20;dx<=20;dx+=2)probe(px+dx,py+dy);
   const cx=bx,cy=by;
   for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++)probe(cx+dx,cy+dy);
  }
 }
 for(const step of [.5,.25]){
  const cx=bx,cy=by;
  probe(cx-step,cy);probe(cx+step,cy);probe(cx,cy-step);probe(cx,cy+step);
 }
 let error=mismatch(a,frame,bx,by,cos,sin);
 if(!(error<=18))return false;
 // A blank patch matches nothing in particular. The bill has left.
 let low=255,high=0;
 for(let i=0;i<a.vals.length;i++){
  const u=Math.round(a.cu+bx+cos*a.pts[2*i]-sin*a.pts[2*i+1]),v=Math.round(a.cv+by+sin*a.pts[2*i]+cos*a.pts[2*i+1]);
  if(u<0 || v<0 || u>=frame.w || v>=frame.h)continue;
  const p=frame.gray[v*frame.w+u];low=Math.min(low,p);high=Math.max(high,p);
 }
 if(high-low<12)return false;
 // One small step of turn or zoom per frame, taken only when it clearly fits better.
 let rot=a.rot,scale=a.scale,limit=.93*error-.1;
 for(const [turn,zoom] of [[.01,1],[-.01,1],[0,1.012],[0,1/1.012]]){
  const r=a.rot+turn,z=a.scale*zoom,e=mismatch(a,frame,bx,by,z*Math.cos(r),z*Math.sin(r));
  if(e<limit){limit=e;error=e;rot=r;scale=z}
 }
 a.vx=.5*a.vx+.5*(bx-a.dx);a.vy=.5*a.vy+.5*(by-a.dy);
 a.dx=bx;a.dy=by;a.rot=rot;a.scale=scale;a.age++;
 settleOutline(track);
 // Renew the template now and then while it fits well, so lighting and tilt changes are absorbed.
 if(a.age>=6 && error<7){
  const {vx,vy}=a;
  if(plant(track,frame)){track.anchor.vx=vx;track.anchor.vy=vy}else track.anchor=a;
 }
 return true;
}
// Fold one batch of recognitions into the tracked bills.
// A tentative outline is counted once the same denomination reappears at that place in later scans.
// Search scales alternate, so a counted bill is kept through two looks at each scale without
// fresh evidence. The tracker drops it sooner if its print is no longer there.
const confirmAfter=CONFIRM_SCANS,keepScans=4,keepPossible=2;
function mergeTracks(hits,final,frameId=scanCycle){
 for(let hit of hits){
  if(!hit.value){tracks.push({...hit,id:nextTrack++,cycle:scanCycle,votes:0});continue}
  const track=tracks.find(t=>t.value===hit.value && overlapsOutline(hit,[t]));
  if(hit.crop){
   // A crop-only estimate has no print evidence. It refreshes a bill the print search already
   // outlined, and on its own it is only a possible bill until a second scan repeats it.
   if(track?.corners){track.cycle=scanCycle;track.missed=0;continue}
   hit={...hit,accepted:false,tentative:true,label:'$'+hit.value+'? · crop'};
  }
  if(track){
   // Alternate scales and workers may both see the same physical frame.
   if(frameId>track.lastVote){track.votes++;track.lastVote=frameId}
   const promoted=!track.accepted && !hit.accepted && track.votes>=confirmAfter;
   // Repeated weak evidence is counted. A track that was already counted keeps its outline.
   if(hit.accepted || !track.accepted)Object.assign(track,hit,{accepted:hit.accepted || promoted,tentative:!(hit.accepted || promoted)});
   if(promoted)track.label='$'+hit.value+' · seen in '+track.votes+' scans'+(hit.partial?' · partial':'');
   track.cycle=scanCycle;track.missed=0;
   continue;
  }
  // A different denomination at the same place replaces the track only with stronger evidence.
  const rival=tracks.find(t=>t.value && overlapsOutline(hit,[t]));
  if(rival){
   if(rival.accepted && (!hit.accepted || rival.support>=hit.support))continue;
   if(!rival.accepted && !hit.accepted && rival.support>=hit.support)continue;
   tracks.splice(tracks.indexOf(rival),1);
  }
  tracks.push({...hit,id:nextTrack++,cycle:scanCycle,lastVote:frameId,votes:1,missed:0});
 }
 if(!final)return;
 // Unnamed regions last one scan. Named bills survive a few scans without fresh evidence.
 tracks=tracks.filter(t=>t.cycle===scanCycle || (t.value && ++t.missed<=(t.accepted?keepScans:keepPossible)));
 scanCycle++;
}
function stopCameraLoop(){
 cancelAnimationFrame(animation);stopFrames?.();stopFrames=null;
 for(const worker of detectors)worker.terminate();
 detectors=[];tracks=[];scanRate=0;
}
let warmDetectors=[];
function makeDetector(){
 const source='const window=self;\n'+document.querySelector('#recognition').textContent+`
 initCameraBank();
 onmessage=({data})=>{
  if(data.banks){bankText=data.banks;initMainBanks();postMessage({ready:true});return}
  const {bitmap,width,height,thorough,phase}=data;
  view.width=width;view.height=height;ctx.drawImage(bitmap,0,0,width,height);
  thoroughScan.checked=thorough;frameSource=bitmap;
  if(data.still){
   const hits=recognize();postMessage({hits});
   // Bills appear first. Serials follow one at a time so the page can show progress.
   hits.forEach((hit,index)=>postMessage({serial:Serials.readBill(hit,bitmap,width,makeCanvas),index}));
   postMessage({done:true});
  }else postMessage({hits:cameraScan(phase),done:true});
  frameSource=null;bitmap.close();
 };`;
 const url=URL.createObjectURL(new Blob([source],{type:'text/javascript'}));
 let worker;
 try{worker=new Worker(url)}finally{URL.revokeObjectURL(url)}
 // Index the reference prints before the first frame arrives.
 pageParsed.then(()=>worker.postMessage({banks:['main-prints','extra-prints'].map(id=>document.getElementById(id).textContent)}));
 return worker;
}
// A second worker lets the two search scales run side by side on devices with cores to spare.
function makeDetectors(){
 const roomy=(navigator.hardwareConcurrency||2)>=4 && (navigator.deviceMemory||4)>=4;
 const made=[];
 try{for(let i=0;i<(scanWorkers||(roomy?2:1));i++)made.push(makeDetector())}
 catch(e){for(const worker of made)worker.terminate();throw e}
 return made;
}
const dropWarm=()=>{for(const worker of warmDetectors)worker.terminate();warmDetectors=[]};
function warmCamera(){
 if(mode!=='idle' || warmDetectors.length || detectors.length || typeof Worker==='undefined' || typeof OffscreenCanvas==='undefined')return;
 try{
  warmDetectors=makeDetectors();
  for(const worker of warmDetectors){
   worker.onmessage=({data})=>{if(data.ready)worker.ready=true};
   worker.onerror=dropWarm;
  }
 }catch(e){warmDetectors=[]}
}
pageParsed.then(()=>{
 if('requestIdleCallback' in window)requestIdleCallback(warmCamera,{timeout:1200});
 else setTimeout(warmCamera,100);
});
window.addEventListener('pagehide',dropWarm);
// A slow worker may still be busy after the history fills. Keep a bounded
// path through the intervening frames, always ending on the latest thumbnail.
function rememberThumbnail(history,frame){
 history[Math.min(history.length,59)]=frame;
}
function startCameraLoop(){
 if(typeof Worker==='undefined' || typeof OffscreenCanvas==='undefined' || typeof createImageBitmap==='undefined'){tick();return}
 const session=version;
 let fallingBack=false;
 function fallback(){
  if(session!==version || fallingBack)return;
  fallingBack=true;
  stopCameraLoop();tick();
 }
 try{
  detectors=warmDetectors.length?warmDetectors:makeDetectors();warmDetectors=[];
 }catch(e){fallback();return}
 if(!detectors.some(worker=>worker.ready))statusLine.textContent=liveLabel+' · loading reference prints…';
 // last: the newest thumbnail, where every track currently sits. fresh: the video has a newer frame.
 const rate=document.createElement('span');
 rate.className='rate';
 let last=null,fresh=true,phase=0,lastStep=0,lastResult=0,scanGap=0,presented=0;
 for(const worker of detectors){
  worker.job=null;worker.onerror=fallback;
  worker.onmessage=({data})=>{
   if(session!==version || fallingBack)return;
   if(data.ready){worker.ready=true;if(!scanRate)statusLine.textContent=liveLabel;return}
   const job=worker.job;worker.job=null;
   if(!job)return;
   if(last && job.frame.h===last.h){
    // The result describes the frame it was sent with. Carry each bill through the thumbnails
    // taken since, so it lands where the bill is now.
    const hits=data.hits.filter(hit=>plant(hit,job.frame) && job.history.every(frame=>pursue(hit,frame)));
    mergeTracks(hits,true,job.frameId);paint(tracks);
   }
   // Average the time between results, not the rates: results from two workers arrive in pairs.
   const now=performance.now(),gap=now-(lastResult||job.sent);
   scanGap=scanGap?.8*scanGap+.2*gap:gap;scanRate=1000/Math.max(1,scanGap);lastResult=now;
   const text=scanRate.toFixed(1)+' scans per second';
   if(!rate.isConnected)statusLine.replaceChildren(liveLabel+' ',rate);
   if(rate.textContent!==text)rate.textContent=text;
   // Take a thumbnail of the very frame the next scan receives.
   fresh=true;step(now);
  };
 }
 function step(time){
  if(session!==version || mode!=='camera' || !video.videoWidth)return;
  const width=800,height=Math.round(width*video.videoHeight/video.videoWidth);
  if(view.width!==width || view.height!==height){view.width=width;view.height=height;tracks=[];last=null;paint([])}
  if(fresh || !last){
   fresh=false;lastStep=time;last=thumbnail();
   if(tracks.length){tracks=tracks.filter(track=>pursue(track,last));paint(tracks)}
   for(const {job} of detectors)if(job)rememberThumbnail(job.history,last);
  }
  // Hand the current frame to every idle worker. Search scales alternate from scan to scan.
  for(const worker of detectors){
   if(worker.job || !worker.ready)continue;
   worker.job={frame:last,frameId:reportsFrames?presented:frameNumber(),history:[],sent:performance.now()};
   const turn=phase++;
   createImageBitmap(video).then(bitmap=>{
    if(session!==version || !detectors.includes(worker)){bitmap.close();return}
    worker.postMessage({bitmap,width,height,thorough:thoroughScan.checked,phase:turn},[bitmap]);
   }).catch(fallback);
  }
 }
 // Track once per decoded video frame where the browser reports them, else about 30 times a second.
 const reportsFrames='requestVideoFrameCallback' in HTMLVideoElement.prototype;
 if(reportsFrames){
  let handle=0;
  const arrived=(_,info)=>{presented=info.presentedFrames;fresh=true;handle=video.requestVideoFrameCallback(arrived)};
  handle=video.requestVideoFrameCallback(arrived);
  stopFrames=()=>video.cancelVideoFrameCallback(handle);
 }
 function refresh(time){
  if(session!==version || fallingBack || mode!=='camera')return;
  animation=requestAnimationFrame(refresh);
  if(time-lastStep>=(reportsFrames?250:33))fresh=true;
  if(fresh)step(time);
 }
 ctx.clearRect(0,0,view.width,view.height);
 animation=requestAnimationFrame(refresh);
}
