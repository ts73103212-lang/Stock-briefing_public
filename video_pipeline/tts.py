"""台本（scripts.py の <キー>）→ <キー>_voice.wav と <キー>_tl.json（字幕・口の形の時刻表）。使い方: python tts.py <キー>"""
import sys,json,re,io,numpy as np,soundfile as sf
import vox,scripts
from scipy.signal import resample_poly
SR=48000
def build(key):
    S=getattr(scripts,key); t=0.0; bufs=[]; U=[]
    for id,who,st,gap,chunks in S['lines']:
        sid=st or S['cast'][who]; t+=gap; u=dict(id=id,who=who,v=list(vox.name(sid)),s=round(t,3),chunks=[],mora=[])
        for k,(disp,yomi) in enumerate(chunks):
            txt=yomi or re.sub(r'[{}\n]','',disp)
            q=vox.query(txt,sid); q.speed_scale=S['speed'][who]; q.intonation_scale=S['inton'][who]; q.pre_phoneme_length=.03; q.post_phoneme_length=.06
            w,sr=sf.read(io.BytesIO(vox.need(sid).synthesis(q,sid)),dtype='float32'); w=resample_poly(w,2,1) if sr==24000 else w
            sp=q.speed_scale; c=t+.03/sp
            for a in q.accent_phrases:
                for m in a.moras:
                    cl=(m.consonant_length or 0)/sp; vl=m.vowel_length/sp
                    u['mora'].append([round(c,3),round(c+cl,3),round(c+cl+vl,3),m.vowel,m.consonant or '']); c+=cl+vl
                if a.pause_mora: pm=a.pause_mora; vl=(pm['vowel_length'] if isinstance(pm,dict) else pm.vowel_length)/sp; u['mora'].append([round(c,3),round(c,3),round(c+vl,3),'pau','']); c+=vl
            d=len(w)/SR; u['chunks'].append(dict(t=disp,s=round(t,3),e=round(t+d,3))); bufs.append((t,w)); t+=d+(.05 if k<len(chunks)-1 else 0)
            print(id,who,'%.1fs'%d,re.sub("['/_]",'',q.kana))
        u['e']=round(t,3); U.append(u)
    T=t+S['tail']; b=np.zeros(int(T*SR)+SR,'float32')
    for s,w in bufs: i=int(s*SR); b[i:i+len(w)]+=w
    b=b[:int(T*SR)]; sf.write(f'{key}_voice.wav',b,SR); json.dump(dict(w=S['w'],h=S['h'],T=round(T,3),U=U),open(f'{key}_tl.json','w'),ensure_ascii=False); print(key,'合計 %.1f秒'%T,'声',{k:vox.name(v) for k,v in S['cast'].items()})
build(sys.argv[1])
