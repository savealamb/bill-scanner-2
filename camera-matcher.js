// Normalize a foreground fragment to a useful print scale, including edge-touching fragments.
const fragmentModel=FRAGMENT_BANK;
let fragmentWords,fragmentLabels;
const bitCount=n=>{n-=n>>>1&0x55555555;n=(n&0x33333333)+(n>>>2&0x33333333);return ((n+(n>>>4)&0x0f0f0f0f)*0x01010101)>>>24};
function fragmentBill(source,box){
 if(!fragmentWords){
  fragmentWords=new Uint32Array(decodePrints(fragmentModel.data).buffer);
  fragmentLabels=decodePrints(fragmentModel.labels);
 }
 const [x,y,w,h]=box,sx=source.width/view.width,sy=source.height/view.height;
 const image=makeCanvas();image.width=32;image.height=16;
 const layer=image.getContext('2d',{willReadFrequently:true});layer.imageSmoothingQuality='high';
 if(h>w){layer.translate(0,16);layer.rotate(-Math.PI/2)}
 layer.drawImage(source,x*sx,y*sy,w*sx,h*sy,0,0,h>w?16:32,h>w?32:16);
 const pixels=layer.getImageData(0,0,32,16).data,gray=new Uint16Array(512);
 for(let i=0;i<512;i++)gray[i]=77*pixels[i*4]+150*pixels[i*4+1]+29*pixels[i*4+2];
 const query=new Uint32Array(12);
 fragmentModel.pairs.forEach(([a,b],i)=>{if(gray[a]>gray[b])query[i>>5]|=1<<(i&31)});
 const scores=new Map();
 for(let i=0;i<fragmentLabels.length;i++){
  const value=fragmentLabels[i],bound=scores.get(value)??385;
  let dist=0;
  for(let j=0;j<12 && dist<bound;j++)dist+=bitCount(query[j]^fragmentWords[i*12+j]);
  if(dist<bound)scores.set(value,dist);
 }
 const [[value,best],[,runner]]=Array.from(scores).sort((a,b)=>a[1]-b[1]);
 if(!value || best>fragmentModel.limit || runner-best<fragmentModel.margin)return null;
 return {box,accepted:true,crop:true,value,label:'$'+value+' · crop'};
}
// known: bills the full-frame search already counted. A region that is one of them is not cropped again.
function quickBills(source=view,known=[]){
 initCameraBank();
 const hits=[];
 for(const [x,y,w,h] of regions(true).sort((a,b)=>b[2]*b[3]-a[2]*a[3]).slice(0,10)){
  if(known.some(hit=>w*h<=1.25*hit.box[2]*hit.box[3] && overlapsPrint([x,y,w,h],[hit])))continue;
  const scale=Math.min(3.5,280/Math.max(w,h)),pad=18;
  const tile=makeCanvas();tile.width=Math.ceil(w*scale)+2*pad;tile.height=Math.ceil(h*scale)+2*pad;
  const layer=tile.getContext('2d',{willReadFrequently:true});
  layer.fillStyle='#808080';layer.fillRect(0,0,tile.width,tile.height);
  const sx=source.width/view.width,sy=source.height/view.height;
  layer.drawImage(source,x*sx,y*sy,w*sx,h*sy,pad,pad,w*scale,h*scale);
  const pixels=layer.getImageData(0,0,tile.width,tile.height).data;
  const gray=new Uint8Array(tile.width*tile.height);
  for(let i=0;i<gray.length;i++)gray[i]=(77*pixels[4*i]+150*pixels[4*i+1]+29*pixels[4*i+2])>>8;
  const points=Prints.extract(gray,tile.width,tile.height,220);
  for(const point of points){point.x=x+(point.x-pad)/scale;point.y=y+(point.y-pad)/scale;point.s=scale}
  const previous=hits.length;
  for(const hit of printedBills(points,cameraDB,matchSearch)){
   if(hit.support<6 || overlapsOutline(hit,hits))continue;
   const [l,t,bw,bh]=hit.box;
   const visible=Math.max(0,Math.min(view.width,l+bw)-Math.max(0,l))*Math.max(0,Math.min(view.height,t+bh)-Math.max(0,t));
   if(visible<.32*bw*bh || visible>5*w*h)continue;
   if(hit.accepted)hit.label='$'+hit.value+' · '+hit.support+' print matches'+(hit.partial?' · partial':'');
   hits.push(hit);
  }
  if(previous===hits.length && !overlapsPrint([x,y,w,h],hits)){
   const fragment=fragmentBill(source,[x,y,w,h]);
   if(fragment)hits.push(fragment);
  }
 }
 return hits;
}
function combineHits(found,quick){
 const accepted=found.filter(h=>h.accepted);
 return settle(found.concat(quick.filter(h=>!overlapsOutline(h,accepted))));
}
// One camera pass. Alternating search scales keeps each pass short. Tracks bridge the scans
// in which a bill's scale was not searched.
function cameraScan(phase){
 matchSearch=thoroughScan.checked?cameraSearch:fastCameraSearch;
 try{return scanScale(phase)}finally{matchSearch=undefined}
}
function scanScale(phase){
 const counted=found=>found.filter(hit=>hit.accepted);
 if(thoroughScan.checked){const found=recognize();return combineHits(found,quickBills(frameSource||view,counted(found)))}
 const scale=scanPolicy.scales[phase%scanPolicy.scales.length];
 const found=recognize({scales:[scale]});
 // Small notes and fragments get their own enlarged crops on the coarse pass.
 return scale[0]>1?found:combineHits(found,quickBills(frameSource||view,counted(found)));
}
