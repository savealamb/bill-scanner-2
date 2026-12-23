const test=require('node:test');
const assert=require('node:assert');
const {performance}=require('node:perf_hooks');
const CashBox=require('../cashbox.js');
const {PIECES,newBox,counts,total,noteTotal,coinTotal,result,planFloat,parseMoney,formatMoney,parseCount,toCSV,validate}=CashBox;

const keys=PIECES.map(p=>p.key);
const zero=()=>{const o={};for(const k of keys)o[k]=0;return o;};
const bill=(id,cents,how='read',extra={})=>Object.assign({id,cents,how,serial:null,repeatOf:null},extra);
const boxWith=o=>Object.assign(newBox(),o);

test('PIECES and newBox shape',()=>{
 assert.deepStrictEqual(PIECES.map(p=>p.key),['c1','c5','c10','c25','c50','c100','n100','n200','n500','n1000','n2000','n5000','n10000']);
 assert.deepStrictEqual(PIECES.map(p=>p.name),['1¢','5¢','10¢','25¢','50¢','$1 coin','$1','$2','$5','$10','$20','$50','$100']);
 for(let i=1;i<PIECES.length;i++)assert.ok(PIECES[i].cents>=PIECES[i-1].cents);
 assert.ok(PIECES.findIndex(p=>p.key==='c100')<PIECES.findIndex(p=>p.key==='n100'));
 assert.deepStrictEqual(newBox(),{version:1,handfuls:[],coins:{c1:0,c5:0,c10:0,c25:0,c50:0,c100:0},start:0,sales:null,leave:0,event:'',createdAt:null});
});

test('counts, totals and result',()=>{
 const box=boxWith({
  coins:{c1:2,c5:0,c10:0,c25:3,c50:0,c100:0},
  start:10000,sales:500,
  handfuls:[
   {id:'h1',at:1,bills:[bill('b1',100),bill('b2',500,'fixed'),bill('b3',200,'read',{repeatOf:'b1'})]},
   {id:'h2',at:2,bills:[bill('b4',200,'added'),bill('b5',100,'read',{repeatOf:'ghost'})]}
  ]
 });
 const c=counts(box);
 const exp=zero();exp.c1=2;exp.c25=3;exp.n100=1;exp.n500=1;exp.n200=1;
 // b5 has a dangling repeatOf at raw level, so it is still a repeat here
 assert.deepStrictEqual(c,exp);
 assert.strictEqual(total(c),2+75+100+500+200);
 assert.strictEqual(noteTotal(c),800);
 assert.strictEqual(coinTotal(c),77);
 assert.deepStrictEqual(result(box),{counted:877,notes:800,coins:77,start:10000,expected:10500,difference:877-10500,taken:877-10000});
 const noSales=result(boxWith({start:300}));
 assert.deepStrictEqual(noSales,{counted:0,notes:0,coins:0,start:300,expected:null,difference:null,taken:-300});
 assert.strictEqual(total(zero()),0);
 assert.strictEqual(total({}),0);
});

