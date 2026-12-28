"""台本の決まりを確かめる（標準ライブラリだけ）。error があれば動画を作らない。warn は人が見て決める"""
import re
FACES=dict(F='teach worry smile think surprise point proud',M='wonder shock happy confused note idea worry',D='hype panic phone smug cry think rush',K='cool warn smile explain think surprise check')
FACES={k:v.split() for k,v in FACES.items()}
LOOKS='solo duo fig title end'.split(); ENDS='cards crew phone'.split(); OPENS='勘違い 問い 数字 場面 クイズ 反対 言葉'.split(); CUTS='none wipe flash slide'.split(); FXS='rays q coins snow rain up down speed sweat shake'.split()
MARK='⓪①②③④⑤⑥⑦⑧⑨'
# だれが言っても出せない言葉（助言・宣伝・断定）
NG=[('有料',r'有料'),('すすめ',r'(お|オ)(すす|スス|勧)め|推奨|イチ(オ|推)シ'),('買い時',r'買い時|買いどき|買い場|売り時|売りどき|仕込み時|仕込みどき|狙い目|今が(買|売)'),('指示',r'(買う|売る)べき|(買い|売り|仕込み)ましょう|(買って|売って|仕込んで)(ください|おこう|おきたい|みよう|ね)|(買|売)っとけ|(買|売)おう'),('断定',r'(必ず|絶対に?|確実に|間違いなく)(上が|下が|儲|もうか|勝)|元本保証|損しない|爆上げ|テンバガー|10倍株'),('目標株価',r'目標株価|目標値'),('宣伝',r'口座(を)?(開設|作)|キャンペーン|紹介コード|サロン|LINE登録'),('支持',r'投票し|(党|候補)(を|に)(応援|支持|一票)|入信')]
# F・M・K は言えない予想（D が勘違いとして言うのは、すぐ正せば可）
FORE=re.compile(r'(株価?|日経平均|相場|銘柄|ドル円|指数)[はがも][^。？?]{0,14}(上が|下が|伸び|戻|跳ね|崩れ)(る|ります)(よ|ね|はず|だろう|でしょう|と思う|ぞ|っしょ|[。！!]|$)')
DLIE=re.compile(r'買い|売り|上がる|上がり|下がる|儲|もうか|勝て|楽勝|確実|乗る|乗っ')
FIX=re.compile(r'限らない|ところが|そうとも|落とし穴|待って|ちがう|違う|じゃない|でも|実は|本当|まだ|注意|逆|[？?]|半分|だけ|別|ない')
plain=lambda s:re.sub(r'[{}\n|'+MARK+r']','',s)
def parse_line(k,v):
    """'D.hype' と '表示 => 読み' を分ける"""
    w,_,f=k.partition('.'); t,_,y=str(v).partition('=>'); return w,f,t.strip(),y.strip()
def lines(spec):
    out=[]
    for i,z in enumerate(spec.get('scenes',[])):
        for it in z.get('say') or []:
            for k,v in it.items():
                if k!='wait': out.append((i,)+parse_line(k,v))
    return out
def strings(o):
    if isinstance(o,dict): return [s for k,v in o.items() for s in strings(k)+strings(v)]
    if isinstance(o,(list,tuple)): return [s for v in o for s in strings(v)]
    return [o] if isinstance(o,str) else []
def lint(spec,imgs=None):
    E=[];W=[]; L=lines(spec); Z=spec.get('scenes',[])
    if spec.get('size') not in('v','h'): E.append('size は v（縦）か h（横）')
    if spec.get('open') not in OPENS: E.append('open（入り方）は '+'・'.join(OPENS)+' のどれか')
    if not Z or Z[-1].get('look')!='end': E.append('最後の場面は look: end（noteへの案内と注意書きが入る）')
    if not L: return E+['せりふがない'],W
    for i,z in enumerate(Z,1):
        lk=z.get('look','fig' if z.get('fig') else 'solo')
        if lk not in LOOKS: E.append(f'場面{i}: look {lk} はない')
        if lk=='end' and z.get('kind','cards') not in ENDS: E.append(f'場面{i}: kind は {ENDS}')
        if z.get('cut') and z['cut'] not in CUTS: E.append(f'場面{i}: cut は {CUTS}')
        for f in [z['fx']] if isinstance(z.get('fx'),str) else z.get('fx') or []:
            if f not in FXS: E.append(f'場面{i}: fx {f} はない（{" ".join(FXS)}）')
        if lk not in('title',) and not any(l[0]==i-1 for l in L): E.append(f'場面{i}: せりふがない')
    for n,(i,w,f,t,y) in enumerate(L):
        p=plain(t); at=f'場面{i+1}「{p[:16]}」'
        if w not in FACES: E.append(f'{at}: 話者 {w} はいない'); continue
        if f and f not in FACES[w]: E.append(f'{at}: {w} の表情 {f} はない（{" ".join(FACES[w])}）')
        for nm,rx in NG:
            if re.search(rx,p): E.append(f'{at}: 使えない言葉（{nm}）')
        if w!='D' and FORE.search(p): E.append(f'{at}: 値動きの予想になっている')
        if w=='D' and DLIE.search(p):
            nx=[l for l in L[n+1:n+3] if l[1]!='D']
            if not nx or not any(FIX.search(plain(l[3])) for l in nx): E.append(f'{at}: ダイスケの思い込みを、直後2つのせりふで正していない（ダイスケ以外が「でも・ところが・実は・違う・限らない・だけ・？」などで受ける）')
        if t.count('{')!=t.count('}'): E.append(f'{at}: 強調の {{ }} が合っていない')
    figs=[z['fig'].get('type') for z in Z if z.get('fig')]
    if not figs: W.append('図の場面が1つもない')
    if any(a==b for a,b in zip(figs,figs[1:])): W.append('同じ種類の図が続いている')
    if len({l[1] for l in L})<3: W.append('登場人物が2人以下')
    if not any(re.search(r'[？?]$',plain(l[3])) for l in L[-5:]): W.append('終わりの前（最後の5つのせりふ）に、「？」で終わる問いかけがない')
    for q in (spec.get('thumb') or {}).get('text'),(spec.get('post') or {}).get('title'):
        for nm,rx in NG:
            if q and re.search(rx,plain(q)): E.append(f'題・サムネイル「{plain(q)[:16]}」: 使えない言葉（{nm}）')
    if 'note' not in ''.join(plain(l[3]) for l in L if l[0]==len(Z)-1): W.append('最後の場面のせりふに「note」がない（「〇〇は、くわしくはnoteで！」のように、記事で読めるものを言って誘う）')
    for p in strings({k:v for k,v in spec.items() if k not in('view','article')}):
        if '有料' in p: E.append(f'「{plain(p)[:16]}」: 「有料」と書かない')
    if not spec.get('thumb'): W.append('thumb（サムネイル）がない')
    if not (spec.get('post') or {}).get('title'): W.append('post.title（動画の題）がない')
    if not spec.get('view'): W.append('view（この動画ならではの見方）が書かれていない')
    return E,W
