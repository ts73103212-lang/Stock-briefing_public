"""作曲: 楽譜データ → トラック別 MIDI。120BPM, 16分スウィング。1小節=2秒"""
import numpy as np, mido, json, os, sys
OUT=os.path.join(os.path.dirname(os.path.abspath(__file__)),'mid'); os.makedirs(OUT,exist_ok=True)
SW=.625
def T(bar,s=0.0):
    """小節と16分の位置→秒（奇数の16分だけ後ろへ跳ねる）"""
    b=int(np.floor(s/2)); f=s-2*b
    return bar*2+b*.25+(.25*SW*f if f<=1 else .25*(SW+(1-SW)*(f-1)))
R=np.random.default_rng(20261225)
class Trk:
    all={}
    def __init__(s,name,players,nudge=0.0,jit=.005,vj=5,rr=2,kit=None):
        """players: [(program,bank,pan,detune_cent)]"""
        s.name=name; s.P=players; s.nudge=nudge; s.jit=jit; s.vj=vj; s.rr=rr; s.kit=kit; s.ev=[]; s.k=[0]*len(players); s.log=[]; Trk.all[name]=s
        chs=[c for c in range(16) if c!=9]
        s.ch=[[9]] if kit is not None else [[chs[i*rr+j] for j in range(rr)] for i in range(len(players))]
    def n(s,t,d,p,v=90,pl=0,bend=None,vib=0,exp=None,tight=False):
        """bend: [(経過秒,半音)]  vib: 深さ(セント)  exp: [(経過秒,0..127)]"""
        if v<=0: return
        c=s.ch[pl][s.k[pl]%len(s.ch[pl])]; s.k[pl]+=1
        s.log.append((t,d,p,v,pl))
        t=max(0,t+(s.nudge[pl] if isinstance(s.nudge,list) else s.nudge)+(0 if tight else R.normal(0,s.jit))); v=int(np.clip(v+R.normal(0,s.vj),8,127))
        det=0 if s.kit is not None else s.P[pl][3]/100+R.normal(0,.03)
        s.ev.append((t,2,('on',c,int(p),v))); s.ev.append((t+max(.03,d),1,('off',c,int(p))))
        if s.kit is None:
            tt=np.arange(0,d+.12,.006) if (bend or vib) else np.array([0.])
            b=np.interp(tt,[q[0] for q in bend],[q[1] for q in bend]) if bend else np.zeros(len(tt))
            if vib: b=b+vib/100*np.clip((tt-.12)/.2,0,1)*np.sin(2*np.pi*(5.4+R.normal(0,.2))*tt+R.random())
            last=None
            for q,x in zip(tt,b):
                w=int(np.clip(round((x+det)/12*8192),-8192,8191))
                if w!=last: s.ev.append((max(0,t+q-(.0004 if q==0 else 0)),0,('pb',c,w))); last=w
            ex=exp or [(0,127)]
            for q in (np.arange(0,d+.05,.01) if exp else [0.]):
                s.ev.append((max(0,t+q-(.0004 if q==0 else 0)),0,('cc',c,11,int(np.clip(np.interp(q,[a[0] for a in ex],[a[1] for a in ex]),1,127)))))
    def write(s):
        m=mido.MidiFile(ticks_per_beat=9600); tr=mido.MidiTrack(); m.tracks.append(tr); tr.append(mido.MetaMessage('set_tempo',tempo=500000)); M=mido.Message
        if s.kit is not None: tr.append(M('program_change',channel=9,program=s.kit))
        else:
            for i,(pg,bk,pn,_) in enumerate(s.P):
                for c in s.ch[i]:
                    tr.append(M('control_change',channel=c,control=0,value=bk)); tr.append(M('program_change',channel=c,program=pg))
                    for cc,v in ((101,0),(100,0),(6,12),(38,0),(7,110),(10,int(64+63*pn))): tr.append(M('control_change',channel=c,control=cc,value=v))
        last=0
        for t,_,e in sorted(s.ev,key=lambda q:(q[0],q[1])):
            k=int(round(t*19200)); dt=max(0,k-last); last=max(last,k)
            if e[0]=='on': tr.append(M('note_on',channel=e[1],note=e[2],velocity=e[3],time=dt))
            elif e[0]=='off': tr.append(M('note_off',channel=e[1],note=e[2],velocity=0,time=dt))
            elif e[0]=='pb': tr.append(M('pitchwheel',channel=e[1],pitch=e[2],time=dt))
            else: tr.append(M('control_change',channel=e[1],control=e[2],value=e[3],time=dt))
        tr.append(M('control_change',channel=0 if s.kit is None else 9,control=3,value=0,time=max(0,int(51*19200)-last)))
        m.save(f'{OUT}/{s.name}.mid')
