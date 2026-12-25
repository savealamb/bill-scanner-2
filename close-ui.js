const CloseView=(()=>{
 const byId=id=>document.getElementById(id);
 const fmt=CashBox.formatMoney;
 const COINS=CashBox.PIECES.filter(p=>p.kind==='coin');
 const COUNT_KEYS=new Set(COINS.map(p=>p.key));
 const KEYS=['event',...COINS.map(p=>p.key),'start','sales','leave'];
 let cfg=null,started=false,planKey='',planned=null;
 const bad=Object.create(null),photos=new Map();
 const make=(tag,cls,text)=>{
  const n=document.createElement(tag);
  if(cls)n.className=cls;
  if(text!==undefined)n.textContent=text;
  return n;
 };
 // Working out the float is the one slow sum here, so it runs only when the money or the target changes.
 const planFor=(counts,target)=>{
  const key=JSON.stringify([counts,target]);
  if(key!==planKey){planned=CashBox.planFloat(counts,target);planKey=key}
  return planned;
 };
 const plainMoney=cents=>cents===0||cents===null||cents===undefined?'':(cents/100).toFixed(2);
 const lastGood=(k,box)=>{
  if(COUNT_KEYS.has(k))return box.coins&&Number.isFinite(box.coins[k])?box.coins[k]:0;
  if(k==='sales')return box.sales===null||box.sales===undefined?null:box.sales;
  if(k==='start')return Number.isFinite(box.start)?box.start:0;
  if(k==='leave')return Number.isFinite(box.leave)?box.leave:0;
  return null;
 };
 const shownValue=(k,box)=>{
  if(k==='event')return typeof box.event==='string'?box.event:'';
  if(COUNT_KEYS.has(k)){const n=lastGood(k,box);return n?String(n):''}
  return plainMoney(lastGood(k,box));
 };
 const errText=(k,box)=>{
  const last=lastGood(k,box);
  if(COUNT_KEYS.has(k))return 'Type a whole number. Still counting '+last+'.';
  if(k==='sales'&&last===null)return 'Type an amount like 12.50. Still counted as blank.';
  return 'Type an amount like 12.50. Still using '+fmt(last)+'.';
 };
 // A focused field keeps whatever the person is typing, caret included.
 const sync=(k,input,box)=>{
  if(bad[k]||document.activeElement===input)return;
  const v=shownValue(k,box);
  if(input.value!==v)input.value=v;
 };
 const onInput=(k,input)=>{
  const text=input.value;
  let val,ok,apply;
  if(k==='event'){
   val=text.slice(0,80);ok=true;
   apply=box=>{box.event=val};
  }else if(COUNT_KEYS.has(k)){
   val=CashBox.parseCount(text);ok=Number.isFinite(val);
   apply=box=>{box.coins[k]=val};
  }else{
   val=CashBox.parseMoney(text);
   if(k==='sales'){
    ok=val===null||Number.isFinite(val);
    apply=box=>{box.sales=val};
   }else{
    ok=val===null||Number.isFinite(val);
    if(val===null)val=0;
    apply=box=>{box[k]=val};
   }
  }
  if(ok){
   delete bad[k];
   if(cfg.change)cfg.change(apply);else{apply(cfg.getBox());render()}
   // change() is meant to re-render; repeat it so a caller that only saves still updates.
   render();
  }else{
   bad[k]=true;
   render();
  }
 };
 const saveCSV=()=>{
  if(!cfg)return;
  const d=new Date();
  const name='cash-count-'+d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0')+'.csv';
  const blob=new Blob([CashBox.toCSV(cfg.getBox(),{savedAt:d.toISOString()})],{type:'text/csv;charset=utf-8'});
  const url=URL.createObjectURL(blob),a=document.createElement('a');
  a.href=url;a.download=name;a.hidden=true;
  document.body.appendChild(a);a.click();a.remove();
  setTimeout(()=>URL.revokeObjectURL(url),1000);
 };
 const fillSplit=(id,countsObj,totalCents,noneText)=>{
  const rows=[];let pieces=0;
  for(const p of CashBox.PIECES){
   const n=countsObj[p.key];
   if(!n)continue;
   pieces+=n;
   const tr=make('tr');
   tr.appendChild(make('td',null,p.name));
   tr.appendChild(make('td',null,String(n)));
   tr.appendChild(make('td',null,fmt(n*p.cents)));
   rows.push(tr);
  }
  if(!rows.length){
   const tr=make('tr'),td=make('td','cv-none',noneText);
   td.colSpan=3;tr.appendChild(td);rows.push(tr);
  }
  const ft=make('tr');
  ft.appendChild(make('td',null,'Total'));
  ft.appendChild(make('td',null,String(pieces)));
  ft.appendChild(make('td',null,fmt(totalCents)));
  byId(id+'-rows').replaceChildren(...rows);
  byId(id+'-foot').replaceChildren(ft);
 };
 const paint=()=>{
  const box=cfg.getBox();
  for(const k of KEYS){
   const input=byId('close-'+k),isBad=!!bad[k];
   if(isBad)input.setAttribute('aria-invalid','true');else input.removeAttribute('aria-invalid');
   const err=byId('close-'+k+'-err');
   if(err)err.textContent=isBad?errText(k,box):'';
   sync(k,input,box);
  }
  const c=CashBox.counts(box),r=CashBox.result(box);
  for(const p of COINS)byId('close-'+p.key+'-run').textContent=fmt(c[p.key]*p.cents);
  byId('close-counted').textContent=fmt(r.counted);
  byId('close-parts').textContent='Bills '+fmt(r.notes)+' · Coins '+fmt(r.coins);
  const known=box.sales!==null&&box.sales!==undefined;
  byId('close-should-row').hidden=!known;
  if(known){
   byId('close-should').textContent=fmt(r.expected);
   const d=r.difference;
   byId('close-diff-label').textContent=d>0?'Over':d<0?'Short':'Matches';
   byId('close-diff').textContent=fmt(Math.abs(d));
  }else{
   byId('close-diff-label').textContent='Raised';
   byId('close-diff').textContent=fmt(r.taken);
  }
  byId('close-using').hidden=!KEYS.some(k=>bad[k]);
  const target=Number.isFinite(box.leave)?box.leave:0,plan=planFor(c,target);
  let msg='';
  if(plan.short)msg='There is only '+fmt(plan.leaveTotal)+' in the box, so all of it stays.';
  else if(!plan.exact)msg='The smallest amount you can leave that covers it is '+fmt(plan.leaveTotal)+'. No mix of these bills and coins makes '+fmt(target)+'.';
  const note=byId('close-plan-note');
  note.textContent=msg;note.hidden=!msg;
  fillSplit('close-leave',plan.leave,plan.leaveTotal,'Nothing stays');
  fillSplit('close-bank',plan.bank,plan.bankTotal,'Nothing to take');
  const empty=r.counted===0;
  byId('close-split').hidden=empty;
  byId('close-empty').hidden=!empty;
  byId('close-print').hidden=empty;
  byId('close-csv').hidden=empty;
 };
 const tableHead=labels=>{
  const tr=make('tr');
  for(const t of labels){
   const th=make('th',null,t);
   th.scope='col';tr.appendChild(th);
  }
  const thead=make('thead');thead.appendChild(tr);
  return thead;
 };
 const sheetSection=(cls,title)=>{
  const s=make('section',cls);
  s.appendChild(make('h2','cs-h',title));
  return s;
 };
 const paintSheet=()=>{
  const host=byId('count-sheet');
  if(!host||!cfg)return;
  const box=cfg.getBox(),c=CashBox.counts(box),r=CashBox.result(box);
  const target=Number.isFinite(box.leave)?box.leave:0,plan=planFor(c,target);
  const hs=Array.isArray(box.handfuls)?box.handfuls:[];
  const known=box.sales!==null&&box.sales!==undefined;
  const now=new Date();
  const frag=document.createDocumentFragment();

  const head=make('header','cs-head');
  head.appendChild(make('h1','cs-title','Cash count sheet'));
  const meta=make('div','cs-meta');
  const ev=make('div');
  ev.appendChild(make('span','cs-k','Event'));
  ev.appendChild(make('span','cs-v',typeof box.event==='string'&&box.event.trim()?box.event.trim():'—'));
  const when=make('div');
  when.appendChild(make('span','cs-k','Counted'));
  when.appendChild(make('span','cs-v',now.toLocaleDateString('en-US',{year:'numeric',month:'long',day:'numeric'})+' at '+now.toLocaleTimeString('en-US',{hour:'numeric',minute:'2-digit'})));
  meta.appendChild(ev);meta.appendChild(when);head.appendChild(meta);frag.appendChild(head);

  const tally=sheetSection('cs-sec cs-tally','Count by piece');
  const tt=make('table','cs-table');
  tt.appendChild(tableHead(['Piece','Count','Value','Amount']));
  const tb=make('tbody');
  let pieces=0,any=false;
  for(const p of CashBox.PIECES){
   const n=c[p.key];
   if(!n)continue;
   any=true;pieces+=n;
   const tr=make('tr');
   tr.appendChild(make('td',null,p.name));
   tr.appendChild(make('td',null,String(n)));
   tr.appendChild(make('td',null,fmt(p.cents)));
   tr.appendChild(make('td',null,fmt(n*p.cents)));
   tb.appendChild(tr);
  }
  if(!any){
   const tr=make('tr'),td=make('td','cs-none','Nothing counted');
   td.colSpan=4;tr.appendChild(td);tb.appendChild(tr);
  }
  tt.appendChild(tb);
  const tf=make('tfoot'),trf=make('tr');
  trf.appendChild(make('td',null,'Total'));
  trf.appendChild(make('td',null,String(pieces)));
  trf.appendChild(make('td',null,''));
  trf.appendChild(make('td',null,fmt(r.counted)));
  tf.appendChild(trf);tt.appendChild(tf);tally.appendChild(tt);

  const summ=sheetSection('cs-sec cs-summary','Summary');
  const st=make('table','cs-table');
  st.appendChild(tableHead(['Item','Amount']));
  const sb=make('tbody');
  const srow=(k,v)=>{
   const tr=make('tr');
   tr.appendChild(make('td',null,k));
   tr.appendChild(make('td',null,v));
   sb.appendChild(tr);
  };
  srow('Counted',fmt(r.counted));
  srow('Starting cash',fmt(r.start));
  srow('Recorded sales',known?fmt(box.sales):'Not recorded');
  if(known){
   srow('Should be',fmt(r.expected));
   const d=r.difference;
   srow(d>0?'Over':d<0?'Short':'Matches',fmt(Math.abs(d)));
  }else srow('Raised',fmt(r.taken));
  st.appendChild(sb);summ.appendChild(st);

  const top=make('div','cs-top');
  top.appendChild(tally);top.appendChild(summ);frag.appendChild(top);

  const split=make('section','cs-split');
  const col=(title,countsObj,totalCents,noneText)=>{
   const d=make('div','cs-col');
   d.appendChild(make('h2','cs-h',title));
   const t=make('table','cs-table');
   t.appendChild(tableHead(['Piece','Count','Amount']));
   const b=make('tbody');
   let n=0,rows=0;
   for(const p of CashBox.PIECES){
    const k=countsObj[p.key];
    if(!k)continue;
    rows++;n+=k;
    const tr=make('tr');
    tr.appendChild(make('td',null,p.name));
    tr.appendChild(make('td',null,String(k)));
    tr.appendChild(make('td',null,fmt(k*p.cents)));
    b.appendChild(tr);
   }
   if(!rows){
    const tr=make('tr'),td=make('td','cs-none',noneText);
    td.colSpan=3;tr.appendChild(td);b.appendChild(tr);
   }
   t.appendChild(b);
   const f=make('tfoot'),ft=make('tr');
   ft.appendChild(make('td',null,'Total'));
   ft.appendChild(make('td',null,String(n)));
   ft.appendChild(make('td',null,fmt(totalCents)));
   f.appendChild(ft);t.appendChild(f);d.appendChild(t);
   return d;
  };
  split.appendChild(col('Leave in the box',plan.leave,plan.leaveTotal,'Nothing stays'));
  split.appendChild(col('Take to the bank',plan.bank,plan.bankTotal,'Nothing to take'));
  frag.appendChild(split);

  let pmsg='';
  if(plan.short)pmsg='There is only '+fmt(plan.leaveTotal)+' in the box, so all of it stays.';
  else if(!plan.exact)pmsg='The smallest amount you can leave that covers it is '+fmt(plan.leaveTotal)+'. No mix of these bills and coins makes '+fmt(target)+'.';
  if(pmsg)frag.appendChild(make('p','cs-note',pmsg));

  if(hs.length){
   const ph=sheetSection('cs-sec cs-photos','Handful photos');
   const shots=make('div','cs-shots');
   let repeats=0,blind=0;
   hs.forEach((h,i)=>{
    const bills=h&&Array.isArray(h.bills)?h.bills:[];
    let total=0;
    for(const b of bills){
     if(!b)continue;
     if(b.repeatOf){repeats++;continue}
     if(!b.serial)blind++;
     if(typeof b.cents==='number'&&Number.isFinite(b.cents))total+=b.cents;
    }
    const fig=make('figure','cs-shot');
    let src=null,id=h&&h.id;
    if(id&&cfg.photoOf){
     if(photos.has(id))src=photos.get(id);
     else{
      try{src=cfg.photoOf(id)||null}catch{src=null}
      if(src)photos.set(id,src);
     }
    }
    if(src){
     const img=make('img');img.src=src;img.alt='Handful '+(i+1)+' photo';fig.appendChild(img);
    }else fig.appendChild(make('div','cs-noimg','No photo'));
    const cap=make('figcaption');
    cap.appendChild(make('span',null,'Handful '+(i+1)));
    cap.appendChild(make('span','cs-shot-amt',fmt(total)));
    fig.appendChild(cap);shots.appendChild(fig);
   });
   ph.appendChild(shots);
   if(repeats>0)ph.appendChild(make('p','cs-repeats',repeats===1?'1 bill was set aside as a repeat and not counted.':repeats+' bills were set aside as repeats and not counted.'));
   if(blind>0)ph.appendChild(make('p','cs-repeats',(blind===1?'1 counted bill':blind+' counted bills')+' had no readable serial, so a repeat could have been missed.'));
   frag.appendChild(ph);
  }

  const sign=make('section','cs-sign');
  for(const role of ['Counted by','Checked by']){
   const row=make('div','cs-sign-row');
   row.appendChild(make('div','cs-role',role));
   for(const f of ['Name','Signature','Date']){
    const field=make('div','cs-field cs-'+f.toLowerCase());
    field.appendChild(make('span','cs-flabel',f));
    field.appendChild(make('span','cs-fline'));
    row.appendChild(field);
   }
   sign.appendChild(row);
  }
  frag.appendChild(sign);
  host.replaceChildren(frag);
 };
 const render=()=>{
  if(!cfg)return;
  paint();paintSheet();
 };
 const init=opts=>{
  if(started)return;
  started=true;cfg=opts||{};
  // Keep the printed sheet a direct child of body so print can hide every other body child.
  const sheet=byId('count-sheet');
  if(sheet&&sheet.parentElement!==document.body)document.body.appendChild(sheet);
  for(const k of KEYS){
   const input=byId('close-'+k);
   input.addEventListener('input',()=>onInput(k,input));
   input.addEventListener('blur',()=>{if(!bad[k])sync(k,input,cfg.getBox())});
  }
  byId('close-print').addEventListener('click',()=>{
   if(!cfg)return;
   paintSheet();window.print();
  });
  byId('close-csv').addEventListener('click',saveCSV);
  for(const button of document.querySelectorAll('#close-view .cv-back'))button.addEventListener('click',()=>{if(cfg&&cfg.goCount)cfg.goCount()});
  window.addEventListener('beforeprint',()=>{if(cfg)paintSheet()});
  render();
 };
 // A new box also forgets anything mistyped for the last one.
 const reset=()=>{for(const k of KEYS)delete bad[k];render()};
 return {init,render,reset};
})();
