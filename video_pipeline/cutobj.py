"""小物のシート（4列×2段、緑の背景）を1つずつに切り分ける。使い方: python cutobj.py <シート.png> <名前,名前,…8個> <出力先> [高さ]"""
import sys,os,cv2,numpy as np,key as K
src,names,out=sys.argv[1:4]; H=int(sys.argv[4]) if len(sys.argv)>4 else 420; names=names.split(','); tmp=f'{out}/_{names[0]}.png'; K.key(src,tmp,False); im=cv2.imread(tmp,-1); os.remove(tmp); h,w=im.shape[:2]
n,lab,st,ce=cv2.connectedComponentsWithStats((im[...,3]>24).astype(np.uint8),connectivity=8); G=[[] for _ in names]; big=[i for i in range(1,n) if st[i,4]>4000]; cell=lambda i:int(ce[i][1]//(h/2))*4+min(3,int(ce[i][0]//(w/4)))
for i in range(1,n):
    if st[i,4]<60: continue
    if i in big: G[cell(i)].append(i)
    else: j=min(big,key=lambda j:max(0,st[j,0]-st[i,0]-st[i,2],st[i,0]-st[j,0]-st[j,2])+max(0,st[j,1]-st[i,1]-st[i,3],st[i,1]-st[j,1]-st[j,3])); G[cell(j)].append(i)  # 小さなかけらは近い小物へ
for nm,g in zip(names,G):
    if not g: raise SystemExit(f'{nm}: 見つからない')
    m=np.isin(lab,g); m=cv2.dilate(m.astype(np.uint8),np.ones((3,3)))>0; o=im.copy(); o[~m]=0; ys,xs=np.where(m); a,b,c,d=max(0,ys.min()-4),min(h,ys.max()+5),max(0,xs.min()-4),min(w,xs.max()+5); o=o[a:b,c:d]; s=min(H/o.shape[0],H*1.2/o.shape[1])
    f=o.astype(np.float32); f[...,:3]*=f[...,3:]/255; f=cv2.resize(f,None,fx=s,fy=s,interpolation=cv2.INTER_AREA if s<1 else cv2.INTER_CUBIC); al=np.clip(f[...,3:],1e-3,255); f[...,:3]=f[...,:3]*255/al; cv2.imwrite(f'{out}/{nm}.webp',np.clip(f,0,255).astype(np.uint8),[cv2.IMWRITE_WEBP_QUALITY,88]); print(nm,f.shape[1],f.shape[0],os.path.getsize(f'{out}/{nm}.webp')//1024,'KB')