test('planFloat boundary rules, exactness and conservation',()=>{
 const empty=zero();
 let p=planFloat(empty,500);
 assert.deepStrictEqual(p.leave,empty);
 assert.deepStrictEqual(p.bank,empty);
 assert.deepStrictEqual({leaveTotal:p.leaveTotal,bankTotal:p.bankTotal,exact:p.exact,short:p.short},{leaveTotal:0,bankTotal:0,exact:false,short:true});

 let c=zero();c.n1000=1;
 p=planFloat(c,5000);
 assert.deepStrictEqual(p.leave,c);
 assert.deepStrictEqual(p.bank,zero());
 assert.deepStrictEqual({leaveTotal:p.leaveTotal,bankTotal:p.bankTotal,exact:p.exact,short:p.short},{leaveTotal:1000,bankTotal:0,exact:false,short:true});

 p=planFloat(c,1000);
 assert.strictEqual(p.exact,true);
 assert.strictEqual(p.short,false);
 assert.deepStrictEqual(p.leave,c);

 p=planFloat(c,0);
 assert.deepStrictEqual(p.leave,zero());
 assert.deepStrictEqual(p.bank,c);
 assert.strictEqual(p.exact,true);
 assert.strictEqual(p.short,false);
 assert.strictEqual(p.leaveTotal,0);
 assert.strictEqual(p.bankTotal,1000);

 // At $1 the coin is kept before the note when both tie.
 c=zero();c.c100=1;c.n100=1;
 p=planFloat(c,100);
 assert.deepStrictEqual(p.leave,Object.assign(zero(),{c100:1}));
 assert.deepStrictEqual(p.bank,Object.assign(zero(),{n100:1}));
 assert.strictEqual(p.exact,true);
 assert.strictEqual(p.short,false);

 // More pieces wins over fewer, even when the smaller pieces are coins.
 c=zero();c.c25=8;c.n200=1;
 p=planFloat(c,200);
 assert.deepStrictEqual(p.leave,Object.assign(zero(),{c25:8}));
 assert.strictEqual(p.exact,true);
});

test('planFloat matches brute-force oracle on 360 random small boxes',()=>{
 let seed=0x12345678;
 const rnd=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};
 const oracle=(c,target)=>{
  const vec=PIECES.map(p=>c[p.key]);
  let tot=0;for(let i=0;i<PIECES.length;i++)tot+=vec[i]*PIECES[i].cents;
  if(tot<=target)return {leave:vec.slice(),leaveTotal:tot,exact:tot===target,short:tot<target};
  let best=null;
  const cur=PIECES.map(()=>0);
  const rec=(i,sum,pieces)=>{
   if(i===PIECES.length){
    if(sum<target)return;
    if(!best){best={sum,pieces,vec:cur.slice()};return;}
    if(sum<best.sum){best={sum,pieces,vec:cur.slice()};return;}
    if(sum>best.sum)return;
    if(pieces>best.pieces){best={sum,pieces,vec:cur.slice()};return;}
    if(pieces<best.pieces)return;
    // Largest denomination first, fewer kept wins the tie.
    for(let k=PIECES.length-1;k>=0;k--){
     if(cur[k]!==best.vec[k]){
      if(cur[k]<best.vec[k])best={sum,pieces,vec:cur.slice()};
      return;
     }
    }
    return;
   }
   for(let n=0;n<=vec[i];n++){
    cur[i]=n;
    rec(i+1,sum+n*PIECES[i].cents,pieces+n);
   }
   cur[i]=0;
  };
  rec(0,0,0);
  return {leave:best.vec,leaveTotal:best.sum,exact:best.sum===target,short:false};
 };
 for(let testNo=0;testNo<360;testNo++){
  const c=zero();
  const idx=PIECES.map((_,i)=>i);
  for(let i=idx.length-1;i>0;i--){const j=Math.floor(rnd()*(i+1));const tmp=idx[i];idx[i]=idx[j];idx[j]=tmp;}
  const active=testNo<60?7:5;
  for(let k=0;k<active;k++)c[PIECES[idx[k]].key]=Math.floor(rnd()*3);
  const tot=total(c);
  let target=testNo%50===0?0:Math.floor(rnd()*(tot+3000));
  const got=planFloat(c,target);
  const exp=oracle(c,target);
  const gotVec=PIECES.map(p=>got.leave[p.key]);
  assert.deepStrictEqual(gotVec,exp.leave,'leave mismatch case '+testNo);
  assert.deepStrictEqual(got.bank,Object.fromEntries(PIECES.map((p,i)=>[p.key,c[p.key]-exp.leave[i]])),'bank mismatch case '+testNo);
  assert.strictEqual(got.leaveTotal,exp.leaveTotal,'leaveTotal case '+testNo);
  assert.strictEqual(got.bankTotal,tot-exp.leaveTotal,'bankTotal case '+testNo);
  assert.strictEqual(got.exact,exp.exact,'exact case '+testNo);
  assert.strictEqual(got.short,exp.short,'short case '+testNo);
  for(let i=0;i<PIECES.length;i++){
   assert.ok(Number.isInteger(got.leave[PIECES[i].key])&&got.leave[PIECES[i].key]>=0);
   assert.ok(Number.isInteger(got.bank[PIECES[i].key])&&got.bank[PIECES[i].key]>=0);
   assert.strictEqual(got.leave[PIECES[i].key]+got.bank[PIECES[i].key],c[PIECES[i].key],'conservation case '+testNo);
  }
  assert.strictEqual(got.leaveTotal+got.bankTotal,tot);
  if(tot>target){
   assert.ok(got.leaveTotal>=target);
   assert.ok(!got.short);
  }else{
   assert.strictEqual(got.leaveTotal,tot);
   assert.strictEqual(got.short,tot<target);
  }
 }
});

