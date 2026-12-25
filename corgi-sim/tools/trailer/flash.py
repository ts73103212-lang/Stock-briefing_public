"""光の明滅の検査。作業フォルダで: python flash.py（seg/00〜24.mkv を読む）"""
import subprocess,sys,numpy as np
from concurrent.futures import ThreadPoolExecutor
g=lambda n: np.frombuffer(subprocess.run(['ffmpeg','-v','error','-threads','1','-i',f'seg/{n:02d}.mkv','-vf','scale=36:64:flags=area,format=gray','-f','rawvideo','-'],capture_output=True).stdout,np.uint8).reshape(-1,64,36)
with ThreadPoolExecutor(4) as ex: a=np.concatenate(list(ex.map(g,range(25))))/255.
L=(a**2.2).reshape(len(a),16,4,9,4).mean((2,4)).reshape(len(a),-1); P=L.shape[1]
# 画素ごとに、相対輝度が0.1以上の逆向きの変化（暗い方が0.8未満）を数える。往復1回=逆向きの変化2つ
hi=L[0].copy(); lo=L[0].copy(); d=np.zeros(P,int); T=np.zeros(L.shape,bool)
for i in range(1,len(L)):
    x=L[i]; hi=np.maximum(hi,x); lo=np.minimum(lo,x)
    dn=(d>=0)&(hi-x>.1)&(x<.8); up=(d<=0)&(x-lo>.1)&(lo<.8)&~dn
    T[i]=dn|up; d=np.where(dn,-1,np.where(up,1,d)); lo=np.where(dn|up,x,lo); hi=np.where(dn|up,x,hi)
c=np.cumsum(np.vstack([np.zeros((1,P)),T]),0); n=(c[60:]-c[:-60])/2          # 1秒の窓ごとの往復回数
r=(n>3).mean(1); k=int(r.argmax()); print(len(a),'3回を超えて明滅する面積の最大 %.0f%% (%.2f秒から)'%(r[k]*100,k/60),'※25%未満なら目安内')
for s0 in range(0,49): print('%d:%.0f%%'%(s0,r[s0*60:(s0+1)*60].max()*100),end=' ')
