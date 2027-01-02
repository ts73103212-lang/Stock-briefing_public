"""台本ファイル1つから、動画・サムネイル・投稿文・確認用の一覧まで作る。
使い方: v/bin/python make.py <show.yaml> [--article 記事.txt] [--past 前回の videos.json] [--url noteのURL] [--stills]
  --stills … 動画は書き出さず、声・時刻表・代表コマの一覧だけ（直しながら見る用。1〜2分）
できるもの: out/<key>.mp4  out/<key>_thumb.jpg  out/<key>_post.md  out/<key>_sheet.jpg  out/<key>.json（納品ページ用）"""
import glob,sys,os,json,re,subprocess as sp,argparse,time,math
from concurrent.futures import ThreadPoolExecutor as Pool
import build,rules
PY=sys.executable; NAME=dict(F='コーギー先生',M='ミライちゃん',D='ダイスケ先輩',K='クロさん'); VOICE=dict(F='VOICEVOX:玄野武宏',M='VOICEVOX:春日部つむぎ',D='VOICEVOX:†聖騎士 紅桜†',K='VOICEVOX:冥鳴ひまり')
LIMIT=30.5e6  # 納品ページに置けるのは1つ32MiBまで
def fit(out,T):
    """大きすぎる動画を、2回に分けた圧縮で上限に収める（元は _master.mp4 に残す）"""
    m=out.replace('.mp4','_master.mp4'); os.replace(out,m); br=int((LIMIT*.965*8/T-192e3)/1000); c=['ffmpeg','-v','error','-y','-i',m,'-c:v','libx264','-preset','medium','-tune','animation','-b:v',f'{br}k','-maxrate',f'{br*3}k','-bufsize',f'{br*4}k','-passlogfile',m+'.log']
    run(*c,'-pass','1','-an','-f','null','-'); run(*c,'-pass','2','-c:a','copy','-movflags','+faststart',out); [os.remove(f) for f in glob.glob(m+'.log*')]; print(f'大きさを合わせた: {os.path.getsize(m)/1e6:.0f}MB → {os.path.getsize(out)/1e6:.0f}MB（{br}kbps）')
def run(*a):
    r=sp.run(a,capture_output=True,text=True); o='\n'.join(l for l in (r.stdout+r.stderr).splitlines() if 'Driver' not in l).strip()
    if o: print(o,flush=True)
    if r.returncode: sys.exit(f'止まりました: {" ".join(map(str,a))}')
    return o
def clock(t): return f'{int(t)//60}:{int(t)%60:02d}'
TAGS=['株式投資','コーギー','株コーギーのマーケット日記']
def tags(S):
    """YouTube の「タグ」欄に貼る文字（カンマ区切り）。記事の語のあとに、毎回の語を足す"""
    return ','.join(dict.fromkeys([*(S.get('post') or {}).get('tags',[]),*TAGS]))
def post(S,tl,url):
    """投稿文。(題, 説明欄, コメント, 設定の一覧) を返す"""
    P=S.get('post') or {}; v=S['size']=='v'; url=url or P.get('note_url') or '【noteのURL】'; who=[w for w in 'FMDK' if any(u['who']==w for u in tl['U'])]; title=P.get('title','')+(' #Shorts' if v else '')
    L=[P.get('lead',''),'くわしくは、プロフィールのリンクからnoteの記事へ。' if v else f'くわしくはnoteの記事で👇\n{url}','']
    if P.get('points'): L+=['▼この動画でわかること']+['・'+x for x in P['points']]+['']
    if not v:
        Z=[(z['s'],z.get('ch')) for z in tl['scenes'] if z.get('ch')]
        if len(Z)>=3 and all(b[0]-a[0]>=10 for a,b in zip(Z,Z[1:]+[(tl['T'],0)])): L+=['▼目次']+[f"{clock(0 if i==0 else t)} {c}" for i,(t,c) in enumerate(Z)]+['']
        elif Z: print('注意 目次は3つ以上・各10秒以上でないと働かないので、入れなかった',[(round(t),c) for t,c in Z])
    L+=['▼出典',P.get('src','noteの記事に載せています'),'','▼登場人物の声','　'.join(VOICE[w] for w in who),'','▼この動画について','noteの筆者が、自分のnote記事をもとに作っています。登場人物は架空のキャラクターで、専門家ではありません。絵・声・曲には、AIと音声合成を使っています。','情報の整理が目的で、特定の銘柄の売買をすすめるものではありません。','',' '.join('#'+t for t in P.get('tags',[])[:4])]
    if '有料' in title+'\n'.join(L)+P.get('ask','')+tags(S): sys.exit('止まりました: 投稿文に「有料」がある。言い換える')
    ask=P.get('ask','あなたはどう見ますか？'); return title,'\n'.join(L),ask if v else f'{ask}\nくわしい記事はこちら👇\n{url}',['「AIの使用」は「はい」','タグは「すべて表示」の中の「タグ」欄に貼る','関連動画に、横長の本編を1本選ぶ' if v else '最後の約6秒に「終了画面」を付ける','コメントを1つ書いて固定する']
