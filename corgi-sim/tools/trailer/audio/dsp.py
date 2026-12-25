"""共通の信号処理（numpy/scipy だけ）"""
import numpy as np
from scipy import signal as S
SR=48000; DUR=50.0; N=int(SR*DUR)
def db(x): return 10**(x/20)
def st(x): return x if x.ndim==2 else np.stack([x,x],1)
def hp(x,f,o=2): return S.sosfilt(S.butter(o,f,'hp',fs=SR,output='sos'),x,axis=0)
def lp(x,f,o=2): return S.sosfilt(S.butter(o,min(f,SR*.49),'lp',fs=SR,output='sos'),x,axis=0)
def bp(x,a,b,o=2): return S.sosfilt(S.butter(o,[a,min(b,SR*.49)],'bp',fs=SR,output='sos'),x,axis=0)
def _bq(kind,f,g,q):
    A=10**(g/40); w=2*np.pi*f/SR; c=np.cos(w); al=np.sin(w)/(2*q)
    if kind=='pk': b=[1+al*A,-2*c,1-al*A]; a=[1+al/A,-2*c,1-al/A]
    else:
        s=2*np.sqrt(A)*al
        if kind=='ls':
            b=[A*((A+1)-(A-1)*c+s),2*A*((A-1)-(A+1)*c),A*((A+1)-(A-1)*c-s)]; a=[(A+1)+(A-1)*c+s,-2*((A-1)+(A+1)*c),(A+1)+(A-1)*c-s]
        else:
            b=[A*((A+1)+(A-1)*c+s),-2*A*((A-1)+(A+1)*c),A*((A+1)+(A-1)*c-s)]; a=[(A+1)-(A-1)*c+s,2*((A-1)-(A+1)*c),(A+1)-(A-1)*c-s]
    return np.array(b)/a[0],np.array(a)/a[0]
def eq(x,*bands):
    """bands: ('hp',f) ('lp',f) ('pk',f,gain,q) ('ls',f,g) ('hs',f,g)"""
    for b in bands:
        if b[0]=='hp': x=hp(x,b[1],b[2] if len(b)>2 else 2)
        elif b[0]=='lp': x=lp(x,b[1],b[2] if len(b)>2 else 2)
        else:
            B,A=_bq(b[0],b[1],b[2],b[3] if len(b)>3 else .8); x=S.lfilter(B,A,x,axis=0)
    return x
def comp(x,thr=-20,ratio=3,atk=8,rel=120,mk=0,key=None,mix=1.0,knee=6):
    H=32; k=np.abs(key if key is not None else x); k=k.max(1) if k.ndim==2 else k
    n=len(k)//H; e=np.sqrt((k[:n*H].reshape(n,H)**2).mean(1)+1e-12); L=20*np.log10(e+1e-9)
    ov=L-thr; g=np.where(ov<-knee/2,0,np.where(ov>knee/2,ov,(ov+knee/2)**2/(2*knee)))*(1-1/ratio)
    a=np.exp(-H/SR/(atk/1e3)); r=np.exp(-H/SR/(rel/1e3)); o=np.empty(n); s=0.0
    for i,v in enumerate(g.tolist()):
        c=a if v>s else r; s=c*s+(1-c)*v; o[i]=s
    G=db(-np.interp(np.arange(len(k)),np.arange(n)*H+H/2,o)+mk); G=G[:,None] if x.ndim==2 else G
    return x*G*mix+x*(1-mix)
def sat(x,drive=2.0,mix=1.0,asym=0.0,os=2):
    u=S.resample_poly(x,os,1,axis=0); y=np.tanh(drive*u+asym)-np.tanh(asym); y=S.resample_poly(y,1,os,axis=0)[:len(x)]/np.tanh(drive)
    return y*mix+x*(1-mix)
def pan(x,p):
    """-1..1 等電力"""
    a=(p+1)*np.pi/4; l,r=np.cos(a)*2**.5,np.sin(a)*2**.5
    return np.stack([x*l,x*r],1) if x.ndim==1 else x*np.array([min(l,1.2),min(r,1.2)])
def width(x,w):
    m=x.mean(1,keepdims=True); return m+(x-m)*w
def ir(rt=1.2,pre=.012,bright=6000,low=1.1,seed=1,early=.5,dens=1.0,lowcut=180):
    r=np.random.default_rng(seed); n=int(SR*(rt*1.15+pre)); t=np.arange(n)/SR; o=np.zeros((n,2))
    edges=[(60,250,low),(250,1000,1.05),(1000,3000,1.0),(3000,7000,.72),(7000,15000,.45)]
    for a,b,m in edges:
        z=bp(r.standard_normal((n,2)),a,b,2)*np.exp(-6.91*t/(rt*m))[:,None]; o+=z
    o*=(1-np.exp(-t/.012))[:,None]
    o=lp(hp(o,lowcut),bright); p=int(pre*SR); out=np.zeros((n+p,2)); out[p:]+=o; out/=np.sqrt((out**2).sum(0)).mean()
    for k in range(9):
        i=int(SR*(.004+.046*r.random()**1.2)); out[i,r.integers(2)]+=early*r.choice([-1,1])*(.35*np.exp(-i/SR/.03))
    return out
def conv(x,h,n=None):
    x=st(x); y=np.stack([S.fftconvolve(x[:,c],h[:,c]) for c in (0,1)],1); return y[:n or len(x)]
def add(buf,x,t,g=1.0):
    x=st(x); i=int(round(t*SR)); j=0
    if i<0: j=-i; i=0
    e=min(len(buf),i+len(x)-j)
    if e>i: buf[i:e]+=x[j:j+e-i]*g
def fade(x,a=.002,b=.01):
    x=x.copy(); na,nb=int(a*SR),int(b*SR); s=(slice(None),None) if x.ndim==2 else slice(None)
    if na: x[:na]*=np.linspace(0,1,na)[s]
    if nb: x[-nb:]*=np.linspace(1,0,nb)[s]
    return x
def curve(pts,n=N):
    """[(秒,dB)] を直線補間した振幅"""
    t=np.arange(n)/SR; return db(np.interp(t,[p[0] for p in pts],[p[1] for p in pts]))[:,None]
def tpeak(x): return np.abs(S.resample_poly(x,4,1,axis=0)).max()
def limiter(x,ceil=-1.2,look=2.5,rel=90):
    c=db(ceil); u=np.abs(S.resample_poly(x,4,1,axis=0)).max(1); u=u[:len(x)*4].reshape(-1,4).max(1)
    H=16; n=len(x)//H; p=u[:n*H].reshape(n,H).max(1); need=np.minimum(1,c/np.maximum(p,1e-9))
    L=int(look/1e3*SR/H)+1; from scipy.ndimage import minimum_filter1d,uniform_filter1d
    m=minimum_filter1d(need,2*L+1); r=np.exp(-H/SR/(rel/1e3)); o=np.empty(n); s=1.0
    for i,v in enumerate(m.tolist()):
        s=v if v<s else r*s+(1-r)*v; o[i]=s
    o=uniform_filter1d(o,L); g=np.interp(np.arange(len(x)),np.arange(n)*H+H/2,o); y=x*g[:,None]
    return y,g
