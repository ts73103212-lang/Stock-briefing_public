"""新しい表情の絵 → 切り抜き・口とまぶたの線（rig.json に追加）。口と目のだいたいの中心（絵の画素）を渡すと、輪郭は色から拾う。
使い方: python autorig.py <元絵のフォルダ> <faces.json> <img の出力先> <rig.json>"""
import sys,json,os,numpy as np,cv2
from scipy.ndimage import median_filter,gaussian_filter1d,maximum_filter1d
import key as K
DEF=dict(F=dict(gain=.85,line=7,chin=90,neck=(-30,170),piv=70),M=dict(gain=.9,line=4,chin=42,neck=(60,215),piv=140),D=dict(gain=.78,line=6,chin=50,neck=(45,195),piv=115),K=dict(gain=1.0,line=5,chin=55,neck=(50,160),piv=95))
def comp(mask,seed,r=26):
    n,lab,st,_=cv2.connectedComponentsWithStats(mask.astype(np.uint8),connectivity=8); x,y=map(int,seed); w=lab[max(0,y-r):y+r,max(0,x-r):x+r]; c=np.bincount(w.ravel(),minlength=n); c[0]=0
    if not c.any(): raise SystemExit(f'種の点の近くに口・目が見つからない: {seed}')
    return lab==c.argmax()
def fill(m):
    c,_=cv2.findContours(m.astype(np.uint8),cv2.RETR_EXTERNAL,cv2.CHAIN_APPROX_NONE); o=np.zeros(m.shape,np.uint8); cv2.drawContours(o,c,-1,1,-1); return o>0
def edges(m):
    xs=np.where(m.any(0))[0]; x0,x1=xs[0],xs[-1]; r=np.arange(x0,x1+1); t=np.array([np.argmax(m[:,x]) if m[:,x].any() else np.nan for x in r],float); b=np.array([m.shape[0]-1-np.argmax(m[::-1,x]) if m[:,x].any() else np.nan for x in r],float)
    ok=~np.isnan(t); return r,np.interp(r,r[ok],t[ok]),np.interp(r,r[ok],b[ok])
