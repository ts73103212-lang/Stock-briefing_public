"""効果音の合成 → stems/sfx_*.wav（種類ごと）と hits.json"""
import json,numpy as np,soundfile as sf
from dsp import *
r=np.random.default_rng(11)
def tt(d): return np.arange(int(d*SR))/SR
H=[]; B={}
def put(bus,x,t,g=1.0,k=None,v=None):
    add(B.setdefault(bus,np.zeros((N,2))),x,t,g)
    if k: H.append({"t":round(float(t),4),"k":k,"v":round(float(v if v is not None else 1),2)})
def reson(x,f,q): 
    b,a=S.iirpeak(f,q,fs=SR); return S.lfilter(b,a,x)
def tvfilt(x,F,Q,hop=64):
    """時間で動く共鳴（2次、状態変数型）。F: 周波数の列"""
    n=len(x); y=np.empty(n); lo=bd=0.0; f=2*np.sin(np.pi*np.minimum(F,SR/6.5)/SR); q=1/Q
    for i,(v,c) in enumerate(zip(x.tolist(),f.tolist())):
        lo+=c*bd; h=v-lo-q*bd; bd+=c*h; y[i]=bd
    return y
def bark(dur=.2,f0=205,pk=350,end=175,size=1.0,seed=3,rough=1.0):
    """「ワン！」 1周期ずつ乱れる声帯パルス＋息の雑音 → 口の開き（ウ→ア→ン）の共鳴。
    低い1つおきのパルスと周期の乱れでだみ声、立ち上がりは 12ms で鋭く"""
    R=np.random.default_rng(seed); L=dur+.14; t=tt(L); n=len(t); u=t/dur
    fc=np.interp(u,[0,.10,.30,.60,1,1.7],[f0,f0*1.3,pk,pk*.88,end,end*.78]); g=np.zeros(n+4000); i=0.0; k=0
    ro=np.interp(np.arange(n)/SR/dur,[0,.08,.25,.7,1,1.5],[1.5,.9,.55,.9,1.4,1.6])*rough
    while i<n:
        c=int(i); P=SR/(fc[c]*(1+R.normal(0,.028*ro[c]))); m=int(P); q=np.arange(m)/P
        op=R.uniform(.52,.66); w=np.where(q<op*.72,np.sin(np.pi*q/(op*.72)/2)**2,np.where(q<op,np.cos(np.pi*(q-op*.72)/(op*.28)/2),0)); amp=(1-.34*ro[c]*(k%2))*(1+R.normal(0,.13*ro[c]))
        g[c:c+m]+=w*amp*(350/fc[c])**.3; i+=P; k+=1
    fl=g[:n]; s=np.diff(fl,prepend=0)*6.0; nz=R.standard_normal(n)
    asp=hp(nz,500)*(.16+.9*fl)*np.interp(u,[0,.04,.18,.5,1,1.3,1.7],[.9,.75,.42,.34,.36,.22,.05]); s=s+asp*.40
    F1=np.interp(u,[0,.07,.24,.58,1,1.5],[420,640,930,860,520,380])/size; F2=np.interp(u,[0,.08,.26,.6,1],[900,1200,1560,1480,1180])/size; F3=np.interp(u,[0,.25,1],[2400,2850,2550])/size
    y=tvfilt(s,F1,3.6)+tvfilt(s,F2,4.2)*.95+tvfilt(s,F3,4.5)*.62+tvfilt(s,np.full(n,4000/size),4)*.40+tvfilt(s,np.full(n,5600/size),4)*.20+lp(s,260)*.35
    a=np.interp(u,[0,.02,.07,.16,.32,.58,.80,1.0,1.25,1.7],[0,.35,.85,1,.97,.74,.36,.13,.05,0]); y=y*a+.10*bp(nz,900,5000)*np.interp(u,[0,.75,.95,1.3,1.7],[0,0,1,.4,0])*.5
    y=y/np.abs(y).max(); y=np.tanh(2.3*y)/np.tanh(2.3); y=eq(y,('hp',130),('pk',420,-2,1),('pk',1250,3,.8),('pk',2900,3.5,.9),('lp',11000))
    return fade(y/np.abs(y).max(),.0008,.02)
