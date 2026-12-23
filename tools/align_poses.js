// Align every reference view to the official design of the same value.
const fs=require('fs'),P=require('../bill-scanner/prints.js'),B='bill-scanner/';
const dec=s=>Buffer.from(s,'base64');
const main=JSON.parse(fs.readFileSync(B+'prints-model.json'));
const off=main.filter(r=>r[3]<47);
const db=P.index(off,dec,{dense:true,keyBits:12});
const canon=[...new Set(off.map(r=>r[3]))]; // db.refs order
const [,,name,shard,of]=process.argv;
const bank=JSON.parse(fs.readFileSync(B+name));const rows=Array.isArray(bank)?bank:bank.prints||bank.rows;
const by=new Map();rows.forEach((r,i)=>{const k=r[3]===undefined?'v'+i:r[3];if(!by.has(k))by.set(k,[]);by.get(k).push(r)});
console.error(name,rows.length,'views',by.size,'faces');
const out={};let t=Date.now(),n=0;
for(const [k,views] of by){if(n++%of!=shard)continue;
 let best=null;
 for(const [value,ratio,enc,,width] of views){
  const b=dec(enc),W=width||280,q=[];
  for(let o=0;o+35<=b.length;o+=35)q.push({x:b[o]/255*W,y:b[o+1]/255*ratio*W,turn:b[o+2],d:new Uint8Array(b.subarray(o+3,o+35)),s:1});
  for(const h of P.locate(db,q)){
   if(db.refs[h.ref].value!==value)continue;
   if(best&&h.count<=best.n)continue;
   const cr=db.refs[h.ref].ratio,[A,Bb,,D]=h.corners,x=(Bb[0]-A[0])/W,y=(Bb[1]-A[1])/W;
   best={n:h.count,face:canon[h.ref],value,ratio,m:[x,y,(D[0]-A[0])/W/cr,(D[1]-A[1])/W/cr,A[0]/W,A[1]/W],span:h.span};
  }
 }
 out[k]=best||{n:0,value:views[0][0]};
}
fs.writeFileSync(`work/pose-${name}-${shard}.json`,JSON.stringify(out));
const v=Object.values(out);console.log(name,shard,v.length,'none',v.filter(x=>!x.n).length,'>=8',v.filter(x=>x.n>=8).length,'>=12',v.filter(x=>x.n>=12).length,'>=20',v.filter(x=>x.n>=20).length,Date.now()-t,'ms');