# ---- 編成 -------------------------------------------------------------
try: NG=json.load(open(os.path.join(os.path.dirname(OUT),'nudge.json')))
except Exception: NG={}
def ng(k): return -NG.get(k,0)
cl =Trk('clar',[(71,0,0,0)],ng('71'),.005,5,3)
mt =Trk('mute',[(59,0,0,0)],ng('59'),.005,5,3)
tpl=Trk('leadtp',[(56,0,-.15,3),(56,0,.15,-4)],ng('56'),.004,5,3)
vn =Trk('violin',[(40,0,-.2,4),(110,0,.25,-5)],ng('40'),.006,5,3)
vb =Trk('vibes',[(11,0,0,0)],ng('11'),.004,6,3)
gl =Trk('glock',[(9,0,0,0),(13,0,0,0)],ng('9'),.003,6,3)
br =Trk('brass',[(56,0,-.45,4),(56,0,-.2,-5),(57,0,.35,3),(65,0,-.6,6),(66,0,.55,-6),(67,0,.15,0)],[ng(q) for q in ('56','56','57','65','66','67')],.0055,7,2)
sx =Trk('saxes',[(65,0,-.4,5),(66,0,.4,-5)],ng('65'),.007,6,3)
bs =Trk('bass',[(32,0,0,0)],ng('32'),.004,6,3)
gt =Trk('guitar',[(25,0,0,0)],ng('25'),.0025,6,1)
gt2=Trk('guitar2',[(26,0,0,3)],ng('26'),.0025,6,1)
pn =Trk('piano',[(8*0+3,0,0,0),(0,0,0,0)],ng('0'),.003,6,3)
pz =Trk('pizz',[(45,0,-.3,0),(45,0,.3,0)],ng('45'),.004,6,3)
so =Trk('strost',[(48,20,-.5,0),(48,30,.2,0),(48,40,.5,0)],ng('48'),.004,7,3)
tr =Trk('trem',[(44,20,-.5,0),(44,30,.4,0),(44,40,.1,0)],ng('44'),.006,4,3)
hn =Trk('horns',[(60,0,-.3,4),(60,0,.3,-4),(57,0,0,0),(58,0,0,0)],[ng(q) for q in ('60','60','57','57')],.005,6,3)
oh =Trk('orchhit',[(55,0,0,0)],0,.001,2,3)
bn =Trk('bassoon',[(70,0,0,0)],ng('70'),.005,5,3)
dk =Trk('kit',None or [(0,0,0,0)],0,.003,7,1,kit=32)
ok =Trk('orch',[(0,0,0,0)],0,.002,5,1,kit=48)
tk =Trk('taiko',[(116,0,-.25,0),(116,0,.25,-20),(47,0,0,0)],ng('116'),.004,8,3)
ST={}  # 合成パート用の時刻表
def syn(k,*a): ST.setdefault(k,[]).append(a)
# ---- 和音（D短調で記述。上から Tp1 Tp2 Tb As Ts Bs） -----------------
V={'Dm':(74,71,62,69,65,50),'Dm9':(76,69,62,71,65,50),'Gm':(74,70,62,67,64,55),'Bb7':(74,68,62,65,68,58),'A7':(73,69,61,67,64,57),'A7+':(77,73,61,67,65,57),
   'F':(77,72,65,69,72,53),'Bb':(77,74,62,70,67,58),'C7':(76,72,64,70,67,48),'Edim':(76,70,61,67,64,52),'G#d':(74,71,62,68,65,56),'C#d':(76,73,64,70,67,49),'Ab7':(72,68,60,66,63,56),'E7':(74,68,62,71,64,52)}
G={'Dm':(50,57,62,65,71),'Gm':(55,58,62,64,70),'Bb7':(53,58,62,65,68),'A7':(52,57,61,67,69),'A7+':(49,57,61,65,67),'F':(53,57,60,65,69),'Bb':(53,58,62,65,67),'C7':(52,58,60,64,67),'E7':(52,56,62,64,68),'G#d':(53,56,59,62,68),'Ab7':(51,56,60,63,66)}
for a,b in (('Dm9','Dm'),('Edim','C7'),('C#d','A7')): G[a]=G[b]
FALL=lambda d,s=-5:[(0,0),(d*.45,0),(d,s)]
def stab(t,ch,d=.11,v=100,k=0,bend=None,exp=None,only=None,tight=False,vib=0):
    w=(8,0,2,-4,-2,2)
    for i,p in enumerate(V[ch]):
        if only and i not in only: continue
        bb=None
        if bend: bb=[(a*(1+R.normal(0,.05)),b*(1+R.normal(0,.12))) for a,b in bend]
        br.n(t,d*(1+R.normal(0,.06)),p+k,min(127,v+w[i]),i,bend=bb,exp=exp,tight=False,vib=vib)
def chop(t,ch,v=78,d=.07,k=0,up=False):
    ns=G[ch]; ns=ns[::-1] if up else ns
    for i,p in enumerate(ns):
        gt.n(t+i*.0035,d,p+k,v-i*2,0); 
        if i>0: gt2.n(t+.002+i*.003,d*1.1,p+k,v-12,0)
