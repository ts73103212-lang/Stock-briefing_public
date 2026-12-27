"""「鬼」のフランク先生とダニエレの、動く絵を作る。設定画3枚（tools/art/src/foe1〜3.webp）から切り抜き、まばたき・口・時計・影を分ける。
    python tools/art/build_foe.py 拡大した絵を置いた所 [途中の画像を置く所]      （numpy, scipy, opencv-python-headless, pillow）
拡大した絵 = s1.png s2.png s3.png。設定画を realesrgan-x4plus-anime で4倍（6144×4096）にしたもの
出力: public/art/foe/*.webp と src/content/foe.json（大きさと、重ねる絵の位置）、public/art/chars/{oni,daniele}_*.webp（小さな顔）
動かすのは src/ui/components/Puppet.tsx"""
import json, os, sys, tempfile
import numpy as np, cv2
from PIL import Image
from scipy import ndimage as nd
from scipy.interpolate import splev, splprep

HERE = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.normpath(HERE + '/../..'); UP = sys.argv[1]; T = sys.argv[2] if len(sys.argv) > 2 else tempfile.mkdtemp(); os.makedirs(T, exist_ok=True)
SRC = {i: cv2.cvtColor(cv2.imread(f'{UP}/s{i}.png'), cv2.COLOR_BGR2RGB) for i in (1, 2, 3)}

# ---- 切り抜き（座標は、もとの設定画の上）----
BOX={'oni_q34':(1,496,236,826,950,1),'oni_side':(1,846,236,1130,950,1),'oni_glare':(1,1218,8,1488,308,0),'oni_shout':(1,1203,310,1502,650,0),
 'dan_front':(2,0,68,484,932,1),'dan_q34':(2,480,76,872,932,1),'dan_side':(2,870,68,1190,932,1),'dan_normal':(2,1228,4,1522,330,0),'dan_sneer':(2,1234,324,1532,656,0),'dan_shout':(2,1218,640,1536,1016,0),
 'dan_smile':(3,60,0,484,500,0),'dan_laugh':(3,543,0,982,500,0),'dan_aside':(3,1060,0,1502,500,0),'dan_shock':(3,48,505,488,1020,0),'dan_rage':(3,1048,574,1508,1020,0)}
def cut(n):
    i,x0,y0,x1,y1,full=BOX[n]; a=SRC[i][y0*4:y1*4,x0*4:x1*4]; h,w=a.shape[:2]; mn=a.min(2).astype(int); mx=a.max(2).astype(int)
    white=mn>240; lab,_=nd.label(white); edge=set(np.unique(np.r_[lab[0],lab[-1],lab[:,0],lab[:,-1]]))-{0}; bg=np.isin(lab,list(edge))
    if not full and n.startswith('dan'):  # 胸像の下の弧。線がないので、弧の形をあてはめて、白いシャツの中へ背景がしみこむのを止める
        ys=np.where((~bg).any(0),h-1-np.argmax((~bg)[::-1],0),-1); X=np.arange(w); k=ys>h*.8; 
        for _ in range(8): c=np.polyfit(X[k],ys[k],2); r=ys-np.polyval(c,X); k=(ys>h*.8)&(r>-6)&(r<60)
        f=np.polyval(c,X); Y=np.arange(h)[:,None]; band=(Y>f-10)&(Y<=f-1)&(X>X[k].min())&(X<X[k].max()); lab,_=nd.label(white&~band); edge=set(np.unique(np.r_[lab[0],lab[-1],lab[:,0],lab[:,-1]]))-{0}; bg=np.isin(lab,list(edge))|(Y>f-1)
    # 体と腕のすき間など、囲まれた白のうち広いもの（シャツや目の白は、線に囲まれていて残す）は、下で個別に抜く
    if full:  # 足もとの影: 明るく色のうすい所を、背景からつながっている分だけ抜く
        y=np.arange(h)[:,None]; lo=(y>h-90*4)&(mn>120)&(mx-mn<46); lab,_=nd.label(bg|lo); k=set(np.unique(lab[bg]))-{0}; keep=lab[0,:]; bg=np.isin(lab,list(k))&(bg|lo)
    fg=~bg; lab,m=nd.label(fg); sz=nd.sum(fg,lab,range(1,m+1)); fg=lab==1+int(np.argmax(sz)); return a,fg