def impact(v=1.0,low=1.0,f0=105,f1=34,dec=.42,bright=1.0):
    t=tt(1.5); f=f1+(f0-f1)*np.exp(-t/.07); s=np.sin(2*np.pi*np.cumsum(f)/SR)*np.exp(-t/dec); s=np.tanh(2.2*s)*low
    n=r.standard_normal((len(t),2)); boom=lp(n,420)*np.exp(-t/.16)[:,None]*1.6; crack=bp(n,900,6500)*np.exp(-t/.028)[:,None]*1.1*bright; tail=bp(n,300,2800)*np.exp(-t/.33)[:,None]*.28
    return fade((s[:,None]*.95+boom+crack+tail)*v*.62,.0005,.2)
def whoosh(d=.45,pkp=.78,a=500,b=5200,v=1.0,dirn=1,tail=.18):
    L=d+tail; t=tt(L); u=np.clip(t/d,0,1.6); n=r.standard_normal(len(t)); f=np.interp(u,[0,pkp,1.0,1.6],[a,b,b*.8,a*1.4]); y=tvfilt(n,f,1.6)+.35*tvfilt(r.standard_normal(len(t)),f*1.9,2.2)
    e=np.where(u<1,(u/1.0)**2.6,np.exp(-(t-d)/.045)); y*=e; p=np.interp(u,[0,1,1.6],[-.85*dirn,.1*dirn,.8*dirn]); an=(p+1)*np.pi/4
    return fade(np.stack([y*np.cos(an),y*np.sin(an)],1)*v*.8,.01,.03)
def bell(v=1.0,f=1046,seed=1):
    t=tt(1.5); R=np.random.default_rng(seed); y=np.zeros(len(t))
    for q,a,d in ((.5,.35,1.1),(1,1,.75),(1.183,.55,.6),(1.506,.5,.5),(2.0,.8,.45),(2.514,.45,.32),(2.662,.4,.3),(3.011,.5,.24),(4.166,.35,.16),(5.433,.28,.11),(6.796,.2,.07)):
        y+=a*np.sin(2*np.pi*f*q*(1+R.normal(0,.0008))*t+R.random()*6)*np.exp(-t/d)
    y=y*.16+bp(R.standard_normal(len(t)),2500,9000)*np.exp(-t/.004)*.8; return fade(np.tanh(1.4*y)*v,.0003,.3)
def press():
    t=tt(.2); n=r.standard_normal(len(t)); o=bp(n,1200,5000)*np.exp(-t/.005)*1.6+np.sin(2*np.pi*(150+260*np.exp(-t/.012))*t)*np.exp(-t/.045)*1.0
    y=np.zeros(int(.9*SR)); y[:len(o)]+=o; i=int(.075*SR); y[i:i+len(o)]+=bp(r.standard_normal(len(t)),2000,7000)*np.exp(-t/.0035)*.8
    q=tt(.8)
    for k,(dl,f) in enumerate(((.02,1318.5),(.105,1975.5))):
        j=int(dl*SR); w=q[:len(y)-j]; y[j:j+len(w)]+=(np.sin(2*np.pi*f*w)+.3*np.sin(4*np.pi*f*w)+.12*np.sin(2*np.pi*f*3.01*w))*np.exp(-w/(.07 if k==0 else .2))*(.42 if k==0 else .5)*np.minimum(1,w/.002)
    return fade(y,.0003,.1)
def coin(v=1.0):
    t=tt(.35); f=r.uniform(2600,4700); y=np.zeros(len(t))
    for q,a,d in ((1,.7,.09),(1.47,.9,.07),(1.93,.7,.05),(2.51,.55,.035),(3.2,.3,.02)): y+=a*np.sin(2*np.pi*min(f*q*r.uniform(.99,1.01),17000)*t+r.random()*6)*np.exp(-t/(d*r.uniform(.6,1.3)))
    k=int(r.uniform(.022,.05)*SR); y[k:]+=.6*y[:-k]; return fade(y*.22*v,.0003,.05)