def smooth(a,k): return gaussian_filter1d(median_filter(a,k,mode='nearest'),k/4,mode='nearest')
def rig(name,im,f):
    w=name[0]; hsv=cv2.cvtColor(im,cv2.COLOR_BGR2HSV).astype(float); h,s,v=hsv[...,0]*2,hsv[...,1]/255,hsv[...,2]/255; d=DEF[w]|f.get('o',{}); win=np.zeros(h.shape,bool)
    mx,my=f['m']; R=f.get('mr',(190,150)); win[max(0,my-R[1]):my+R[1],max(0,mx-R[0]):mx+R[0]]=1; red=((h<f.get('hue',16))|(h>330))&(s>(.30 if w!='K' else .28))&(v>.2)
    if w=='K': m=red&win&(v>.22); m=cv2.morphologyEx(m.astype(np.uint8),cv2.MORPH_CLOSE,np.ones((9,9)))>0; m=fill(comp(m,(mx,my))); m=cv2.dilate(m.astype(np.uint8),np.ones((5,5)))>0
    else:
        dark=v<f.get('dark',.5); m=(red&((h<f.get('hue',16))|(h>330))&(s>.38)|dark)&win; m=cv2.morphologyEx(m.astype(np.uint8),cv2.MORPH_OPEN,np.ones((1,f.get('thin',9)),np.uint8)); m=cv2.morphologyEx(m,cv2.MORPH_CLOSE,np.ones((5,5),np.uint8))>0; m=fill(comp(m,(mx,my)))
    x,t,b=edges(m); t=smooth(t,9)-1; g=f.get('grow',12 if w!='K' else 3); b=gaussian_filter1d(maximum_filter1d(b,9,mode='nearest'),1.5,mode='nearest')+(4 if w!='K' else 2)
    x=np.arange(x[0]-g,x[-1]+g+1); t=np.pad(t,g,mode='edge'); b=np.pad(b,g,mode='edge'); q=np.linspace(x[0],x[-1],48); X0,X1=float(x[0]),float(x[-1]);  mt=np.interp(q,x,t); mb=np.maximum(np.interp(q,x,b),mt); er=[];et=[];eb=[]; lids=[]
    hull=lambda e:(lambda o:(cv2.fillConvexPoly(o,cv2.convexHull(np.vstack(cv2.findContours(e.astype(np.uint8),cv2.RETR_EXTERNAL,cv2.CHAIN_APPROX_NONE)[0])),1),o>0)[1])(np.zeros(e.shape,np.uint8))
    for i,(ex,ey,*bx) in enumerate(f['e']):
        r=f.get('er',(95,85)); win[:]=0; has=len(bx)==4; bx=bx or [ex-r[0],ey-r[1],ex+r[0],ey+r[1]]; win[max(0,bx[1]):bx[3],max(0,bx[0]):bx[2]]=1  # 5つ目以降=囲み [左,上,右,下]
        if w=='K': e=(h>42)&(h<110)&(s>.3)&(v>f.get('kv',.45))&win; e=cv2.morphologyEx(e.astype(np.uint8),cv2.MORPH_CLOSE,np.ones((15,15)))>0; e=fill(comp(e,(ex,ey),40)); e=cv2.morphologyEx(e.astype(np.uint8),cv2.MORPH_OPEN,np.ones((f.get('eo',13),)*2,np.uint8))>0; e=hull(e); e=cv2.dilate(e.astype(np.uint8),np.ones((11,11)))>0; L,cut=f.get('L',14),3
        else:
            e=(v<f.get('ed',.5 if w=='F' else .42))&win; e=cv2.morphologyEx(e.astype(np.uint8),cv2.MORPH_OPEN,np.ones((f.get('eo',5),f.get('eo',5)),np.uint8)); e=hull(e>0 if has else fill(comp(e>0,(ex,ey),30)))  # 白目まで含めるため、ふくらんだ形で包む
            if w!='F': ys,xs=np.where(e); z=np.zeros_like(e); z[ys.min():ys.max()+f.get('iris',26),xs.min()+6:xs.max()-6]=1; e=hull(e|comp(e|((s>.42)&(v>.3)&z),(ex,ey),30))  # 明るい色の瞳の下側
            L,cut=(14 if w!='M' else 16),2  # 白目まで含めるため、外側をふくらんだ形で包む
        x,a,c=edges(e); a=smooth(a,9)-cut; c=smooth(c,9)+cut+1; q=np.linspace(x[0]-2,x[-1]+2,16); A=np.interp(q,x,a); C=np.maximum(np.interp(q,x,c)+(f.get('low',8 if w=='F' else 3)*np.sin(np.linspace(0,np.pi,16)) if w!='K' else 0),A); er+=[float(q[0]),float(q[-1]),L,20]; et+=A.round(1).tolist(); eb+=C.round(1).tolist()
        cx=int(x.mean()); cy=int(np.interp(cx,x,a)); o=f.get('lid',(0,-16)); mid=w in 'MD' and 'lid' not in f
        if mid: cx,cy,o=(f['e'][0][0]+f['e'][1][0])//2,(f['e'][0][1]+f['e'][1][1])//2+8,(0,0)
        p=im[cy+o[1]-5:cy+o[1]+5,cx+o[0]-10:cx+o[0]+10].reshape(-1,3); lids.append(np.median(p,0)[::-1]/255)
    B=float(mb.max()); lid=np.mean(lids,0) if 'lc' not in f else np.array(f['lc'])/255
    return dict(who=w,dir=f.get('dir','r' if w in 'MD' else 'l'),rest=f.get('rest',0),piv=[int(mx),int(B+d['piv'])],neck=[int(B+d['neck'][0]),int(B+d['neck'][1])],top=40,gain=d['gain'],line=d['line'],mr=[X0,X1,d["chin"]],mt=mt.round(1).tolist(),mb=mb.round(1).tolist(),er=er,et=et,eb=eb,lid=[round(float(z),3) for z in lid])
if __name__=='__main__':
    src,fj,out,rj=sys.argv[1:5]; FA=json.load(open(fj)); RG=json.load(open(rj)) if os.path.exists(rj) else {}
    for n,f in FA.items():
        s=f'{src}/{f["src"]}'; K.key(s,f'{out}/{n}.png',n[0]=='D'); RG[n]=rig(n,cv2.imread(s),f); r=RG[n]; print(n,'口',[round(z) for z in r['mr'][:2]],round(min(r['mt'])),round(max(r['mb'])),'目',[round(z) for z in r['er'] if z>20],'まぶた',r['lid'])
    json.dump(RG,open(rj,'w'))