test('planFloat large case stays under 200 ms of CPU time',t=>{
 const c=zero();
 for(const k of keys)c[k]=500;
 // CPU time, not wall time: the check has to hold on a busy machine too.
 const started=process.cpuUsage();
 const got=planFloat(c,200000);
 const used=process.cpuUsage(started),ms=(used.user+used.system)/1000;
 t.diagnostic('large planFloat '+ms.toFixed(2)+' ms');
 assert.ok(ms<200,'large planFloat took '+ms.toFixed(2)+'ms');
 assert.ok(got.leaveTotal>=200000);
 assert.strictEqual(got.leaveTotal+got.bankTotal,total(c));
 for(const k of keys){
  assert.strictEqual(got.leave[k]+got.bank[k],500);
  assert.ok(Number.isInteger(got.leave[k])&&got.leave[k]>=0);
  assert.ok(Number.isInteger(got.bank[k])&&got.bank[k]>=0);
 }
 assert.strictEqual(got.exact,got.leaveTotal===200000);
 assert.strictEqual(got.short,got.leaveTotal<200000);
});

test('parseMoney accepts documented formats and rejects the rest',()=>{
 const ok=[
  ['12',1200],['12.5',1250],['12.50',1250],['$1,234.50',123450],
  [' 7 ',700],['.50',50],['0',0],['$.50',50],['1,234',123400],
  ['$1,000,000',100000000],['1000000.00',100000000],['0012',1200]
 ];
 for(const [text,cents] of ok)assert.strictEqual(parseMoney(text),cents,'parseMoney '+JSON.stringify(text));
 assert.strictEqual(parseMoney(''),null);
 assert.strictEqual(parseMoney('   '),null);
 const bad=['-1','-$1','1.234','12abc','1,23','1000000.01','$1,000,000.01','$','.','1,2345','12.','$$1','1 2','+1','1,23,456',',123','1.2.3',-5,null,undefined,12];
 for(const text of bad)assert.ok(Number.isNaN(parseMoney(text)),'expected NaN for '+JSON.stringify(text));
});

test('formatMoney uses U+2212 and keeps cents',()=>{
 assert.strictEqual(formatMoney(123450),'$1,234.50');
 assert.strictEqual(formatMoney(123400),'$1,234.00');
 assert.strictEqual(formatMoney(0),'$0.00');
 assert.strictEqual(formatMoney(5),'$0.05');
 assert.strictEqual(formatMoney(-300),'\u2212$3.00');
 assert.strictEqual(formatMoney(300),'$3.00');
 assert.strictEqual(formatMoney(300,{plus:true}),'+$3.00');
 assert.strictEqual(formatMoney(0,{plus:true}),'$0.00');
 assert.strictEqual(formatMoney(-300,{plus:true}),'\u2212$3.00');
 assert.strictEqual(formatMoney(123456789),'$1,234,567.89');
});

