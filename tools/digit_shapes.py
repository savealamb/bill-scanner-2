# How the digit shapes in serial-digits.json were averaged. Kept as a record: it needs the cut-out serials
# from the UNCC photos and a list of the serials read by eye, which are not in this repository.
# digit shapes from serials checked by eye. Zones whose current reading differs from a known serial by at most two digits
# supply glyphs; at most 6 zones per bill so common bills do not dominate.
import json,sys,re,base64,collections,numpy as np
from PIL import Image
files=sys.argv[1:];T=json.load(open('work/truth.json'))
Z={m[0]:tuple(int(v) for v in m[1].split(',')[2:]) for m in re.findall(r'(upperRight|lowerLeft|upperLeft|lowerRight):\[([\d,]+)\]',open('bill-scanner/serials.js').read())}
HW,HH=10,16;W,H=21,33
norm=lambda a:(a-a.mean())/(np.linalg.norm(a-a.mean())+1e-6)
G=collections.defaultdict(list);used=collections.Counter()
rows=[json.loads(l) for f in files for l in open(f)]
cand=[]
for r in rows:
    for z,q in r['zones'].items():
        if not q:continue
        for t in T.get(r['photo'][:2],[]):
            if sum(a!=b for a,b in zip(t,q['text']))<=2 and q['score']>.62:cand.append((q['score'],r['photo'],r['i'],z,q['at'],t))
cand.sort(reverse=True)
for sc,p,i,z,at,t in cand:
    if used[t]>=6:continue
    used[t]+=1;w,h=Z[z];im=np.frombuffer(open(f'work/z4/{p}-{i}-{z}','rb').read(),np.uint8).reshape(h,w).astype(float)
    for c,(x,y) in zip(t,at):G[c].append((im,x+HW,y+HH,t))
def cut(im,x,y):
    x,y=int(round(x)),int(round(y))
    if x<HW or y<HH or x+HW+1>im.shape[1] or y+HH+1>im.shape[0]:return None
    return im[y-HH:y+HH+1,x-HW:x+HW+1]
old=json.load(open('bill-scanner/serial-digits.json'));O=np.frombuffer(base64.b64decode(old['data']),np.uint8).reshape(10,H,W).astype(float)
def corr(im,x,y,t):
    c=cut(im,x,y);return -1 if c is None else float((norm(c)*t).sum())
OUT={}
for c in '0123456789':
    t=norm(O[int(c)])
    for _ in range(4):
        # one vote per bill, so each serial's average counts equally
        by=collections.defaultdict(list)
        for im,x,y,s in G[c]:
            b=max((corr(im,x+dx,y+dy,t),x+dx,y+dy) for dx in range(-3,4) for dy in range(-3,4))
            if b[0]>.5:by[s].append(norm(cut(im,b[1],b[2])))
        if not by:break
        m=norm(sum(np.mean(v,0) for v in by.values()));t=m
        ys,xs=np.mgrid[:H,:W];
    OUT[c]=t;print(c,'glyphs',sum(map(len,by.values())),'bills',len(by))
q=b''.join(np.clip(np.round(OUT[c]*400+128),0,255).astype('uint8').tobytes() for c in '0123456789')
json.dump({'w':W,'h':H,'data':base64.b64encode(q).decode()},open('bill-scanner/serial-digits.json','w'))
S=np.concatenate([np.pad(OUT[c],2,constant_values=OUT[c].min()) for c in '0123456789'],1);S=(255*(S-S.min())/(S.max()-S.min())).astype('uint8');Image.fromarray(S).resize((S.shape[1]*6,S.shape[0]*6)).save('work/templates.png')