def coins(d,n,v=1.0,dens=lambda u:1-u*.6):
    o=np.zeros((int((d+.5)*SR),2)); c=0
    while c<n:
        u=r.random()
        if r.random()<dens(u): add(o,pan(coin(r.uniform(.25,1)*v),r.uniform(-.9,.9)),u*d); c+=1
    return o
def card(v=1.0):
    t=tt(.11); n=r.standard_normal(len(t)); f=np.interp(t,[0,.02,.05,.11],[1500,5200,3000,1800]); y=tvfilt(n,f,1.3)*np.exp(-t/.018)*(.6+.4*np.sign(np.sin(2*np.pi*95*t)))+np.where(t>.045,1,0)*bp(n,700,3500)*np.exp(-np.maximum(t-.045,0)/.007)*1.6
    return fade(y*v*.8,.001,.01)
def poof(v=1.0):
    t=tt(.2); n=r.standard_normal((len(t),2)); y=bp(n,500,2600)*(np.exp(-t/.035)*(1-np.exp(-t/.004)))[:,None]*1.2; q=np.sin(2*np.pi*np.cumsum(520+900*np.minimum(1,t/.06))/SR)*np.exp(-t/.035)*.45; return fade((y+q[:,None])*v,.001,.03)
def heart(v=1.0):
    t=tt(.55); y=np.zeros(len(t))
    for d,g,f in ((0,1,62),(.17,.72,74)):
        w=np.maximum(t-d,0); y+=np.where(t>=d,g*np.sin(2*np.pi*(f*w+1.6*(1-np.exp(-w/.02))))*np.exp(-w/.075)*np.minimum(1,w/.004),0)
    y=np.tanh(3.2*y); return fade((y+.35*bp(y,130,420))*v,.001,.05)
def tick(i,v=1.0):
    t=tt(.4); n=r.standard_normal(len(t)); y=bp(n,3000,11000)*np.exp(-t/.0028)*1.8
    for q,a,d in (((3950,.9,.022),(6320,.6,.014),(2350,.55,.03),(8900,.3,.009),(1180,.35,.018)) if i%2==0 else ((3300,.9,.024),(5400,.6,.015),(1960,.6,.034),(7600,.3,.009),(980,.4,.02))): y+=a*np.sin(2*np.pi*q*t)*np.exp(-t/d)
    k=int(.036*SR); y[k:]+=.33*y[:-k].copy(); return fade(y*.55*v,.0002,.1)
def sparkle(v=1.0,ns=(2637,3136,3951,5274,6272,7902),sp=.028,dec=.5):
    y=np.zeros((int((dec*3+len(ns)*sp)*SR),2)); 
    for i,f in enumerate(ns):
        w=tt(dec*3); x=(np.sin(2*np.pi*f*w)+.5*np.sin(2*np.pi*f*1.004*w)+.25*np.sin(2*np.pi*f*2.76*w)*np.exp(-w/.05))*np.exp(-w/(dec*(.45+.55*(i==len(ns)-1))))*(1+.35*np.sin(2*np.pi*11*w+i)); add(y,pan(x,(-.6,.6)[i%2]*(i/len(ns))),i*sp,.16)
    return fade(y*v,.0005,.2)
