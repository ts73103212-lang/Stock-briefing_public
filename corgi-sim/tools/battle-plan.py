"""tools/battle-plan.ts の出力（同じ相場を、いろいろな張り方で売買した1日ごとの結果）を読む。
  python tools/battle-plan.py sum  '出力*.jsonl'                      … 張り方ごとの1日の平均・ばらつき・回数と、見込みの当たり具合
  python tools/battle-plan.py game '出力*.jsonl' 日数 carry|flat 君の張り方,… 相手の張り方,…
        … 毎日おたがいに張り方を選び、最後の日に上にいた側が勝つゲームとして、後ろの日から解く（numpy, scipy）"""
import glob, json, sys
import numpy as np

def load(pat):
    names=None; R=[];Z=[];T=[];C=[]
    for f in sorted(glob.glob(pat)):
        for l in open(f):
            o=json.loads(l)
            if 'names' in o: names=o['names']; continue
            R.append(o['r']); Z.append((o['z'],o['day'])); T+=o['t']; C.append(o['n'])
    return names,np.array(R),Z,np.array(T),np.array(C)

def summary():
    names,R,Z,T,C=load(sys.argv[2]); n=len(R)
    print('日数',n); print(f"{'':16s} 平均%  ±    ばらつき 平均/ばらつき 5日の平均 悪い10% 回数")
    for i,k in enumerate(names):  # noqa
        r=R[:,i]; print(f"{k:16s} {r.mean():6.2f} {1.96*r.std()/n**.5:4.2f} {r.std():6.2f} {r.mean()/max(1e-9,r.std()):6.2f} {np.percentile(r,10):7.2f} {C[:,i].mean():5.1f}")
    print('入るときの見込み → 代金に対する損益%（1回ごと）')
    for a,b in [(.5,.62),(.62,.64),(.64,.67),(.67,.7),(.7,.75),(.75,.8),(.8,1)]:
        m=(T[:,0]>=a)&(T[:,0]<b); x=T[m,1]
        if len(x)>5: print(f"  {a:.2f}-{b:.2f} {len(x):5d}回 平均{x.mean():6.3f} ±{1.96*x.std()/len(x)**.5:.3f} 散らばり{x.std():.2f} 勝率{(x>0).mean()*100:.0f}% ケリー{x.mean()/x.var()*100:.1f}倍")

def game():
    from scipy.optimize import linprog
    names,R,Z,T,C=load(sys.argv[2]); days=int(sys.argv[3]); carry=sys.argv[4]=='carry'; ME=sys.argv[5].split(','); FOE=sys.argv[6].split(',')
    X=R/100; X=np.log(np.maximum(.02,1+X)) if carry else X
    a=np.stack([X[:,names.index(k)] for k in ME]); b=np.stack([X[:,names.index(k)] for k in FOE])
    g=np.linspace(-.6,.6,121); D=a.shape[1]
    def val(M):  # 行=君（大きくしたい）、列=相手（小さくしたい）
        m,n=M.shape; r=linprog(np.r_[np.zeros(m),-1],A_ub=np.c_[-M.T,np.ones(n)],b_ub=np.zeros(n),A_eq=[np.r_[np.ones(m),0]],b_eq=[1],bounds=[(0,1)]*m+[(None,None)]); return r.x[-1],r.x[:m]
    def foe(M): v,q=val(-M.T); return -v,q
    def step(V,ds):  # ds=差の動き(D)
        return np.stack([np.interp(x+ds,g,V,left=0,right=1).mean() for x in g])
    # ずっと同じ張り方どうし
    def rep(i,j):
        V=(g>=-1e-12).astype(float); d=a[i]-b[j]
        # 最終日は段差なので、直接数える
        V1=np.array([(x+d>=0).mean() for x in g])
        for _ in range(days-1): V1=step(V1,d)
        return np.interp(0,g,V1)
    W=np.array([[rep(i,j) for j in range(len(FOE))] for i in range(len(ME))])*100
    print(f'== {days}日・{"持ち越し" if carry else "毎日同じ持ち金"}。君が勝つ割合%（ずっと同じ張り方どうし）'); print(' '*18+' '.join(f'{k[-11:]:>11s}' for k in FOE))
    for i,k in enumerate(ME): print(f'{k:18s}'+' '.join(f'{v:11.1f}' for v in W[i]))
    v,p=val(W/100); _,q=foe(W/100)
    print(f'張り方を1つに決めておく勝負の釣り合い: 君 {v*100:.1f}%  相手の混ぜ方 '+' / '.join(f'{FOE[j]} {q[j]*100:.0f}%' for j in np.argsort(-q) if q[j]>.02)+'  君 '+' / '.join(f'{ME[i]} {p[i]*100:.0f}%' for i in np.argsort(-p) if p[i]>.02))
    # 毎日選び直せる勝負（後ろの日から解く）
    V=None; pol=[]
    for t in range(days):
        NV=np.zeros(len(g)); PQ=[]
        for gi,x in enumerate(g):
            M=np.array([[ (x+a[i]-b[j]>=0).mean() if V is None else np.interp(x+a[i]-b[j],g,V,left=0,right=1).mean() for j in range(len(FOE))] for i in range(len(ME))])
            if gi%5==0 or V is None or True:
                jj=M.max(0).argmin(); ii=M.min(1).argmax()
                if abs(M.max(0)[jj]-M.min(1)[ii])<1e-9: NV[gi]=M.max(0)[jj]; q=np.eye(len(FOE))[jj]; p=np.eye(len(ME))[ii]
                else: NV[gi],q=foe(M); _,p=val(M)
            PQ.append((p,q))
        V=NV; pol.append(PQ)
    print(f'毎日選び直せる勝負の釣り合い: 君 {np.interp(0,g,V)*100:.1f}%')
    for t in (1,2,days):
        PQ=pol[t-1]; print(f' 残り{t}日')
        for x in (-.10,-.05,-.02,0,.02,.05,.10):
            gi=int(round((x+.6)/.01)); p,q=PQ[gi]; print(f'   君の差{x*100:+4.0f}%: 相手 '+' / '.join(f'{FOE[j]} {q[j]*100:.0f}%' for j in np.argsort(-q) if q[j]>.05)+'   君 '+' / '.join(f'{ME[i]} {p[i]*100:.0f}%' for i in np.argsort(-p) if p[i]>.05))

if __name__ == '__main__': {'sum': summary, 'game': game}[sys.argv[1]]()