def pchop(t,ch,v=66,d=.09,k=0,oct=12):
    for p in G[ch][1:]: pn.n(t,d,p+oct+k if p+oct<78 else p+k,v,0)
# ---- 主題 -------------------------------------------------------------
# (16分位置, 音, 長さ[16分], 強さ, 奏法)
A1=[(0,69,1.3,92,''),(2,74,.8,84,''),(3,76,1.3,90,''),(5,77,1.8,108,'sv'),(7,76,.8,84,''),(8,74,1.4,92,''),(10,70,.8,82,''),(11,74,1.3,88,''),(13,79,1.8,112,'sv'),(15,76,.8,86,'')]
A2=[(0,77,1.3,96,''),(2,80,.8,98,'g'),(3,81,1.9,114,'v'),(5,79,.8,92,''),(6,76,.9,88,''),(7,73,.8,90,''),(8,74,2.2,108,'v')]
TG=[(4,81,1.4,108,'s'),(6,80,.8,92,''),(7,79,.9,96,''),(8,77,1.4,102,''),(10,76,.8,90,''),(11,74,.9,92,''),(12,73,1.4,98,''),(14,76,.8,90,''),(15,81,.8,104,'')]
H1=[65,69,71,74,71,70,67,70,76,70]; H2=[74,77,76,73,73,67,69]; HT=[76,77,76,74,72,68,69,73,73]
V1=[(0,81,1.3,96,''),(2,80,.8,86,''),(3,81,1.3,94,''),(5,77,1.8,102,'v'),(7,74,.8,84,''),(8,79,1.4,96,''),(10,78,.8,86,''),(11,79,1.3,92,''),(13,74,1.8,102,'v'),(15,70,.8,84,'')]
def play(trk,ph,bar,k=0,dv=0,pl=0,skip=(),leg=1.0,lay=.004,harm=None):
    for i,(s,p,d,v,a) in enumerate(ph):
        if s in skip: continue
        if harm: p=harm[i]
        t=T(bar,s)+lay; dur=(T(bar,s+d)-T(bar,s))*leg; b=None
        if 's' in a: b=[(0,-1.1),(.055,0),(9,0)]
        if 'g' in a: trk.n(t-.055,.05,p+k-1,v+dv-18,pl)
        if 'f' in a: b=[(0,0),(dur*.45,0),(dur*1.25,-6)]
        trk.n(t,dur,p+k,v+dv,pl,bend=b,vib=16 if 'v' in a else 0)
# ---- 低音 -------------------------------------------------------------
def walk(bar,ns,v=96,k=0,s0=0,d=.21,st=2):
    for i,p in enumerate(ns):
        if p is None: continue
        s=s0+i*st; bs.n(T(bar,s)-.002,d,p+k,v+(8 if i%2==0 else -4),0)
        if i%4==3 and d>.15: bs.n(T(bar,s+1),.06,p+k,v-34,0) # ゴースト
W1=[38,41,45,44,43,46,50,48]; W2=[46,41,45,40,38,41,45,49]; WT=[38,45,50,48,46,41,45,49]
def sub(t,d,p,g=1.0): syn('sub',t,d,p,g)
def subbar(bar,seq,k=0,g=1.0):
    for s,l,p in seq: sub(T(bar,s),T(bar,s+l)-T(bar,s)-.012,p+k,g)
S1=[(0,8,38),(8,8,31)]; S2=[(0,4,34),(4,4,33),(8,8,38)]; STg=[(0,8,38),(8,4,34),(12,4,33)]
# ---- リズム -----------------------------------------------------------
def groove(bar,ch,k=0,s0=0,s1=16,kick=True,clap=True,hat=1.0,ride=62,gv=80,full=True):
    """ch: 1拍ごとの和音4つ"""
    for b in range(4):
        s=b*4
        if not s0<=s<s1: continue
        if kick: syn('kick',T(bar,s),1.0)
        if clap and b%2==1: syn('clap',T(bar,s),1.0)
        if hat:
            syn('ohat',T(bar,s+2),.8*hat)
            for q,g in ((0,.35),(1,.28),(2,.5),(3,.42)): syn('chat',T(bar,s+q),g*hat)
        chop(T(bar,s),ch[b],gv-26,.05,k); chop(T(bar,s+2),ch[b],gv+6,.075,k,up=False)
        if full: pchop(T(bar,s+2),ch[b],62,.09,k); 
        if b%2==1: chop(T(bar,s+3),ch[b],gv-30,.045,k,up=True)
        if ride:
            for q,g in ((0,0),(2,8),(3,-14)): dk.n(T(bar,s+q),.1,51,ride+g)
            dk.n(T(bar,s+2),.1,44,ride)
            if R.random()<.6: dk.n(T(bar,s+(1 if b%2 else 3)),.05,38,24+R.integers(10))
