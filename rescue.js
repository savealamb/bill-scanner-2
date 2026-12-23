// Candidate paper regions from intensity and chroma contours at several thresholds.
function paperRegions(frame){
 const small=makeCanvas(),w=192,h=Math.max(1,Math.round(w*frame.height/frame.width));
 small.width=w;small.height=h;
 const layer=small.getContext('2d');layer.filter='blur(1.5px)';layer.drawImage(frame,0,0,w,h);
 const pixels=layer.getImageData(0,0,w,h).data,n=w*h,candidates=[];
 function examine(channel,quantiles){
  const plane=new Uint8Array(n),hist=new Uint32Array(256);
  for(let i=0;i<n;i++){
   const r=pixels[i*4],g=pixels[i*4+1],b=pixels[i*4+2];
   plane[i]=channel==='light'?(r+2*g+b)>>2:Math.max(0,Math.min(255,128+2*(b-r)));
   hist[plane[i]]++;
  }
  for(const q of quantiles){
   let cut=0,sum=0;
   while(cut<254 && sum+hist[cut]<q*n)sum+=hist[cut++];
   const mask=plane.map(v=>Number(v>cut));
   for(let start=0;start<n;start++){
    if(!mask[start])continue;
    const pts=[start];mask[start]=0;
    let sx=0,sy=0,sxx=0,syy=0,sxy=0,edge=false;
    for(let j=0;j<pts.length;j++){
     const i=pts[j],x=i%w,y=i/w|0;
     sx+=x;sy+=y;sxx+=x*x;syy+=y*y;sxy+=x*y;
     if(x===0||x===w-1||y===0||y===h-1)edge=true;
     for(const k of [x?i-1:-1,x+1<w?i+1:-1,i-w,i+w])if(mask[k]){mask[k]=0;pts.push(k)}
    }
    const count=pts.length;
    if(edge||count<n*.003||count>n*.55)continue;
    const mx=sx/count,my=sy/count;
    const a=.5*Math.atan2(2*(sxy/count-mx*my),sxx/count-mx*mx-syy/count+my*my);
    const c=Math.cos(a),s=Math.sin(a);
    let u0=Infinity,u1=-Infinity,v0=Infinity,v1=-Infinity;
    for(const i of pts){
     const x=i%w-mx,y=(i/w|0)-my,u=c*x+s*y,v=-s*x+c*y;
     u0=Math.min(u0,u);u1=Math.max(u1,u);v0=Math.min(v0,v);v1=Math.max(v1,v);
    }
    const width=u1-u0+1,height=v1-v0+1,ratio=width/height,fill=count/(width*height);
    if(ratio<1.55||ratio>3.75||fill<.58||width<13)continue;
    const u=(u0+u1)/2,v=(v0+v1)/2,f=frame.width/w;
    candidates.push({x:(mx+c*u-s*v+.5)*f,y:(my+s*u+c*v+.5)*f,
     width:(width+2)*f,height:(height+2)*f,a,quality:fill-.13*Math.abs(Math.log(ratio/2.35))});
   }
  }
 }
 examine('light',[.36,.55,.70,.84]);examine('chroma',[.45,.70,.84]);
 const result=[];
 for(const box of candidates.sort((a,b)=>b.quality-a.quality)){
  if(result.some(old=>Math.hypot(old.x-box.x,old.y-box.y)<Math.min(old.width,box.width)*.22))continue;
  result.push(box);if(result.length===12)break;
 }
 return result;
}
function rescueBills(existing){
 const more=[];
 for(const region of paperRegions(view)){
  const {x,y,width,height,a}=region;
  if(existing.concat(more).some(hit=>{
   if(!hit.accepted)return false;
   const [l,t,w,h]=hit.box;
   return Math.hypot(l+w/2-x,t+h/2-y)<.30*Math.min(width,Math.max(w,h));
  }))continue;
  const sample=makeCanvas(),factor=320/width;
  sample.width=320;sample.height=Math.max(1,Math.round(height*factor));
  const layer=sample.getContext('2d');layer.translate(sample.width/2,sample.height/2);
  layer.scale(factor,factor);layer.rotate(-a);layer.drawImage(view,-x,-y);
  const rgb=layer.getImageData(0,0,sample.width,sample.height).data,gray=new Uint8Array(sample.width*sample.height);
  for(let i=0;i<gray.length;i++)gray[i]=(77*rgb[4*i]+150*rgb[4*i+1]+29*rgb[4*i+2])>>8;
  const match=Prints.locate(printDB,Prints.extract(gray,sample.width,sample.height,220),matchSearch)[0];
  if(!match)continue;
  const c=Math.cos(a),s=Math.sin(a);
  const place=([u,v])=>{
   const dx=(u-sample.width/2)/factor,dy=(v-sample.height/2)/factor;
   return [x+c*dx-s*dy,y+s*dx+c*dy];
  };
  const corners=match.corners.map(place),flat=match.flat&&{...match.flat,corners:match.flat.corners.map(place)};
  const xs=corners.map(p=>p[0]),ys=corners.map(p=>p[1]),l=Math.min(...xs),t=Math.min(...ys);
  more.push({box:[l,t,Math.max(...xs)-l,Math.max(...ys)-t],corners,flat,accepted:!match.weak,tentative:!!match.weak,
    support:match.count,value:match.value,label:printLabel(match)});
 }
 return more;
}
