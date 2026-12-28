"""台本ファイル（show.yaml）→ 検査 → 声・時刻表・場面。使い方: python build.py <show.yaml> [--lint] [--article 記事.txt] [--past 前回の videos.json]"""
import sys,os,re,json,glob,argparse
import rules
B=os.path.dirname(os.path.abspath(__file__))
def load(path):
    import yaml
    s=open(path,encoding='utf-8').read()
    # - F.teach: せりふ … は、記号が入っていてもそのまま書けるように引用符で囲む
    s=re.sub(r'^(\s*-\s*[FMDK](?:\.\w+)?):(?!\s*["\'])\s*(.+?)\s*$',lambda m:f'{m[1]}: {json.dumps(m[2],ensure_ascii=False)}',s,flags=re.M); 
    try: return yaml.safe_load(s)
    except yaml.YAMLError as e: m=getattr(e,'problem_mark',None); sys.exit(f"NG   台本の書き方の間違い: {m.line+1 if m else '?'}行目 {(s.splitlines()+[''])[m.line][:90] if m else ''}\n     1行の {{ }} の中のせりふは \"文\" と囲む（{getattr(e,'problem','')}）")
# ---- 字幕の折り返し ----
_bx=None
def phrases(s):
    global _bx
    if _bx is None: import budoux; _bx=budoux.load_default_japanese_parser()
    return _bx.parse(s)
half=lambda s:sum(.56 if ord(c)<256 else 1 for c in s if c not in '{}')
def pages(text,per,rows=2):
    """1つのせりふを字幕（2行まで）に分ける。| は字幕の切れ目。戻り値 [(表示, 記号を除いた文の中の始まりの位置)]"""
    out=[];pos=0
    for part in text.split('|'):
        clean=part.replace('{','').replace('}',''); ph=[q for a in re.split(r'(?<=[、。！？!?])',clean) if a for q in phrases(a)]
        em=[];n=0
        for a in re.split(r'([{}])',part): em,n=(em+[n],n) if a in '{}' and a else (em,n+len(a))
        P=[];k=0
        for q in ph:  # 強調の途中では切らない
            if P and any(a<k<b and b-a<=per for a,b in zip(em[::2],em[1::2])): P[-1]+=q
            else: P.append(q)
            k+=len(q)
        W=[half(q) for q in P]; N=len(P); w=lambda a,b:half(''.join(P[a:b]).rstrip('、。')); best=[(0,None)]+[(1e9,None)]*N
        for b in range(1,N+1):
            for a in range(b):
                if best[a][0]>=1e9: continue
                op=[(0,None)] if w(a,b)<=per or b-a==1 else []
                if rows>1: op+=[(abs(w(a,c)-w(c,b))*.12-(.8 if P[c-1][-1] in '、。' else 0)+.5,c) for c in range(a+1,b) if w(a,c)<=per and w(c,b)<=per]
                if not op: continue
                x,c=min(op,key=lambda z:z[0]); L=w(a,b); v=best[a][0]+4+x+(0 if b==N or P[b-1][-1] in '、。！？!?' else 3)+(3 if L<6.5 and N>1 and not(a==0 and b==N) else 0)+(5 if P[b-1][-1] not in '。！？!?' and any(q[-1] in '。！？!?' for q in P[a:b-1]) and b<N else 0)
                if v<best[b][0]: best[b]=(v,(a,c))
        G=[];b=N
        while b: a,c=best[b][1]; G.append((a,c,b)); b=a
        off=[0]
        for q in P: off.append(off[-1]+len(q))
        cut=lambda s:s.rstrip('、。') or s
        for a,c,b in G[::-1]: out.append((cut(''.join(P[a:b])) if c is None else cut(''.join(P[a:c]))+'\n'+cut(''.join(P[c:b])),pos+off[a]))
        pos+=len(clean)
    return mark_emph(text,out)
def mark_emph(text,P):
    """{強調} を、分けたあとの字幕へ付け直す"""
    on=False;F=[]
    for c in text.replace('|',''):
        if c in '{}': on=c=='{'
        else: F.append(on)
    R=[]
    for t,p in P:
        o='';i=p;e=False;src=text.replace('|','').replace('{','').replace('}','')
        for c in t:
            if c=='\n': o+=('}' if e else '')+c+('{' if e else ''); 
            else:
                while i<len(src) and src[i]!=c: i+=1
                h=F[i] if i<len(F) else False
                if h!=e: o+='{' if h else '}'; e=h
                o+=c; i+=1
        R.append((o+('}' if e else ''),p))
    return [(re.sub(r'\{(\n?)\}',r'\1',t),p) for t,p in R]
def reading(s,Y):
    for k in sorted(Y,key=len,reverse=True): s=s.replace(k,Y[k])
    return s
