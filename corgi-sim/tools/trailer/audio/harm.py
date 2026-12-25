"""和声の点検: 旋律と、同時に鳴る和音・低音との短2度/短9度のぶつかりを小節ごとに挙げる"""
import json
S=json.load(open('score.json')); NM='C C# D Eb E F F# G G# A Bb B'.split(); nm=lambda p:NM[int(p)%12]+str(int(p)//12-1)
mel=['clar','mute','leadtp','violin','vibes','saxes','horns','bassoon']; back=['brass','guitar','piano','bass','leadtp','saxes','strost','trem','horns']
seen={}
for a in mel:
    for t,d,p,v,pl in S[a]:
        for b in back:
            if a==b: continue
            for t2,d2,p2,v2,pl2 in S[b]:
                ov=min(t+d,t2+d2)-max(t,t2)
                if ov>.055 and abs(p-p2)%12 in (1,11) and abs(p-p2)<26: seen.setdefault((round(t,2),a,nm(p)),[]).append((b,nm(p2),round(ov,2)))
for k,v in sorted(seen.items()): print(k,sorted({(x,y) for x,y,_ in v}),max(z for *_,z in v))
print(len(seen))
for bar in range(25):
    pc={}
    for tr,ns in S.items():
        if tr in ('kit','orch','taiko','orchhit'): continue
        for t,d,p,v,pl in ns:
            if bar*2<=t+.01<bar*2+2: pc.setdefault(tr,set()).add(NM[int(p)%12])
    print(bar,bar*2,{k:' '.join(sorted(v,key=NM.index)) for k,v in pc.items() if k in('leadtp','clar','brass','bass')})
