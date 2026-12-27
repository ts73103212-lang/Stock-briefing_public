"""VOICEVOX CORE の薄い包み（声の番号 → 音声モデルを自動で読み込む）"""
import glob,os
from voicevox_core.blocking import Onnxruntime,OpenJtalk,Synthesizer,VoiceModelFile
B=os.path.join(os.path.dirname(os.path.abspath(__file__)),'vv/')
_s=None;_ld=set();_map={}
def syn():
    global _s
    if _s is None:
        o=Onnxruntime.load_once(filename=glob.glob(B+'voicevox_onnxruntime*/lib/*.so.*')[0])
        _s=Synthesizer(o,OpenJtalk(B+'open_jtalk_dic_utf_8-1.11'),cpu_num_threads=4)
        for l in open(B+'README.txt',encoding='utf-8'):
            p=[x.strip() for x in l.split('|')]
            if len(p)>5 and p[1].endswith('.vvm') and p[4].isdigit() and not p[1].startswith('s'): _map[int(p[4])]=(p[1],p[2],p[3])
    return _s
def need(st):
    s=syn(); f=_map[st][0]
    if f not in _ld:
        with VoiceModelFile.open(B+'m/'+f) as m: s.load_voice_model(m)
        _ld.add(f)
    return s
def query(text,st): return need(st).create_audio_query(text,st)
def name(st): syn(); return _map[st][1:]