CAST=dict(F=11,M=8,D=51,K=14); SPEED=dict(F=1.12,M=1.13,D=1.0,K=1.1); INTON=dict(F=1.28,M=1.2,D=1.3,K=1.3)
PER=dict(v=dict(fig=11,solo=12.5,pop=9.5,duo=13.5,end=13.5,title=12),h=dict(fig=19,solo=21,pop=9.5,duo=22,end=22,title=20))
def main():
    a=argparse.ArgumentParser(); a.add_argument('show'); a.add_argument('--lint',action='store_true'); a.add_argument('--article'); a.add_argument('--past'); a=a.parse_args(); S=load(a.show); key=S.get('key') or os.path.splitext(os.path.basename(a.show))[0]
    E,W=rules.lint(S); art=a.article or S.get('article')
    if art and os.path.exists(art):
        for w,n in rules.check_numbers(S,open(art,encoding='utf-8').read()): W.append(f'記事に見当たらない数字: {n}（{w}）')
        pay=rules.check_paid(S,open(art,encoding='utf-8').read())
        if pay: W.append('境目より後ろ（読者が買う部分）にしか出てこない: '+'・'.join(pay)+' → 見せてよいのは目玉を1つまで。残りは問いにして「くわしくはnoteで」へつなぐ')
    else: W.append('記事の本文がないので、数字の照合をしていない')
    os.makedirs('out',exist_ok=True); same=[json.load(open(f)) for f in sorted(glob.glob('out/*.shape.json')) if f!=f'out/{key}.shape.json']  # 同じ日に作った、ほかの動画
    W+=rules.similar(S,same,'同じ日の動画'); json.dump(rules.shape(S),open(f'out/{key}.shape.json','w'),ensure_ascii=False)
    if a.past and os.path.exists(a.past): W+=rules.similar(S,[v.get('shape',v) for v in json.load(open(a.past)) if v.get('shape') or 'figs' in v])
    sz=S['size']; img=lambda n:next((f'{n}.{x}' for x in('webp','png','jpg') if os.path.exists(f'img/{n}.{x}')),None); I=set()
    def use(n,why):
        f=img(n)
        if f: I.add(f)
        else: E.append(f'{why}: img/{n} がない')
    for i,z in enumerate(S['scenes'],1):
        b=z.get('bg') or S.get('bg') or '#CFE3F5'
        if b[0]!='#': z['bg']=b if img(b) else f'bg_{b}_{sz}'; use(z['bg'],f'場面{i}の背景')
        else: z['bg']=b
        for n in z.get('imgs') or []: use(n,f'場面{i}の絵')
        for n in set(re.findall(r'"img": "([^"]+)"',json.dumps(z.get('fig') or {},ensure_ascii=False)))|({q[0] for q in z['fig']['items']} if (z.get('fig') or {}).get('type')=='obj' else set()): use(n,f'場面{i}の図')
    T=S.get('thumb') or {}
    if T: T.setdefault('bg',S['scenes'][0]['bg']); T['bg']=T['bg'] if T['bg'][0]=='#' or img(T['bg']) else f"bg_{T['bg']}_{sz}"; T['bg'][0]!='#' and use(T['bg'],'サムネイルの背景'); use(T['face'].replace('.','_'),'サムネイル'); T['face']=T['face'].replace('.','_')
    for e in E: print('NG  ',e)
    for w in W: print('注意',w)
    if E: sys.exit(1)
    if a.lint: print('台本の検査 OK'); return
    voice(S,key,sz,I,use,T)
