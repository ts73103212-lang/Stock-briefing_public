"""合成で作る曲のパート: キック・クラップ・ハット・サブベース・歪みベース・口笛ほか → stems/syn_*.wav"""
import json,numpy as np,soundfile as sf
from dsp import *
r=np.random.default_rng(7)
def tt(d): return np.arange(int(d*SR))/SR
def kick(v=1.0):
    t=tt(.42); f=49+155*np.exp(-t/.011)+62*np.exp(-t/.045); p=2*np.pi*np.cumsum(f)/SR
    a=np.where(t<.07,1,np.exp(-(t-.07)/.085)); x=np.sin(p)*a
    c=bp(r.standard_normal(len(t)),1800,7000)*np.exp(-t/.0035)*.55+np.sin(2*np.pi*(900*np.exp(-t/.006)+180)*t)*np.exp(-t/.008)*.35
    x=np.tanh(2.6*x+c)*.92+.12*c; return fade(x*v,.0005,.05)
def clap(v=1.0):
    t=tt(.32); n=r.standard_normal((len(t),2)); e=np.zeros(len(t))
    for d,g in ((0,.7),(.0095,.6),(.019,.75),(.028,1)): e+=np.where(t>=d,g*np.exp(-np.maximum(t-d,0)/(.0055 if d<.028 else .062)),0)
    x=bp(n,900,3400)*e[:,None]*1.4+bp(n,3400,11000)*e[:,None]*.45
    s=(np.sin(2*np.pi*(188+90*np.exp(-t/.012))*t)*np.exp(-t/.055)*.55)[:,None]; return fade(np.tanh(1.5*(x+s))*.75*v,.0002,.03)
def hclap(v=1.0):
    t=tt(.22); o=np.zeros((len(t),2))
    for k in range(7):
        d=r.random()*.016; f=r.uniform(950,2100); n=r.standard_normal(len(t)); e=np.where(t>=d,np.exp(-np.maximum(t-d,0)/r.uniform(.012,.026)),0); o+=pan(bp(n,f*.72,f*1.5)*e,r.uniform(-.8,.8))
    return fade(o*.55*v,.0002,.03)
def snap(v=1.0):
    t=tt(.12); n=r.standard_normal(len(t)); return fade((bp(n,1900,3300)*np.exp(-t/.012)*1.5+np.sin(2*np.pi*2350*t)*np.exp(-t/.01)*.5)*v,.0002,.02)
def hat(v,dec,br=8000):
    t=tt(dec*5); m=sum(np.sign(np.sin(2*np.pi*f*t+r.random()*6)) for f in (3187,4261,5423,6317,7539,8821))/6
    x=hp(m*.5+r.standard_normal(len(t))*.55,br,4)*np.exp(-t/dec); return fade(x*v,.0004,.01)
def clock(v,i):
    t=tt(.09); f=(2900,2250)[i%2]; n=r.standard_normal(len(t))
    return fade((np.sin(2*np.pi*f*t)*np.exp(-t/.007)+.5*np.sin(2*np.pi*f*2.41*t)*np.exp(-t/.004)+bp(n,5000,12000)*np.exp(-t/.006)*1.2)*v*.7,.0002,.01)
def tap(v):
    t=tt(.07); n=r.standard_normal(len(t)); f=r.uniform(1500,1900); return fade((bp(n,f,f*2.4)*np.exp(-t/.006)*1.6+np.sin(2*np.pi*f*.62*t)*np.exp(-t/.012)*.5)*v,.0002,.01)
