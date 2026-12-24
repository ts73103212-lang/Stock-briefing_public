import numpy as np, sys
from PIL import Image
A='public/art/frank/'; O='/tmp/kuro/'  # 出力先（先に作っておく）
def recolor(im):
    a=np.asarray(im.convert('RGBA')).astype(float)/255; rgb=a[...,:3]; mx=rgb.max(-1); mn=rgb.min(-1); d=mx-mn+1e-9; r,g,b=rgb[...,0],rgb[...,1],rgb[...,2]
    h=np.where(mx==r,((g-b)/d)%6,np.where(mx==g,(b-r)/d+2,(r-g)/d+4))*60; s=d/(mx+1e-9)
    # オレンジの毛だけを選ぶ（クリーム色の毛・舌・ネクタイは残す）
    w=np.clip(1-np.abs(h-28)/16,0,1)**.5*np.clip((s-.42)/.22,0,1)*np.clip((mx-.32)/.2,0,1)
    L=(.3*r+.59*g+.11*b); t=np.clip((L-.25)/.55,0,1)**1.25
    lo=np.array([.035,.04,.065]); hi=np.array([.20,.215,.30]); new=lo+(hi-lo)*t[...,None]
    out=rgb*(1-w[...,None])+new*w[...,None]; return Image.fromarray((np.dstack([out,a[...,3]])*255).round().astype('uint8'),'RGBA')
for f in ['stand34','profile','head_smile','body','arm']:
    im=Image.open(A+f+'.webp'); recolor(im).save(O+f+'.png'); print(f,im.size)