def main():
    a=argparse.ArgumentParser(); a.add_argument('show'); a.add_argument('--article'); a.add_argument('--past'); a.add_argument('--url'); a.add_argument('--stills',action='store_true'); a.add_argument('--jobs',type=int,default=os.cpu_count() or 4); a.add_argument('--crf',default='19'); a=a.parse_args(); t0=time.time(); S=build.load(a.show); key=S.get('key') or os.path.splitext(os.path.basename(a.show))[0]
    for d in('out','seg'): os.makedirs(d,exist_ok=True)
    run(PY,'build.py',a.show,*(['--article',a.article] if a.article else []),*(['--past',a.past] if a.past else [])); page=f'auto.html?k={key}'; run('node','r.cjs',page,'meta',f'{key}_meta.json')
    tl=json.load(open(f'{key}_tl.json')); M=json.load(open(f'{key}_meta.json')); T=tl['T']; n=int(T*30); v=tl['h']>tl['w']
    import cv2,numpy as np
    def sheet(ts,src):
        w,h=(216,384) if v else (384,216); c=9 if v else 5; I=[]
        for t in ts:
            im=cv2.resize(src(t),(w,h),interpolation=3); cv2.putText(im,f'{t:.1f}',(4,h-6),0,.45,(255,255,255),2); I.append(im)
        while len(I)%c: I.append(I[0]*0)
        cv2.imwrite(f'out/{key}_sheet.jpg',np.vstack([np.hstack(I[i:i+c]) for i in range(0,len(I),c)]),[1,86])
    # 見る所: 各場面で、字幕が出きった時と場面の終わりぎわ
    ts=sorted({round(min(c['e']-.12,c['s']+max(.5,(c['e']-c['s'])*.75)),2) for u in tl['U'] for c in u['chunks']}|{round(z[2]-.2,2) for z in M['shots']}|{round(z['ct']-.25,2) for z in tl['scenes'] if z.get('ct')}); keep=[]
    for t in ts:
        if not keep or t-keep[-1]>.7: keep.append(t)
    def stills(L,i): sp.run(['node','r.cjs',page,'still',','.join(map(str,L)),f'seg/{key}_%.jpg'],check=True,capture_output=True)
    if a.stills:
        g=[keep[i::3] for i in range(3)]
        with Pool(4) as p: J=[p.submit(stills,x,i) for i,x in enumerate(g) if x]+[p.submit(stills,[-1],9)]; [j.result() for j in J]
        sheet([-1]+keep,lambda t:cv2.imread(f'seg/{key}_{t}.jpg')); print(f'一覧: out/{key}_sheet.jpg  （{time.time()-t0:.0f}秒）'); return
    with Pool(a.jobs+2) as p:
        mix=p.submit(run,PY,'mix.py',key); th=p.submit(stills,[-1],9); k=a.jobs*2; s=math.ceil(n/k); R=[(i*s,min(n,(i+1)*s)) for i in range(k) if i*s<n]
        with Pool(a.jobs) as q: V=list(q.map(lambda x:run('node','r.cjs',page,str(x[0]),str(x[1]),f'seg/{key}_{x[0]:05d}.mp4',a.crf),R))
        mix.result(); th.result()
    open(f'seg/{key}.txt','w').write(''.join(f"file '{key}_{x[0]:05d}.mp4'\n" for x in R)); out=f'out/{key}.mp4'
    run('ffmpeg','-v','error','-y','-f','concat','-safe','0','-i',f'seg/{key}.txt','-i',f'{key}_mix.wav','-c:v','copy','-c:a','aac','-b:a','192k','-ar','48000','-movflags','+faststart','-shortest',out); os.replace(f'seg/{key}_-1.jpg',f'out/{key}_thumb.jpg')
    if os.path.getsize(out)>LIMIT: fit(out,T)
    c=cv2.VideoCapture(out)
    def grab(t): c.set(cv2.CAP_PROP_POS_FRAMES,int(t*30)); return c.read()[1]
    sheet(keep,grab); run(PY,'check.py',out,str(n)); ti,de,co,st=post(S,tl,a.url); open(f'out/{key}_post.md','w').write(f'**タイトル**\n\n{ti}\n\n**説明欄**\n\n{de}\n\n**コメント**\n\n{co}\n\n**タグ**\n\n{tags(S)}\n\n**設定**\n\n'+''.join(f'- {x}\n' for x in st))
    json.dump(dict(key=key,size=S['size'],title=ti,desc=de,comment=co,tags=tags(S),todo=st,sec=round(T,1),mb=round(os.path.getsize(out)/1e6,1),shape=rules.shape(S)),open(f'out/{key}.json','w'),ensure_ascii=False)
    print(f'できました: {out} {T:.1f}秒 {os.path.getsize(out)/1e6:.1f}MB （{time.time()-t0:.0f}秒）')
if __name__=='__main__': main()