def katana():
    """鞘走り(16.0の直前)→一閃→鋼の鳴り。戻り値の先頭は 16.0 の 0.2 秒前"""
    pre=.2; L=2.0; t=tt(L); n=r.standard_normal(len(t)); o=np.zeros((len(t),2)); u=t/pre
    sc=tvfilt(n,np.interp(t,[0,pre,pre+.03],[2300,7200,7400]),5)*np.where(t<pre,(u.clip(0,1))**1.4,np.exp(-np.maximum(t-pre,0)/.01))*.26*(.7+.3*np.sin(2*np.pi*210*t)); o+=pan(sc,-.4)
    w=np.maximum(t-pre,0); on=t>=pre
    sw=tvfilt(r.standard_normal(len(t)),np.interp(w,[0,.05,.2],[7000,3200,900]),1.4)*on*np.exp(-w/.075)*np.minimum(1,w/.0015); an=np.interp(w,[0,.16],[0,np.pi/2]); o+=np.stack([sw*np.cos(an),sw*np.sin(an)],1)*1.3
    ring=np.zeros((len(t),2))
    for f,a,d in ((2217,.35,.5),(3135,.6,.5),(3151,.5,.48),(4699,.5,.42),(4731,.45,.4),(6271,.6,.5),(6644,.45,.42),(8372,.4,.32),(9956,.3,.22),(11840,.2,.15)):
        x=a*np.sin(2*np.pi*f*w*(1+.0012*np.exp(-w/.05))+r.random()*6)*np.exp(-w/d)*on*np.minimum(1,w/.0012); ring+=pan(x,r.uniform(-.7,.7))
    cl=bp(r.standard_normal(len(t)),3500,14000)*np.exp(-w/.006)*on; return fade(o*.75+ring*.27+cl[:,None]*1.2,.002,.3)
def riser(d,v=1.0,f0=220,f1=880,noise=1.0):
    t=tt(d); u=t/d; n=r.standard_normal((len(t),2)); F=np.interp(u,[0,1],[600,9000]); y=np.stack([tvfilt(n[:,0],F,1.5),tvfilt(n[:,1],F,1.5)],1)*.5*noise
    f=f0*(f1/f0)**(u**1.3); s=sum((2*((np.cumsum(f*c)/SR+k*.3)%1)-1) for k,c in enumerate((.993,1,1.008))); s=lp(s,2600)*.13*(1+.5*np.sign(np.sin(2*np.pi*np.cumsum(4+12*u**2)/SR))); y+=s[:,None]; return fade(y*(u**2.0)[:,None]*v,.01,.006)
def reverse(x,d): 
    y=st(x)[::-1]; return fade(y[-int(d*SR):],.05,.004)
def scratch(src,mv,d,v=1.0):
    """src を針でこする: mv=[(時間比,位置秒)]"""
    t=tt(d); p=np.interp(t/d,[a for a,_ in mv],[b for _,b in mv]); p=lp(p-p[0],60,1)+p[0]; i=np.clip(p*SR,0,len(src)-2); k=i.astype(int); f=(i-k)[:,None]; y=src[k]*(1-f)+src[k+1]*f; sp=np.abs(np.gradient(p)*SR); return fade(y*np.minimum(1,sp/.5)[:,None]*v,.003,.005)
def drop(d=1.55):
    t=tt(d); u=t/d; f=70+1050*np.exp(-u*3.4); f*=1+.02*np.sin(2*np.pi*(9-5*u)*t); ph=np.cumsum(f)/SR; x=np.sin(2*np.pi*ph)*.6+.28*(2*(ph*1.006%1)-1)+.2*(2*(ph*.5%1)-1); x=lp(x,2800); n=tvfilt(r.standard_normal(len(t)),np.maximum(180,f*3),1.5)*.5
    return fade((x+n)*np.interp(u,[0,.04,.6,1],[0,1,.7,0]),.005,.05)
def alarm(v=1.0):
    t=tt(.21); f=np.where(t<.105,932.3,740.0); ph=np.cumsum(f)/SR; return fade(lp(np.sin(2*np.pi*ph)+.3*np.sin(6*np.pi*ph),3000)*v*np.minimum(1,(.21-t)/.03),.004,.02)
def thump(v=1.0):
    return impact(v,.8,125,52,.11,.55)[:int(.5*SR)]
