# How the letter shapes in serial-digits.json were averaged. Kept as a record, like digit_shapes.py.
# letter shapes beside the digits, from the same hand-checked serials. Adds "letters" to serial-digits.json
import json,re,glob,base64,collections,numpy as np
from PIL import Image
L="L61930078A J70676617B B07806841F L16885877J K91938425B J09838193A B75450816B D16274786D J32532297C E94057864E L55191428I E98515309A E01056538B L74473164V L71416469Q E63048819B E04192722B A27859434A E57712241C E23620122A F12043319H C21113487E B73065895C D07671001B K91761900B G80202096D A11013120A E04484477B F87540757B B88726899I E51789582B F42283921A E17431139C E27606412C E27145631A D11420504A F05376343C L15799854A F90853557B B45944977A L54535704C B17573577B I45569025A F30817661B".split()
M={x[1:9]:(x[0],x[9]) for x in L}
Z={m[0]:tuple(int(v) for v in m[1].split(',')[2:]) for m in re.findall(r'(upperRight|lowerLeft|upperLeft|lowerRight):\[([\d,]+)\]',open('bill-scanner/serials.js').read())}
HW,HH=10,16;W,H=21,33;norm=lambda a:(a-a.mean())/(np.linalg.norm(a-a.mean())+1e-6)
def cut(im,x,y):
    x,y=int(round(x)),int(round(y))
    return None if x<HW or y<HH or x+HW+1>im.shape[1] or y+HH+1>im.shape[0] else im[y-HH:y+HH+1,x-HW:x+HW+1]
G=collections.defaultdict(list);n=collections.Counter()
for f in sorted(glob.glob('work/r6-*.jsonl')):
    for l in open(f):
        r=json.loads(l)
        for z,q in r['zones'].items():
            if not q or q['text'] not in M or q['score']<.68 or n[q['text']]>=6:continue
            n[q['text']]+=1;w,h=Z[z];im=np.frombuffer(open(f"work/z4/{r['photo']}-{r['i']}-{z}",'rb').read(),np.uint8).reshape(h,w).astype(float);a=q['at']
            sx,sy=(a[7][0]-a[0][0])/7,(a[7][1]-a[0][1])/7
            for c,(x,y),k in ((M[q['text']][0],a[0],-1.15),(M[q['text']][1],a[7],1.15)):G[c].append((im,x+HW+k*sx,y+HH+k*sy,q['text']))
T={}
for c in sorted(G):
    g=[q for q in G[c] if cut(*q[:3]) is not None]
    if len(g)<2:print('skip',c,len(g));continue
    t=norm(np.mean([norm(cut(*q[:3])) for q in g],0))
    for _ in range(6):
        by=collections.defaultdict(list);off=[]
        for im,x,y,s in g:
            b=max((float((norm(cut(im,x+dx,y+dy))*t).sum()) if cut(im,x+dx,y+dy) is not None else -1,dx,dy) for dx in range(-7,8) for dy in range(-4,5));off.append(b[1:])
            if b[0]>.45:by[s].append(norm(cut(im,x+b[1],y+b[2])))
        t=norm(sum(np.mean(v,0) for v in by.values()))
    T[c]=t;print(c,sum(map(len,by.values())),'bills',len(by),np.mean(off,0).round(1),end='; ')
d=json.load(open('bill-scanner/serial-digits.json'));d['letters']=''.join(T)
d['shapes']=base64.b64encode(b''.join(np.clip(np.round(t*400+128),0,255).astype('uint8').tobytes() for t in T.values())).decode();json.dump(d,open('bill-scanner/serial-digits.json','w'))
S=np.concatenate([np.pad(t,2,constant_values=t.min()) for t in T.values()],1);S=(255*(S-S.min())/(S.max()-S.min())).astype('uint8');Image.fromarray(S).resize((S.shape[1]*5,S.shape[0]*5)).save('work/letters.png')
