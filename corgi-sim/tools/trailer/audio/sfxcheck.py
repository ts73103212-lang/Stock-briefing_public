"""効果音の抜け: 該当時刻の帯域で 効果音/曲 の比と、直前比"""
import json,numpy as np
from dsp import *
Z=np.load('tmp/bus.npz'); m,s=Z['m'].astype(float),Z['s'].astype(float); H=json.load(open('hits.json')); y=m+s
e=lambda x,a,b:10*np.log10((x[int(max(0,a)*SR):int(b*SR)]**2).mean()+1e-10)
bands=[(60,200),(200,800),(800,2500),(2500,6000),(6000,15000)]; Bm=[bp(m,a,b) for a,b in bands]; Bs=[bp(s,a,b) for a,b in bands]
seen=set()
for h in H:
    t=h['t']+(.22 if h['k'] in('whoosh','inhale','suck') else 0)
    r=[e(q,t,t+.12)-e(p,t,t+.12) for p,q in zip(Bm,Bs)]; best=int(np.argmax([x if e(Bs[i],t,t+.12)>-45 else -99 for i,x in enumerate(r)]))
    print(f"{t:7.3f} {h['k']:<11} 効果音-曲 最良 {r[best]:+5.1f}dB @{bands[best][0]}-{bands[best][1]}Hz  前後比 {e(y,t,t+.1)-e(y,t-.1,t-.005):+5.1f}", '  ← 埋もれ気味' if r[best]<-3 else '')