test('parseCount handles blanks and bounds',()=>{
 assert.strictEqual(parseCount(''),0);
 assert.strictEqual(parseCount('   '),0);
 assert.strictEqual(parseCount('0'),0);
 assert.strictEqual(parseCount('7'),7);
 assert.strictEqual(parseCount(' 12 '),12);
 assert.strictEqual(parseCount('100000'),100000);
 assert.strictEqual(parseCount('0012'),12);
 for(const text of ['100001','-1','-0','1.5','12abc','','12,000','+5','1e3',null,undefined,7]){
  const r=parseCount(text);
  if(text==='')assert.strictEqual(r,0);else assert.ok(Number.isNaN(r),'expected NaN for '+JSON.stringify(text));
 }
});

test('toCSV writes sections, totals, bills and CRLF',()=>{
 const box=boxWith({
  start:10000,sales:5000,leave:2000,event:'=SUM(A1)',
  coins:{c1:3,c5:0,c10:1,c25:2,c50:0,c100:0},
  handfuls:[{id:'h1',at:1,bills:[
   bill('b1',2000,'read'),
   bill('b2',2000,'fixed'),
   bill('b3',1000,'added'),
   bill('b4',2000,'read',{repeatOf:'b1'})
  ]}]
 });
 const csv=toCSV(box,{savedAt:'2026-12-23T10:00:00Z'});
 assert.ok(csv.startsWith('Section,Item,Count,Amount\r\n'));
 assert.ok(csv.endsWith('\r\n'));
 assert.ok(!/[\r\n]/.test(csv.replace(/\r\n/g,'')));
 const lines=csv.slice(0,-2).split('\r\n');
 assert.ok(lines.includes('Counted,$20,2,40.00'));
 assert.ok(lines.includes('Counted,$10,1,10.00'));
 assert.ok(lines.includes('Counted,25¢,2,0.50'));
 assert.ok(lines.includes('Counted,10¢,1,0.10'));
 assert.ok(lines.includes('Counted,1¢,3,0.03'));
 assert.ok(lines.includes('Counted,Total counted,9,50.63'));
 assert.ok(lines.includes('Summary,Starting cash,,100.00'));
 assert.ok(lines.includes('Summary,Recorded sales,,50.00'));
 assert.ok(lines.includes('Summary,Over or short,,-99.37'));
 assert.ok(lines.includes("Summary,Event,'=SUM(A1),"));
 assert.ok(lines.includes('Summary,Saved at,2026-12-23T10:00:00Z,'));
 assert.ok(lines.includes('Leave in box,$20,1,20.00'));
 assert.ok(lines.includes('Leave in box,Total,1,20.00'));
 assert.ok(lines.includes('To bank,$20,1,20.00'));
 assert.ok(lines.includes('To bank,$10,1,10.00'));
 assert.ok(lines.includes('To bank,25¢,2,0.50'));
 assert.ok(lines.includes('To bank,10¢,1,0.10'));
 assert.ok(lines.includes('To bank,1¢,3,0.03'));
 assert.ok(lines.includes('To bank,Total,8,30.63'));
 assert.ok(lines.includes('Bills,Handful 1 / $20 / read,1,20.00'));
 assert.ok(lines.includes('Bills,Handful 1 / $20 / fixed,1,20.00'));
 assert.ok(lines.includes('Bills,Handful 1 / $10 / added,1,10.00'));
 assert.ok(lines.includes('Bills,Handful 1 / $20 / read / Not counted: repeat,0,20.00'));
 assert.strictEqual(lines.filter(l=>l.includes('Not counted: repeat')).length,1);
});