def crash(t,v=100,n=49): dk.n(t,1.5,n,v,tight=True); 
def big(t,ch,k=0,v=122,d=.42,fall=-7,oh_=True):
    stab(t,ch,d,v,k,bend=FALL(d,fall) if fall else None); crash(t,v-8); ok.n(t,.5,36,110,tight=True)
    if oh_: oh.n(t,.3,(62 if ch.startswith('D') else 65)+k-0,92,tight=True)
def fill(t0,t1,n,v0=50,v1=110,nt=38):
    for i in range(n): dk.n(t0+(t1-t0)*i/n,.05,nt,v0+(v1-v0)*i/n)
def clgliss(t0,t1,p0,p1,v=96):
    """クラリネットのずり上げ（半音階→ポルタメント）"""
    d=t1-t0; q=np.linspace(0,1,40); x=p0+(p1-p0)*(q**1.6); m=(p0+p1)//2
    cl.n(t0,d,m,v,0,bend=[(a*d,b-m) for a,b in zip(q,x)],exp=[(0,70),(d*.8,127),(d,127)],tight=True)
def section_A(bar,k=0,skip0=False):
    pass
# ======================================================================
# 0–2 忍び足（ラジオ）
for s,p,v in ((0,50,104),(2,57,80),(4,50,96),(6,56,84),(8,55,100),(10,57,84),(12,58,100)): 
    for pl in (0,1): pz.n(T(0,s),.2,p-(12 if pl else 0),v,pl)
for s,p in ((0,38),(4,38),(8,43),(12,46)): bs.n(T(0,s),.28,p,100,0)
play(cl,[(0,57,1.4,100,'g'),(2,62,.8,92,''),(3,64,1.3,98,''),(5,65,1.8,112,'v'),(7,64,.8,92,''),(8,62,1.4,98,''),(10,58,.8,92,''),(11,61,1.0,100,'g'),(12,62,1.3,108,'')],0)
for s in (2,6,10): chop(T(0,s),'Dm' if s<8 else 'Gm',74,.05)
for s in (0,4,8,12): syn('snap',T(0,s+2 if s<12 else s),.9)
# 2–8 全開。主題と題名
big(2.0,'Dm9',v=126,d=.34,fall=-6)
for bar,ph,ch,w,s in ((1,A1,['Dm','Dm','Gm','Gm'],W1,S1),(2,A2,['Bb7','A7','Dm','A7'],W2,S2)):
    groove(bar,ch); walk(bar,w); subbar(bar,s)
    play(cl,ph,bar,skip=(0,) if bar==1 else ()); play(mt,ph,bar,dv=4,skip=(0,) if bar==1 else (),lay=.008)
stab(T(1,13),'Gm',.12,96); stab(T(1,6),'Dm',.08,70,only=(3,4,5))
stab(T(2,3),'A7',.14,104); stab(T(2,11),'Dm',.09,98); stab(T(2,12),'Dm9',.2,114,bend=FALL(.2,-3))
stab(T(2,14),'A7+',.1,100); stab(T(2,15),'A7+',.09,108); fill(5.75,6.0,3,70,112,38)
for s,p in ((9,69),(10,72),(11,73),(12,74),(14,77),(15,80)): cl.n(T(2,s),.12,p,92+s,0)
for s,p in ((12,86),(13,85),(14,81),(15,77)): pn.n(T(2,s),.09,p,92,0); pn.n(T(2,s),.09,p-12,88,0)
big(6.0,'Dm9',v=127,d=.45,fall=-9)
groove(3,['Dm','Dm','Bb7','A7']); walk(3,WT); subbar(3,STg)
play(cl,TG,3,k=0); play(mt,TG,3,dv=5,lay=.008); play(vb,TG,3,dv=-6)
stab(T(3,8),'Bb7',.12,100); stab(T(3,11),'Bb7',.1,92); stab(T(3,12),'A7',.13,106); stab(T(3,15),'A7+',.1,112)
fill(7.5,8.0,4,60,108,45); 
# 8–12 寄り付き→買い（減らして上る）
for b in range(8):
    t=8+b*.5; syn('clock',t,.9); syn('clock',t+.25,.55)
    if b>=2: syn('clock',t+.25*SW,.3); syn('clock',t+.25+.25*SW,.35)
