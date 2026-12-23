import json
OLD={1,3,6,8,12,14,16,22,24,26,34,36,42,44};NEW={4,10,18,20,28,30,32,38,40,46}
out={}
def pack(o,main=False):
    r={}
    for k,v in o.items():
        if v['n']<9 or v['value']>100:continue
        f=v['face'];kind=1 if f in OLD else 2 if f in NEW else 0
        r[k]=[kind]+([1,0,0,1,0,0] if main and int(k)<47 else [round(x,4) for x in v['m']])
    return r
out['main']=pack(json.load(open('work/pose-main.json')),True)
out['small']=pack(json.load(open('work/pose-camera-prints.json-0.json')))
out['search']=pack(json.load(open('work/pose-search-model.json-0.json')))
s=json.dumps(out,separators=(',',':'));open('bill-scanner/poses.json','w').write(s);print(len(s),{k:len(v) for k,v in out.items()})
