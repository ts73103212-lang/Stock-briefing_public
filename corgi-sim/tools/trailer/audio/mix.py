"""トラックごとの音作り → 混合 → 仕上げ → music/sfx/mix.wav と env.json"""
import json,sys,time,numpy as np,soundfile as sf,pyloudnorm as pl
from concurrent.futures import ProcessPoolExecutor
from dsp import *
def rd(n):
    x,_=sf.read(f'stems/{n}.wav',dtype='float64',always_2d=True); y=np.zeros((N,2)); m=min(N,len(x)); y[:m]=x[:m]; return y
def norm(x,to=-20):
    k=2400; e=np.sqrt((x[:len(x)//k*k].reshape(-1,k,2)**2).mean((1,2))); e=e[e>e.max()*.03]; return x*db(to)/np.percentile(e,85) if len(e) else x
# 名前: (音量dB, 定位, 部屋, ホール, 沈み込みdB, 処理)
def P_bass(x):
    x=eq(x.mean(1),('hp',42),('pk',95,1.5,.8),('pk',260,-3,.9)); x=comp(x,-22,4,12,110,4); lo=lp(x,210,2)
    md=norm(st(eq(x,('hp',130),('pk',900,5,.7),('pk',2300,7,.8))),-14).mean(1); md=eq(sat(md,5,1,.25),('hp',230,4),('pk',750,3,.8),('pk',1900,3,.9),('lp',5200)) # 小さなスピーカーでも聞こえる倍音
    md=md*np.sqrt((x**2).mean())/np.sqrt((md**2).mean()); return st(lo+md*1.0)
def P_gtr(x): x=eq(x,('hp',190),('pk',420,-3,1),('pk',1500,2,.8),('pk',3200,4,.8),('lp',10500)); return sat(comp(x,-24,4,3,70,4),1.9,.5)
def P_pno(x): x=eq(x,('hp',260),('pk',500,-2,1),('pk',2600,3,.8),('lp',8500)); return sat(comp(x,-24,3,4,90,3),2.2,.5)
def P_clar(x): x=eq(x,('hp',190),('pk',480,-1.5,.9),('pk',1700,3,.8),('pk',3400,2.5,.9),('lp',11000)); return sat(comp(x,-23,3,9,120,3),1.8,.45,.15)
def P_mute(x):
    x=eq(x,('hp',420),('pk',1500,4,1.1),('pk',2900,3,1.2),('lp',9000)); x=comp(x,-24,3,6,100,3)
    # ワウ: 音の頭で閉じ、鳴りながら開く
    e=np.abs(x).max(1); e=lp(e,9,1); e=e/(np.percentile(e,99)+1e-9); g=np.clip(e*1.25,0,1)[:,None]
    return sat(eq(x,('pk',950,7,2.2),('lp',1900))*(1-g)*.9+x*g,1.7,.4)
def P_tp(x): x=eq(x,('hp',210),('pk',420,-2,.9),('pk',1300,1.5,.8),('pk',3000,3.5,.8),('hs',7500,2)); return sat(comp(x,-23,3.5,7,110,4),2.1,.5,.1)
def P_vn(x): x=eq(x,('hp',330),('pk',2600,-1.5,1),('hs',6500,1),('lp',10500)); return sat(comp(x,-23,2.5,12,140,2),1.5,.35)
def P_br(x): x=eq(x,('hp',120),('pk',330,-2.5,.9),('pk',1100,2,.8),('pk',2700,4,.8),('hs',7000,2.5)); x=comp(x,-22,4.5,9,95,5); return sat(x,2.6,.55,.12)
def P_sx(x): x=eq(x,('hp',160),('pk',350,-2,.9),('pk',1400,2.5,.8),('lp',8000)); return sat(comp(x,-24,3,10,130,3),2.2,.5)
def P_kit(x): x=eq(x,('hp',160),('pk',420,-2,1),('hs',6000,2.5)); return sat(comp(x,-24,4,6,90,5),1.8,.4)
def P_str(x): x=eq(x,('hp',170),('pk',450,-2,.9),('pk',2400,3,.8)); return sat(comp(x,-22,3,8,100,3),2.0,.4)
def P_hn(x): x=eq(x,('hp',85),('pk',300,-1.5,.9),('pk',1000,3,.8),('pk',2200,3.5,.8)); return sat(comp(x,-22,3,12,130,3),2.8,.6,.1)
def P_tk(x): x=eq(x,('hp',48),('pk',80,2,.8),('pk',260,-3,.9),('pk',1800,5,.7),('hs',5000,3)); return sat(comp(x,-20,4,10,110,4),2.2,.5)
def P_spk(x): return eq(x,('hp',500),('hs',7000,1))
def P_pz(x): x=eq(x,('hp',110),('pk',900,3,.8),('pk',2600,3,.8)); return sat(comp(x,-24,3,6,110,3),1.7,.4)
def P_oh(x): x=eq(x,('hp',110),('pk',400,-2,1),('pk',2500,2,.8)); return sat(x,2.0,.4)
def P_no(x): return x
def P_dba(x):
    x=eq(x,('ls',150,-7),('pk',1100,4,.7),('hs',3000,3)); return sat(comp(x,-18,3,6,80,2),1.5,.4)
CH={ #       dB    pan  room hall duck
 'clar':   (-3.0,-.10,.10,.17,-2.0,P_clar), 'mute':(-3.0,.14,.10,.18,-2.0,P_mute), 'leadtp':(-3.0,.0,.10,.20,-2.0,P_tp), 'violin':(-10,.0,.05,.34,-2.5,P_vn),
 'vibes':  (-8.5,.22,.05,.26,-3,P_spk), 'glock':(-14,.1,.0,.30,-1.5,P_spk), 'brass':(-1.0,.0,.16,.17,-2.5,P_br), 'saxes':(-8,.0,.12,.18,-4.5,P_sx),
 'bass':   (-7.5,.0,.03,.0,-6.0,P_bass), 'guitar':(-7.8,-.42,.16,.03,-4,P_gtr), 'guitar2':(-11,.45,.16,.03,-4,P_gtr), 'piano':(-11,.28,.14,.05,-4,P_pno),
 'pizz':   (-6.0,.0,.16,.16,-3,P_pz), 'strost':(-7.0,.0,.12,.20,-4.5,P_str), 'trem':(-7.5,.0,.05,.30,-3,P_str), 'horns':(-4.5,.0,.10,.26,-3,P_hn),
 'orchhit':(-7.5,.0,.05,.22,-1,P_oh), 'bassoon':(-5,-.2,.12,.15,-2,P_clar), 'kit':(-10,.08,.14,.04,-2.5,P_kit), 'orch':(-6,.0,.05,.2,0,P_no), 'taiko':(-3.5,.0,.14,.20,-1.5,P_tk),
}
SYN={'kick':(-12.3,0,.02,0,0,None),'clap':(-10.2,0,.12,.06,0,None),'hats':(-18.5,0,.04,0,-3,None),'sub':(-18.0,0,0,0,-15,None),'dbass':(-9.5,0,.03,0,-8,P_dba),'fx':(-9,0,.0,.25,-3,None),'whistle':(-9.0,.12,.10,.26,-1,None),'clock':(-12,0,.12,.12,0,None)}
def proc(a):
    k,c=a; import hashlib,inspect,os
    src='stems/'+(k if k in CH else 'syn_'+k)+'.wav'; hsh=hashlib.md5(open(src,'rb').read()+inspect.getsource(c[5] or P_no).encode()+open('dsp.py','rb').read()).hexdigest(); cf=f'tmp/c_{k}_{hsh}.npy'
    if os.path.exists(cf): x=np.load(cf)
    else:
        import glob
        for o in glob.glob(f'tmp/c_{k}_*.npy'): os.remove(o)
        x=_proc(k,c).astype('f4'); np.save(cf,x)
    g=db(c[0]); return k,pan(x,c[1])*g if c[1] else x*g
def _proc(k,c):
    return norm(c[5](norm(rd(k)))) if k in CH else (c[5] or P_no)(rd('syn_'+k))
SF={'fx':(-6,.10,.22),'vinyl':(-15,0,0),'rise':(-12.5,0,.05),'bark':(-1.0,.16,.10),'imp':(-11.5,.06,.10),'whoosh':(-13.5,.04,.10),'bell':(-7.0,.12,.24),'press':(-6.5,.10,.10),'ui':(-9,.10,.14),'coin':(-15,.06,.16),'heart':(-9.0,.06,.05),'alarm':(-7,.10,.30),
 'sword':(-9.5,.06,.30),'thump':(-10,.08,.04),'pillar':(-10.5,.10,.06),'pon':(-9,.14,.10),'boing':(-8,.12,.10),'shadow':(-9.5,.06,.22),'fw':(-15,.05,.28),'card':(-9,.10,.06),'poof':(-10,.10,.06),'tick':(-16.0,.16,.26),'drone':(-11,0,.1),'spark':(-9.5,0,.30)}
def duckcurve(ev,rel=.17,hold=.012):
    """1=素通し 0=最大まで沈む の逆: 沈みの深さ 0..1"""
    d=np.zeros(N)
    for t,v in ev:
        i=int((t-.003)*SR); n=int(.45*SR); q=np.arange(n)/SR; w=np.where(q<.003,q/.003,np.where(q<hold,1,np.exp(-(q-hold)/(rel*.55)))); w=np.where(q>rel*1.6,w*np.clip(1-(q-rel*1.6)/.12,0,1),w)*min(1,v); e=min(N,i+n); j=max(0,i); d[j:e]=np.maximum(d[j:e],w[j-i:e-i])
    return d
def gate(segs,n=N):
    """[(開始,終了,dB,入り,戻り)] の区間だけ下げる"""
    g=np.zeros(n); t=np.arange(n)/SR
    for a,b,d,fi,fo in segs:
        w=np.clip((t-a)/max(fi,1e-4),0,1)*np.clip((b-t)/max(fo,1e-4),0,1); g=np.minimum(g,d*w)
    return db(g)[:,None]
_t=[time.time()]
def tm(n):
    if '-t' in sys.argv: print(f'  {n}: {time.time()-_t[0]:.1f}s'); _t[0]=time.time()
def main():
    ev=json.load(open('synth_events.json'))
    with ProcessPoolExecutor(4) as ex: X=dict(ex.map(proc,list(CH.items())+list(SYN.items())))
    D=duckcurve(ev['kick']); room=ir(.42,.006,7500,.9,3,.8); hall=ir(1.55,.022,7000,1.05,4,.4)
    T=np.arange(N)/SR; dry=np.zeros((N,2)); rs=np.zeros((N,2)); hs=np.zeros((N,2)); dark=np.zeros((N,2)); C={**CH,**SYN}; M={}
    kk0=X['kick'].astype('f4').copy(); tm('読込')
    for k in list(X):
        x=X.pop(k); c=C[k]; 
        if k in ('trem','horns'):
            w=((T>14.2)&(T<16.2))[:,None]; dark+=x*w; x=x*~w
        if k in AUTO: x=x*curve(AUTO[k])
        y=x*db(c[4]*D)[:,None]; M[k]=y.astype('f4'); dry+=y; rs+=y*c[2]; hs+=y*c[3]
    dk_=dark+conv(dark*.4,hall); 
    wet=conv(rs,room)+conv(eq(hs,('hp',260)),hall)*db(-1*0-3.0*D)[:,None]
    m=dry+wet
    tm('伴奏の和')
    # 冒頭: ラジオの帯域（1.8 秒まで）
    i1=int(1.85*SR); rad=m[:i1].mean(1); q=np.arange(i1)/SR; w=np.arange(i1)+ .0011*SR*np.sin(2*np.pi*.9*q)+.00025*SR*np.sin(2*np.pi*6.3*q); rad=np.interp(w,np.arange(i1),rad)
    rad=eq(rad,('hp',330,4),('lp',3300,4),('pk',900,3,.8),('pk',2100,5,1.1)); rad=sat(comp(rad,-24,4,4,80,6),2.6,.8,.2); m[:i1]=st(rad)*db(RADIO)
    # 14.0 テープが止まる
    a=int(14*SR); L=int(.86*SR); u=np.arange(L)/L; sp=(1-u)**1.25; pos=np.cumsum(sp); src=m[a:a+L+2]; k=pos.astype(int).clip(0,L); f=(pos-k)[:,None]; tp=src[k]*(1-f)+src[k+1]*f
    lo=lp(tp,700); mid=lp(tp,2600); z=np.clip(u*1.5,0,1)[:,None]; tp=tp*(1-z)**2+2*mid*z*(1-z)+lo*z**2; tp=sat(tp,1.6,.5)*np.clip((1-u)/.12,0,1)[:,None]
    m[a:int(16.42*SR)]=0; m[a:a+L]+=tp; m+=dk_*db(DARK)
    # 23.75 拍を細かく刻む／7.75 と 16.36 にこすり
    def stut(t0,n,sl,hpf=0):
        i=int(t0*SR); l=int(sl*SR); s=m[i:i+l].copy(); s=fade(s,.001,.004)
        for j in range(n): m[i+j*l:i+(j+1)*l]=(hp(s,150+hpf*j) if hpf else s)*(.8+.2*j/n)
    stut(23.625,2,.0625,200); stut(23.75,4,.0625,300)
    from sfx import scratch
    sc=np.zeros((N,2)); src=m[int(6.0*SR):int(6.5*SR)].copy(); mv=[(0,.02),(.18,.17),(.34,.03),(.5,.19),(.62,.06),(.74,.2),(.86,.08),(1,.24)]
    add(sc,bp(scratch(src,mv,.245),350,7000),5.75,1.0); add(sc,bp(scratch(src,mv[::1],.245),350,7000),39.75,.8)
    m*=gate([(5.75,6.0,-14,.004,.001),(7.64,8.0,-7,.03,.002),(39.75,40.0,-5,.004,.001)])
    # 息をのむ間
    m*=gate([(1.72,1.999,-60,.05,.001),(11.935,11.999,-40,.01,.001),(15.93,16.42,-70,.03,.002),(17.965,17.999,-14,.01,.001),(27.95,27.999,-30,.01,.001),(34.13,35.999,-70,.22,.001),(41.66,41.999,-70,.13,.001),(47.52,50.1,-60,.42,.1)])
    # 16.5–18: レコードのフィルターが開いていく
    a,b=int(16.42*SR),int(18*SR); z=m[a:b]; q=np.clip(np.linspace(1.15,-.05,b-a),0,1)[:,None]**.8; f1=eq(z,('hp',240),('lp',2400),('pk',1400,3,1)); m[a:b]=z*(1-q)+f1*q*1.25
    m*=curve(MUS); 
    tm('曲の加工')
    # 効果音
    s=np.zeros((N,2)); r2=np.zeros((N,2)); h2=np.zeros((N,2)); S_={}
    for k,(g,a_,b_) in SF.items():
        x=rd('sfx_'+k)*db(g);
        if k in ('imp','fw','coin'): x=x*gate([(47.52,50.1,-80,.40,.01)])
        S_[k]=x; s+=x; r2+=x*a_; h2+=x*b_
    big=ir(2.3,.03,8000,1.0,9,.3); s+=conv(r2,room)+conv(eq(h2,('hp',200)),big)+sc*db(-3)
    s*=gate([(41.62,41.985,-3,.05,.01),(11.94,11.995,-20,.01,.001),(47.55,47.995,-26,.30,.001),(35.93,35.998,-14,.03,.001)])*curve([(0,0),(49.2,0),(49.8,-30),(49.97,-90),(50,-120)]); 
    tm('効果音')
    # 大きな効果音のところで曲を少し譲る
    m*=gate([(2.0,2.24,-5.0,.001,.10),(3.0,3.16,-2,.005,.08),(6.0,6.2,-2.5,.001,.1),(8.0,8.75,-3.5,.005,.2),(10.0,10.28,-4,.002,.12),(12.0,12.3,-2,.002,.15),(28,28.2,-2.5,.001,.1),(36,36.18,-2.5,.001,.1),(42,42.25,-2.5,.001,.12)])
    # 仕上げ
    x=m+s; meter=pl.Meter(SR); G=0.0
    def master(m,s,G):
        x=(m+s)*db(G); x=hp(x,27); gl=comp(x,-15,2.0,22,160,1.0,mix=1); y=eq(gl,('ls',110,-1.0),('pk',300,-1.2,.8),('pk',1500,.8,.6),('hs',5000,-.3)); y=sat(y,1.15,.5); return limiter(y,-1.4)
    G=-14-meter.integrated_loudness(x)
    for _ in range(4):
        y,g=master(m,s,G); l=meter.integrated_loudness(y); G+=TARGET-l
        if abs(TARGET-l)<.08: break
    y,g=master(m,s,G); y=fade(y,.0005,.03); print('LUFS',round(meter.integrated_loudness(y),2),'TP',round(20*np.log10(tpeak(y)),2),'最大リダクション',round(20*np.log10(g.min()),1),'G',round(G,1))
    tm('仕上げ')
    def out(n,x): 
        x=x[:N]; assert len(x)==N; sf.write(n,x,SR,subtype='PCM_24')
    out('mix.wav',y); 
    for n,b in (('music.wav',m),('sfx.wav',s)): z,_=limiter(b*db(G),-1.4); out(n,fade(z,.0005,.03))
    np.savez('tmp/bus.npz',m=(m*db(G)).astype('f4'),s=(s*db(G)).astype('f4'))
    tm('書出し')
    if '-l' in sys.argv: (levels(M),lows(M,s))
    if '-p' in sys.argv: np.savez('tmp/parts.npz',**{k:lp(v,6000)[::4].astype('f4') for k,v in M.items()})
    env(y,kk0,S_['imp'],M['taiko'])
def levels(M):
    secs=[(2,5.7),(8,10),(10,11.9),(12,14),(16.5,18),(18,20),(20,22),(24,27),(28,30),(30,34),(36,40),(42,46)]
    print('帯域250-9000Hzの音量(dB)'.ljust(12),*[f'{a:>5g}' for a,b in secs])
    for k,v in M.items():
        q=eq(v,('hp',250,4),('lp',9000)); print(k.ljust(12),*[f'{20*np.log10(np.sqrt((q[int(a*SR):int(b*SR)]**2).mean())+1e-6):5.0f}' if np.abs(q[int(a*SR):int(b*SR)]).max()>1e-4 else '    .' for a,b in secs])
def lows(M,s):
    for (k,v),kind in [(kv,z) for z in ('低域','高域') for kv in list(M.items())+[('効果音',s)]]:
        q=lp(v,160,4) if kind=='低域' else hp(v,2500,4); a=[20*np.log10(np.sqrt((q[int(a*SR):int(b*SR)]**2).mean())+1e-6) for a,b in ((2,5.7),(8,10),(18,22),(28,34),(36,40))]
        if max(a)>-42: print(kind,k.ljust(10),*[f'{x:5.0f}' for x in a])
def env(y,kick,imp,taiko):
    F=800; n=3000
    def fr(x): return np.sqrt((x[:n*F].reshape(n,F,2)**2).mean((1,2)))
    def nm(a,p=99.5,c=1.0): return np.clip(a/np.percentile(a,p),0,1)**c
    def rel(a,k):
        o=a.copy()
        for i in range(1,n): o[i]=max(a[i],o[i-1]*k)
        return o
    rms=rel(nm(fr(y),99.7,.9),.80); h=rel(nm(fr(hp(y,6000,4)),99,.8),.72)
    H=json.load(open('hits.json')); ev=json.load(open('synth_events.json'))
    # kick: 打点の時刻から作る（山が必ずその拍のコマに来る）。16分の太鼓は小さめ
    ev['kick']=[q for q in ev['kick'] if not 14.01<q[0]<16.4]; P={'bark':.8,'impact':1,'title':1,'burst':1,'crash':1,'thud':.7,'heart':.65,'slash':.6,'cut':1,'battle':1,'vs':1,'drop':1,'landing':1,'ja':.8,'jan':1,'shadow':.8,'text':.5}
    pt=[(t,.8*min(1,v)) for t,v in ev['kick']]+[(q['t']+(.18 if q['k']=='slash' else 0),P[q['k']]*(q['v'] if q['k']=='heart' else 1)) for q in H if q['k'] in P and not (q['k']=='bark' and q['t']>40)]
    pt+=[(q[0],.35*min(1,q[3]/110)) for q in json.load(open('score.json'))['taiko']]; k=np.zeros(n)
    for t,v in pt:
        i=int(np.floor(t*60+1e-6)); 
        for j in range(i,min(n,i+36)): k[j]=max(k[j],v*.84**(j-i))
    k[k<.01]=0
    json.dump({"fps":60,"rms":[round(float(v),3) for v in rms],"kick":[round(float(v),3) for v in k],"high":[round(float(v),3) for v in h],"hits":H,"beats":{"kick":sorted({round(t,4) for t,_ in ev['kick']}),"clap":sorted({round(t,4) for t,_ in ev['clap']+ev['hclap']})}},open('env.json','w'),ensure_ascii=False)
RADIO=-6.3; DARK=0.0; TARGET=-14.0
AUTO={'violin':[(0,0),(19.9,0),(20,4.5),(21.9,4.5),(22,0),(50,0)],'mute':[(0,0),(17.95,0),(18,2.8),(19.95,2.8),(20.1,0),(50,0)],'taiko':[(0,-2.5),(29.9,-2.5),(30,-1.5),(50,-1.5)],'horns':[(0,0),(27.9,0),(28,2),(30,1),(50,0)],'strost':[(0,1.5),(50,1.5)]}
MUS=[(0,0),(1.99,0),(2,.5),(7.9,.3),(8.0,3),(9.9,3),(10,1),(11.9,1.5),(12,-.3),(14,-.3),(16.4,0),(16.5,.5),(17.9,.5),(18,.2),(23.9,.2),(24,-.3),(27.9,.2),(28,1.2),(30,2.1),(34,1.9),(36,1.2),(38.9,1.2),(39,2.2),(41.6,2.4),(42,1.4),(50,1.4)]
if __name__=='__main__': main()