# ---- 数字の照合 ----
Zen=str.maketrans('０１２３４５６７８９．，％−–','0123456789.,%--')
def numbers(s): return [m.replace(',','') for m in re.findall(r'\d[\d,]*(?:\.\d+)?',str(s).translate(Zen))]
def walk(o,path=''):
    if isinstance(o,dict):
        for k,v in o.items():
            if k not in('type','skin','hi','hot','ans','cols','split','cut','ma','bb','dec','dir','each','img','tilt','v','lo','z','at','y','m','n0','fh','size','area','noY','d','pts','x','off','groups','max','r','fake','band' if o.get('type')!='cal' else '_') and not str(k).startswith('_'): yield from walk(v,path)
            if k=='groups': yield from (str(q) for g in v for q in g[3:]); yield from (str(g[0]) for g in v if isinstance(g[0],int))
            if o.get('type')=='cal' and k=='marks': yield from (str(q) for q in v)
    elif isinstance(o,list):
        for v in o: yield from walk(v,path)

    elif isinstance(o,(int,float)) and not isinstance(o,bool): yield str(abs(o))
    elif isinstance(o,str): yield o
def texts(spec):
    """画面に出る文を (場所, 文) で返す"""
    return [('せりふ',plain(l[3])) for l in lines(spec)]+[('図 '+z['fig'].get('type',''),s) for z in spec['scenes'] if z.get('fig') and not z['fig'].get('ok') for s in walk(z['fig'])]+[('題',str((spec.get(k) or {}).get(q,''))) for k,q in(('thumb','text'),('thumb','sub'),('post','title'),('post','lead'))]+[('要点',p) for p in (spec.get('post') or {}).get('points',[])]
def check_numbers(spec,article):
    """せりふと図の数字のうち、記事に見当たらないものを返す（1〜9 の1けたは数えない）"""
    B=article.translate(Zen); A=set(numbers(article)); A|={str(float(a)).removesuffix('.0') for a in A}; miss=[]
    for w,s in texts(spec):
        for n in numbers(s):
            k=str(float(n)).removesuffix('.0')
            if k not in A and n not in A and not(len(k)==1): miss.append((w,n))
        # 1けたは「3つ・2回」のように単位まで見る
        for m in re.findall(r'(?<![\d.])[1-9](?:つの[一-龥]|[つ回社年倍割期人本番点か])',plain(s).translate(Zen)):
            if m not in B: miss.append((w,m))
    return sorted(set(miss))
PAYLINE='ここから有料'
def check_paid(spec,article):
    """長文記事で、境目より後ろ（読者が買う部分）にしか出てこない言葉と数字を返す。境目がなければ空"""
    free,line,paid=article.partition(PAYLINE)
    if not line: return []
    words=lambda s:set(re.findall(r'[ァ-ヶー]{3,}|[A-Za-z][A-Za-z0-9-]+|[一-龥々]{2,}|\d[\d,]*(?:\.\d+)?',plain(s).translate(Zen)))
    return sorted({k for _,s in texts(spec) for k in words(s) if k in paid and k not in free and not re.fullmatch(r'\d',k)})
# ---- 前の動画との似かた ----
def shape(spec): return dict(open=spec.get('open'),end=(spec['scenes'][-1].get('kind') or 'cards'),figs=[z['fig']['type'] for z in spec['scenes'] if z.get('fig')],bg=[z.get('bg') or spec.get('bg') for z in spec['scenes']],first=(lines(spec) or [(0,'')])[0][1],size=spec.get('size'))
def similar(spec,past,name=None):
    """past: 最近の shape の列（新しい順）。型が同じに見えるものを知らせる"""
    a=shape(spec); W=[]
    for i,b in enumerate(past[:5]):
        s=(a['open']==b.get('open'))+(a['end']==b.get('end'))+(a['first']==b.get('first'))+(len(set(a['figs'])&set(b.get('figs',[])))>=max(1,len(set(a['figs']))*.6))+(len(set(a['bg'])&set(b.get('bg',[])))>=max(1,len(set(a['bg']))*.6))
        if s>=4 or ((name or i<2) and s>=3): W.append(f'{name or str(i+1)+"本前"}と型が似ている（入り方・結末・最初の話者・図・背景のうち {s}/5 が同じ）')
    return W
