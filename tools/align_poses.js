// Works out where every reference view sits on the official design of its value, and writes poses.json.
// Usage: node tools/align_poses.js [out.json]   (about two minutes)
// Each entry is [kind, a, b, c, d, e, f]: a design point (u, v), in bill lengths, lies at
// (a*u + c*v + e, b*u + d*v + f) in the reference. kind: 0 back, 1 front in the older layout, 2 front in the current one.
const fs=require('fs'),path=require('path'),Prints=require('../prints.js');
const read=name=>JSON.parse(fs.readFileSync(path.join(__dirname,'..',name)));
const decode=s=>Buffer.from(s,'base64');
// The first 47 faces of the main bank are the US Currency Education Program drawings.
const DESIGNS=47,NEEDED=9,LONG=.429;
const OLDER=new Set([1,3,6,8,12,14,16,22,24,26,34,36,42,44]),CURRENT=new Set([4,10,18,20,28,30,32,38,40,46]);
const main=read('prints-model.json'),known=new Map();
for(let face=0;face<DESIGNS;face++)known.set(face,{face,map:[1,0,0,1,0,0]});
const byFace=rows=>{const faces=new Map();for(const row of rows){if(!faces.has(row[3]))faces.set(row[3],[]);faces.get(row[3]).push(row)}return faces};
function place(views,db,ids,need){
 let best=null;
 for(const [value,ratio,encoded,,width] of views){
  const b=decode(encoded),query=[];
  for(let o=0;o+35<=b.length;o+=35)query.push({x:b[o]/255*width,y:b[o+1]/255*ratio*width,turn:b[o+2],d:new Uint8Array(b.subarray(o+3,o+35)),s:1});
  for(const hit of Prints.locate(db,query)){
   const ref=db.refs[hit.ref];
   if(ref.value!==value || hit.count<need || best&&hit.count<=best.count)continue;
   const via=known.get(ids[hit.ref]),[p,q,,r]=hit.corners,w=width*ref.ratio,[a,b2,c,d,e,f]=via.map;
   const L=[(q[0]-p[0])/width,(q[1]-p[1])/width,(r[0]-p[0])/w,(r[1]-p[1])/w,p[0]/width,p[1]/width];
   best={count:hit.count,face:via.face,map:[L[0]*a+L[2]*b2,L[1]*a+L[3]*b2,L[0]*c+L[2]*d,L[1]*c+L[3]*d,L[0]*e+L[2]*f+L[4],L[1]*e+L[3]*f+L[5]]};
  }
 }
 return best;
}
const pack=({face,map})=>[OLDER.has(face)?1:CURRENT.has(face)?2:0,...map.map(v=>+v.toFixed(4))];
const designs=main.filter(row=>row[3]<DESIGNS),drawn=Prints.index(designs,decode,{dense:true,keyBits:12}),drawnIds=[...byFace(designs).keys()];
// Eight close-up crops share too few marks with any one placed view. Their corners were measured instead:
// 404, 627, 628 and 666 from all three sizes of the crop matched together, the rest from development photos
// in which a placed view matched the same bill. Top left, top right, bottom right, bottom left, in crop widths.
const MEASURED={
 385:[2,[-1.255,-.599],[.976,.636],[.351,1.565],[-1.881,.329]],404:[0,[.946,.658],[-.349,1.602],[-.816,1.034],[.479,.09]],
 405:[1,[2.673,.157],[.397,.552],[.19,-.363],[2.466,-.758]],609:[2,[.599,.682],[-1.06,-.47],[-.565,-1.182],[1.093,-.029]],
 620:[2,[.491,-1.502],[1.015,.537],[.158,.626],[-.366,-1.413]],627:[2,[1.044,.313],[.343,.997],[.021,.678],[.722,-.006]],
 628:[2,[.911,.947],[-.013,.317],[.257,-.08],[1.181,.551]],666:[2,[.11,-.006],[1.052,.182],[.976,.595],[.034,.408]]};
const out={main:{},small:{},search:{}};
const faces=byFace(main.filter(row=>row[0]<=100));
for(const [id,views] of faces)if(id>=DESIGNS){const hit=place(views,drawn,drawnIds,NEEDED);if(hit)known.set(id,hit)}
// Views the drawings could not place may match a view that is already placed.
for(let round=0;round<2;round++){
 const rows=main.filter(row=>known.has(row[3])),db=Prints.index(rows,decode),ids=[...byFace(rows).keys()],found=[];
 for(const [id,views] of faces)if(!known.has(id)){const hit=place(views,db,ids,NEEDED+1);if(hit)found.push([id,hit])}
 for(const [id,hit] of found)known.set(id,hit);
}
for(const [id,hit] of [...known].sort((a,b)=>a[0]-b[0]))out.main[id]=pack(hit);
for(const [id,[kind,o,a,,d]] of Object.entries(MEASURED))if(!out.main[id])
 out.main[id]=[kind,a[0]-o[0],a[1]-o[1],(d[0]-o[0])/LONG,(d[1]-o[1])/LONG,...o].map(v=>+v.toFixed(4));
for(const [name,file] of [['small','camera-prints.json'],['search','search-model.json']])
 for(const [id,views] of byFace(read(file))){const hit=place(views,drawn,drawnIds,NEEDED);if(hit)out[name][id]=pack(hit)}
fs.writeFileSync(process.argv[2]||path.join(__dirname,'..','poses.json'),JSON.stringify(out));
console.log(Object.entries(out).map(([name,rows])=>name+' '+Object.keys(rows).length).join(', '),'placed');
