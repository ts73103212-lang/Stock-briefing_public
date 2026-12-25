"""検査: 0.5秒ごとの表と、波形＋スペクトログラムの絵"""
import sys,json,numpy as np,soundfile as sf
from PIL import Image,ImageDraw
from dsp import *
import pyloudnorm as pl
def spec(x,t0,t1,fn,w=1800,h=620,lab=None):
    x=x.mean(1) if x.ndim==2 else x; a=x[int(t0*SR):int(t1*SR)]; nf=4096 if t1-t0>4 else 2048; hop=max(32,int(len(a)/w)); f,t,Z=S.stft(a,SR,nperseg=nf,noverlap=nf-hop,boundary='zeros'); P=20*np.log10(np.abs(Z)+1e-7)
    fy=np.geomspace(30,18000,h)[::-1]; ix=np.interp(fy,f,np.arange(len(f))); lo=ix.astype(int).clip(0,len(f)-2); fr=(ix-lo)[:,None]; Q=P[lo]*(1-fr)+P[lo+1]*fr; Q=Q[:,np.linspace(0,Q.shape[1]-1,w).astype(int)]
    v=np.clip((Q+95)/75,0,1); im=np.stack([np.clip(v*2.2-.5,0,1),np.clip(v*2-1,0,1)**1.0,np.clip(np.sin(v*np.pi*.9)*.9,0,1)],2); im=Image.fromarray((im*255).astype('uint8')); H=140; I=Image.new('RGB',(w,h+H),'black'); I.paste(im,(0,0)); d=ImageDraw.Draw(I)
    s=x[int(t0*SR):int(t1*SR)]; b=np.array_split(s,w); 
    for i,c in enumerate(b): d.line([(i,h+H/2-c.max()*H/2),(i,h+H/2-c.min()*H/2)],fill=(120,220,140))
    st_=2 if t1-t0>20 else .5 if t1-t0>4 else .1
    for q in np.arange(np.ceil(t0/st_)*st_,t1,st_): X=(q-t0)/(t1-t0)*w; d.line([(X,0),(X,h+H)],fill=(90,90,90)); d.text((X+2,2),f'{q:g}',fill='white')
    for F in (50,100,200,500,1000,2000,5000,10000): Y=np.interp(-np.log(F),-np.log(fy),np.arange(h)) if 0 else np.log(18000/F)/np.log(600)*h; d.text((2,Y),str(F),fill=(255,255,0))
    I.save(fn)
if __name__=='__main__':
    y,_=sf.read('mix.wav',always_2d=True); m,_=sf.read('music.wav',always_2d=True); s,_=sf.read('sfx.wav',always_2d=True); print(y.shape,sf.info('mix.wav').subtype,'LUFS',pl.Meter(SR).integrated_loudness(y).round(2),'TP',20*np.log10(tpeak(y)).round(2))
    zf=lambda k,f:S.sosfiltfilt(S.butter(3,f,k,fs=SR,output='sos'),y,axis=0); L=zf('lp',160);H=zf('hp',4000);M=y-L-H; hh=lambda x,i:20*np.log10(np.sqrt((x[int(i*SR/2):int((i+1)*SR/2)]**2).mean())+1e-9)
    ph=eq(y,('hp',250,4),('lp',9000)); print('  秒   全体   低    中    高  | 曲   効果音 | スマホ | 左-右 | モノ化')
    for i in range(100 if '-v' in sys.argv else 0):
        a=y[int(i*SR/2):int((i+1)*SR/2)]; r=lambda c:20*np.log10(np.sqrt((c**2).mean())+1e-9)
        print(f'{i/2:5.1f} {hh(y,i):6.1f} {hh(L,i):6.1f} {hh(M,i):6.1f} {hh(H,i):6.1f} | {hh(m,i):6.1f} {hh(s,i):6.1f} | {hh(ph,i):6.1f} | {r(a[:,0])-r(a[:,1]):+5.1f} | {r(a.mean(1))-r(a):+5.1f}')
    print('帯域比(全体比dB)  <200 / 200-2500 / >2500 | ラウドネス | 広がり(300Hz〜 S/M)')
    B=[S.sosfiltfilt(S.butter(4,f,k,fs=SR,output='sos'),y,axis=0) for f,k in ((200,'lp'),((200,2500),'bp'),(2500,'hp'))]; pw=lambda x,a,b:(x[int(a*SR):int(b*SR)]**2).mean()
    yh=hp(y,300,4); ms=lambda a,b:10*np.log10(pw((yh[:,:1]-yh[:,1:])/2,a,b)/pw((yh[:,:1]+yh[:,1:])/2,a,b)+1e-9)
    for a,b in ((0,2),(2,4),(4,8),(8,10),(10,12),(12,14),(14,16),(16.5,18),(18,20),(20,22),(22,24),(24,27),(27,28),(28,30),(30,34),(34,36),(36,39),(39,41.5),(42,47.5),(48,50)):
        t=sum(pw(x,a,b) for x in B); z=y[int(a*SR):int(b*SR)]; print(f'{a:5g}-{b:<5g}',*[f'{10*np.log10(pw(x,a,b)/t):6.1f}' for x in B],f' | {pl.Meter(SR).integrated_loudness(z):6.1f} | {ms(a,b):6.1f}')
    if '-s' not in sys.argv: sys.exit()
    spec(y,0,50,'tmp/spec_all.png')
    for a in range(0,50,10): spec(y,a,a+10,f'tmp/spec_{a}.png')