def out(a,fg,H,er=2.2):
    m=nd.gaussian_filter(fg.astype(np.float32),1.2); d=nd.distance_transform_edt(fg); al=np.clip((d-er)/1.6,0,1).astype(np.float32); ys,xs=np.where(al>0); y0,y1,x0,x1=ys.min(),ys.max()+1,xs.min(),xs.max()+1
    al=al[y0:y1,x0:x1]; p=a[y0:y1,x0:x1].astype(np.float32)*al[...,None]; s=H/(y1-y0); W=round((x1-x0)*s)
    P=cv2.resize(p,(W,H),interpolation=cv2.INTER_AREA); A=cv2.resize(al,(W,H),interpolation=cv2.INTER_AREA); C=P/np.maximum(A,1e-4)[...,None]
    return np.dstack([C.clip(0,255),A*255]).round().astype(np.uint8),(x0,y0,s)

# ---- 鬼の体と、背負った影を分ける ----
def split(n,box,poly,H):
    x0,y0,x1,y1=box; a=SRC[1][y0*4:y1*4,x0*4:x1*4]; h,w=a.shape[:2]; f=a.astype(int); r,g,b=f[...,0],f[...,1],f[...,2]
    pm=np.zeros((h,w),np.uint8); cv2.fillPoly(pm,[((np.array(poly)-[x0,y0])*4).astype(np.int32)],1); pm=pm>0
    # 体の色: 橙とクリーム（緑が高い）、ネクタイの紺（青が赤より強い）、指示棒の茶と金
    body=((g>84)&(g-b>5)&(r>g-4))|((b>r+6)&(b>38)&(g>22)); body&=pm; body=nd.binary_closing(body,iterations=9); body=nd.binary_fill_holes(body); body=nd.binary_opening(body,iterations=4)
    lab,m=nd.label(body); sz=nd.sum(body,lab,range(1,m+1)); body=lab==1+int(np.argmax(sz)); body=nd.gaussian_filter(nd.binary_dilation(body,iterations=8).astype(np.float32),2.5)>.5
    white=f.min(2)>236; lab,_=nd.label(white); body&=~(nd.binary_dilation(white&np.isin(lab,[k for k in np.unique(np.r_[lab[0],lab[-1],lab[:,0],lab[:,-1]]) if k]),iterations=2))
    im,geo=out(a,body,H,1.0); Image.fromarray(im,'RGBA').save(f'{T}/{n}.png'); return body
P1=[(110,240),(400,240),(410,960),(60,960),(60,560),(110,480)]
P3=[(1215,672),(1290,684),(1322,716),(1376,716),(1400,684),(1470,672),(1470,770),(1525,770),(1525,1022),(1180,1022),(1180,860),(1215,800)]

