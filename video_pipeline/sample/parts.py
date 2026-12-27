"""部品の一覧の絵を作る: python parts.py <partsのフォルダ> <出力の頭>  → <頭>_人物.jpg <頭>_背景.jpg <頭>_小物.jpg"""
import glob,os,re,sys
from PIL import Image,ImageDraw,ImageFont
P,O=sys.argv[1:3]; B=os.path.dirname(os.path.abspath(__file__)); md=open(next(p for p in (B+'/FIGS.md',B+'/../FIGS.md') if os.path.exists(p)),encoding='utf-8').read()
F=lambda z:ImageFont.truetype(next(p for p in ('NotoSansJP.ttf',B+'/NotoSansJP.ttf') if os.path.exists(p)),z)
def label(s,n): m=re.search(rf'(?<![A-Za-z_]){n} ([^\s／（]+)',s); return m[1] if m else ''
def grid(I,c,w,h,bg,out,title):
    r=-(-len(I)//c); g=14; W=c*(w+g)+g; im=Image.new('RGB',(W,74+r*(h+40+g)+g),bg); d=ImageDraw.Draw(im); t=F(34); t.set_variation_by_axes([900]); d.text((g+4,16),title,(27,36,48),t)
    for k,(p,s) in enumerate(I):
        x=g+k%c*(w+g); y=74+k//c*(h+40+g); d.rounded_rectangle((x,y,x+w,y+h+36),10,(255,255,255)); a=Image.open(p).convert('RGBA'); q=min(w/a.width,h/a.height); a=a.resize((int(a.width*q),int(a.height*q)),1); im.paste(a,(x+(w-a.width)//2,y+h-a.height),a); z=22
        while (e:=F(z)).set_variation_by_axes([700]) or d.textlength(s,e)>w-12: z-=1
        d.text((x+w/2,y+h+17),s,(27,36,48),e,anchor='mm')
    im.save(out,quality=88); print(out,len(I))
N=dict(F='先生',M='ミライ',D='ダイスケ',K='クロ'); row={w:next(l for l in md.split('\n') if l.startswith(f'| {w} ')) for w in N}
grid([(f'{P}/{w}_{n}.webp',f'{N[w]}：{label(row[w],n)}') for w in N for n in re.findall(r'([a-z]+) [^a-z]',row[w])],7,210,250,(255,184,77),O+'_人物.jpg','表情 1人7枚（計28枚）')
b=[l for l in md.split('\n') if l.startswith('- 背景')][0]; L=sorted(glob.glob(P+'/bg_*_h.*')); grid([(p,label(b,re.search(r'bg_(\w+)_h',p)[1]) or p) for p in L],6,270,152,(191,227,208),O+'_背景.jpg',f'背景 {len(L)}か所（それぞれ縦長と横長）')
o=[l for l in md.split('\n') if l.startswith('- 小物')][0]; L=sorted(glob.glob(P+'/o_*')); grid([(p,label(o,os.path.basename(p).split('.')[0])) for p in L],8,180,150,(200,222,245),O+'_小物.jpg',f'小物 {len(L)}個')
