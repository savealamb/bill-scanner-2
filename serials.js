// Reads the eight digits of a US serial number from a flattened bill. Every face carries the
// same serial twice, so two readings check each other. Letters are left to the person.
const Serials=(()=>{
 // Flattened bills are 1200 px long. One digit advances about 23.5 px at that size.
 const WIDTH=1200,HEIGHT=510,PITCH=23.6;
 const CLEAR={score:.80,digit:.62,lead:.05},HIDDEN=.5,BOTH={agree:6,score:.60,lead:.04},APART={one:.55,both:.2};
 // Where the serials sit, padded for creased or slightly misplaced bills.
 const ZONES={
  upperRight:[690,56,420,190],lowerLeft:[90,280,400,160],
  upperLeft:[36,40,410,164],lowerRight:[700,276,430,160]};
 const zonesFor=kind=>kind===1?['upperRight','lowerLeft']:['upperLeft','lowerRight'];
 let glyphs=null,letters=null,small=null,gw=0,gh=0;
 function normal(a){
  let m=0;for(const v of a)m+=v;m/=a.length;
  let n=0;const out=new Float32Array(a.length);
  for(let i=0;i<a.length;i++){out[i]=a[i]-m;n+=out[i]*out[i]}
  n=Math.sqrt(n)||1;for(let i=0;i<out.length;i++)out[i]/=n;return out;
 }
 function load({w,h,data,shapes},decode){
  const raw=decode(data);gw=w;gh=h;
  glyphs=Array.from({length:10},(_,d)=>normal(raw.subarray(d*w*h,(d+1)*w*h)));
  const marks=decode(shapes);
  letters=Array.from({length:marks.length/(w*h)},(_,d)=>normal(marks.subarray(d*w*h,(d+1)*w*h)));
  // Half-size copies find the row; full-size ones read it.
  const sw=w>>1,sh=h>>1;
  small={w:sw,h:sh,t:glyphs.map(g=>{
   const s=new Float32Array(sw*sh);
   for(let y=0;y<sh;y++)for(let x=0;x<sw;x++)s[y*sw+x]=g[2*y*w+2*x]+g[2*y*w+2*x+1]+g[(2*y+1)*w+2*x]+g[(2*y+1)*w+2*x+1];
   return normal(s);
  })};
 }
 function halve({w,h,data}){
  const sw=w>>1,sh=h>>1,out=new Float32Array(sw*sh);
  for(let y=0;y<sh;y++)for(let x=0;x<sw;x++){const o=2*y*w+2*x;out[y*sw+x]=(data[o]+data[o+1]+data[o+w]+data[o+w+1])/4}
  return {w:sw,h:sh,data:out};
 }
 // Correlation of a patch with each digit. Returns the patch contrast, so blank paper is ignored.
 function compare(img,x,y,w,h,shapes,out){
  const {data}=img,W=img.w,n=w*h;let sum=0,sq=0;
  for(let j=0;j<h;j++)for(let o=(y+j)*W+x,e=o+w;o<e;o++){const v=data[o];sum+=v;sq+=v*v}
  const dev=Math.sqrt(Math.max(0,sq-sum*sum/n));
  if(dev<4*Math.sqrt(n)){out.fill(0);return 0}
  for(let d=0;d<shapes.length;d++){
   const t=shapes[d];let s=0;
   for(let j=0,k=0;j<h;j++)for(let o=(y+j)*W+x,e=o+w;o<e;o++,k++)s+=data[o]*t[k];
   out[d]=s/dev;
  }
  return dev/Math.sqrt(n);
 }
 // Best chain of eight digits: even steps along a baseline that may slope or bend a little.
 function findRow(img){
  const {w,h}=small,W=img.w-w,H=img.h-h;if(W<8*11||H<1)return null;
  const best=new Float32Array(W*H),scores=new Float32Array(10);
  for(let y=0;y<H;y++)for(let x=0;x<W;x++){
   compare(img,x,y,w,h,small.t,scores);
   let m=0;for(let d=0;d<10;d++)if(scores[d]>m)m=scores[d];
   best[y*W+x]=m;
  }
  let row=best.slice();const from=[];
  for(let k=1;k<8;k++){
   const next=new Float32Array(W*H).fill(-1),back=new Int32Array(W*H).fill(-1);
   for(let dx=10;dx<=14;dx++)for(let dy=-2;dy<=2;dy++){
    const cost=.045*Math.abs(dx-PITCH/2)+.03*Math.abs(dy),shift=dy*W+dx;
    for(let y=Math.max(0,dy),last=Math.min(H,H+dy);y<last;y++)for(let i=y*W+dx,e=y*W+W;i<e;i++){
     const v=row[i-shift]-cost;if(v>next[i]){next[i]=v;back[i]=i-shift}
    }
   }
   for(let i=0;i<next.length;i++)if(back[i]>=0)next[i]+=best[i];
   from.push(back);row=next;
  }
  let end=0;for(let i=1;i<row.length;i++)if(row[i]>row[end])end=i;
  if(row[end]<8*.45)return null;
  const path=[end];for(let k=6;k>=0;k--)path.unshift(from[k][path[0]]);
  return path.map(i=>[2*(i%W),2*(i/W|0)]);
 }
 // Settle one digit near an expected spot.
 function settle(img,x0,y0,reach){
  const scores=new Float32Array(10),top=new Float32Array(10);let peak=0,at=[x0,y0];
  for(let y=Math.max(0,y0-reach);y<=Math.min(img.h-gh,y0+reach);y++)for(let x=Math.max(0,x0-reach);x<=Math.min(img.w-gw,x0+reach);x++){
   compare(img,x,y,gw,gh,glyphs,scores);
   for(let d=0;d<10;d++){if(scores[d]>top[d])top[d]=scores[d];if(scores[d]>peak){peak=scores[d];at=[x,y]}}
  }
  const order=[0,1,2,3,4,5,6,7,8,9].sort((a,b)=>top[b]-top[a]);
  return {digit:order[0],score:top[order[0]],lead:top[order[0]]-top[order[1]],scores:Array.from(top),at};
 }
 // How much more a spot looks like a serial's letter than like the digit read there.
 function lettered(img,{at:[x0,y0],score}){
  const scores=new Float32Array(letters.length);let top=0;
  for(let y=Math.max(0,y0-2);y<=Math.min(img.h-gh,y0+2);y++)for(let x=Math.max(0,x0-4);x<=Math.min(img.w-gw,x0+4);x++){
   compare(img,x,y,gw,gh,letters,scores);for(const s of scores)if(s>top)top=s;
  }
  return Math.max(0,top-score);
 }
 // Read one zone. Each digit keeps its score and its lead over the runner-up.
 function readZone(img){
  const row=findRow(halve(img));if(!row)return null;
  let digits=row.map(([x,y])=>settle(img,x,y,3));
  // A letter beside the number can pass for a digit: J for 3, D for 0. Letters have their own
  // shapes and stand further off, so slide the window by one when that fits better.
  const next=(from,to)=>{
   const x=2*to.at[0]-from.at[0],y=2*to.at[1]-from.at[1];
   return x<0||x>img.w-gw||y<-3||y>img.h-gh+3?null:settle(img,x,Math.max(0,Math.min(img.h-gh,y)),4);
  };
  // Uneven steps and letter-like ends count against a window.
  const cost=ds=>{
   const gaps=ds.slice(1).map((d,i)=>d.at[0]-ds[i].at[0]),mid=gaps.slice().sort((a,b)=>a-b)[3];
   return gaps.reduce((sum,g)=>sum+.06*Math.max(0,Math.abs(g-mid)-1),0)+3*lettered(img,ds[0])+3*lettered(img,ds[7]);
  };
  // The digit at the dropped end may have settled on a letter, so its neighbours set the course.
  const slide=ds=>{
   const [p,q]=[ds[5],ds[6]],redo=next(p,q);if(!redo)return null;
   const extra=next(q,redo);return extra&&[...ds.slice(1,7),redo,extra];
  };
  const before=slide(digits.slice().reverse()),after=slide(digits),options=[digits];
  if(before)options.push(before.reverse());
  if(after)options.push(after);
  const ranked=options.map(ds=>{const c=cost(ds);return {digits:ds,cost:c,quality:8*mean(ds)+least(ds)-c}});
  // The found row wins unless a neighbour is clearly better.
  ranked[0].quality+=.02;ranked.sort((a,b)=>b.quality-a.quality);
  const best=ranked[0].digits;
  return {text:best.map(d=>d.digit).join(''),digits:best,score:mean(best),options:ranked};
 }
 const least=ds=>Math.min(...ds.map(d=>d.score));
 const mean=ds=>ds.reduce((s,d)=>s+d.score,0)/8;
 // Lay the two copies over each other: each digit is the one both copies support best, and each
 // copy may be off by one place. Digits that only one copy shows clearly still count.
 function fuse(a,b){
  let best=null;const totals=new Map();
  for(const p of a.options)for(const q of b.options){
   const digits=p.digits.map((u,i)=>{
    const v=q.digits[i];
    // Where something covers one copy, the other speaks alone.
    const one=u.score<HIDDEN&&v.score>CLEAR.digit?v:v.score<HIDDEN&&u.score>CLEAR.digit?u:null;
    const sums=one?one.scores:u.scores.map((s,d)=>(s+v.scores[d])/2);
    let top=0,second=-1;for(let d=1;d<10;d++)if(sums[d]>sums[top]){second=top;top=d}else if(second<0||sums[d]>sums[second])second=d;
    return {digit:top,score:sums[top],lead:sums[top]-sums[second],same:(u.digit===top)+(v.digit===top)};
   });
   const total=8*mean(digits)+2*least(digits)-p.cost-q.cost;
   const text=digits.map(d=>d.digit).join('');totals.set(text,Math.max(total,totals.get(text)??-Infinity));
   if(!best||total>best.total)best={total,text,digits,a:p,b:q};
  }
  totals.delete(best.text);
  const {digits}=best;
  return {text:best.text,margin:best.total-Math.max(...totals.values()),score:mean(digits),lead:Math.min(...digits.map(d=>d.lead)),
   agree:digits.filter(d=>d.same===2).length,a:best.a,b:best.b,digits};
 }
 // A reading is trusted when both copies support it, or when one copy is clear by itself.
 // Either way the same row read one place over must fit worse by a margin, or a letter may have passed for a digit.
 const margin=z=>z.options[0].quality-Math.max(...z.options.filter(o=>o.digits.map(d=>d.digit).join('')!==z.text).map(o=>o.quality));
 const clear=z=>z&&margin(z)>=APART.one&&z.score>=CLEAR.score&&least(z.digits)>=CLEAR.digit&&Math.min(...z.digits.map(d=>d.lead))>=CLEAR.lead;
 function decide(a,b){
  if(a&&b){
   const both=fuse(a,b);
   if(both.agree>=BOTH.agree&&both.score>=BOTH.score&&both.lead>=BOTH.lead&&both.margin>=APART.both){
    const [zone,used]=a.score>=b.score?[a,both.a]:[b,both.b];
    return {...zone,text:both.text,digits:used.digits,score:both.score,margin:both.margin,both:true};
   }
  }
  const good=[a,b].filter(clear);
  if(good.length===2&&a.text!==b.text)return null; // Two clear copies that disagree cannot both be this bill's serial.
  return good.length?{...good[0],margin:margin(good[0]),both:false}:null;
 }
 // A copy's possible rows as text: two characters for each of the ten digit scores in each of the eight places.
 const trace=z=>z.options.map(o=>o.digits.flatMap(d=>d.scores.map(v=>String(Math.max(0,Math.min(99,Math.round(100*v)))).padStart(2,'0'))).join(''));
 // How well a known serial explains an unclear row. fit: how strongly its digits show. gap: how much better
 // the best eight digits would do. A match is only ever a reason to ask.
 function resemble(faint,text){
  let best=null;
  for(const row of faint||[]){
   if(typeof row!=='string'||row.length!==160)continue;
   let fit=0,gap=0,worst=0;
   for(let i=0;i<8;i++){
    const v=Array.from({length:10},(_,d)=>+row.substr(20*i+2*d,2)/100),mine=v[+text[i]],off=Math.max(...v)-mine;
    fit+=mine/8;gap+=off/8;worst=Math.max(worst,off);
   }
   if(!best||fit-gap>best.fit-best.gap)best={fit,gap,worst};
  }
  return best;
 }
 // Flatten the two serial areas of one bill from the full-size photo and read them.
 function readBill(hit,source,viewWidth,makeCanvas){
  if(!hit.flat?.kind||hit.mirrored||!(hit.accepted||hit.tentative))return null;
  const f=source.width/viewWidth,[a,b,,d]=hit.flat.corners;
  const ux=f*(b[0]-a[0])/WIDTH,uy=f*(b[1]-a[1])/WIDTH,vx=f*(d[0]-a[0])/HEIGHT,vy=f*(d[1]-a[1])/HEIGHT;
  const det=ux*vy-uy*vx;if(!(det>0))return null;
  const zones=zonesFor(hit.flat.kind).map(name=>{
   const [x,y,w,h]=ZONES[name],canvas=makeCanvas();canvas.width=w;canvas.height=h;
   const layer=canvas.getContext('2d',{willReadFrequently:true});
   layer.setTransform(vy/det,-uy/det,-vx/det,ux/det,
    -(vy*a[0]-vx*a[1])*f/det-x,-(ux*a[1]-uy*a[0])*f/det-y);
   layer.imageSmoothingQuality='high';layer.drawImage(source,0,0);
   const rgba=layer.getImageData(0,0,w,h).data,data=new Uint8Array(w*h);
   for(let i=0;i<data.length;i++)data[i]=(77*rgba[4*i]+150*rgba[4*i+1]+29*rgba[4*i+2])>>8;
   const zone=readZone({w,h,data});if(zone)zone.layer=layer;return zone;
  });
  // Keep a picture of the whole serial, letters included, for the person to compare.
  const strip=({digits,layer})=>{
   const xs=digits.map(q=>q.at[0]),ys=digits.map(q=>q.at[1]);
   const x0=Math.max(0,Math.min(...xs)-66),y0=Math.max(0,Math.min(...ys)-7);
   const w=Math.min(layer.canvas.width,Math.max(...xs)+gw+40)-x0,h=Math.min(layer.canvas.height,Math.max(...ys)+gh+7)-y0;
   return layer.getImageData(x0,y0,w,h);
  };
  const read=decide(...zones);
  if(read)return {text:read.text,both:read.both,score:read.score,margin:read.margin,picture:strip(read)};
  // Not clear enough to read, but perhaps enough to recognise a serial that is already known.
  const best=zones.filter(Boolean).sort((a,b)=>b.score-a.score)[0];
  return best?{text:null,faint:zones.filter(Boolean).flatMap(trace),picture:strip(best)}:null;
 }
 return {decide,fuse,resemble,readBill,WIDTH,HEIGHT,ZONES,zonesFor,load,readZone};
})();
if(typeof module!=='undefined')module.exports=Serials;