test('toCSV neutralises formula-leading text but not negative numbers',()=>{
 for(const ev of ['=1+1','+cmd','-2+3','@SUM(A1)']){
  const csv=toCSV(boxWith({event:ev}));
  assert.ok(csv.includes("Summary,Event,'"+ev+','),'event '+ev);
 }
 const quoted=toCSV(boxWith({event:'=1,2'}));
 assert.ok(quoted.includes('Summary,Event,"\'=1,2",'));
 const extras=toCSV(boxWith({event:'a,b"c\nd',sales:null}));
 assert.ok(extras.includes('Summary,Event,"a,b""c\nd",'));
 assert.ok(extras.includes('Summary,Recorded sales,,\r\n'));
 assert.ok(extras.includes('Summary,Over or short,,\r\n'));
 // Negative shortfall must remain a number cell, not get an apostrophe.
 const neg=toCSV(boxWith({start:1000,sales:0,coins:{c1:500,c5:0,c10:0,c25:0,c50:0,c100:0}}));
 assert.ok(neg.includes('Summary,Over or short,,-5.00'));
 assert.ok(!neg.includes("'-5.00"));
 const c=toCSV(boxWith({event:'=1',createdAt:'ignored'}));
 assert.ok(c.includes("Summary,Event,'=1,"));
});

test('validate accepts a clean box and strips extras',()=>{
 const raw=boxWith({
  start:250,sales:null,leave:500,event:'Bingo',createdAt:'2026-12-23T00:00:00Z',
  coins:{c1:1,c5:2,c10:3,c25:4,c50:5,c100:6},
  handfuls:[{id:'h1',at:123,extra:'x',bills:[
   bill('b1',100,'read',{serial:'A123',extra:'y'}),
   bill('b2',500,'fixed',{serial:{kind:'ocr'},repeatOf:'b1'})
  ]}]
 });
 raw.extra='top';
 const v=validate(JSON.parse(JSON.stringify(raw)));
 assert.ok(v);
 assert.deepStrictEqual(Object.keys(v),['version','handfuls','coins','start','sales','leave','event','createdAt']);
 assert.deepStrictEqual(Object.keys(v.coins),['c1','c5','c10','c25','c50','c100']);
 assert.deepStrictEqual(v,{
  version:1,start:250,sales:null,leave:500,event:'Bingo',createdAt:'2026-12-23T00:00:00Z',
  coins:{c1:1,c5:2,c10:3,c25:4,c50:5,c100:6},
  handfuls:[{id:'h1',at:123,bills:[
   {id:'b1',cents:100,how:'read',serial:'A123',repeatOf:null},
   {id:'b2',cents:500,how:'fixed',serial:{kind:'ocr'},repeatOf:'b1'}
  ]}]
 });
 assert.strictEqual(validate(newBox()).version,1);
});

