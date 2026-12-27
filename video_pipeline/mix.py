"""声・曲・効果音を混ぜて <キー>_mix.wav を作り、音量と口のずれを測る。使い方: python mix.py <キー> [曲の速さ]"""
import sys,json,numpy as np,soundfile as sf,pyloudnorm as pyln
from scipy import signal as S
from scipy.ndimage import maximum_filter1d,uniform_filter1d
import sfx as SX,dsp as D,bgm
SR=48000; key=sys.argv[1]; tl=json.load(open(f'{key}_tl.json')); M=json.load(open(f'{key}_meta.json')); T=tl['T']; N=int(T*SR); seed=int(tl.get('seed',0)); bpm=float(sys.argv[2]) if len(sys.argv)>2 else 108+seed%6*3.5; mt=pyln.Meter(SR)
v,_=sf.read(f'{key}_voice.wav'); v=np.pad(v,(0,max(0,N-len(v))))[:N]
# 声: せりふごとに大きさをそろえる → 低いこもりを切る → 軽く圧縮
for u in tl['U']:
    for c in u['chunks']:
        a,b=int(c['s']*SR),int(c['e']*SR); x=v[a:b]; r=np.sqrt(np.mean(x[np.abs(x)>.01]**2)) if (np.abs(x)>.01).any() else 0
        if r: v[a:b]=x*(.12/r)
v=D.hp(v,85); v=D.eq(v,('pk',3200,2.0,.8),('pk',300,-1.5,1.0)); v=D.comp(v,thr=-20,ratio=2.6,atk=5,rel=90,mk=3); v=D.st(v)
v=v*10**((-15.5-mt.integrated_loudness(v))/20)
b=bgm.make(key+'_bgm',bpm,[(max(0,a),k) for a,k in M['SECS']],T,seed)[:N].astype(float); b=np.pad(b,((0,N-len(b)),(0,0))); b=D.hp(b,45); b=D.eq(b,('pk',2500,-3,.7)); b*=10**((-24.5-mt.integrated_loudness(b))/20)
env=uniform_filter1d(maximum_filter1d(np.abs(v).max(1),int(.25*SR)),int(.18*SR)); g=10**(-7.0*np.clip(env/.12,0,1)/20); b*=g[:,None]
fo=int(1.2*SR); b[-fo:]*=np.linspace(1,0,fo)[:,None]**1.5
s=np.zeros((N+SR*4,2)); AR={'riser':'d','ding':'f','pon':'f','tick':'i'}; cache={}
for q in M['SFX']:
    kw={AR[q['k']]:q['a']} if q.get('a') is not None and q['k'] in AR else ({'i':0} if q['k']=='tick' else {'f':880} if q['k']=='ding' else {})
    if q['k']=='riser': kw.setdefault('d',1.0)
    if q['k']=='bark': kw=dict(f0=330,pk=560,end=300,size=.8)
    x=D.st(np.asarray(getattr(SX,q['k'])(**kw),float)); x=x/max(1e-6,np.abs(x).max()); a=int(max(0,q['t'])*SR); n=min(len(x),len(s)-a); s[a:a+n]+=x[:n]*q['g']*.42
s=s[:N]; m=v+b+s; m=D.hp(m,30)
for _ in range(3): m=m*10**((-14.2-mt.integrated_loudness(m))/20); m=D.limiter(m,ceil=-1.5)[0]
sf.write(f'{key}_mix.wav',m,SR,subtype='PCM_16')
q=lambda x:round(mt.integrated_loudness(x),1); on=env>.05
print(key,'全体 %.1f LUFS'%mt.integrated_loudness(m),'最大 %.1f dBTP'%(20*np.log10(D.tpeak(m))),'声',q(v),'曲',q(b),'効果音',q(s),'声の最中の声と曲の差 %.1f dB'%(20*np.log10(np.sqrt((v[on]**2).mean())/np.sqrt((b[on]**2).mean()))))
# 口の動きと声の大きさのずれを測る
fr=np.arange(0,T,.01); e=np.array([np.sqrt((v[int(t*SR):int(t*SR)+480]**2).mean()) if int(t*SR)+480<N else 0 for t in fr]); VO=dict(a=1,i=.5,u=.45,e=.9,o=.95,N=.3); o=np.zeros(len(fr))
for u in tl['U']:
    for a1,b1,c1,vw,cs in u['mora']: o[int(b1*100):int(c1*100)]=VO.get(vw,.0)
e=e/e.max(); L=range(-15,16); cc=[np.corrcoef(np.roll(o,k),e)[0,1] for k in L]; print(key,'口と声のずれ %d ms（相関 %.2f）'%(L[int(np.argmax(cc))]*10,max(cc)))
