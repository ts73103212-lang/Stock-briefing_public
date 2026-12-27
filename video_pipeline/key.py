"""単色背景の絵を切り抜く（緑 or マゼンタ）。新しい絵を足すときだけ使う"""
import numpy as np,cv2,sys
NM={1:'F_teach',2:'F_worry',3:'M_wonder',4:'M_shock',5:'D_hype',6:'D_panic',7:'K_cool',8:'K_warn'}
def key(src,dst,mag=False,crop=False):
    a=cv2.imread(src).astype(np.float32); b,g,r=a[...,0],a[...,1],a[...,2]
    k=(np.minimum(r,b)-g) if mag else (g-np.maximum(r,b)); bgc=np.median(a[4:40,4:40].reshape(-1,3),0); kb=(min(bgc[2],bgc[0])-bgc[1]) if mag else bgc[1]-max(bgc[2],bgc[0])
    hard=(k>kb*.55).astype(np.uint8); n,lab,st,_=cv2.connectedComponentsWithStats(hard,connectivity=4); keep=np.isin(lab,[i for i in range(1,n) if st[i,4]>12]).astype(np.uint8)
    near=cv2.dilate(keep,np.ones((13,13),np.uint8)); al=1-np.clip(k/kb,0,1); al=np.where(near>0,np.clip((al-.06)/.88,0,1),1); al[keep>0]=np.where(k[keep>0]>kb*.86,0,al[keep>0])
    F=(a-(1-al[...,None])*bgc)/np.maximum(al[...,None],.05); F=np.clip(F,0,255)
    if mag: m=F[...,1]; lim=np.maximum(m,0); e=near>0; F[...,0]=np.where(e&(np.minimum(F[...,0],F[...,2])>m),np.minimum(F[...,0],np.maximum(m,F[...,0]*.0+m)),F[...,0])
    else:
        e=near>0; mx=np.maximum(F[...,0],F[...,2]); av=(F[...,0]+F[...,2])/2; d=np.clip((mx-60)/80,0,1); F[...,1]=np.where(e,np.minimum(F[...,1],av*(1-d)+mx*d),F[...,1])
    # 透明側へ縁の色を広げておく（縮小でにじまない）
    o=np.dstack([F,al*255]).astype(np.uint8); m0=(al<.02).astype(np.uint8); o[...,:3][m0>0]=cv2.blur(np.where(m0[...,None]>0,0,o[...,:3]),(9,9))[m0>0]
    if crop: ys,xs=np.where(al>.05); o=o[max(0,ys.min()-6):ys.max()+6,max(0,xs.min()-6):xs.max()+6]
    cv2.imwrite(dst,o,[cv2.IMWRITE_PNG_COMPRESSION,3]); print(dst,o.shape)
if __name__=='__main__':
    for i,n in NM.items(): key(f'../art/parts/p{i}.png',f'img/{n}.png',i in(5,6))