test('validate rejects malformed data',()=>{
 const good=boxWith({handfuls:[{id:'h1',at:1,bills:[bill('b1',100)]}]});
 const clone=()=>JSON.parse(JSON.stringify(good));
 assert.strictEqual(validate(null),null);
 assert.strictEqual(validate(undefined),null);
 assert.strictEqual(validate(42),null);
 assert.strictEqual(validate('x'),null);
 assert.strictEqual(validate([]),null);
 assert.strictEqual(validate({}),null);
 for(const patch of [
  {version:2},{version:'1'},{handfuls:{}},{handfuls:null},{coins:null},{coins:[]},{coins:{c1:1}},
  {start:-1},{start:1.5},{start:'0'},{sales:-2},{sales:1.5},{sales:'0'},{sales:false},
  {leave:-1},{leave:2.5},{event:5},{createdAt:{}},{createdAt:true}
 ]){
  assert.strictEqual(validate(Object.assign(clone(),patch)),null,JSON.stringify(patch));
 }
 const badHandfuls=[
  [null],['x'],[{id:'h1',at:1,bills:{}}],[{id:'',at:1,bills:[]}],[{id:5,at:1,bills:[]}],
  [{id:'h1',at:true,bills:[]}],[{id:'h1',bills:[]}],[{id:'h1',at:null,bills:[]}],
  [{id:'h1',at:1,bills:[null]}],[{id:'h1',at:1,bills:[{id:'b1',cents:100}]}],
  [{id:'h1',at:1,bills:[bill('',100)]}],[{id:'h1',at:1,bills:[bill(5,100)]}],
  [{id:'h1',at:1,bills:[bill('b1',50)]}],[{id:'h1',at:1,bills:[bill('b1',300)]}],
  [{id:'h1',at:1,bills:[bill('b1',10001)]}],[{id:'h1',at:1,bills:[bill('b1','100')]}],
  [{id:'h1',at:1,bills:[{id:'b1',cents:100,how:'manual',serial:null,repeatOf:null}]}],
  [{id:'h1',at:1,bills:[bill('b1',100,'read',{repeatOf:5})]}],
  [{id:'h1',at:1,bills:[bill('b1',100,'read',{repeatOf:{}})]}]
 ];
 for(const handfuls of badHandfuls){
  assert.strictEqual(validate(Object.assign(clone(),{handfuls})),null,JSON.stringify(handfuls));
 }
 for(const bad of [-1,1.5,'1',null,undefined]){
  const m=clone();m.coins.c1=bad;
  assert.strictEqual(validate(m),null,'coin '+String(bad));
 }
 for(const k of ['c1','c5','c10','c25','c50','c100']){
  const m=clone();delete m.coins[k];
  assert.strictEqual(validate(m),null,'missing '+k);
 }
 for(const k of ['handfuls','coins','start','sales','leave','event','createdAt','version']){
  const m=clone();delete m[k];
  assert.strictEqual(validate(m),null,'missing '+k);
 }
});

test('validate resolves repeats, dangling links and cycles',()=>{
 const base=o=>boxWith({handfuls:[{id:'h1',at:1,bills:o}]});
 let v=validate(base([bill('b1',100,'read',{repeatOf:'ghost'})]));
 assert.ok(v);
 assert.strictEqual(v.handfuls[0].bills[0].repeatOf,null);
 assert.strictEqual(counts(v).n100,1);

 v=validate(base([bill('b1',100),bill('b2',100,'read',{repeatOf:'b1'}),bill('b3',100,'read',{repeatOf:'b2'}),bill('b4',100,'read',{repeatOf:'b3'})]));
 assert.ok(v);
 assert.deepStrictEqual(v.handfuls[0].bills.map(b=>b.repeatOf),[null,'b1','b1','b1']);
 assert.strictEqual(counts(v).n100,1);

 v=validate(base([bill('b1',100,'read',{repeatOf:'b2'}),bill('b2',100,'read',{repeatOf:'ghost'})]));
 assert.ok(v);
 assert.deepStrictEqual(v.handfuls[0].bills.map(b=>b.repeatOf),['b2',null]);
 assert.strictEqual(counts(v).n100,1);

 v=validate(base([bill('b1',100,'read',{repeatOf:'b2'}),bill('b2',100,'read',{repeatOf:'b1'})]));
 assert.ok(v);
 assert.deepStrictEqual(v.handfuls[0].bills.map(b=>b.repeatOf),[null,null]);
 assert.strictEqual(counts(v).n100,2);

 v=validate(base([bill('b1',100,'read',{repeatOf:'b1'})]));
 assert.ok(v);
 assert.strictEqual(v.handfuls[0].bills[0].repeatOf,null);

 v=validate(base([bill('b1',100,'read',{repeatOf:'b2'}),bill('b2',100,'read',{repeatOf:'b3'}),bill('b3',100,'read',{repeatOf:'b2'}),bill('b4',100,'read',{repeatOf:'b1'}),bill('b5',100)]));
 assert.ok(v);
 assert.deepStrictEqual(v.handfuls[0].bills.map(b=>b.repeatOf),[null,null,null,null,null]);
 assert.strictEqual(counts(v).n100,5);
});
