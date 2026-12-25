"""発音位置の点検: 書き出したトラックの立ち上がりと楽譜の時刻のずれ"""
import json,numpy as np,soundfile as sf
from dsp import *
Sc=json.load(open('score.json'))
def on(x,t,win=.05):
    a=int((t-win)*SR); s=np.abs(x[max(0,a):int((t+win+.05)*SR)]); e=np.convolve(s,np.ones(96)/96,'same'); pre=e[:int(win*.5*SR)].max(); pk=e.max()
    if pk<pre*2.2: return None
    return (np.argmax(e>pre+(pk-pre)*.4))/SR-min(win,t)
for k in ('clar','mute','leadtp','brass','bass','guitar','piano','violin','horns','strost','trem','saxes','kit','taiko','pizz','vibes'):
    x,_=sf.read(f'stems/{k}.wav',always_2d=True); x=x.mean(1); d=[on(x,t) for t in sorted({round(n[0],4) for n in Sc[k]}) if t>.06]; d=np.array([q for q in d if q is not None])*1000
    if len(d): print(f'{k:8s} n={len(d):3d} 中央値 {np.median(d):+5.1f}ms  10–90% {np.percentile(d,10):+5.1f}..{np.percentile(d,90):+5.1f}')
y,_=sf.read('mix.wav',always_2d=True); E=json.load(open('synth_events.json')); lo=S.sosfiltfilt(S.butter(3,[1500,6000],'bp',fs=SR,output='sos'),y.mean(1)); d=[]
for t,v in E['kick']:
    r=on(lo,t,.03); d+= [r*1000] if r is not None else []
print('ミックス上のキック頭 n',len(d),'中央値',round(float(np.median(d)),1),'ms 最大',round(float(np.abs(d).max()),1))
j=json.load(open('env.json')); k=np.array(j['kick']); print('env長',len(j['rms']),len(j['kick']),len(j['high']),{q:(min(j[q]),max(j[q])) for q in('rms','kick','high')})
b=[(t,int(np.argmax(k[max(0,round(t*60)-3):round(t*60)+5]))-min(3,round(t*60))) for t in j['beats']['kick']]; print('kick 山のコマずれ',{o:sum(1 for _,q in b if q==o) for o in sorted({q for _,q in b})}, [t for t,q in b if abs(q)>1][:20])