def aura(m):
    """影: 白地に描かれた半透明の煙を、色と濃さに分けて取り出す。体の裏は、まわりの煙で埋める。光る目は別の1枚に"""
    a=SRC[1][0:950*4,0:500*4].astype(np.float32); m=m[:950*4]; k=2; sz=(1000,1900)
    A=cv2.resize(a,sz,interpolation=cv2.INTER_AREA); M=cv2.resize(m.astype(np.float32),sz,interpolation=cv2.INTER_AREA)>.02; M=nd.binary_dilation(M,iterations=5); h,w=M.shape; Y,X=np.mgrid[0:h,0:w]
    r,g,b=A[...,0],A[...,1],A[...,2]; al=np.clip((252-g)/(252-26),0,1); al=np.where(al>.93,1,al)
    eye=np.zeros((h,w),bool)
    for x0,x1 in ((166,250),(264,348)): eye|=(X>x0*2)&(X<x1*2)&(Y>186*2)&(Y<242*2)
    core=(Y>120*2)&(Y<330*2)&(X>120*2)&(X<395*2); al=np.where(core&(al>.8)|eye,1,al)
    C=(A-(1-al[...,None])*252)/np.maximum(al,.05)[...,None]; C=C.clip(0,255)
    # 足もとの床の影は捨てる
    floor=(Y>926*2); al=np.where(floor,al*np.clip((938*2-Y)/24,0,1)*(np.abs(X-w/2)<w),al); low=(Y>915*2)&(r-g<70); al=np.where(low,0,al)
    # 目
    E=np.where(eye[...,None],A,0); glow=np.clip((E.max(2)-34)/150,0,1); glow=nd.gaussian_filter(glow,1); ex0,ex1,ey0,ey1=176*2,342*2,178*2,250*2
    EC=np.dstack([np.maximum(E[...,0],200),np.minimum(E[...,1]*1.05,255),E[...,2]]); EY=np.dstack([EC,glow*255])[ey0:ey1,ex0:ex1]
    # 体の裏と、目のあったところを埋める（低い解像度でぼかして広げる）
    hole=M|eye; q=cv2.resize(np.dstack([C*al[...,None],al*255]).astype(np.float32),(w//4,h//4),interpolation=cv2.INTER_AREA); hq=cv2.resize(hole.astype(np.uint8),(w//4,h//4),interpolation=cv2.INTER_NEAREST); hq=nd.binary_dilation(hq,iterations=2).astype(np.float32)
    v=q.copy(); wt=1-hq
    for s in (4,10,24,60): 
        n=np.dstack([nd.gaussian_filter(q[...,c]*wt,s) for c in range(4)]); d=nd.gaussian_filter(wt,s); f=n/np.maximum(d,1e-4)[...,None]; t=np.clip(d*6,0,1)[...,None] if s<60 else 1; v=np.where((hq>0)[...,None]&(d>1e-3)[...,None],f*t+v*(1-t) if s>4 else f,v)
    for _ in range(120):
        z=np.dstack([nd.gaussian_filter(v[...,c],3) for c in range(4)]); v=np.where((hq>0)[...,None],z,v)
    F=cv2.resize(v,(w,h),interpolation=cv2.INTER_CUBIC); fa=np.clip(F[...,3]/255,0,1); 
    ins=np.clip(nd.distance_transform_edt(M)/60,0,1); fa=np.maximum(fa,np.clip(ins*1.6,0,1)*(Y<900*2)*.97)   # 体の芯の裏は、しっかり暗く
    FC=F[...,:3]/np.maximum(F[...,3:]/255,.05); rng=np.random.default_rng(3); nz=nd.gaussian_filter(rng.standard_normal((h//8,w//8)),(9,3)); nz=cv2.resize((nz/nz.std()).astype(np.float32),(w,h),interpolation=cv2.INTER_CUBIC); dep=np.clip(nd.distance_transform_edt(hole)/46,0,1); dep=np.where(eye,np.clip(nd.distance_transform_edt(eye)/6,0,1),dep)[...,None]; dark=np.array([20,6,11],np.float32)+np.array([30,3,8],np.float32)*np.clip(nz*.5+.1,0,1.4)[...,None]*(np.clip((Y-300*2)/400,0,1)[...,None]); dark=np.where(eye[...,None],np.median(C[300:340,420:620].reshape(-1,3),0),dark); FC=FC*(1-dep)+dark*dep
    hw=nd.gaussian_filter(hole.astype(np.float32),3); hw=np.maximum(hw,hole); hw=np.where(nd.binary_dilation(eye,iterations=12),np.clip(nd.distance_transform_edt(eye)/14,0,1),hw); C=C*(1-hw[...,None])+FC*hw[...,None]; al=al*(1-hw)+fa*hw
    al[al<.03]=0; O=np.dstack([C.clip(0,255),al*255]).round().astype(np.uint8); Image.fromarray(O,'RGBA').save(f'{T}/oni_aura.png'); Image.fromarray(EY.clip(0,255).round().astype(np.uint8),'RGBA').save(f'{T}/oni_eyes.png')

# ---- まばたき（b）と、口の動き（1 2）。座標は高さ900の絵の上 ----
Z=4
def load(n): return np.asarray(Image.open(f'{T}/{n}.png').convert('RGBA')).astype(np.float32)
def spl(P,n=120,closed=False):
    P=np.array(P,float); P=np.r_[P,P[:1]] if closed else P; t,_=splprep(P.T,s=0,per=closed,k=min(3,len(P)-1)); return np.array(splev(np.linspace(0,1,n),t)).T
class Pad:
    def __init__(s,im,pts,m=26):
        P=np.concatenate([np.array(p,float) for p in pts]); s.x0,s.y0=np.maximum(0,(P.min(0)-m)).astype(int); s.x1,s.y1=np.minimum([im.shape[1],im.shape[0]],P.max(0)+m).astype(int); s.im=im; c=im[s.y0:s.y1,s.x0:s.x1,:3]; s.c=cv2.resize(c,None,fx=Z,fy=Z,interpolation=cv2.INTER_CUBIC); s.o=c.copy()
    def q(s,P): return ((np.array(P,float)-[s.x0,s.y0])*Z).round().astype(np.int32)
    def mask(s,P,soft=1.5):
        m=np.zeros(s.c.shape[:2],np.uint8); cv2.fillPoly(m,[s.q(P)],255); return nd.gaussian_filter(m.astype(np.float32)/255,soft)
    def fill(s,m,col):
        m=m[...,None]; s.c=s.c*(1-m)+np.asarray(col,np.float32)*m
    def line(s,P,w,col=(12,10,16),taper=True):
        P=np.array(P); n=len(P); m=np.zeros(s.c.shape[:2],np.uint8); q=(P-[s.x0,s.y0])*Z
        for i,(x,y) in enumerate(q):
            t=i/(n-1); r=w*Z/2*(min(1,.25+3.2*min(t,1-t)) if taper else 1); cv2.circle(m,(int(round(x*8)),int(round(y*8))),max(4,int(r*8)),255,-1,cv2.LINE_AA,3)
        s.fill(nd.gaussian_filter(m.astype(np.float32)/255,1),col)
    def done(s):
        a=cv2.resize(s.c.astype(np.float32),(s.x1-s.x0,s.y1-s.y0),interpolation=cv2.INTER_AREA).clip(0,255); d=np.abs(a-s.o).max(2)>7; d=nd.binary_opening(d,iterations=1); al=nd.gaussian_filter(nd.binary_dilation(d,iterations=3).astype(np.float32),.8)*np.minimum(1,s.im[s.y0:s.y1,s.x0:s.x1,3]/255)
        return np.dstack([a,al*255]).round().astype(np.uint8)
def grad(p,top,bot,y0,y1):
    Y=(np.arange(p.c.shape[0])/Z+p.y0-y0)/(y1-y0); t=np.clip(Y,0,1)[:,None,None]; return np.broadcast_to(np.array(top,np.float32)*(1-t)+np.array(bot,np.float32)*t,p.c.shape)
def lids(n,eyes,kind,w=5):
    im=load(n); p=Pad(im,[e for e,_ in eyes])
    for E,low in eyes:
        C=spl(E,160,True); c=C.mean(0); C=c+(C-c)*1.03; y0,y1=C[:,1].min(),C[:,1].max(); m=p.mask(C,3)
        if kind=='dan': p.fill(m,grad(p,(62,65,92),(150,154,184),y0,y1))
        else: p.fill(m,grad(p,(236,142,48),(255,184,92),y0,y1))
        L=spl(low,90); p.line(L,w,(14,12,20) if kind=='dan' else (52,20,8))
        if kind=='dan': p.line(L+[0,-(y1-y0)*.42],w*.35,(70,72,100))
    return p
def mouth(n,U,d,kind,w=4.6,up=0.,fang=True):
    """U=閉じた口の線。下くちびるを d だけ下げた口"""
    im=load(n); L=spl(U,200); a,b=14,186; T=L[a:b]; s=np.linspace(0,1,len(T)); hgt=d*np.sin(np.pi*s)**.62; ch=np.linalg.norm(T[-1]-T[0]); lo=np.c_[T[:,0]+(.5-s)*ch*.10,np.maximum(T[:,1],0)+hgt+ (np.interp(s,[0,1],[T[0,1],T[-1,1]])-T[:,1])*.75*np.sin(np.pi*s)]; lo[0]=T[0]; lo[-1]=T[-1]
    p=Pad(im,[U,lo]); poly=np.r_[T,lo[::-1]]; m=p.mask(poly,1.5); dk,pk,hi=((58,33,42),(150,88,108),(190,124,140)) if kind=='dan' else ((98,24,18),(214,88,74),(255,142,122))
    p.fill(m,dk); cx=lo[:,0].mean(); by=lo[:,1].max(); ty=by-d*.12
    for k,col in ((.62,pk),(.42,hi)):
        e=np.zeros(m.shape,np.uint8); q=p.q([[cx-ch*.03,ty+d*.10]])[0]; cv2.ellipse(e,(int(q[0]),int(q[1])),(int(ch*.36*Z),int(max(3,d*k*Z))),0,0,360,255,-1); p.fill(nd.gaussian_filter(e.astype(np.float32)/255,2)*m,col)
    if kind=='dan' and fang and d>16:
        for t,sz in ((.2,1),(.8,1)):
            i=int(t*(len(T)-1)); x,y=T[i]; r=min(9,d*.3); p.fill(p.mask([[x-r*.7,y],[x+r*.7,y],[x+r*.05,y+r*1.7]],1)*m,(248,248,252))
    p.line(lo,w,taper=False); p.line(L,w*1.05); return p
def shrink(n,k,poly):
    """あいた口を、上くちびるを残して k 倍に縮める"""
    im=load(n); p=Pad(im,[poly],20); C=spl(poly,200,True); c=C.mean(0); G=c+(C-c)*1.09; h,w=p.c.shape[:2]; m=p.mask(G,2); src=p.c.copy()
    q=cv2.resize(p.o,None,fx=.5,fy=.5,interpolation=cv2.INTER_AREA); mm=cv2.resize(m,(q.shape[1],q.shape[0]))>.02; mm=nd.binary_dilation(mm,iterations=2); base=cv2.inpaint(q.clip(0,255).astype(np.uint8),mm.astype(np.uint8),9,cv2.INPAINT_TELEA).astype(np.float32); base=nd.gaussian_filter(base,(5,5,0))*mm[...,None]+q*(1-mm[...,None]); base=cv2.resize(base,(w,h),interpolation=cv2.INTER_CUBIC); mk=np.clip(m*1.5,0,1); p.fill(mk,base)
    top=C[:,1].min(); t0=(top-p.y0)*Z; Y,X=np.mgrid[0:h,0:w].astype(np.float32); cxs=(c[0]-p.x0)*Z; U=t0+(Y-t0)/k; V=cxs+(X-cxs)/(.94); U=U.astype(np.float32); V=V.astype(np.float32); s=cv2.remap(src.astype(np.float32),V,U,cv2.INTER_LINEAR); sm=cv2.remap(p.mask(c+(C-c)*1.035,1.5),V,U,cv2.INTER_LINEAR); p.fill(sm,s); return p

G_L=[(218,335),(221.7,311.7),(233,298),(256.7,310),(290,328),(313,343),(305,360),(286.7,376.7),(266.7,380),(243,371.7),(226.7,355)]; G_R=[(733-x,y) for x,y in G_L]; low=lambda P,a:[P[i] for i in a]
fr=lambda P,ox,gx:[((x-gx)*.532+ox,(y-380)*.532+211) for x,y in P]
EYES={
 'dan_normal':('dan',[([(241.7,411.7),(260,391.7),(300,402.7),(326.7,412.7),(355,430),(316.7,437),(283,438),(268,433)],[(240,416),(262,431),(290,440),(320,438),(357,430)]),([(466.7,430),(490,410),(520,391.7),(553,381.7),(583,373),(563,408),(538,428),(501.7,434)],[(465,431),(500,436),(536,430),(562,411),(584,374)])]),
 'dan_sneer':('dan',[([(350,376.7),(368,376),(400,371.7),(443,371.7),(480,386.7),(456.7,395.7),(435,400.7),(406.7,404.7),(381.7,401.7)],[(348,382),(378,401),(407,406),(440,402),(482,387)]),([(575,368),(593,338),(606.7,326),(630,312.7),(632,333),(625,356.7),(606.7,367)],[(574,369),(594,371),(612,366),(627,354),(633,334)])]),
 'dan_smile':('dan',[([(236.7,426.7),(253,416.7),(276.7,406.7),(306.7,404),(323,413),(337,426.7),(311.7,437),(286.7,446.7),(261.7,448)],[(235,428),(260,447),(288,448),(314,438),(339,427)]),([(440.7,403),(445,378),(463,363),(496.7,354),(528,346.7),(525,370),(501.7,390),(466.7,400)],[(440,403),(468,401),(503,391),(524,372),(529,350)])]),
 'dan_aside':('dan',[([(330,380),(365,387),(403,396.7),(420,401.7),(403,411.7),(381.7,416),(353,410),(338,398)],[(330,382),(340,400),(356,412),(382,417),(405,412),(421,402)]),([(510.7,395),(536.7,390.7),(580,387),(575,398),(563,403),(536.7,403),(518,401.7)],[(510,396),(520,403),(540,405),(564,404),(581,390)])]),
 'dan_shout':('dan',[([(303,385),(311.7,375),(346.7,380),(386.7,395),(420,408),(376.7,420.7),(360,420.7),(333,415),(316.7,405)],[(302,390),(318,407),(338,418),(364,423),(392,420),(421,409)]),([(530,402.7),(553,378),(580,355),(603,340.7),(604,358),(593,383),(573,400),(553,405)],[(529,403),(553,407),(575,401),(595,383),(605,350)])]),
 'dan_front':('dan',[([(188,194.8),(197,187.4),(220,187.4),(240,196.4),(229,202.4),(208,205.6),(201,204),(192,199.4)],[(187,196),(200,204.5),(214,206.5),(230,203),(241,197)]),([(293,193),(310,178.4),(330,168.4),(342,164.4),(336,181.4),(327,188.4),(308,192.8)],[(292,193.5),(309,194.5),(327,189.5),(337,181),(343,166)])]),
 'oni_glare':('oni',[([(346.7,356.7),(355,331.7),(373,316.7),(400,321.7),(440,335),(480,346.7),(476.7,370),(460,401.7),(426.7,410.7),(390,405),(366.7,386.7)],[(348,362),(366,387),(392,405),(427,411),(460,401),(480,378)]),([(596.7,341.7),(620,330),(646.7,310),(661.7,323),(666.7,356.7),(656,393),(643,376.7),(620,366.7),(600,355)],[(598,353),(620,367),(643,378),(655,392),(665,366)])]),
 'oni_shout':('oni',[([(301.7,330),(306.7,310),(323,296.7),(343,301.7),(376.7,318),(420,340),(415,356.7),(400,375),(370,381.7),(336.7,375),(316.7,356.7)],[(302,336),(317,358),(338,375),(370,382),(400,374),(418,354)]),([(521.7,346.7),(540,336.7),(571.7,318),(580,333),(580,356.7),(560,391.7),(548,376.7),(530,361.7)],[(522,354),(533,364),(549,378),(560,390),(579,362)])]),
 'oni_guard':('oni',[(G_L,low(G_L,(0,10,9,8,7,6))),(G_R,low(G_R,(0,10,9,8,7,6)))]),
 'oni_front':('oni',[(fr(G_L,150,218),low(fr(G_L,150,218),(0,10,9,8,7,6))),(fr(G_R,308,515),low(fr(G_R,308,515),(0,10,9,8,7,6)))]),
}
MOUTH={
 'dan_normal':('dan',[(316.7,598),(346.7,578),(380,569),(421.7,566),(463,568),(496.7,575),(526,591.7)],20,46),
 'dan_sneer':('dan',[(490,525),(506.7,533),(530,535),(563,526.7),(596.7,513),(630,501.7),(656.7,497),(676.7,500.7),(686.7,511.7)],15,36),
 'dan_smile':('dan',[(328,530),(343,543),(376.7,549),(406.7,545),(433,537),(473,530),(500,518),(513,500),(518,481.7)],24,42),
 'dan_aside':('dan',[(488,542.7),(506.7,530),(526.7,518),(543,514),(555,520),(558,531.7)],11,24),
 'oni_glare':('oni',[(505,537.7),(533,518),(566.7,495),(593,481.7),(611.7,478.7),(633,484),(650,498),(660.7,523)],20,48),
 'oni_guard':('oni',[(309,481),(333,465),(356.7,457.7),(367.7,456.7),(380,457.7),(400,465),(421,481)],15,36),
}
BIG={'dan_shout':(.55,[(441,592),(448,575),(470,556),(500,535),(530,526),(556,526),(573,540),(572,558),(563,590),(555,604),(520,614),(480,616),(455,608)]),'oni_shout':(.5,[(421,514),(430,492),(448,474),(475,462),(505,458.5),(524,464),(532,480),(520,510),(508,528),(495,534),(455,534),(432,526)])}

# ---- 時計を振り子に ----
def watch(im):
    """懐中時計を別の1枚にし、うしろの袖を描き足す。返すのは (時計のない絵, 時計, 位置, 振れの中心)"""
    h, w = im.shape[:2]; k = h / 900; Y, X = np.mgrid[0:h, 0:w] / k; disc = np.hypot(X - 456, Y - 469) < 35.5; top = (Y > 403) & (Y < 440) & (X > 445.5) & (X < 463); m = (disc | top) & (im[..., 3] > 0)
    S = nd.gaussian_filter(m.astype(np.float32), .8 * k); q = im.astype(np.float32).copy(); q[..., 3] *= np.where(m, 1, 0) * np.clip(S * 1.6, 0, 1); x0, x1, y0, y1 = (int(v * k) for v in (416, 496, 400, 508)); W = q[y0:y1, x0:x1].round().astype(np.uint8)
    B = im.astype(np.float32).copy(); edge = np.interp(Y[:, 0], [400, 425, 440, 460, 480, 500, 512], [444, 443, 446, 446, 441, 432, 420])[:, None]; d = edge - X; hole = nd.binary_dilation(m, iterations=round(1.5 * k))
    navy = np.array([33, 34, 54], np.float32) * (1 + .12 * np.clip((X - 400) / 50, 0, 1))[..., None]; line = np.clip(1 - np.abs(d - 1.2) / 1.6, 0, 1)[..., None]; col = navy * (1 - line) + np.array([10, 10, 18]) * line; a = np.clip(d + .5, 0, 1) * 255
    cuff = Y < np.interp(X, [418, 446], [457, 439]); col = np.where(cuff[..., None], np.where(((X > 443.5) | (Y > np.interp(X, [418, 446], [457, 439]) - 1.8))[..., None], np.array([14, 14, 22]), np.array([196, 199, 218])), col); cape = (Y > 501) & (X < 440 + (Y - 501) * .9) & (d < 0); col = np.where(cape[..., None], np.array([32, 30, 96]), col); a = np.where(cape, 255, a); B[..., :3] = np.where(hole[..., None], col, B[..., :3]); B[..., 3] = np.where(hole, a, B[..., 3]); return B.round().astype(np.uint8), W, (x0, y0), (449 * k, 404 * k)

# ---- 書き出し ----
if __name__ == '__main__':
    OUT = f'{ROOT}/public/art/foe'; os.makedirs(OUT, exist_ok=True); Q = dict(quality=84, alpha_quality=90, method=6); META = {}
    def put(n, im): Image.fromarray(im, 'RGBA').save(f'{OUT}/{n}.webp', **Q)
    for n in BOX: a, fg = cut(n); im, _ = out(a, fg, 900); Image.fromarray(im, 'RGBA').save(f'{T}/{n}.png'); META[n] = {'w': im.shape[1], 'h': 900}
    BIGH = 1200; big = {}
    for n in ('oni_q34', 'oni_side', 'dan_front', 'dan_q34', 'dan_side'): big[n] = out(*cut(n), BIGH)[0]
    m = split('oni_front', (0, 0, 500, 960), P1, BIGH); big['oni_front'] = np.asarray(Image.open(f'{T}/oni_front.png')); split('oni_front', (0, 0, 500, 960), P1, 900); split('oni_guard', (1150, 625, 1536, 1024), P3, 900); aura(m)
    for n in ('oni_front', 'oni_guard'): im = Image.open(f'{T}/{n}.png'); META[n] = {'w': im.width, 'h': 900}
    put('dan_watch', watch(out(*cut('dan_front'), 3000)[0])[1])  # 幕開けで、時計だけを大きく見せる
    big['dan_front'], W, at, piv = watch(big['dan_front']); put('dan_front_w', W); k = BIGH / 900; META['dan_front']['watch'] = [round(v / k, 1) for v in (at[0], at[1], W.shape[1], W.shape[0], *piv)]
    for n in META: put(n, big[n] if n in big else np.asarray(Image.open(f'{T}/{n}.png')))
    for n, H in (('oni_aura', 1200), ('oni_eyes', None)):
        im = Image.open(f'{T}/{n}.png'); s = 1200 / 1900; im.resize((round(im.width * s), round(im.height * s)), Image.LANCZOS).save(f'{OUT}/{n}.webp', quality=82, alpha_quality=85, method=6)
    def part(n, s, p): im = p.done(); put(f'{n}_{s}', im); META[n].setdefault('parts', {})[s] = [int(p.x0), int(p.y0), im.shape[1], im.shape[0]]
    for n, (kd, E) in EYES.items(): part(n, 'b', lids(n, E, kd, 3 if n.endswith('front') else 5.5 if kd == 'dan' else 6))
    for n in ('dan_normal', 'dan_front', 'oni_glare', 'oni_front'): META[n]['eye'] = [[round(v, 1) for q in e[0] for v in q] for e in EYES[n][1]]  # 暗がりで目だけを光らせるときの形
    for n, (kd, U, a, b) in MOUTH.items(): part(n, '1', mouth(n, U, a, kd)); part(n, '2', mouth(n, U, b, kd))
    for n, (r, poly) in BIG.items(): part(n, '1', shrink(n, r, poly))
    json.dump(META, open(f'{ROOT}/src/content/foe.json', 'w'), separators=(',', ':'))
    # 小さな顔
    FACE = {'daniele': dict(normal=(400, 400, 760), closed=(400, 400, 760), sneer=(430, 390, 760), shout=(400, 410, 760), smile=(365, 380, 720), laugh=(430, 400, 780), aside=(400, 400, 780), shock=(390, 420, 780), rage=(468, 410, 860)), 'oni': dict(glare=(430, 400, 800), shout=(400, 380, 740), guard=(366, 330, 660))}
    for who, F in FACE.items():
        for md, (cx, cy, s) in F.items():
            n = ('dan_' if who == 'daniele' else 'oni_') + ('normal' if md == 'closed' else md); im = Image.open(f'{T}/{n}.png').convert('RGBA')
            if md == 'closed': b = Image.open(f'{OUT}/dan_normal_b.webp').convert('RGBA'); im.alpha_composite(b, tuple(META[n]['parts']['b'][:2]))
            c = Image.new('RGBA', (s, s)); c.paste(im, (s // 2 - cx, s // 2 - cy)); c.resize((240, 240), Image.LANCZOS).save(f'{ROOT}/public/art/chars/{who}_{md}.webp', **Q)