def pon(f=520,v=1.0):
    """栓が抜けるような「ポン」"""
    t=tt(.2); fr=f*(1+.75*np.minimum(1,t/.03)); y=np.sin(2*np.pi*np.cumsum(fr)/SR)*np.exp(-t/.042)*np.minimum(1,t/.0015)+.25*np.sin(4*np.pi*np.cumsum(fr)/SR)*np.exp(-t/.02); y+=bp(r.standard_normal(len(t)),900,4500)*np.exp(-t/.006)*.7; return fade(y*v,.0004,.03)
def pillar(i,v=1.0):
    """太い柱がせり上がる: ドッ＋上へ抜ける音程"""
    t=tt(.16); f=130*2**(i*3/12)*(1+.5*np.minimum(1,t/.06)); ph=np.cumsum(f)/SR; y=np.tanh(2.2*(np.sin(2*np.pi*ph)+.5*(2*(ph%1)-1)))*np.exp(-t/.05); y=lp(y,2600)+bp(r.standard_normal(len(t)),500,4000)*np.exp(-t/.014)*1.2; return fade(y*v,.001,.03)
def boing(v=1.0):
    """口琴（ビヨーン）: おかしみの一音"""
    L=.62; t=tt(L); f=146.8*(1+.012*np.sin(2*np.pi*6*t)); s=2*((np.cumsum(f)/SR)%1)-1; c=np.interp(t,[0,.05,.16,.3,.45,L],[700,2300,1000,2100,900,600]); y=tvfilt(s,c,7)+.25*lp(s,700); return fade(np.tanh(1.5*y)*np.exp(-t/.23)*v,.001,.06)
def shadow(v=1.0):
    """黒い影の一声代わり: 低い唸りが 3 音ぶん口の形を変える＋重い鐘"""
    L=1.0; t=tt(L); u=t; f=np.interp(u,[0,.1,.3,.55,.8],[66,64,69,60,52])*(1+.01*lp(r.standard_normal(len(t)),30,1)*8); ph=np.cumsum(f)/SR; g=np.maximum(0,np.sin(2*np.pi*ph))**3; g=np.diff(g,prepend=0)*60+.12*r.standard_normal(len(t))
    F1=np.interp(u,[0,.08,.14,.30,.40,.55,.8],[330,340,720,740,430,460,400]); F2=np.interp(u,[0,.08,.14,.30,.40,.55,.8],[1050,1050,1150,1200,1750,1800,1500])
    y=tvfilt(g,F1,6)+.6*tvfilt(g,F2,8)+.25*tvfilt(g,np.full(len(t),2500.),7); a=np.interp(u,[0,.03,.09,.13,.27,.33,.38,.58,.8],[0,.7,.55,1,.9,.45,.9,.7,0]); y=y*a; y=y/np.abs(y).max()
    b=sum(q*np.sin(2*np.pi*61.7*m*t+q)*np.exp(-t/d) for m,q,d in ((1,1,.5),(2.02,.55,.42),(2.98,.4,.3),(4.21,.3,.22),(5.43,.18,.16))); b=np.tanh(1.8*b); k=bp(r.standard_normal(len(t)),200,1600)*np.exp(-t/.02); return fade((y*.75+b*.6+k*.5)*v,.001,.1)
def firework(v=1.0,seed=0):
    """遠い花火: ドン…パラパラ"""
    R=np.random.default_rng(seed); t=tt(1.5); b=lp(R.standard_normal((len(t),2)),260)*(np.exp(-t/.16)*np.minimum(1,t/.004))[:,None]*3.2+bp(R.standard_normal((len(t),2)),400,1800)*np.exp(-t/.07)[:,None]*.35; c=np.zeros((len(t),2))
    for _ in range(46): q=tt(.012); add(c,pan(bp(R.standard_normal(len(q)),1800,8000)*np.exp(-q/.0016)*R.uniform(.2,1),R.uniform(-.9,.9)),.16+R.gamma(2.2,.16),.75)
    return fade((b+c)*v,.001,.2)
