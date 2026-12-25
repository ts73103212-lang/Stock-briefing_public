"""楽器ごとの立ち上がりの遅れを測り、nudge.json に書く（発音位置を拍に合わせる）"""
import mido,subprocess,json,numpy as np,soundfile as sf,os
T={'71':(0,71,(65,74,81)),'59':(0,59,(69,76,81)),'56':(0,56,(69,76,83)),'40':(0,40,(81,88)),'11':(0,11,(74,81)),'9':(0,9,(86,93)),'57':(0,57,(57,62)),'65':(0,65,(62,69)),'66':(0,66,(60,65)),'67':(0,67,(50,57)),
 '32':(0,32,(33,38,45)),'25':(0,25,(57,65)),'26':(0,26,(57,65)),'0':(0,3,(65,74)),'45':(0,45,(50,69)),'48':(20,48,(70,76)),'44':(20,44,(64,70)),'60':(0,60,(57,64)),'70':(0,70,(55,60)),'116':(0,116,(38,43)),'55':(0,55,(62,)),'k38':(128,32,(38,)),'k51':(128,32,(51,))}
os.makedirs('tmp',exist_ok=True); SF='/usr/share/sounds/sf3/MuseScore_General_Full.sf3'; out={}
for k,(b,p,ns) in T.items():
    m=mido.MidiFile(ticks_per_beat=9600); t=mido.MidiTrack(); m.tracks.append(t); M=mido.Message; c=9 if b==128 else 0
    if b!=128: t.append(M('control_change',channel=c,control=0,value=b))
    t.append(M('program_change',channel=c,program=p)); first=True
    for n in ns:
        t.append(M('note_on',channel=c,note=n,velocity=100,time=9600*2 )); t.append(M('note_off',channel=c,note=n,time=2400*2))
        t.append(M('control_change',channel=c,control=3,value=0,time=9600*2-4800)) 
    m.save('tmp/n.mid'); subprocess.run(['fluidsynth','-ni','-q','-R','0','-C','0','-r','48000','-o','synth.dynamic-sample-loading=1','-O','float','-T','wav','-F','tmp/n.wav',SF,'tmp/n.mid'],capture_output=True)
    x,sr=sf.read('tmp/n.wav'); x=np.abs(x).max(1); r=[]
    # note k は 1.0+2.0*k 秒
    for i in range(len(ns)):
        s=x[int((1+2*i)*sr):int((1.35+2*i)*sr)]; e=np.sqrt(np.convolve(s**2,np.ones(240)/240,'same')); r.append(int(np.argmax(e>e.max()*.45))/sr)
    out[k]=round(float(np.mean(r)),4)

for k,v in {'40':.014,'48':.014,'44':.014,'32':.005,'65':.008}.items(): out[k]=round(out[k]+v,4)
print(out); json.dump(out,open('nudge.json','w'))