def voice(S,key,sz,I,use,T):
    import io,numpy as np,soundfile as sf
    from scipy.signal import resample_poly
    import vox
    SR=48000; Y={**json.load(open(f'{B}/yomi.json',encoding='utf-8')),**(S.get('yomi') or {})}; t=float(S.get('lead',.32)); U=[];ZS=[];bufs=[];seen=set();face={};bad=[]; sp0={**SPEED,**(S.get('speed') or {})}
    count=lambda s,sid:sum(len(p.moras) for p in vox.need(sid).create_accent_phrases(s,sid)) if re.sub(r'[\s、。！？!?「」…]','',s) else 0
    for i,z in enumerate(S['scenes']):
        lk=z.get('look') or ('fig' if z.get('fig') else 'solo'); cut=z.get('cut') or 'none'
        if i: t+={'wipe':.42}.get(cut,.30)+float(z.get('gap',0))
        s0=max(0,t-(.32 if i==0 else .14)); cues=[None]*10
        if lk=='title': ZS.append(dict(z,look=lk,s=round(s0,3),cues=[],imgs=z.get('imgs') or [])); t=s0+float(z.get('dur',2.3)); 
        first=True;last=None
        for it in z.get('say') or []:
            (k,v),=it.items()
            if k=='wait': t+=float(v); continue
            w,f,txt,yo=rules.parse_line(k,v); f=f or face.get(w) or rules.FACES[w][0]; face[w]=f; fc=f'{w}_{f}'; use(fc,'表情'); sid=CAST[w]
            if not first: t+=.24 if last!=w else .16
            first=False;last=w
            # 合図の位置
            P=[];body=''
            for c in txt:
                if c in rules.MARK: P.append((rules.MARK.index(c),len(re.sub(r'[{}|]','',body))))
                else: body+=c
            raw=re.sub(r'[{}|]','',body); say=reading(yo or raw,Y); q=vox.query(say,sid); q.speed_scale=sp0[w]*float(z.get('speed',1)); q.intonation_scale=INTON[w]; q.pre_phoneme_length=.03; q.post_phoneme_length=.06
            x,sr=sf.read(io.BytesIO(vox.need(sid).synthesis(q,sid)),dtype='float32'); x=resample_poly(x,2,1) if sr==24000 else x; sp=q.speed_scale; c=t+.03/sp; mora=[];kana=[]
            for ap in q.accent_phrases:
                for m in ap.moras: cl=(m.consonant_length or 0)/sp; vl=m.vowel_length/sp; mora.append([round(c,3),round(c+cl,3),round(c+cl+vl,3),m.vowel,m.consonant or '']); c+=cl+vl; kana.append(m.text)
                if ap.pause_mora: pm=ap.pause_mora; vl=(pm['vowel_length'] if isinstance(pm,dict) else pm.vowel_length)/sp; mora.append([round(c,3),round(c,3),round(c+vl,3),'pau','']); c+=vl; kana.append('、')
            M=[m for m in mora if m[3]!='pau']; full=count(say,sid) or 1
            def when(p):  # 表示のp文字目が話される時刻
                if p<=0: return t
                n=(p/len(raw)*full if yo else count(reading(raw[:p],Y),sid))/full*len(M); return M[min(len(M)-1,int(round(n)))][0]
            d=len(x)/SR; per=PER[sz]['pop' if z.get('pop') and lk=='solo' else lk]; pg=pages(body,per); st=[when(p) for _,p in pg]+[t+d]; ch=[dict(t=a,s=round(st[j],3),e=round(st[j+1],3)) for j,(a,_) in enumerate(pg)]
            for n,p in P: cues[n]=round(when(p),3)
            for q2 in ch:
                L=len(re.sub(r'[\s{}、。！？!?「」]','',q2['t'])); r=L/max(.05,q2['e']-q2['s']+.2)
                if r>10.5: bad.append(f"字幕が速い（毎秒{r:.1f}字）: {rules.plain(q2['t'])}")
                if '\n' in q2['t'] and max(half(l) for l in q2['t'].split('\n'))>per*1.25 or '\n' not in q2['t'] and half(q2['t'])>per*1.25: bad.append(f"字幕が長い: {rules.plain(q2['t'])}")
            U.append(dict(id=f'{i+1}-{len(U)+1}',who=w,face=fc,scene=i,first=w not in seen,s=round(t,3),e=round(t+d,3),chunks=ch,mora=mora,**({'jump':round(st[-2],3)} if w=='D' and '！' in raw else {}))); seen.add(w); bufs.append((t,x)); t+=d; print(f'{i+1:2d}{w} {d:4.1f}秒',''.join(kana))
        if lk!='title':
            us=[u for u in U if u['scene']==i]; cues[0]=cues[0] or round(s0+.3,3); zz=dict(z,look=lk,s=round(s0,3),cues=cues,imgs=z.get('imgs') or [])
            # おわり: 誘う言葉を字幕で見せてから、「くわしくは note で」に切り替える（ct がその時刻）
            if lk=='end': zz['kind']=z.get('kind','cards'); zz['ct']=round(max(s0+.5,us[-1]['e']-.7),3); zz['crew']={**dict(M='M_happy',D='D_hype',F='F_smile',K='K_smile'),**{k:v.replace('.','_') for k,v in (z.get('crew') or {}).items()}}; [use(v,'4人') for v in zz['crew'].values() if zz['kind']=='crew']
            t+=float(z.get('hold',.35 if lk=='fig' else .1)); ZS.append(zz)
        for q3 in('say','gap','hold','speed'): ZS[-1].pop(q3,None)
    TT=t+float(S.get('tail',2.4 if sz=='v' else 7.0)); b=np.zeros(int(TT*SR)+SR,'float32')
    for s,x in bufs: k=int(s*SR); b[k:k+len(x)]+=x
    sf.write(f'{key}_voice.wav',b[:int(TT*SR)],SR); lo,hi=(30,62) if sz=='v' else (60,185)
    if not lo<=TT<=hi: bad.append(f'長さが目安の外: {TT:.1f}秒（目安 {lo}〜{hi}秒）')
    if U[0]['chunks'][0]['e']>3.6: bad.append('最初の一言が長い（3秒以内に）')
    json.dump(dict(w=1080 if sz=='v' else 1920,h=1920 if sz=='v' else 1080,T=round(TT,3),key=key,tag=S.get('tag'),bg=ZS[0]['bg'],imgs=sorted(I),thumb=T,scenes=ZS,U=U,seed=sum(map(ord,S.get('tag') or key))),open(f'{key}_tl.json','w'),ensure_ascii=False); print(key,f'合計 {TT:.1f}秒 {len(ZS)}場面 {int(TT*30)}コマ',{k:vox.name(v)[0] for k,v in CAST.items() if k in seen})
    for x in bad: print('注意',x)
if __name__=='__main__': main()