def ding(f,v=1.0,d=.22):
    t=tt(d*4); return fade((np.sin(2*np.pi*f*t)+.35*np.sin(2*np.pi*f*2.01*t)*np.exp(-t/.05)+.15*np.sin(2*np.pi*f*5.4*t)*np.exp(-t/.015))*np.exp(-t/d)*np.minimum(1,t/.0015)*v,.0005,.05)
def build():
    global H; H.clear(); B.clear()
    bk=bark(.20,205,352,175,1.03,3); bk2=bark(.18,260,430,220,.95,5); sm=bark(.145,270,430,230,.95,8); smb=bark(.125,300,480,250,.9,9)
    # 針を落とす音と、レコードのプチプチ
    put('fx',lp(impact(.25,.6,70,45,.06,.6),2500),0.0,1,'needle',.4)
    c=np.zeros((N,2))
    for a,b,g,rate in ((0,2,1.0,22),(2,8,.28,14),(8,12,.35,14),(16.4,24,.3,12),(24,28,.35,12)):
        for _ in range(int((b-a)*rate)): t=tt(.004); x=r.standard_normal(len(t))*np.exp(-t/r.uniform(.0002,.0011))*r.uniform(.05,.6)**1.5*g; add(c,pan(x,r.uniform(-.6,.6)),r.uniform(a,b-.05))
        i,j=int(a*SR),int(b*SR); q=bp(r.standard_normal((j-i,2)),300,7000)*.006*g*(1+.4*np.sin(2*np.pi*np.arange(j-i)/SR/1.8))[:,None]; c[i:j]+=fade(q,.02,.05)
    put('vinyl',hp(c,250)*1.3,0)
    # 映像側の細かい時刻
    for t,g in ((2.5,1.1),(3.0,.8),(36.0,.4),(36.5,1.25),(39.0,.4),(40.0,1.2)): put('thump',thump(g),t,1,'text',g)
    for i in range(6): put('pillar',pan(pillar(i,.75+.05*i),(-.5,.45,-.25,.3,-.1,0)[i]),7.64+i*.06,1,'pillar',.5+.08*i)
    put('whoosh',whoosh(.2,.9,1200,6500,.85,1,.12),7.99,.9,'pass',.5)
    q=press(); q[int(.02*SR):]*=.45; put('press',q,16.35,.85,'sell',.7); put('ui',ding(880,.7,.10),16.37,.5)
    for i in range(16): put('ui',pan(ding(880*2**(i*1.0/12),1,.018),-.3+.04*i),20.05+i*.04,.42+.012*i,'count' if i%4==0 else None,.3)
    put('ui',ding(2349,1,.28),20.65,.62,'count_end',.7); put('ui',ding(3520,1,.2),20.65,.35)
    put('whoosh',whoosh(.2,.85,700,4200,.6,-1),20.82,.8); put('pon',pon(430,.7),21.0,.8,'phone2',.5)
    put('whoosh',whoosh(.27,.9,350,3000,.8,1,.1),23.74,.7,'paw_open',.6)
    for i,t in enumerate(list(np.arange(24,27,.5))+list(np.arange(27,28,.25))): put('pon',pan(pon((440,494,587,523,659,587,698,740,784,880)[i],.9),(-.3,.3)[i%2]),t,1.0)
    put('boing',boing(),26.0,1.0,'funny',.7)
    put('shadow',shadow(),35.2,1.0,'shadow',.9)
    for i,(t,g,p) in enumerate(((42.0,.8,-.6),(42.5,1,.6),(43.5,.9,-.5),(45.0,1,.5),(46.5,.9,-.6),(47.0,.8,.6))): put('fw',3.6*firework(g,i)*np.array([1-max(0,p),1+min(0,p)]),t,1,'firework',.5)
    put('pon',pon(660,1),44.0,1.0,'board',.6); put('ui',ding(1976,.8,.16),44.03,.4)
    # 2.0 ワン！
    put('rise',reverse(conv(impact(.6,.2,bright=1.4),ir(.9,seed=5)),.42),1.58,1.1,'inhale',.5)
    put('bark',bk,2.0,1.15,'bark',1); put('imp',impact(1.0),2.0,1.0,'impact',1)
    put('fx',sparkle(.8,(2093,2637,3136,4186),.02,.3),3.0,.7); put('bark',sm,3.0,.42,'bark_small',.4); put('bark',smb,3.25*1.0,.36,'bark_small',.35)
    for t,dn,g in ((4.0,1,.85),(6.0,-1,1.0),(8.0,1,.6),(12.0,1,.8),(18.0,-1,.9),(20.0,1,.9),(22.0,-1,.9),(24.0,1,.8),(28.0,-1,1.1),(30.0,1,.7),(31.0,-1,.75),(32.0,1,.75),(33.0,-1,.8),(37.0,1,.45),(38.0,-1,.45),(39.0,1,.8),(40.0,-1,.45),(42.0,1,1.1)):
        d=.42 if t in (6,28,42) else .30; put('whoosh',whoosh(d,.8,450,5600,g,dn),t-d,1,'whoosh',.5*g)
    put('imp',impact(.45,.5,bright=.9),4.0,1,'cut',.5)
    put('imp',impact(1.1,1.0,115,32,.55),6.0,1,'title',1); put('fx',sparkle(.7,(2349,2960,3520,4699,5920),.03,.5),6.06,.6)
    for i,t in enumerate((8.0,8.25,8.5)): put('bell',pan(bell((1,.86,.95)[i],1174.7,i),(-.12,.12,0)[i]),t,1.0,'bell',1-.1*i)
    put('press',press(),10.0,1.0,'press',1); put('imp',impact(.35,.8,90,40,.2,.4),10.0,1)
    for i,p in enumerate(np.arange(10.25,11.9,.125)): # 値がじりじり上がる
        q=tt(.05); f=660*2**(i*1.0/12); put('ui',pan((np.sin(2*np.pi*f*q)+.3*np.sin(6*np.pi*f*q))*np.exp(-q/.014),(-.3,.3)[i%2]),p,.20+.012*i)
    put('rise',riser(1.93,.85,220,880),10.0,1,'riser',.6)
    put('imp',impact(1.0,1,110,36,.4),12.0,1,'burst',1); put('coin',coins(1.7,95,1.0),12.02,1,'coins',1); put('coin',coins(.35,26,1.1,lambda u:1),12.0,.9); put('fx',sparkle(1,(1760,2217,2637,3520,4435,5274,7040),.026,.5),12.0,.7)
    put('coin',coins(.5,14,.8),13.0,.8,'coins',.6)
    put('fx',np.asarray(st(drop())),14.02,.50,'drop',1); put('imp',impact(.95,1.1,95,28,.6,.8),14.0,1,'crash',1); put('imp',lp(impact(.9,1.1,80,27,.6,.4),900),14.75,.75,'thud',.7)
    for t,g in ((14.5,.75),(15.0,.9),(15.5,1.0)): put('heart',heart(g),t,1.15,'heart',g)
    for i in range(3): put('alarm',pan(alarm(),(.45,-.45)[i%2]),14.75+i*.375,.20-.03*i,'alarm' if i==0 else None,.4)
    k=katana(); put('sword',k,15.82,1.15,'slash',1); 
    put('fx',sparkle(.6,(3136,3951,4699),.03,.3),17.5,.6); put('bark',sm,17.75,.30,'bark_small',.3)
    for t in (18.0,20.0,22.0): put('imp',impact(.55,.8,100,42,.22,.8),t,1,'cut',.7)
    q=tt(.16); put('ui',(np.sin(2*np.pi*np.cumsum(500+1500*(q/.16)**2)/SR)*np.exp(-q/.06)),18.5,.6,'pop',.3)
    q=tt(.16); put('ui',(np.sin(2*np.pi*np.cumsum(500+1500*(q/.16)**2)/SR)*np.exp(-q/.06)),19.0,.55,'pop',.3)
    put('bell',bell(.4,1568,7),20.5,.55); 
    for i in range(30): put('card',pan(card(.65+.35*(i%6==0)),-.75+.3*(i%6)),22.1+i*.8/30,.85,'card' if i%3==0 else None,.5)
    for i,t in enumerate(list(np.arange(24,27,.5))+list(np.arange(27,28,.25))): put('poof',poof(.8 if t<27 else .7),t,.8,'costume',.7 if t<27 else .85)
    put('bark',bk2,25.75,.46,'bark_small',.4); 
    put('rise',riser(.95,.55,330,1320),27.0,1)
    put('imp',impact(1.3,1.0,118,34,.5),28.0,1,'battle',1)
    for i in range(4): put('imp',impact(.95,1,108,34,.38,1.25),30+i,1,'vs',1); put('sword',k[int(.2*SR):int(1.1*SR)],30+i,.34)
    put('imp',impact(.6,1,80,28,.8,.3),34.0,.8,'blackout',.8)
    for i in range(4): put('tick',pan(tick(i),(-.22,.22)[i%2]),34+i*.5,1.35,'tick',.8)
    t=tt(2.0); f=np.interp(t,[0,1.2,2],[36.7,36.7,61.7]); ph=np.cumsum(f)/SR; dr=np.sin(2*np.pi*ph)+.5*np.sin(4*np.pi*ph)+.25*np.sin(6*np.pi*ph+np.sin(2*np.pi*.8*t)); dr=np.tanh(1.8*dr)+.6*lp(r.standard_normal(len(t)),200); put('drone',fade(dr*np.interp(t,[0,.3,1.6,1.95,2],[0,.6,.8,1,0]),.05,.02),34.0,.36,'drone',.4)
    put('spark',sparkle(1.3,(2637,3322,3951,5274,6645,7902),.024,.75),35.0,1.1,'glint',1)
    put('rise',reverse(conv(impact(.8,.2,bright=1.6),ir(1.1,seed=6)),.55),35.44,.9,'suck',.8); put('rise',riser(.48,.8,247,988),35.5,1)
    put('imp',impact(1.3,1.0,118,35,.42),36.0,1,'drop',1); 
    for t in (36.5,37,37.5,38,38.5,39.5,40,40.5): put('card',st(card(1.0)),t,1.2,'flash',.4)
    put('bark',sm,38.75,.5,'bark_small',.3); put('bark',smb,38.905,.46)
    put('imp',impact(1.0,1.0,110,36,.4),39.0,1,'impact',1); put('coin',coins(1.2,40,.7),39.05,.6)
    put('rise',reverse(conv(impact(.8,.2,bright=1.5),ir(1.0,seed=8)),.44),41.56,1.2,'inhale',.8)
    put('imp',impact(1.2,1.1,118,31,.6),42.0,1,'landing',1); put('coin',coins(1.4,46,.7),42.03,.55); put('fx',sparkle(.9,(2093,2637,3136,4186,5274),.028,.5),42.0,.6)
    put('bark',sm,44.75,.5,'bark_small',.3); put('bark',smb,44.905,.46); 
    put('imp',impact(.45,.6,100,42,.15,.8),47.0,1,'ja',.8); put('imp',impact(.9,1,110,36,.3,1),47.25,1,'jan',1)
    put('bark',bark(.185,235,410,205,.98,13,.85),48.0,1.0,'bark',1); put('spark',sparkle(.8,(3136,3951,5274),.03,.45),48.25,.55,'wink',.6)
    for k,v in B.items(): sf.write(f'stems/sfx_{k}.wav',v.astype('f4'),SR,subtype='FLOAT')
    H.sort(key=lambda h:h['t']); json.dump(H,open('hits.json','w'),ensure_ascii=False)
    print({k:round(float(np.abs(v).max()),2) for k,v in B.items()},len(H))
if __name__=='__main__': build()