walk(4,[38,None,38,45,38,None,44,43],v=100,d=.2); walk(5,[45,33,46,34,47,35,48,36],v=106,d=.2)
subbar(4,[(0,6,38),(8,4,38),(12,4,31)],g=.7); subbar(5,[(0,4,33),(4,4,34),(8,4,35),(12,3.5,36)],g=.9)
play(pz,[(s,p,.8,v-6,'') for s,p,d,v,a in A1 if s>=4],4,pl=0); play(pz,[(s,p-12,.8,v-10,'') for s,p,d,v,a in A1 if s>=4],4,pl=1)
play(vb,[(10,77,2,70,''),(12,80,2,76,''),(14,81,2,80,'')],4)
for i,(c,ps) in enumerate((('A7',(69,73,76)),('Bb7',(70,74,77)),('G#d',(71,74,80)),('C7',(72,76,82)))):
    t=10+i*.5
    for j,p in enumerate(ps): tr.n(t,.5,p-(12 if j==2 else 0),62+i*14,j%3,exp=[(0,70+i*12),(.5,90+i*12)])
    chop(t+.25,c,64+i*8); pchop(t+.25,c,54+i*8)
    q=[ps[0],ps[1],ps[2],ps[1]]
    for j in range(4): pz.n(T(5,i*4+j),.1,q[j]+(12 if i>1 else 0),66+i*10+(8 if j==0 else 0),0)
    if i<3: syn('kick',t,.55+.1*i)
stab(10.0,'A7',.1,96); stab(T(5,4),'Bb7',.08,76,only=(2,3,4,5)); stab(T(5,8),'G#d',.08,88); stab(T(5,12),'C7',.09,100)
stab(11.5,'C7',.36,96,exp=[(0,60),(.05,45),(.34,127),(.36,127)])
for i,t in enumerate(np.concatenate([np.arange(11,11.5,.125),np.arange(11.5,11.9,.0625)])): dk.n(t,.05,38,40+i*8)
clgliss(11.42,11.93,65,84)
# 12–14 急騰（ヘ長調のファンファーレ）
big(12.0,'F',v=127,d=.3,fall=None); crash(12.0,110,57)
F1=[(0,72,1.3,104,''),(2,77,.8,98,''),(3,79,1.3,104,''),(5,81,1.8,116,'sv'),(7,79,.8,98,''),(8,77,1.3,104,''),(10,74,.8,98,''),(11,77,1.3,104,''),(13,82,1.8,120,'sv'),(15,84,1.2,118,'')]
FH=[69,72,72,77,72,74,70,74,77,76]
play(tpl,F1,6); play(tpl,F1,6,pl=1,harm=FH,dv=-6); play(cl,F1,6,k=0,dv=4); play(vn,F1,6,k=12,dv=-6); play(gl,F1,6,k=12,dv=-10)
groove(6,['F','F','Bb','C7'],ride=70,gv=84); walk(6,[41,45,48,47,46,50,48,52]); subbar(6,[(0,8,41-0),(8,4,34),(12,4,36)])
stab(T(6,6),'F',.09,96); stab(T(6,8),'Bb',.1,100); stab(T(6,13),'C7',.14,112)
# 14.0〜はテープ停止用に次の小節の頭を鳴らしておく
big(14.0,'F',v=120,d=.5,fall=None); play(tpl,[(0,84,3,116,'v')],7); play(tpl,[(0,81,3,112,'v')],7,pl=1); play(vn,[(0,89,3,100,'v')],7)
groove(7,['F','F','F','F'],s1=8); walk(7,[41,45,48,45]); 
# 14.7–16 不穏
for j,(p,p2) in enumerate(((57,56),(58,57),(64,63))):
    tr.n(14.55,1.38,p,72,j%3,bend=[(0,0),(.5,0),(1.38,p2-p-.5)],exp=[(0,30),(.5,80),(1.2,112),(1.38,60)])
hn.n(14.35,1.45,45,86,2,bend=[(0,3),(.3,1),(1.45,-6)],exp=[(0,100),(1.45,60)]); hn.n(14.35,1.5,33,92,3,bend=[(0,3),(1.5,-5)],exp=[(0,70),(1.0,110),(1.5,70)])
# 16.5–18 粋に再開（主題の後半）
A2b=[(s+4,p,d,v,a) for s,p,d,v,a in A2]; play(cl,A2b,8,dv=0); play(vb,A2b,8,k=0,dv=-22)
for s,c in ((4,'Bb7'),(8,'A7'),(12,'Dm')): chop(T(8,s+2),c,84); pchop(T(8,s+2),c,60); chop(T(8,s),c,56,.05); syn('snap',T(8,s),.9)
walk(8,[46,41,45,40,38,45],s0=4,v=100); subbar(8,[(4,4,34),(8,4,33),(12,3.5,38)],g=.7)
stab(T(8,13),'Dm',.09,78); stab(T(8,14),'Dm9',.12,92); 
for s in (4,6,7,8,10,11,12,14,15): dk.n(T(8,s),.1,42,56+(10 if s%4==2 else 0))
fill(17.75,18.0,2,70,100,38)
# 18–24 変奏
for bar,ch,w,s in ((9,['Dm','Dm','Gm','Gm'],W1,S1),(10,['Bb7','A7','Dm','A7'],W2,S2),(11,['Dm','Dm','Bb7','A7'],WT,STg)):
    groove(bar,ch,ride=58,gv=82); walk(bar,w); subbar(bar,s)
