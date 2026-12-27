"""battle-sim.ts の出力を集計する。python3 tools/battle-sum.py 出力…"""
import sys
D = {}
for f in sys.argv[1:]:
    for l in open(f):
        w = l.split()
        if len(w) in (6, 7, 8) and w[1] in ('win', 'lose'): D.setdefault(w[0], []).append((w[1] == 'win', *map(float, w[2:])))
for k, v in D.items():
    n = len(v); a = lambda i: sum(x[i] for x in v) / n; p = a(0); print(f'{k:9s} 勝率{p*100:5.1f}% (±{196*(p*(1-p)/n)**.5:.1f}) {n}戦  君{a(1):10.0f}  相手{a(2):10.0f}  1日の回数 {a(3):4.1f} 対 {a(4):4.1f}')
