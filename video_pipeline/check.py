"""できた動画の検査: コマ数・読めないコマ・真っ暗・止まったまま・強い点滅・音の長さ。使い方: python check.py <mp4> [コマ数]"""
import sys,subprocess,numpy as np
p=sys.argv[1]; w,h=96,54; r=subprocess.run(['ffmpeg','-v','error','-i',p,'-vf',f'scale={w}:{h}','-f','rawvideo','-pix_fmt','bgr24','-'],capture_output=True); F=np.frombuffer(r.stdout,np.uint8).reshape(-1,h,w,3).astype(int); n=len(F); bad=[]
m=F.mean((1,2,3)); d=np.abs(np.diff(F,axis=0)).mean((1,2,3)); run=best=0
for x in d: run=run+1 if x<.02 else 0; best=max(best,run)
jump=[i/30 for i in np.where(np.abs(np.diff(m))>20)[0]]; fl=max((sum(a<=b<a+1 for b in jump) for a in jump),default=0); au=float(subprocess.run(['ffprobe','-v','error','-select_streams','a','-show_entries','stream=duration','-of','csv=p=0',p],capture_output=True,text=True).stdout or 0)
if r.stderr: bad.append('読めないコマがある')
if len(sys.argv)>2 and abs(n-int(sys.argv[2]))>1: bad.append(f'コマ数が違う {n}≠{sys.argv[2]}')
if (m<8).any(): bad.append(f'真っ暗なコマ {(m<8).sum()}')
if best>45: bad.append(f'{best/30:.1f}秒止まっている')
if fl>3: bad.append(f'1秒に{fl}回の強い点滅')
if abs(au-n/30)>.25: bad.append(f'音の長さが違う {au:.2f}秒')
print('検査',n,'コマ','OK' if not bad else 'NG '+'・'.join(bad)); sys.exit(1 if bad else 0)
