const CashBox=(()=>{
 const PIECES=[
  {key:'c1',cents:1,kind:'coin',name:'1¢'},
  {key:'c5',cents:5,kind:'coin',name:'5¢'},
  {key:'c10',cents:10,kind:'coin',name:'10¢'},
  {key:'c25',cents:25,kind:'coin',name:'25¢'},
  {key:'c50',cents:50,kind:'coin',name:'50¢'},
  {key:'c100',cents:100,kind:'coin',name:'$1 coin'},
  {key:'n100',cents:100,kind:'note',name:'$1'},
  {key:'n200',cents:200,kind:'note',name:'$2'},
  {key:'n500',cents:500,kind:'note',name:'$5'},
  {key:'n1000',cents:1000,kind:'note',name:'$10'},
  {key:'n2000',cents:2000,kind:'note',name:'$20'},
  {key:'n5000',cents:5000,kind:'note',name:'$50'},
  {key:'n10000',cents:10000,kind:'note',name:'$100'}
 ];
 const NOTE_KEY=Object.create(null);
 const NOTE_NAME=Object.create(null);
 for(const p of PIECES)if(p.kind==='note'){NOTE_KEY[p.cents]=p.key;NOTE_NAME[p.cents]=p.name;}
 const COIN_KEYS=PIECES.filter(p=>p.kind==='coin').map(p=>p.key);

 const zeroCounts=()=>{
  const o={};
  for(const p of PIECES)o[p.key]=0;
  return o;
 };
 const NEG=-0x3fffffff;
 const dpStep=(dp,ndp,v,c,newMax,qj,qv)=>{
  if(c>=Math.floor(newMax/v)){
   // Window never expires: one running best replaces the deque.
   for(let r=0;r<v&&r<=newMax;r++){
    const maxI=Math.floor((newMax-r)/v);
    let best=NEG,i=0,s=r;
    while(i<=maxI){
     const pv=dp[s];
     if(pv!==NEG){
      const val=pv-i;
      if(val>best)best=val;
     }
     if(best!==NEG)ndp[s]=i+best;
     i++;s+=v;
    }
   }
   return;
  }
  for(let r=0;r<v&&r<=newMax;r++){
   const maxI=Math.floor((newMax-r)/v);
   let head=0,tail=0,i=0,s=r;
   while(i<=maxI){
    while(head!==tail&&qj[head]<i-c)head++;
    const pv=dp[s];
    if(pv!==NEG){
     // Best prev is max(pieces - index); ties prefer larger index = fewer of this piece.
     const val=pv-i;
     while(head!==tail&&qv[tail-1]<=val)tail--;
     qj[tail]=i;qv[tail]=val;tail++;
    }
    if(head!==tail)ndp[s]=i+qv[head];
    i++;s+=v;
   }
  }
 };

 const newBox=()=>({version:1,handfuls:[],coins:{c1:0,c5:0,c10:0,c25:0,c50:0,c100:0},start:0,sales:null,leave:0,event:'',createdAt:null});

 const counts=box=>{
  const out=zeroCounts();
  const coins=box&&box.coins;
  if(coins)for(const k of COIN_KEYS){
   const n=coins[k];
   if(typeof n==='number'&&isFinite(n))out[k]+=Math.trunc(n);
  }
  const hs=box&&Array.isArray(box.handfuls)?box.handfuls:[];
  for(const h of hs){
   if(!h||!Array.isArray(h.bills))continue;
   for(const b of h.bills){
    // repeats stay in the record for the audit trail but never add to the count
    if(!b||b.repeatOf)continue;
    const key=typeof b.cents==='number'?NOTE_KEY[b.cents]:null;
    if(key)out[key]++;
   }
  }
  return out;
 };

 const sum=(c,kind)=>{
  let t=0;
  for(const p of PIECES){
   if(kind&&p.kind!==kind)continue;
   const n=c?c[p.key]:0;
   if(typeof n==='number'&&isFinite(n))t+=n*p.cents;
  }
  return t;
 };
 const total=c=>sum(c);
 const noteTotal=c=>sum(c,'note');
 const coinTotal=c=>sum(c,'coin');

 const result=box=>{
  const c=counts(box);
  const counted=total(c),notes=noteTotal(c),coins=coinTotal(c);
  const start=box&&Number.isFinite(box.start)?box.start:0;
  const sales=box&&box.sales!==null&&box.sales!==undefined?box.sales:null;
  const expected=sales===null?null:start+sales;
  const difference=sales===null?null:counted-expected;
  return {counted,notes,coins,start,expected,difference,taken:counted-start};
 };

 const planFloat=(countsObj,target)=>{
  target=Math.max(0,Math.floor(Number(target)||0));
  const have=zeroCounts();
  for(const p of PIECES){
   const n=countsObj?countsObj[p.key]:0;
   have[p.key]=typeof n==='number'&&isFinite(n)&&n>0?Math.floor(n):0;
  }
  let boxTotal=0;
  for(const p of PIECES)boxTotal+=have[p.key]*p.cents;
  if(boxTotal<=target){
   return {leave:have,bank:zeroCounts(),leaveTotal:boxTotal,bankTotal:0,exact:boxTotal===target,short:boxTotal<target};
  }
  // Any inclusion-minimal selection >= target is below target + the largest piece,
  // so a bounded-knapsack window of that width is enough.
  const U=Math.min(boxTotal,target+10000);
  let dp=new Int32Array(U+1);dp.fill(NEG);dp[0]=0;
  const startDp=dp;
  // Ascending order makes each new (largest so far) piece the highest tie priority.
  const order=PIECES.filter(p=>have[p.key]>0);
  const dps=[];
  let maxReach=0;
  for(const p of order){
   const v=p.cents,c=have[p.key];
   const ndp=new Int32Array(U+1);ndp.fill(NEG);
   const newMax=Math.min(U,maxReach+c*v);
   const qn=Math.floor(newMax/v)+2,qj=new Int32Array(qn),qv=new Int32Array(qn);
   dpStep(dp,ndp,v,c,newMax,qj,qv);
   dp=ndp;dps.push(dp);maxReach=newMax;
  }
  let best=-1;
  for(let s=target;s<=U&&s<=maxReach;s++)if(dp[s]!==NEG){best=s;break;}
  const leave=zeroCounts();
  let s=best;
  // Recover the smallest k that matched each optimum, which is the tie-break winner.
  for(let t=order.length-1;t>=0;t--){
   const p=order[t],v=p.cents,c=have[p.key];
   const prev=t===0?startDp:dps[t-1],cur=dps[t];
   const maxK=Math.min(c,Math.floor(s/v));
   let pick=0;
   for(let k=0;k<=maxK;k++){
    const pv=prev[s-k*v];
    if(pv!==NEG&&pv+k===cur[s]){pick=k;break;}
   }
   leave[p.key]=pick;
   s-=pick*v;
  }
  const bank=zeroCounts();
  for(const p of PIECES)bank[p.key]=have[p.key]-leave[p.key];
  return {leave,bank,leaveTotal:best,bankTotal:boxTotal-best,exact:best===target,short:best<target};
 };

 const parseMoney=text=>{
  if(typeof text!=='string')return NaN;
  let s=text.trim();
  if(s==='')return null;
  if(s[0]==='$')s=s.slice(1);
  if(s==='')return NaN;
  if(!/^\.\d{1,2}$/.test(s)&&!/^(?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d{1,2})?$/.test(s))return NaN;
  const dot=s.indexOf('.');
  const ip=(dot===-1?s:s.slice(0,dot)).replace(/,/g,'');
  const fp=dot===-1?'':s.slice(dot+1);
  if(ip.length>20)return NaN;
  const dollars=ip===''?0:Number(ip);
  const cents=dollars*100+Number((fp+'00').slice(0,2));
  if(!Number.isFinite(cents)||cents>100000000)return NaN;
  return cents;
 };

 const formatMoney=(cents,opts)=>{
  const plus=!!(opts&&opts.plus);
  const neg=cents<0,a=Math.abs(cents);
  const d=Math.floor(a/100),r=a%100;
  const ds=String(d).replace(/\B(?=(\d{3})+(?!\d))/g,',');
  const sign=neg?'\u2212':(plus&&cents>0?'+':'');
  return sign+'$'+ds+'.'+String(r).padStart(2,'0');
 };

 const parseCount=text=>{
  if(typeof text!=='string')return NaN;
  const s=text.trim();
  if(s==='')return 0;
  if(!/^\d+$/.test(s))return NaN;
  const n=Number(s);
  if(!Number.isSafeInteger(n)||n>100000)return NaN;
  return n;
 };

 const plain=c=>{
  const a=Math.abs(c);
  return (c<0?'-':'')+Math.floor(a/100)+'.'+String(a%100).padStart(2,'0');
 };
 const csvEsc=s=>{
  s=String(s);
  return /[",\r\n]/.test(s)?'"'+s.replace(/"/g,'""')+'"':s;
 };
 // Formula-leading user text must not execute when the sheet is opened.
 const csvText=v=>{
  let s=v===null||v===undefined?'':String(v);
  if(/^[=+\-@]/.test(s))s="'"+s;
  return csvEsc(s);
 };
 const csvCount=v=>typeof v==='number'?String(v):csvText(v);
 const csvAmount=v=>v===null||v===undefined||v===''?'':csvEsc(String(v));

 const toCSV=(box,opts)=>{
  const savedAt=opts?opts.savedAt:undefined;
  const b=box||newBox();
  const c=counts(b),r=result(b);
  const plan=planFloat(c,Number.isFinite(b.leave)?b.leave:0);
  const lines=['Section,Item,Count,Amount'];
  const add=(sec,item,count,amount)=>{
   lines.push([csvText(sec),csvText(item),csvCount(count),csvAmount(amount)].join(','));
  };
  for(const p of PIECES){
   const n=c[p.key];
   if(n>0)add('Counted',p.name,n,plain(n*p.cents));
  }
  let pieceCount=0;
  for(const p of PIECES)pieceCount+=c[p.key];
  add('Counted','Total counted',pieceCount,plain(r.counted));
  add('Summary','Starting cash','',plain(r.start));
  add('Summary','Recorded sales','',b.sales===null||b.sales===undefined?'':plain(b.sales));
  add('Summary','Over or short','',r.difference===null?'':plain(r.difference));
  add('Summary','Event',b.event===null||b.event===undefined?'':b.event,'');
  if(savedAt!==null&&savedAt!==undefined)add('Summary','Saved at',savedAt,'');
  let leaveCount=0;
  for(const p of PIECES){
   const n=plan.leave[p.key];
   if(n>0){add('Leave in box',p.name,n,plain(n*p.cents));leaveCount+=n;}
  }
  add('Leave in box','Total',leaveCount,plain(plan.leaveTotal));
  let bankCount=0;
  for(const p of PIECES){
   const n=plan.bank[p.key];
   if(n>0){add('To bank',p.name,n,plain(n*p.cents));bankCount+=n;}
  }
  add('To bank','Total',bankCount,plain(plan.bankTotal));
  const hs=Array.isArray(b.handfuls)?b.handfuls:[];
  for(let i=0;i<hs.length;i++){
   const h=hs[i];
   const bills=h&&Array.isArray(h.bills)?h.bills:[];
   for(const bill of bills){
    const name=NOTE_NAME[bill.cents]||formatMoney(bill.cents);
    const rep=!!bill.repeatOf;
    const desc='Handful '+(i+1)+' / '+name+' / '+bill.how+(rep?' / Not counted: repeat':'');
    add('Bills',desc,rep?0:1,plain(bill.cents));
   }
  }
  return lines.join('\r\n')+'\r\n';
 };

 const validCount=n=>Number.isSafeInteger(n)&&n>=0;

 const validate=data=>{
  if(!data||typeof data!=='object'||Array.isArray(data)||data.version!==1)return null;
  if(!Array.isArray(data.handfuls))return null;
  if(!data.coins||typeof data.coins!=='object'||Array.isArray(data.coins))return null;
  const coins={};
  for(const k of COIN_KEYS){
   const n=data.coins[k];
   if(!validCount(n))return null;
   coins[k]=n;
  }
  if(!validCount(data.start)||!validCount(data.leave))return null;
  if(data.sales!==null&&!validCount(data.sales))return null;
  if(typeof data.event!=='string')return null;
  const createdOk=data.createdAt===null||typeof data.createdAt==='string'||(typeof data.createdAt==='number'&&Number.isFinite(data.createdAt));
  if(!createdOk)return null;
  const handfuls=[],all=[];
  for(const h of data.handfuls){
   if(!h||typeof h!=='object'||Array.isArray(h))return null;
   if(typeof h.id!=='string'||!h.id)return null;
   const atOk=(typeof h.at==='number'&&Number.isFinite(h.at))||typeof h.at==='string';
   if(!atOk)return null;
   if(!Array.isArray(h.bills))return null;
   const bills=[];
   for(const b of h.bills){
    if(!b||typeof b!=='object'||Array.isArray(b))return null;
    if(typeof b.id!=='string'||!b.id)return null;
    if(typeof b.cents!=='number'||!NOTE_KEY[b.cents])return null;
    if(b.how!=='read'&&b.how!=='fixed'&&b.how!=='added')return null;
    const repeatOf=b.repeatOf===undefined?null:b.repeatOf;
    if(repeatOf!==null&&typeof repeatOf!=='string')return null;
    const bill={id:b.id,cents:b.cents,how:b.how,serial:b.serial===undefined?null:b.serial,repeatOf};
    // What little could be seen of an unread serial, kept to compare with later photos.
    if(b.faint&&Array.isArray(b.faint.rows)&&b.faint.rows.every(r=>/^\d{160}$/.test(r))&&typeof b.faint.picture==='string'&&b.faint.picture.startsWith('data:image/jpeg;base64,'))
     bill.faint={rows:b.faint.rows,picture:b.faint.picture};
    bills.push(bill);all.push(bill);
   }
   const handful={id:h.id,at:h.at,bills};
   // Old saves and ordinary photos have no sample index.
   if(Number.isSafeInteger(h.sampleIndex)&&h.sampleIndex>=0)handful.sampleIndex=h.sampleIndex;
   handfuls.push(handful);
  }
  const byId=new Map();
  for(const b of all)if(!byId.has(b.id))byId.set(b.id,b);
  // Resolve against the original links so the order of bills cannot change the outcome.
  const ref=new Map();
  for(const b of all){
   const target=b.repeatOf!==null?byId.get(b.repeatOf):null;
   ref.set(b,target||null);
   if(!target)b.repeatOf=null;
  }
  for(const start of all){
   if(ref.get(start)===null)continue;
   const path=[],seen=new Set();
   let cur=start,orig=null,cyc=false;
   while(true){
    if(seen.has(cur)){cyc=true;break;}
    seen.add(cur);path.push(cur);
    const next=ref.get(cur);
    if(!next){orig=cur;break;}
    cur=next;
   }
   if(cyc)for(const b of path)b.repeatOf=null;
   else for(const b of path)if(b!==orig)b.repeatOf=orig.id;
  }
  return {version:1,handfuls,coins,start:data.start,sales:data.sales,leave:data.leave,event:data.event,createdAt:data.createdAt};
 };

 return {PIECES,newBox,counts,total,noteTotal,coinTotal,result,planFloat,parseMoney,formatMoney,parseCount,toCSV,validate};
})();
if(typeof module!=='undefined')module.exports=CashBox;
