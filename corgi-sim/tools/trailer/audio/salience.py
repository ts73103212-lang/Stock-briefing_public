"""スマホ想定（200Hz以下なし・モノラル）で主題の音が周りより立っているか"""
import json,numpy as np,soundfile as sf
from dsp import *
y,_=sf.read('mix.wav',always_2d=True); y=eq(y.mean(1),('hp',250,4),('lp',10000)); Sc=json.load(open('score.json'))
def lev(t,d,p):
    a=y[int(t*SR):int((t+max(d,.09))*SR)]; a=a*np.hanning(len(a)); n=np.arange(len(a))/SR; f=440*2**((p-69)/12); return sum(np.abs(np.dot(a,np.exp(-2j*np.pi*f*h*n)))*g for h,g in ((1,1),(2,.7),(3,.4)))
for a,b,trk in ((2,6,'clar'),(6,8,'clar'),(12,14,'leadtp'),(16.5,18,'clar'),(18,20,'mute'),(20,22,'violin'),(22,24,'clar'),(36,40,'leadtp'),(40,41.5,'leadtp'),(42,46,'leadtp')):
    r=[]
    for t,d,p,v,pl in Sc[trk]:
        if not(a<=t+.01<b) or pl!=0 or d<.06: continue
        L=np.array([lev(t+.01,d,p+q) for q in range(-7,8)]); r.append(int((L>L[7]).sum())+1)
    r=np.array(r); print(f'{a:5g}-{b:<5g}{trk:8s} 音数{len(r):3d}  周囲15音の中で1〜3位 {100*(r<=3).mean():3.0f}%  平均順位 {r.mean():.1f}')
# 低音: 250Hz以上の倍音だけでベース音が追えるか
r=[]
for t,d,p,v,pl in Sc['bass']:
    if d<.12 or t<2 or 14<t<16.4: continue
    def bl(q): 
        a=y[int((t+.02)*SR):int((t+.2)*SR)]; a=a*np.hanning(len(a)); n=np.arange(len(a))/SR; f=440*2**((q-69)/12); return sum(np.abs(np.dot(a,np.exp(-2j*np.pi*f*h*n))) for h in range(3,9))
    L=np.array([bl(p+q) for q in range(-5,6)]); r.append(int((L>L[5]).sum())+1)
r=np.array(r); print('ベース 音数',len(r),f'周囲11音の中で1〜3位 {100*(r<=3).mean():.0f}% 平均順位 {r.mean():.1f}')