def saw(ph): return 2*(ph%1)-1
def glide_osc(f): return np.cumsum(f)/SR
def load(): return json.load(open('synth_events.json'))
def build():
    E=load(); o={k:np.zeros((N,2)) for k in ('kick','clap','hats','sub','dbass','fx','whistle','clock')}
    for t,v in E['kick']: add(o['kick'],kick(v),t)
    for t,v in E['clap']: add(o['clap'],clap(v),t)
    for t,v in E['hclap']: add(o['clap'],hclap(v),t-.004,1.5)
    for t,v in E['snap']: add(o['clap'],pan(snap(v),r.uniform(-.3,.3)),t,.8)
    for t,v in E['chat']: add(o['hats'],pan(hat(v*r.uniform(.85,1.1),.018+.01*v),.25),t)
    for t,v in E['ohat']: add(o['hats'],pan(hat(v,.075,6800),-.1),t)
    for i,(t,v) in enumerate(E['clock']): add(o['clock'],pan(clock(v,i),(-.35,.35)[i%2]),t)
    for t,v in E['tap']: add(o['clock'],pan(tap(v),r.uniform(-.5,.5)),t,1.1)
    for (b,) in E['tamb']:
        for s in range(16):
            t=b*2+(s//2)*.25+(s%2)*.25*.625
            if b==20 and s>=12: break
            v=(.5,.22,.95,.35)[s%4]; q=tt(.12); x=hp(r.standard_normal((len(q),2)),6500,3)*(np.exp(-q/.03)*(1-np.exp(-q/.003)))[:,None]; add(o['hats'],fade(x*v*.5,.001,.02),t)
    # サブ: 三角波寄りの正弦、軽い歪みで倍音を足す
    m=np.zeros(N); 
    for t,d,p,g in E['sub']:
        q=tt(d+.03); f=440*2**((p-69)/12); ph=2*np.pi*f*q; x=np.sin(ph)+.18*np.sin(2*ph)+.05*np.sin(3*ph); a=np.minimum(1,q/.008)*np.minimum(1,np.maximum(0,(d+.03-q)/.03)); i=int(t*SR); e=min(N,i+len(x)); m[i:e]+=(x*a*g)[:e-i]
    o['sub']=st(np.tanh(1.3*m)*.7)
    # 歪みベース: 鋸波3本＋フィルタの開閉
    d=np.zeros((N,2))
    for t,l,p,v in E['dbass']:
        q=tt(l+.04); f=440*2**((p-69)/12); x=np.stack([saw(f*c*q+r.random()) for c in (.994,1.0,1.007)],0); x=np.stack([x[0]+x[1]*.8,x[2]+x[1]*.8],1)+.8*np.sign(np.sin(np.pi*f*q))[:,None]
        a=np.minimum(1,q/.003)*np.minimum(1,np.maximum(0,(l+.04-q)/.03)); lo=lp(x,320,4); hi=lp(x,2600,2); e=np.exp(-q/.05)[:,None]; add(d,(lo*(1-.75*e)+hi*.75*e)*a[:,None]*v,t)
    d=sat(d,1.6,.9); d=eq(d,('hp',45),('pk',900,3,.8),('pk',2400,2,1)); mm=d.mean(1); lo=lp(mm,160,4); d=hp(d,160,4)+lo[:,None]; o['dbass']=d*.55
    # ピコピコ（ミライ）
    for t,l,p in E['blip']:
        q=tt(.16); f=440*2**((p-69)/12); x=(np.sign(np.sin(2*np.pi*f*q))*.5+saw(f*1.005*q)*.4)*np.exp(-q/.06); 
        for k in range(4): add(o['fx'],pan(lp(x,5200)*.5**k,(.5,-.5)[k%2]*(k>0)),t+k*.1875,.55)
    # 口笛: 正弦＋息
    W=np.zeros((N,2)); import comp
    for b,ph in E['whistle_phrase']:
        P=getattr(comp,ph); ns=[(comp.T(b,s),comp.T(b,s+dd)-comp.T(b,s),p+12,v) for s,p,dd,v,a in P if not (b==13 and s>8)]
        t0=ns[0][0]-.05; t1=ns[-1][0]+ns[-1][1]+.12; q=tt(t1-t0); f=np.zeros(len(q)); a=np.zeros(len(q)); cur=ns[0][2]-2.0
        tg=np.full(len(q),ns[0][2],float)
        for t,l,p,v in ns:
            i=int((t-t0-.012)*SR); tg[i:]=p; j=int((t-t0)*SR); e=int((t-t0+l)*SR); L=e-j; w=np.arange(L)/SR; a[j:e]=np.maximum(a[j:e],(v/110)*np.minimum(1,w/.016)*np.minimum(1,(L/SR-w)/.03))
        tg=lp(tg-tg[0],22,1)+tg[0]-.9*np.exp(-q/.03); vib=.22*np.sin(2*np.pi*6.1*q)*np.clip(lp(a,3,1),0,1); f=440*2**((tg+vib-69)/12); s=np.sin(2*np.pi*glide_osc(f)); br=r.standard_normal(len(q))
        a=lp(a,45,1); air=bp(br,1500,6000)*.10+s*lp(br,300)*.5; add(W,(s*.7+.03*np.sin(4*np.pi*glide_osc(f))+air)*a,t0)
    o['whistle']=W*.8
    for k,v in o.items(): sf.write(f'stems/syn_{k}.wav',v.astype('f4'),SR,subtype='FLOAT')
    print({k:round(float(np.abs(v).max()),2) for k,v in o.items()})
if __name__=='__main__': build()