stab(18.0,'Dm9',.13,116); crash(18.0,86); play(mt,V1,9,dv=8)
for s,p in ((4,65),(5,69),(6,71),(12,70),(13,74),(14,76)): cl.n(T(9,s),.1,p,78,0)
stab(T(9,13),'Gm',.1,84,only=(2,3,4,5)); stab(T(9,14),'Gm',.12,92)
stab(20.0,'Bb7',.13,116); crash(20.0,86); play(vn,A2,10,k=0,dv=2); play(vb,A2,10,k=12,dv=-8); play(cl,A2,10,harm=H2,dv=-14)
stab(T(10,11),'Dm',.08,92); stab(T(10,12),'Dm9',.16,108,bend=[(0,0),(.08,0),(.2,4)])
stab(22.0,'Dm9',.2,120,bend=FALL(.2,-4)); crash(22.0,92)
play(mt,TG,11,dv=6); play(cl,TG,11,k=0,dv=0); 
for i,p in enumerate((62,65,69,71,74,77,81,83)): gl.n(22.0+.25+i*.0625,.08,p+12,66+i*3,1)
stab(T(11,8),'Bb7',.1,100); stab(T(11,12),'A7',.1,106); stab(T(11,14),'A7',.09,104); stab(T(11,15),'A7+',.09,112); fill(23.625,24.0,4,60,110,45)
# 24–28 ストップタイム（着せ替え）
for i,c in enumerate(('Dm9','Dm','Gm','Gm','Bb7','A7')):
    t=24+i*.5; stab(t,c,.1,112+(6 if i%2==0 else 0)); syn('kick',t,.9); bs.n(t,.14,(38,45,43,50,46,45)[i],112,0); sub(t,.16,(38,33,31,38,34,33)[i],.9); dk.n(t,.1,38,84); pchop(t,c,84,.1); chop(t,c,86,.08)
    for s,g in ((2,1.0),): syn('hclap',T(12+i//4,(i%4)*4+s),g)
for s in (1,3,6,7,9,11,14,15): syn('tap',T(12,s),.5+.3*(s%4==3))
for s in (1,3,6,7): syn('tap',T(13,s),.5+.3*(s%4==3))
syn('whistle_phrase',12,'A1'); syn('whistle_phrase',13,'A2')
for i,(c,b) in enumerate((('Gm',43),('G#d',44),('A7',45),('C#d',49))):
    t=27+i*.25; stab(t,c,.09,104+i*7,k=0 if i<3 else 3-3); bs.n(t,.12,b,112,0); syn('kick',t,.8+.06*i); sub(t,.13,(31,32,33,37)[i],.9); dk.n(t,.1,38,80+i*10); pchop(t,'Gm' if i==0 else 'G#d' if i==1 else 'A7',86,.09)
    dk.n(T(13,8+i*2+1),.05,38,54+i*12); syn('hclap',T(13,8+i*2+1),.5+.1*i)
# 28–34 対決
def tks(bar,pat,v=108):
    for s,g in pat:
        for pl,p in ((0,38),(1,43)): tk.n(bar*2+s*.125,.4,p,min(127,v*g),pl)
P=[(0,1.1),(3,.7),(4,.85),(6,.9),(7,.6),(8,1.05),(11,.75),(12,.9),(13,.6),(14,.85),(15,.7)]
B=[(14,'Dm','Dm'),(15,'Dm','Bb7'),(16,'Gm','A7')]
OST={'Dm':(74,69,77,69,76,69,74,71),'Bb7':(74,70,77,70,80,77,74,70),'Gm':(74,70,79,70,77,70,74,67),'A7':(73,69,79,76,82,79,76,73)}
for bar,c1,c2 in B:
    tks(bar,P)
    for h,c in enumerate((c1,c2)):
        rt={'Dm':38,'Bb7':34,'Gm':31,'A7':33}[c]
        for i,p in enumerate(OST[c] if (bar,h)!=(14,1) else (74,69,77,69,73,69,79,76)):
            if (bar,h,i)==(14,1,4): rt=33
            t=bar*2+h+i*.125; v=(96 if i%4==0 else 80 if i%2==0 else 72)
            so.n(t,.11,p,v,0); so.n(t,.11,p-12,v-2,1); 
            if i%2==0: so.n(t,.12,rt+12,v,2)
            syn('dbass',t,.115,rt+(12 if i in (3,6) else 0),(1.0 if i%4==0 else .75))
        sub(bar*2+h,.95,rt,.75)
    for b in range(4): syn('kick',bar*2+b*.5,1.0); syn('chat',bar*2+b*.5+.25,.5); syn('chat',bar*2+b*.5+.125,.3); syn('chat',bar*2+b*.5+.375,.3)
    for b in (1,3): syn('clap',bar*2+b*.5,1.0)
big(28.0,'Dm',v=126,d=.5,fall=None); tk.n(28.0,1,38,120,2)
for pl,o in ((0,0),(1,0),(2,-12)):   # 主題の頭を引き伸ばした角笛
    for s,d,p in ((2,1.6,57),(4,1.6,62),(6,1.6,64),(8,3.6,65),(12,1.6,64),(14,1.8,61)): hn.n(28+s*.125,d*.125,p+o,104+(8 if s==8 else 0),pl)
for s,c,d in ((12,'Dm',.09),(14,'A7',.09),(15,'A7+',.09)): stab(28+s*.125,c,d,104)
for i,c in enumerate(('Dm','Bb7','Gm','A7')):
    t=30+i; stab(t,c,.62,124,exp=[(0,127),(.1,62),(.55,120),(.62,127)],vib=22); oh.n(t,.3,(62,58,55,57)[i],100,tight=True); tk.n(t,.9,(38,34,43,45)[i],124,2); crash(t,100)
    stab(t+.75,c,.08,110); stab(t+.875,c,.08,118)
hn.n(30,.9,38,110,3); hn.n(31,.9,34,110,3); hn.n(32,.9,31,112,3); hn.n(33,.9,33,114,3)
for i,(p,q) in enumerate(((81,77),(82,77),(86,82),(88,85))): # 高い弦の震え（1秒ごとに上る）
    tr.n(30+i,.97,p,92+i*6,0,exp=[(0,80),(.97,124)]); tr.n(30+i,.97,q,88+i*6,1,exp=[(0,80),(.97,124)]); vn.n(30+i,.95,p,86+i*8,0,vib=18,exp=[(0,84),(.95,125)])
for b in range(8): syn('hclap',30+b*.5+.25,.45+.05*b); dk.n(30+b*.5+.25,.2,46,84); syn('ohat',30+b*.5+.25,.7)
for i in range(4): crash(30.5+i,78,57)
# 対戦カードの一言（人物ごとの音色）
for i,p in enumerate((86,93,89,93)): syn('blip',30.25+i*.125,.1,p)
play(tpl,[(2,70,.8,104,'s'),(3,74,.8,108,''),(5,80,1.2,118,'sf')],0,k=0,lay=31.0)
for s,p in ((2,55),(3,58),(4,61),(5,62)): bn.n(32+s*.125,.12,p,112,0); cl.n(32+s*.125,.12,p,92,0)
for i,p in enumerate((69,73,76,79)): tpl.n(33.25+i*.125,.11,p,106+i*4,0); tpl.n(33.25+i*.125,.11,(64,69,73,76)[i],100+i*4,1)
fill(33.5,34.0,8,60,118,38)
big(34.0,'Dm',v=100,d=.09,fall=None,oh_=False)
# 36–42 最後のサビ（全音上げ＝ホ短調）
K=2
def chorus(bar0,tag=True):
    for bar,ph,h,ch,w,s in ((bar0,A1,H1,['Dm','Dm','Gm','Gm'],W1,S1),(bar0+1,A2,H2,['Bb7','A7','Dm','A7'],W2,S2)):
        groove(bar,ch,k=K,ride=74,gv=86); walk(bar,w,k=K,v=102); subbar(bar,s,k=K)
        play(tpl,ph,bar,k=K,dv=6); play(tpl,ph,bar,k=K,pl=1,harm=h,dv=-2); play(cl,ph,bar,k=K+(12 if bar==bar0 and False else 0),dv=8); play(vn,ph,bar,k=K+12,dv=-4); play(mt,ph,bar,k=K,dv=-6)
        play(gl,[x for x in ph if x[0] in (5,13,3,8)],bar,k=K+12,dv=-16)
        syn('tamb',bar)
    b=bar0
    for t,d,p,q in ((T(b,0),.95,62,57),(T(b,8),.45,62,58),(T(b,12),.45,64,58),(T(b+1,0),.45,62,56),(T(b+1,4),.45,61,55),(T(b+1,8),.8,62,57)):
        sx.n(t,d,p+K,92,0,vib=12); sx.n(t,d,q+K,88,1,vib=12)
    # 低い金管の合いの手（ブッ・ブブッ）と、裏の手拍子、2秒ごとのシンバル
    for bar,cs in ((b,('Dm','Dm','Gm','Gm')),(b+1,('Bb7','A7','Dm','A7'))):
        for i,c in enumerate(cs):
            for s in ((0,3) if i%2==0 else (1.0,)): stab(T(bar,i*4+s),c,.075,92 if s==0 else 80,K,only=(2,5))
            if i%2==1: syn('hclap',T(bar,i*4),.9)
        syn('hclap',T(bar,15),.5); crash(bar*2.0,104)
        for q in (6,14): dk.n(T(bar,q),.25,46,88)
    stab(T(b,6),'Dm',.08,92,K); stab(T(b,13),'Gm',.13,112,K); stab(T(b,14.98),'Gm',.08,96,K)
    stab(T(b+1,3),'A7',.15,116,K); stab(T(b+1,6),'A7',.08,96,K); stab(T(b+1,11),'Dm',.09,108,K); stab(T(b+1,12),'Dm9',.2,120,K,bend=FALL(.2,-4))
big(36.0,'Dm9',K,127,.3,-6); crash(36.0,112,57); chorus(18)
big(39.0,'Dm9',K,122,.16,None); stab(T(19,14),'A7+',.1,110,K); stab(T(19,15),'A7+',.1,116,K); fill(39.75,40,3,70,112,45)
big(40.0,'Dm9',K,124,.3,-5)
groove(20,['Dm','Dm','Bb7','A7'],k=K,s1=12,ride=76,gv=88); walk(20,[38,45,50,48,46,41],k=K,v=104); subbar(20,[(0,8,38),(8,3.7,34)],k=K); syn('tamb',20); crash(40.0,108,57)
for i in range(6): syn('hclap',40+i*.25,.45+.09*i)
for s in (0,3,4,7,8): stab(T(20,s),'Dm' if s<8 else 'Bb7',.075,88,K,only=(2,5))
def shout(t,k=0,d=.40): # 高い音で「パー」と吹き伸ばす（震えて落ちる）
    q=np.linspace(0,d,40); sh=np.where(q>.10,.55*np.sin(2*np.pi*7.5*q),0)+np.where(q>d*.72,-(q-d*.72)/(d*.28)*4,0)-1.5*np.exp(-q/.02); b=list(zip(q,sh))
    for i,p in enumerate((86,81)): tpl.n(t,d,p+k,120-6*i,i,bend=b)
    cl.n(t,d,86+k,104,0,bend=b); vn.n(t,d,86+k,100,0,vib=20)
shout(40.0,K)
TGb=[x for x in TG if x[0]<12]; play(tpl,TGb,20,k=K,dv=8); play(tpl,TGb,20,k=K,pl=1,harm=HT,dv=0); play(cl,TGb,20,k=K,dv=8); play(vn,TGb,20,k=K+12); play(vb,TGb,20,k=K)
stab(T(20,8),'Bb7',.1,112,K); stab(T(20,10),'Bb7',.09,108,K); stab(T(20,11),'Bb7',.1,118,K)
# 41.5 の一撃で止めて息をのむ
stab(41.5,'A7+',.12,122,K); dk.n(41.5,.1,38,110); syn('kick',41.5,.9); bs.n(41.5,.16,33+K,112,0); sub(41.5,.15,33+K,.9)
# 42–47.5 締め
big(42.0,'Dm9',K,127,.4,-7); crash(42.0,116,57); tk.n(42.0,1,38+K,118,2); chorus(21)
stab(T(22,14),'A7+',.1,108,K); stab(T(22,15),'A7+',.1,114,K); fill(45.75,46,3,70,108,45)
stab(46.0,'Dm9',.12,120,K); crash(46.0,92)
groove(23,['Dm','Dm','Dm','Dm'],k=K,s1=8,ride=70,gv=86); walk(23,[38,45,50,48],k=K,v=104); subbar(23,[(0,7.6,38)],k=K)
shout(46.0,K)
TGc=[(4,81,1.4,112,'s'),(6,80,.8,100,''),(7,79,.8,104,'')]; 
for q,a in ((tpl,8),(cl,8),(vb,0),(mt,0)): play(q,TGc,23,k=K,dv=a)
play(tpl,TGc,23,k=K,pl=1,harm=[76,77,76],dv=0); play(vn,TGc,23,k=K+12)
clgliss(46.62,46.98,64+K,82,90)
# ジャ・ジャン
stab(47.0,'A7+',.11,120,K); crash(47.0,84); bs.n(47.0,.15,33+K,118,0); sub(47.0,.16,33+K,1); syn('kick',47.0,.9); dk.n(47.0,.1,38,108); pchop(47.0,'A7',96,.12,K)
t=47.25; stab(t,'Dm9',.26,127,K); crash(t,116); crash(t,100,57); ok.n(t,.5,36,120,tight=True); bs.n(t,.26,38+K,122,0); sub(t,.27,38+K,1); syn('kick',t,1.0); syn('clap',t,1.0); pchop(t,'Dm',104,.26,K); gl.n(t,.3,88+K,96,0); tpl.n(t,.26,81+K,120,0); tpl.n(t,.26,76+K,116,1); cl.n(t,.26,86+K,108,0); vn.n(t,.26,93+K,104,0); tk.n(t,.8,38+K,118,2); oh.n(t,.25,62+K,86,tight=True)
if __name__=='__main__':
    for x in Trk.all.values(): x.write()
    json.dump({k:[list(a) for a in v] for k,v in ST.items()},open(os.path.join(os.path.dirname(OUT),'synth_events.json'),'w'),default=float)
    json.dump({k:[[float(z) for z in q] for q in v.log] for k,v in Trk.all.items()},open(os.path.join(os.path.dirname(OUT),'score.json'),'w'))
    print({k:len(v.log) for k,v in Trk.all.items()})
