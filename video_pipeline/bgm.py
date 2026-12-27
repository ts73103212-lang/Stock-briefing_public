"""場面の種類（fun/talk/kuro/end/calm）に合わせて、曲を譜面から作る（fluidsynth）"""
import sys,json,subprocess,mido,numpy as np,soundfile as sf
SF='/usr/share/sounds/sf2/FluidR3_GM.sf2'
N={'C':0,'Db':1,'D':2,'Eb':3,'E':4,'F':5,'Gb':6,'G':7,'Ab':8,'A':9,'Bb':10,'B':11}
Q={'':(0,4,7),'m':(0,3,7),'7':(0,4,10),'m7':(0,3,10),'maj7':(0,4,11),'sus':(0,5,7)}
def ch(n):
    r=n[:2] if n[1:2]=='b' else n[:1]; return N[r],Q[n[len(r):]]
# 種（seed）ごとに、進行・主旋律・楽器・調を選びなおす。同じ曲が毎日続かないように
PROG={'fun':[['C','Am7','F','G7','C','E7','Am7','G7'],['C','F','C','G7','Am7','Dm7','G7','C'],['F','G7','Em7','Am7','Dm7','G7','C','C7'],['C','G','Am7','Em7','F','C','Dm7','G7']],
 'talk':[['Fmaj7','G','Em7','Am7','F','G','C','C7'],['Cmaj7','Am7','Dm7','G7','Em7','Am7','F','G'],['Am7','F','C','G','Am7','Dm7','G7','C'],['Fmaj7','Em7','Dm7','Cmaj7','Bbmaj7','Am7','G7','C']],
 'kuro':[['Am','Am','Dm7','E7'],['Am','F','Dm7','E7'],['Dm','Am','Bb','E7'],['Am','G','F','E7']],'end':[['F','G','C','C'],['F','Em7','Dm7','C'],['Dm7','G7','C','C']],'calm':[['Cmaj7','Am7','Dm7','G7'],['Fmaj7','Em7','Dm7','Cmaj7']]}
MOT={'fun':[[(0,7,1),(1,9,.5),(1.5,12,1),(3,7,.5),(3.5,9,.5)],[(0,12,.5),(.5,9,.5),(1,7,1),(2,12,.5),(3,14,.75)],[(0,4,.5),(.75,7,.5),(1.5,9,.5),(2,12,1),(3.5,9,.4)]],
 'talk':[[(0,12,.5),(1,7,.5),(2,9,.5),(2.5,7,1)],[(0,7,1),(1.5,9,.5),(2.5,12,1)],[(.5,9,.5),(1,12,.5),(2.5,7,.5),(3,9,.75)]],
 'end':[[(0,7,.5),(.5,9,.5),(1,12,1),(2,16,1.5)],[(0,12,.75),(1,9,.5),(1.5,12,.5),(2,14,1.5)]],'calm':[[(0,4,1),(1.5,7,.5),(2,9,1)]]}
KMEL=[[[(0,69,.6),(.67,72,.3),(1,76,1.4)],[(1,75,.3),(1.33,76,.3),(2,72,1.2)],[(0,74,.6),(.67,77,.3),(1,81,1.6)],[(0,80,.6),(1,76,.6),(2,71,1)]],[[(0,76,1),(1.67,74,.3),(2,72,1.4)],[(.67,69,.3),(1,72,1.2)],[(0,77,.6),(1,74,.6),(2,69,1.2)],[(0,71,.6),(.67,74,.3),(1,76,.6),(2,80,1)]]]
LEAD=[12,11,9,45,73,13]; KLEAD=[71,64,66,60]; COMP=[45,24,46,4]  # 主旋律（マリンバ・ビブラフォン等）／クロさん／伴奏
def make(out,bpm,secs,T,seed=0):
    pk=np.random.default_rng(1000+int(seed)); one=lambda L:L[int(pk.integers(len(L)))]; key=int(pk.integers(-4,4)); PR={k:one(v) for k,v in PROG.items()}; MO={k:one(v) for k,v in MOT.items()}; km=one(KMEL); inst=(one(COMP),one(LEAD),one(KLEAD)); swing=float(pk.choice([0,.09]))
    m=mido.MidiFile(ticks_per_beat=480); tr=mido.MidiTrack(); m.tracks.append(tr); tr.append(mido.MetaMessage('set_tempo',tempo=mido.bpm2tempo(bpm)))
    ev=[]; 
    for c,p in ((0,32),(1,inst[0]),(2,inst[1]),(3,9),(4,inst[2]),(5,4)): ev.append((0,mido.Message('program_change',channel=c,program=p)))
    rng=np.random.default_rng(7)
    def note(c,n,b,d,v): 
        n=n+key if c!=9 else n; b=b+(swing if abs(b%1-.5)<.01 else 0); b=max(0,b+rng.normal(0,.006)); ev.append((b,mido.Message('note_on',channel=c,note=int(n),velocity=int(np.clip(v+rng.integers(-5,6),1,127))))); ev.append((b+d,mido.Message('note_off',channel=c,note=int(n))))
    bt=60/bpm; bars=int(T/bt/4)+1; cnt={}
    for i in range(bars):
        t=i*4*bt; st=[s for s in secs if s[0]<=t+bt*2][-1][1]; k=cnt.get(st,0); cnt[st]=k+1; c=PR[st][k%len(PR[st])]; r,q=ch(c); B=i*4
        root=36+r if r<8 else 24+r
        if st=='kuro':
            for x,n in ((0,0),(1,q[2]),(2,12),(3,q[1])): note(0,root+n,B+x,.8,84)
            for x in (1,3): note(9,37,B+x,.1,62)
            for x in (0,.67,1,1.67,2,2.67,3,3.67): note(9,42,B+x,.05,30)
            for x in (.67,2.67): [note(5,60+(r+n)%12,B+x,.4,46) for n in q]
            mel=km[k%4]
            for x,n,d in mel: note(4,n-12,B+x,d,58)
        else:
            for x,n in ((0,0),(2,7),(3.5,q[2])): note(0,root+n,B+x,.7,80)
            for x in ((.5,1.5,2.5,3.5) if st!='calm' else (1,3)): [note(1,60+(r+n)%12,B+x,.25,54 if st=='talk' else 62) for n in q]
            for x,n,d in MO[st]:
                p=min((60+r+iv+12*o for iv in q for o in (0,1,2)),key=lambda z:abs(z-(67+n-2))); note(2,p,B+x,d,66 if st!='talk' else 52)
            if st in('fun','end') and k%2==1: note(3,84+(r+q[1])%12,B+3,.5,46); note(3,84+(r+q[2])%12,B+3.5,.5,44)
            if st!='calm':
                for x in (0,2): note(9,36,B+x,.1,70)
                for x in (1,3): note(9,38 if st=='fun' else 37,B+x,.1,46)
                for x in np.arange(0,4,.5): note(9,42,B+x,.05,34 if x%1==0 else 24)
                for x in np.arange(0,4,.25): note(9,70,B+x,.05,16)
            else: 
                for x in range(4): note(9,70,B+x+.5,.05,20)
    ev.sort(key=lambda e:e[0]); last=0
    for b,msg in ev: d=int(round((b-last)*480)); d=max(0,d); msg.time=d; last+=d/480; tr.append(msg)
    m.save(out+'.mid'); subprocess.run(['fluidsynth','-ni','-g','0.6','-r','48000','-F',out+'.wav',SF,out+'.mid'],check=True,capture_output=True)
    x,_=sf.read(out+'.wav',dtype='float32'); return x
