// Second pass: views the drawings could not place are matched to views already placed.
const fs=require('fs'),P=require('../bill-scanner/prints.js'),B='bill-scanner/';const dec=s=>Buffer.from(s,'base64');
const main=JSON.parse(fs.readFileSync(B+'prints-model.json')).filter(r=>r[0]<=100);
const po={};for(let i=0;i<4;i++)Object.assign(po,JSON.parse(fs.readFileSync(`work/pose-prints-model.json-${i}.json`)));
const T0=Date.now();
for(let round=0;round<2;round++){
 const good=k=>po[k]&&po[k].n>=9,known=main.filter(r=>good(r[3]));
 const db=P.index(known,dec),ids=[...new Set(known.map(r=>r[3]))];
 const todo=[...new Set(main.map(r=>r[3]))].filter(k=>!good(k));let won=0;
 for(const k of todo){let best=null;
  for(const [value,ratio,enc,,width] of main.filter(r=>r[3]===k)){
   const b=dec(enc),W=width||280,q=[];
   for(let o=0;o+35<=b.length;o+=35)q.push({x:b[o]/255*W,y:b[o+1]/255*ratio*W,turn:b[o+2],d:new Uint8Array(b.subarray(o+3,o+35)),s:1});
   for(const h of P.locate(db,q)){const r=db.refs[h.ref];if(r.value!==value||h.count<10||best&&h.count<=best.n)continue;
    const via=po[ids[h.ref]],[A,Bb,,D]=h.corners;
    const L=[(Bb[0]-A[0])/W,(Bb[1]-A[1])/W,(D[0]-A[0])/W/r.ratio,(D[1]-A[1])/W/r.ratio,A[0]/W,A[1]/W],[a,b2,c,d,e,f]=via.m;
    best={n:h.count,face:via.face,via:ids[h.ref],value,ratio,m:[L[0]*a+L[2]*b2,L[1]*a+L[3]*b2,L[0]*c+L[2]*d,L[1]*c+L[3]*d,L[0]*e+L[2]*f+L[4],L[1]*e+L[3]*f+L[5]],span:h.span};
   }}
  if(best){po[k]=best;won++}
 }
 console.log('round',round,'todo',todo.length,'won',won,Date.now()-T0,'ms');
 if(round==1)console.log('left',Object.entries(po).filter(([k,v])=>v.value<=100&&!(v.n>=9)).map(([k,v])=>k+':$'+v.value).join(' '));
}
fs.writeFileSync('work/pose-main.json',JSON.stringify(po));
