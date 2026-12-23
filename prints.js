// Oriented binary features shared by the offline trainer and live scanner.
// The binary test layout comes from JSFeat (MIT). See vendor/jsfeat-LICENSE.
const Prints = (() => {
 // Set bits in a 32-bit word.
 const bits=v=>{v-=v>>>1&0x55555555;v=(v&0x33333333)+(v>>>2&0x33333333);return Math.imul(v+(v>>>4)&0x0f0f0f0f,0x01010101)>>>24};
 // ORB binary test offsets (x1,y1,x2,y2) from the bundled JSFeat implementation.
 const tests=new Int8Array([8,-3,9,5,4,2,7,-12,-11,9,-8,2,7,-12,12,-13,2,-13,2,12,1,-7,1,6,-2,-10,-2,-4,-13,-13,-11,-8,-13,-3,-12,-9,10,4,11,9,-13,-8,-8,-9,-11,7,-9,12,7,7,12,6,-4,-5,-3,0,-13,2,-12,-3,-9,0,-7,5,12,-6,12,-1,-3,6,-2,12,-6,-13,-4,-8,11,-13,12,-8,4,7,5,1,5,-3,10,-3,3,-7,6,12,-8,-7,-6,-2,-2,11,-1,-10,-13,12,-8,10,-7,3,-5,-3,-4,2,-3,7,-10,-12,-6,11,5,-12,6,-7,5,-6,7,-1,1,0,4,-5,9,11,11,-13,4,7,4,12,2,-1,4,4,-4,-12,-2,7,-8,-5,-7,-10,4,11,9,12,0,-8,1,-13,-13,-2,-8,2,-3,-2,-2,3,-6,9,-4,-9,8,12,10,7,0,9,1,3,7,-5,11,-10,-13,-6,-11,0,10,7,12,1,-6,-3,-6,12,10,-9,12,-4,-13,8,-8,-12,-13,0,-8,-4,3,3,7,8,5,7,10,-7,-1,7,1,-12,3,-10,5,6,2,-4,3,-10,-13,0,-13,5,-13,-7,-12,12,-13,3,-11,8,-7,12,-4,7,6,-10,12,8,-9,-1,-7,-6,-2,-5,0,12,-12,5,-7,5,3,-10,8,-13,-7,-7,-4,5,-3,-2,-1,-7,2,9,5,-11,-11,-13,-5,-13,-1,6,0,-1,5,-3,5,2,-4,-13,-4,12,-9,-6,-9,6,-12,-10,-8,-4,10,2,12,-3,7,12,12,12,-7,-13,-6,5,-4,9,-3,4,7,-1,12,2,-7,6,-5,1,-13,11,-12,5,-3,7,-2,-6,7,-8,12,-7,-13,-7,-11,-12,1,-3,12,12,2,-6,3,0,-4,3,-2,-13,-1,-13,1,9,7,1,8,-6,1,-1,3,12,9,1,12,6,-1,-9,-1,3,-13,-13,-10,5,7,7,10,12,12,-5,12,9,6,3,7,11,5,-13,6,10,2,-12,2,3,3,8,4,-6,2,6,12,-13,9,-12,10,3,-8,4,-7,9,-11,12,-4,-6,1,12,2,-8,6,-9,7,-4,2,3,3,-2,6,3,11,0,3,-3,8,-8,7,8,9,3,-11,-5,-6,-4,-10,11,-5,10,-5,-8,-3,12,-10,5,-9,0,8,-1,12,-6,4,-6,6,-11,-10,12,-8,7,4,-2,6,7,-2,0,-2,12,-5,-8,-5,2,7,-6,10,12,-9,-13,-8,-8,-5,-13,-5,-2,8,-8,9,-13,-9,-11,-9,0,1,-8,1,-2,7,-4,9,1,-2,1,-1,-4,11,-6,12,-11,-12,-9,-6,4,3,7,7,12,5,5,10,8,0,-4,2,8,-9,12,-5,-13,0,7,2,12,-1,2,1,7,5,11,7,-9,3,5,6,-8,-13,-4,-8,9,-5,9,-3,-3,-4,-7,-3,-12,6,5,8,0,-7,6,-6,12,-13,6,-5,-2,1,-10,3,10,4,1,8,-4,-2,-2,2,-13,2,-12,12,12,-2,-13,0,-6,4,1,9,3,-6,-10,-3,-5,-3,-13,-1,1,7,5,12,-11,4,-2,5,-7,-13,9,-9,-5,7,1,8,6,7,-8,7,6,-7,-4,-7,1,-8,11,-7,-8,-13,6,-12,-8,2,4,3,9,10,-5,12,3,-6,-5,-6,7,8,-3,9,-8,2,-12,2,8,-11,-2,-10,3,-12,-13,-7,-9,-11,0,-10,-5,5,-3,11,8,-2,-13,-1,12,-1,-8,0,9,-13,-11,-12,-5,-10,-2,-10,11,-3,9,-2,-13,2,-3,3,2,-9,-13,-4,0,-4,6,-3,-10,-4,12,-2,-7,-6,-11,-4,9,6,-3,6,11,-13,11,-5,5,11,11,12,6,7,-5,12,-2,-1,12,0,7,-4,-8,-3,-2,-7,1,-6,7,-13,-12,-8,-13,-7,-2,-6,-8,-8,5,-6,-9,-5,-1,-4,5,-13,7,-8,10,1,5,5,-13,1,0,10,-13,9,12,10,-1,5,-8,10,-9,-1,11,1,-13,-9,-3,-6,2,-1,-10,1,12,-13,1,-8,-10,8,-11,10,-6,2,-13,3,-6,7,-13,12,-9,-10,-10,-5,-7,-10,-8,-8,-13,4,-6,8,5,3,12,8,-13,-4,2,-3,-3,5,-13,10,-12,4,-13,5,-1,-9,9,-4,3,0,3,3,-9,-12,1,-6,1,3,2,4,-8,-10,-10,-10,9,8,-13,12,12,-8,-12,-6,-5,2,2,3,7,10,6,11,-8,6,8,8,-12,-7,10,-6,5,-3,-9,-3,9,-1,-13,-1,5,-3,-7,-3,4,-8,-2,-8,3,4,2,12,12,2,-5,3,11,6,-9,11,-13,3,-1,7,12,11,-1,12,4,-3,0,-3,6,4,-11,4,12,2,-4,2,1,-10,-6,-8,1,-13,7,-11,1,-13,12,-11,-13,6,0,11,-13,0,-1,1,4,-13,3,-9,-2,-9,8,-6,-3,-13,-6,-8,-2,5,-9,8,10,2,7,3,-9,-1,-6,-1,-1,9,5,11,-2,11,-3,12,-8,3,0,3,5,-1,4,0,10,3,-6,4,5,-13,0,-10,5,5,8,12,11,8,9,9,-6,7,-4,8,-12,-10,4,-10,9,7,3,12,4,9,-7,10,-2,7,0,12,-2,-1,-6,0,-11]);
 const rotated=new Int8Array(64*1024);
 for(let turn=0;turn<64;turn++){
  const c=Math.cos(turn*Math.PI/32),s=Math.sin(turn*Math.PI/32);
  for(let t=0;t<1024;t+=2){
   rotated[turn*1024+t]=Math.round(tests[t]*c-tests[t+1]*s);
   rotated[turn*1024+t+1]=Math.round(tests[t]*s+tests[t+1]*c);
  }
 }
 const scratch=new Map();
 function buffers(w,h){
  const key=w+'x'+h;
  if(!scratch.has(key)){
   if(scratch.size>5)scratch.clear();
   scratch.set(key,{tmp:new Uint8Array(w*h),smooth:new Uint8Array(w*h),soft:new Uint8Array(w*h),lap:new Int16Array(w*h),keys:w*h<=2097152?new Uint32Array(w*h>>2):new Float64Array(w*h>>2)});
  }
  return scratch.get(key);
 }
 // Separable five-tap Gaussian (sigma 1.1) in fixed point.
 function blur(src,tmp,out,w,h){
  for(let y=0;y<h;y++){
   const o=y*w;
   // Slide a five-pixel window so each step reads one new pixel.
   let a=src[o],b=src[o+1],c=src[o+2],d=src[o+3];
   for(let i=o+2,end=o+w-2;i<end;i++){const e=src[i+2];tmp[i]=(18*(a+e)+63*(b+d)+94*c+128)>>8;a=b;b=c;c=d;d=e}
   for(let n=0;n<4;n++){
    const x=n<2?n:w-4+n,at=k=>src[o+Math.max(0,Math.min(w-1,x+k))];
    tmp[o+x]=(18*(at(-2)+at(2))+63*(at(-1)+at(1))+94*at(0)+128)>>8;
   }
  }
  for(let y=0;y<h;y++){
   const o=y*w,a=Math.max(0,y-2)*w-o,b=Math.max(0,y-1)*w-o,c=Math.min(h-1,y+1)*w-o,d=Math.min(h-1,y+2)*w-o;
   for(let x=0;x<w;x++){const i=o+x;out[i]=(18*(tmp[i+a]+tmp[i+d])+63*(tmp[i+b]+tmp[i+c])+94*tmp[i]+128)>>8}
  }
 }
 function extract(raw,w,h,limit){
  const {tmp,smooth,soft,lap,keys}=buffers(w,h),border=16;
  blur(raw,tmp,smooth,w,h);
  // Point comparisons need a steadier image than corner detection does.
  blur(smooth,tmp,soft,w,h);blur(soft,tmp,soft,w,h);
  if(w<=2*border+2 || h<=2*border+2)return [];
  // Laplacian extrema with a Hessian eigenvalue score, as in YAPE06.
  lap.fill(0);
  const row=5*w,x1=w-border,y1=h-border;
  for(let y=border;y<y1;y++){
   let i=y*w+border;
   for(let x=border;x<x1;x++,i++)lap[i]=smooth[i+5]+smooth[i-5]+smooth[i+row]+smooth[i-row]-4*smooth[i];
  }
  const G=3+3*w,g=3-3*w,packed=w*h<=2097152;let found=0;
  for(let y=border;y<y1;y++){
   let m=y*w+border;
   for(let x=border;x<x1;x++,m++){
    const v=lap[m];
    if(v>=-18 && v<=18)continue;
    if(v<0?!(v<lap[m-1]&&v<lap[m+1]&&v<lap[m-w]&&v<lap[m+w]&&v<lap[m-w-1]&&v<lap[m+w-1]&&v<lap[m-w+1]&&v<lap[m+w+1])
          :!(v>lap[m-1]&&v>lap[m+1]&&v>lap[m-w]&&v>lap[m+w]&&v>lap[m-w-1]&&v>lap[m+w-1]&&v>lap[m-w+1]&&v>lap[m+w+1]))continue;
    const c2=2*smooth[m],dxx=smooth[m+5]+smooth[m-5]-c2,dyy=smooth[m+row]+smooth[m-row]-c2;
    const dxy=smooth[m+G]+smooth[m-G]-smooth[m+g]-smooth[m-g];
    const root=Math.sqrt((dxx-dyy)*(dxx-dyy)+4*dxy*dxy)|0,score=Math.min(Math.abs(v-root),Math.abs(v+root));
    if(score<=15)continue;
    // Strongest first; equal scores keep raster order.
    if(found<keys.length)keys[found++]=packed?(Math.min(2047,score)<<21|(2097151-m))>>>0:score*4294967296+(4294967295-m);
    x++;m++;
   }
  }
  const ranked=keys.subarray(0,found);
  // Tall phone frames can exceed 21 bits of pixel offsets. Rank those too.
  ranked.sort();
  const gw=(w>>4)+1,cells=new Uint8Array(gw*((h>>4)+1)),xs=[],ys=[];
  for(let n=found-1;n>=0 && xs.length<limit;n--){
   const m=packed?2097151-(ranked[n]&2097151):4294967295-(ranked[n]%4294967296),x=m%w,y=(m-x)/w,cell=(y>>4)*gw+(x>>4);
   if(cells[cell]>=3)continue;
   cells[cell]++;xs.push(x);ys.push(y);
  }
  const count=xs.length,out=new Uint8Array(32*count),points=new Array(count);
  for(let n=0;n<count;n++){
   const x=xs[n],y=ys[n],at=y*w+x;
   // Intensity-centroid orientation.
   let mx=0,my=0;
   for(let dy=-8;dy<=8;dy++){
    const span=Math.sqrt(64-dy*dy)|0,line=at+dy*w;let sum=0;
    for(let dx=-span;dx<=span;dx++){const v=smooth[line+dx];mx+=dx*v;sum+=v}
    my+=dy*sum;
   }
   // Quantize the orientation to 5.625 degree steps and use precomputed rotated tests.
   const turn=Math.round(Math.atan2(my,mx)*32/Math.PI)&63,base=32*n,o=turn*1024;
   if(x>=19 && y>=19 && x<w-19 && y<h-19){
    for(let byte=0,t=o;byte<32;byte++){
     let value=0;
     for(let bit=0;bit<8;bit++,t+=4)
      if(soft[at+rotated[t+1]*w+rotated[t]]<soft[at+rotated[t+3]*w+rotated[t+2]])value|=1<<bit;
     out[base+byte]=value;
    }
   }else{
    const px=k=>Math.max(0,Math.min(w-1,x+rotated[k])),py=k=>Math.max(0,Math.min(h-1,y+rotated[k]));
    for(let bit=0,t=o;bit<256;bit++,t+=4)
     if(soft[py(t+1)*w+px(t)]<soft[py(t+3)*w+px(t+2)])out[base+(bit>>3)]|=1<<(bit&7);
   }
   points[n]={x,y,turn,d:out.subarray(base,base+32)};
  }
  return points;
 }
 function index(model,decode,{dense=false,keyBits=16,poses}={}){
  // Each stored feature is x, y, orientation step and a 32-byte descriptor.
  const total=model.reduce((n,row)=>n+Math.ceil(row[2].length*.75/35),0),refs=[];
  const desc=new Uint8Array(total*32),xy=new Uint8Array(total*2),owner=new Uint16Array(total),size=new Uint16Array(total),turn=new Uint8Array(total);let count=0;
  const faces=new Map();
  for(const [value,ratio,encoded,face,width] of model){
   const bytes=decode(encoded);
   // Views of one source face share its normalized coordinates, so their matches pool.
   const key=face===undefined?'view'+refs.length:face;
   if(!faces.has(key)){faces.set(key,refs.length);refs.push({value,ratio,pose:poses?.[face]})}
   const r=faces.get(key);
   for(let off=0;off+35<=bytes.length;off+=35){
    const idx=count++;
    desc.set(bytes.subarray(off+3,off+35),32*idx);xy[2*idx]=bytes[off];xy[2*idx+1]=bytes[off+1];owner[idx]=r;size[idx]=width||0;turn[idx]=bytes[off+2];
   }
  }
  // Use disjoint slices of the descriptor to propose neighbors. Small banks can
  // afford the other half of each 32-bit word and shorter keys. Every proposal
  // still has to pass the same full 256-bit distance and geometry checks.
  const bins=[],length=1<<keyBits,mask=length-1;
  for(let k=0;k<(dense?16:8);k++){
   const offset=4*(k%8)+2*(k>>3);
   const start=new Uint32Array(length+1),ids=new Uint32Array(count);
   const key=i=>((desc[32*i+offset]<<8)|desc[32*i+offset+1])&mask;
   for(let i=0;i<count;i++)start[key(i)+1]++;
   for(let i=0;i<length;i++)start[i+1]+=start[i];
   const fill=start.slice(0,length);
   for(let i=count-1;i>=0;i--)ids[fill[key(i)]++]=i;
   bins.push({start,ids,offset,mask});
  }
  const ratios=Float64Array.from(refs,r=>r.ratio);
  return {bins,refs,ratios,words:new Uint32Array(desc.buffer),xy,owner,size,turn,
          seen:new Uint32Array(count),sequence:0,mark:new Uint32Array(refs.length),near:new Uint8Array(refs.length),at:new Int32Array(refs.length)};
 }
 function correspondences(db,query,fast){
  const groups=new Map(),{seen,mark,near,at,words:stored,owner}=db;
  const limit=60,bucket=120,spread=10,keep=8,touched=[];
  const tables=fast?8:db.bins.length;
  for(const q of query){
   // A sequence number marks the features and references visited for this query point.
   const sequence=++db.sequence;touched.length=0;
   const d=q.d,words=d.byteOffset&3?new Uint32Array(d.slice().buffer):new Uint32Array(d.buffer,d.byteOffset,8);
   const w0=words[0],w1=words[1],w2=words[2],w3=words[3],w4=words[4],w5=words[5],w6=words[6],w7=words[7];
   for(let k=0;k<tables;k++){
    const bin=db.bins[k],offset=bin.offset,key=((d[offset]<<8)|d[offset+1])&bin.mask;
    const end=bin.start[key+1],ids=bin.ids;
    let i=bin.start[key];
    if(end-i>bucket)continue;
    for(;i<end;i++){
     const id=ids[i];
     if(seen[id]===sequence)continue;seen[id]=sequence;
     const o=id*8;
     let distance=bits(stored[o]^w0)+bits(stored[o+1]^w1);
     if(distance>limit)continue;
     distance+=bits(stored[o+2]^w2)+bits(stored[o+3]^w3);
     if(distance>limit)continue;
     distance+=bits(stored[o+4]^w4)+bits(stored[o+5]^w5);
     if(distance>limit)continue;
     distance+=bits(stored[o+6]^w6)+bits(stored[o+7]^w7);
     if(distance>limit)continue;
     const r=owner[id];
     if(mark[r]!==sequence){mark[r]=sequence;near[r]=distance;at[r]=id;touched.push(r)}
     else if(distance<near[r]){near[r]=distance;at[r]=id}
    }
   }
   if(!touched.length)continue;
   // References in order of first contact, nearest first; equal distances keep that order.
   let closest=limit+1;
   for(const r of touched)if(near[r]<closest)closest=near[r];
   const kept=touched.filter(r=>near[r]<=closest+spread);
   if(kept.length>1)kept.sort((a,b)=>near[a]-near[b]);
   for(let n=0;n<kept.length && n<keep;n++){
    const r=kept[n],id=at[r];
    const m={p:{r,x:db.xy[2*id]/255,y:db.xy[2*id+1]/255*db.ratios[r]},q,distance:near[r],w:db.size[id]/(q.s||1),turn:(q.turn-db.turn[id])&63};
    const group=groups.get(r);
    if(group)group.push(m);else groups.set(r,[m]);
   }
  }
  return groups;
 }
 // Least-squares affine map from reference to frame coordinates.
 function affine(support){
  let n=support.length,sx=0,sy=0,su=0,sv=0;
  for(const m of support){sx+=m.p.x;sy+=m.p.y;su+=m.q.x;sv+=m.q.y}
  sx/=n;sy/=n;su/=n;sv/=n;
  let xx=0,xy=0,yy=0,xu=0,yu=0,xv=0,yv=0;
  for(const m of support){
   const x=m.p.x-sx,y=m.p.y-sy,u=m.q.x-su,v=m.q.y-sv;
   xx+=x*x;xy+=x*y;yy+=y*y;xu+=x*u;yu+=y*u;xv+=x*v;yv+=y*v;
  }
  const det=xx*yy-xy*xy;if(det<1e-7)return null;
  const a=(xu*yy-yu*xy)/det,c=(yu*xx-xu*xy)/det,b=(xv*yy-yv*xy)/det,d=(yv*xx-xv*xy)/det;
  return [a,b,c,d,su-a*sx-c*sy,sv-b*sx-d*sy];
 }
 // Least-squares rotation, uniform scale and translation.
 function similarity(support){
  let n=support.length,sx=0,sy=0,su=0,sv=0;
  for(const m of support){sx+=m.p.x;sy+=m.p.y;su+=m.q.x;sv+=m.q.y}
  sx/=n;sy/=n;su/=n;sv/=n;
  let den=0,dot=0,cross=0;
  for(const m of support){
   const x=m.p.x-sx,y=m.p.y-sy,u=m.q.x-su,v=m.q.y-sv;
   den+=x*x+y*y;dot+=x*u+y*v;cross+=x*v-y*u;
  }
  if(den<1e-7)return null;
  const a=dot/den,b=cross/den;
  return [a,b,-b,a,su-a*sx+b*sy,sv-b*sx-a*sy];
 }
 // Where the whole bill lies, from the known placement of a reference on the official design.
 // kind: 0 face down, 1 face up in the older layout, 2 face up in the current layout.
 const LONG=.429;
 function layout({pose,ratio},[a,b,,d]){
  if(!pose)return null;
  const [kind,m0,m1,m2,m3,m4,m5]=pose;
  return {kind,corners:[[0,0],[1,0],[1,LONG],[0,LONG]].map(([u,v])=>{
   const x=m0*u+m2*v+m4,y=(m1*u+m3*v+m5)/ratio;
   return [a[0]+(b[0]-a[0])*x+(d[0]-a[0])*y,a[1]+(b[1]-a[1])*x+(d[1]-a[1])*y];
  })};
 }
 function locate(db,query,opt={}){
  // need: agreeing features for a counted match. weak: a lower floor for matches reported as
  // tentative. Rare high denominations always need nine. A feature only supports a pose whose
  // bill size is 0.6 to 1.7 times the size of the reference view it matched.
  // Its orientation must also turn with the pose, within about 22 degrees.
  const candidates=[],floor=5,need=opt.need||5,rare=9,weak=opt.weak||need,lo=.6,hi=1.7,swing=4;
  const turned=(m,heading)=>{const off=(m.turn-heading)&63;return off<=swing || off>=64-swing};
  for(const [id,matches] of correspondences(db,query,opt.fast)){
   if(matches.length<floor)continue;
   const {ratio,value}=db.refs[id];
   let available=matches.sort((a,b)=>a.distance-b.distance).slice(0,180);
   const cells=new Map();
   for(const match of available){
    const key=(match.p.x*50|0)+51*(match.p.y*50|0);
    if(!cells.has(key))cells.set(key,cells.size);
    match.cell=cells.get(key);
   }
   if(cells.size<floor)continue;
   const stamps=new Uint32Array(cells.size),verified=[];
   let generation=0;
   const gather=(a,b,c,d,tx,ty,maxError)=>{
    verified.length=0;generation++;const long=Math.hypot(a,b),heading=Math.round(Math.atan2(b,a)*32/Math.PI)&63;
    for(const m of available){
     if(m.w && (long<lo*m.w || long>hi*m.w))continue;
     if(!turned(m,heading))continue;
     const ex=tx+a*m.p.x+c*m.p.y-m.q.x,ey=ty+b*m.p.x+d*m.p.y-m.q.y;
     if(ex*ex+ey*ey>maxError)continue;
     if(stamps[m.cell]!==generation){stamps[m.cell]=generation;verified.push(m)}
    }
   };
   for(let instance=0;instance<8 && available.length>=floor;instance++){
    let winner;
    for(let i=0;i<Math.min(24,available.length);i++)for(let j=i+1;j<Math.min(36,available.length);j++){
     const u=available[i],v=available[j];
     // Both features have to agree with one heading. Reject incompatible
     // orientations before solving for scale or calling atan2.
     const delta=(u.turn-v.turn)&63;
     if(delta>2*swing && delta<64-2*swing)continue;
     const dx=v.p.x-u.p.x,dy=v.p.y-u.p.y,den=dx*dx+dy*dy;
     if(den<.018)continue;
     const qx=v.q.x-u.q.x,qy=v.q.y-u.q.y,a=(qx*dx+qy*dy)/den,b=(qy*dx-qx*dy)/den;
     const scale=Math.hypot(a,b);if(scale<60||scale>1200)continue;
     if(u.w && (scale<lo*u.w || scale>hi*u.w || scale<lo*v.w || scale>hi*v.w))continue;
     const heading=Math.round(Math.atan2(b,a)*32/Math.PI)&63;
     if(!turned(u,heading) || !turned(v,heading))continue;
     const tx=u.q.x-a*u.p.x+b*u.p.y,ty=u.q.y-b*u.p.x-a*u.p.y,tol=Math.max(3.5,scale*.025);
     gather(a,b,-b,a,tx,ty,tol*tol);
     if(verified.length<floor || winner&&verified.length<=winner.support.length)continue;
     winner={support:verified.slice(),map:[a,b,-b,a,tx,ty],scale};
    }
    if(!winner)break;
    let {support,map,scale}=winner;
    // A flat bill seen at an angle is close to affine. Print confined to one part of the
    // design cannot constrain the extra freedom, so that case keeps a rotation and scale.
    for(let round=0;round<3 && support.length>=4;round++){
     let x0=1,x1=0,y0=ratio,y1=0;
     for(const m of support){x0=Math.min(x0,m.p.x);x1=Math.max(x1,m.p.x);y0=Math.min(y0,m.p.y);y1=Math.max(y1,m.p.y)}
     const fit=x1-x0>=.45 && y1-y0>=.45*ratio?affine(support):similarity(support);if(!fit)break;
     const [a,b,c,d]=fit,area=a*d-b*c,long=Math.hypot(a,b),short=Math.hypot(c,d);
     if(area<=0 || long<45 || long>1500 || short/long<.45 || short/long>2.2 || area/(long*short)<.6)break;
     const tol=Math.max(3.5,long*.025);
     gather(...fit,tol*tol);
     if(verified.length<support.length)break;
     const grew=verified.length>support.length;
     support=verified.slice();map=fit;scale=long;
     if(!grew)break;
    }
    // A pose gets only one vote per reference cell. Retire its other scale
    // matches too, or the same note can consume every remaining instance.
    // Compare projected points, not boxes, so an overlapping copy survives.
    const [m00,m10,m01,m11,x0,y0]=map,radius2=Math.max(5,scale*.04)**2;
    available=available.filter(({p,q})=>{
     const dx=x0+m00*p.x+m01*p.y-q.x,dy=y0+m10*p.x+m11*p.y-q.y;
     return dx*dx+dy*dy>radius2;
    });
    if(support.length<(value>100?rare:weak))continue;
    const xs=support.map(m=>m.p.x),ys=support.map(m=>m.p.y);
    const span=[Math.min(...xs),Math.min(...ys)/ratio,Math.max(...xs),Math.max(...ys)/ratio];
    if(span[2]-span[0]<.20||span[3]-span[1]<.10)continue;
    const [a,b,c,d,tx,ty]=map;
    candidates.push({ref:id,value,support,span,weak:support.length<need,corners:[[tx,ty],[tx+a,ty+b],[tx+a+c*ratio,ty+b+d*ratio],[tx+c*ratio,ty+d*ratio]]});
   }
  }
  const result=[];
  for(const hit of candidates.sort((a,b)=>b.support.length-a.support.length)){
   const center=hit.corners.reduce(([x,y],p)=>[x+p[0]/4,y+p[1]/4],[0,0]);
   const radius=Math.hypot(hit.corners[0][0]-hit.corners[1][0],hit.corners[0][1]-hit.corners[1][1])*.25;
   if(result.some(other=>Math.hypot(other.center[0]-center[0],other.center[1]-center[1])<Math.min(radius,other.radius)))continue;
   result.push({ref:hit.ref,value:hit.value,count:hit.support.length,weak:hit.weak,span:hit.span,anchors:hit.support.map(m=>m.q),flat:layout(db.refs[hit.ref],hit.corners),corners:hit.corners,center,radius});
  }
  return result;
 }
 return {extract,index,locate};
})();
if(typeof module!=='undefined')module.exports=Prints;
