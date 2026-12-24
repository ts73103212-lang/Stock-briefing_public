"""フランク先生の着せ替えリグ用ラスターを設定画から生成する。
usage: python build_frank.py [--x4 upscaled_x4.png] [--only laugh,body] [--debug DIR]
"""
import argparse, json, sys
from frank_lib import *

OUT = ROOT / 'public/art/frank'
OL = '#24130b'          # 主線
K = 1.10                # 設定画→キャンバス倍率
FRONT = Xf(K, 165, -19.5)
rng = np.random.default_rng(7)


def qcurve(a, c, b, n=8):
    a, c, b = map(np.array, (a, c, b)); t = np.linspace(0, 1, n)[:, None]
    return (1 - t) ** 2 * a + 2 * t * (1 - t) * c + t ** 2 * b


def tufts(pts, bow=.16):
    """谷,先端,谷,先端…,谷 の点列を、毛束らしい曲線の縁にする。戻り値: 縁の点列, 各辺"""
    edge, segs = [], []
    for i in range(len(pts) - 1):
        a, b = np.array(pts[i], float), np.array(pts[i + 1], float)
        d = b - a; nrm = np.array([-d[1], d[0]])
        s_ = 1 if i % 2 == 0 else -.45
        q = qcurve(a, (a + b) / 2 + nrm * bow * s_, b)
        segs.append(q); edge += [tuple(x) for x in q]
    return edge, segs


def lerp(a, b, t): return np.array(a) + (np.array(b) - np.array(a)) * t


def fur_strokes(p, area_pts, flow, n, cols, L=(8, 18), w=(.35, .8), a=(.18, .4)):
    """流れ flow(x,y)->角度 に沿った細い毛の筋"""
    path = aspath(area_pts); b = path.getBounds(); k = 0
    while k < n:
        x = rng.uniform(b.left(), b.right()); y = rng.uniform(b.top(), b.bottom())
        if not path.contains(x, y): continue
        k += 1
        l = rng.uniform(*L); pts = [(x, y)]
        for i in range(4):
            t = flow(*pts[-1]) + rng.uniform(-.12, .12)
            pts.append((pts[-1][0] + np.cos(t) * l / 4, pts[-1][1] + np.sin(t) * l / 4))
        p.taper(pts, cols[rng.integers(len(cols))], rng.uniform(*w), tip=.5, a=rng.uniform(*a))


def seam_blend(design, raster, keep, S, reach=45):
    """design を raster の縁の色に馴染ませてから raster を重ねる（すべて canvas*SS）"""
    f = 3
    sm = lambda im: cv2.resize(im, None, fx=1 / f, fy=1 / f, interpolation=cv2.INTER_AREA)
    kp = sm(keep); ds = sm(design); rs = sm(raster)
    both = (kp > .98) & (ds[..., 3] > .98) & (rs[..., 3] > .98)
    # 暗い線は色合わせから外す
    lum = rs[..., :3].mean(2)
    both &= (lum > .42)
    dist = cv2.distanceTransform((kp > .5).astype(np.uint8), cv2.DIST_L2, 5)
    both &= dist < 9
    w = both.astype(np.float32)
    d = (rs - ds)[..., :3] * w[..., None]
    out = np.zeros_like(d); W = np.zeros_like(w)
    for s_, g in ((4, 1.), (12, .1), (30, .01)):
        out += cv2.GaussianBlur(d, (0, 0), s_) * g; W += cv2.GaussianBlur(w, (0, 0), s_) * g
    fld = out / np.maximum(W, 1e-7)[..., None]
    far = cv2.distanceTransform((~both).astype(np.uint8), cv2.DIST_L2, 5)
    fld *= np.exp(-(far / reach) ** 2)[..., None]
    fld = cv2.resize(fld, (design.shape[1], design.shape[0]), interpolation=cv2.INTER_LINEAR)
    r = design.copy()
    r[..., :3] = np.clip(r[..., :3] + fld * r[..., 3:4], 0, r[..., 3:4])
    return r


def warp_piece(layer, src, dst):
    """layer(canvas*SS) 上の3点/4点 src → dst (canvas座標) に変形"""
    s_ = np.float32(src) * SS; d_ = np.float32(dst) * SS
    if len(src) == 3: M = np.vstack([cv2.getAffineTransform(s_, d_), [0, 0, 1]])
    else: M = cv2.getPerspectiveTransform(s_, d_)
    return cv2.warpPerspective(layer, M, (CW * SS, CH * SS), flags=cv2.INTER_CUBIC)


def lock(P, base, tip, w, bend, col, line='#8a4313', lw=1., hi=None):
    """毛束ひとつ：根元 base（幅 w）から先端 tip へ。根元側は地の色に溶ける"""
    b, t = np.array(base, float), np.array(tip, float); d = t - b; L = np.hypot(*d); u = d / L; n = np.array([-u[1], u[0]])
    m = b + d * .5 + n * bend * L
    a0, a1 = b - n * w / 2 - u * 3, b + n * w / 2 - u * 3
    e0, e1 = qcurve(a0, m - n * w * .42, t, 14), qcurve(a1, m + n * w * .42, t, 14)
    P.fill([tuple(x) for x in e0] + [tuple(x) for x in e1[::-1]], col)
    if hi: P.taper([tuple(x) for x in (e0 * .55 + e1 * .45)[3:11]], hi, lw * .9, lw * .3, a=.6)
    P.taper(e1[3:], line, lw * .25, lw, a=.95)
    P.taper(e0[6:], line, lw * .2, lw * .8, a=.85)


# ---------------------------------------------------------------- 頭
HEADS = {}
HEADS['laugh'] = dict(
    xf=FRONT,
    fringe=[(97, 392), (104.5, 395.7), (107, 391.5), (109.7, 387), (111, 391), (113.4, 397), (116.7, 401.3), (120, 400.8), (126.6, 398.7), (128.3, 402), (131, 407.7),
            (135, 411.3), (139.9, 413.3), (140.7, 408.5), (143, 404.8), (144.7, 404.8), (146.4, 411.4), (150.7, 420.6), (151.9, 414.7), (152.2, 410), (154.4, 416.4), (158.3, 421.3),
            (161.8, 423.6), (167.3, 425.9), (167, 416), (168.5, 414), (172.3, 419.7), (177.3, 423.7), (183, 428.4), (191, 431.6), (194.7, 432), (191.4, 422), (195.4, 425),
            (204, 429.4), (211, 434.5), (216, 440.5), (218.5, 444), (222.4, 440), (228.2, 433), (228.8, 438), (233.4, 432), (244, 425)],
    fringe2=[(263, 421.8), (270, 423.4), (278, 428.9), (282, 432), (284, 438.4), (285.8, 439), (291, 434.6), (296, 428.5), (299.3, 420.5), (298.7, 426), (297.4, 432.4), (300, 432),
             (306.2, 427.4), (312.2, 418.5), (313.2, 416.7), (311.4, 423), (311.8, 426), (316.2, 424), (322.3, 416.5), (325.2, 407.5), (327, 411), (330.3, 413)],
    chin=[(231, 428), (237, 438), (241.5, 429.5), (250.5, 440), (256, 429.5), (264, 436), (267.5, 427), (274, 424)], chin_top=[(278, 416), (226, 416)],
    ear=[(104, 132.2), (112, 135.8), (120.3, 141.2), (130.2, 150.1), (140.1, 160.2), (149.4, 170.1), (155.3, 177.7), (161.3, 186.4), (166, 194.5), (170, 204)],
    shade=[(168, 222), (180, 226), (195, 227), (212, 227.5), (232, 227), (246, 224.5), (260, 220.6), (274, 217.6), (290, 217), (303, 219.5), (311, 222.5), (318, 228.5), (325, 236), (332, 241), (341, 243)],
    joint=(167, 193), dome=[(177, 187), (194, 180.5), (214, 177), (236, 175.5), (256, 176.8), (274, 181.5)],
    rim=[(281, 186), (290, 197), (300, 209), (310, 221), (320, 231), (327, 238)],
    blazeL=[(224, 250), (220, 235), (214, 218), (209.5, 204), (208, 192), (210, 178)], blazeR=[(253, 250), (250, 235), (243, 218), (236, 204), (229, 192), (224, 178)],
    earR=dict(src=[(92, 131), (167, 192), (84, 266), ], dst=[(330, 90), (277, 183), (352, 240)], front=[(262, 160), (262, 224), (300, 226), (311, 227), (318, 222), (318, 160)]),
)


def head_cut(H):
    return H['fringe'] + H['fringe2']


EAR_IN = [(166, 195), (171, 206), (172, 222), (166, 236), (158, 248), (152, 262), (146, 274), (138, 286), (128, 296), (116, 304)]
EAR_OUT = [(95, 306), (50, 262), (48, 120), (104, 120)]


def ear_piece(H, xf):
    """左耳（付け根の毛束ごと）を写して、帽子の下にあった右耳にする"""
    E = H['earR']; sx = E.get('from', FRONT); base = HEADS['laugh']['ear'][:8]
    e_in = E.get('inner', EAR_IN)
    hard = mask(base + [(165.4, 195), (169.6, 205), (173, 215), (200, 226), (200, 310)] + EAR_OUT, sx)          # 外側＝輪郭どおり
    f = E.get('feather', 5)
    c = np.mean(e_in, 0)
    soft = mask([(200, 150), (200, 185), (178, 200)] + [(p[0] - f * .8, p[1]) for p in e_in[2:]] + EAR_OUT, sx, blur=f * 1.1 * SS / 2)
    el = warp(MATTE, sx) * (hard * np.clip(soft * 1.25 - .12, 0, 1))[..., None]
    lp = Paint(sx); lp.taper([(x, y, .5 if i == 0 else 1.) for i, (x, y) in enumerate(base)] + [(166, 195, .9), (169, 203, .3), (171, 208, .06)], OL, 2.7)
    el = over(el, lp.np())
    return warp_piece(el, [sx.pt(*p) for p in E['src']], [xf.pt(*p) for p in E['dst']])


def build_head(name, two=True, dbg=None):
    H = HEADS[name]; xf = H['xf']; C = lambda pts: [xf.pt(*p) for p in pts]
    sheet = warp(MATTE, xf)
    fr = head_cut(H)
    x0, x1 = min(p[0] for p in H['ear']) - 90, H.get('xmax', 368)
    y0 = min(p[1] for p in H['ear']) - 30
    outer = H.get('outer') or []
    keep_poly = [(x0, fr[0][1]), (x0, y0), (H['ear'][0][0], y0)] + H['ear'] + H['shade'] + (outer or [(x1, H['shade'][-1][1] + 4), (x1, fr[-1][1])]) + fr[::-1]
    keep = mask(keep_poly, xf)
    # 帽子の影の境目だけ少しぼかして馴染ませる
    soft = mask([H['ear'][-1]] + H['shade'][:-3] + [(H['shade'][-4][0], y0 - 80), (H['ear'][-1][0], y0 - 80)], xf)
    soft_b = cv2.GaussianBlur(keep, (0, 0), 5)
    zone = cv2.GaussianBlur(mask([(p[0], p[1] - 9) for p in H['shade'][:-4]] + [(p[0], p[1] + 12) for p in H['shade'][:-4]][::-1], xf), (0, 0), 4)
    keep = keep * (1 - zone) + np.clip(soft_b * 2 - 1, 0, 1) * zone
    raster = sheet * keep[..., None]

    # ---- 頭頂部
    P = Paint(xf)
    J = H['joint']; dome = smooth([J] + H['dome'], 12)
    rim = H['rim']
    S = [tuple(p) for p in dome] + rim + [(rim[-1][0] + 4, rim[-1][1] + 14), (rim[-1][0] - 20, rim[-1][1] + 14)] + [(p[0], p[1] + 14) for p in H['shade'][:-4][::-1]] + [(H['ear'][-2][0] - 8, H['ear'][-2][1] + 10), H['ear'][-3]]
    top = (np.array(H['dome'])[:, 1]).min(); mx = np.mean([J[0], H['dome'][-1][0]])
    P.grad(S, (mx - 6, top), (mx + 4, H['shade'][3][1] + 6), ['#f8a43a', '#fdb452', '#fdb14c', '#fba842'], [0, .25, .6, 1])
    c = P.c; c.save(); c.clipPath(aspath(S), skia.ClipOp.kIntersect, True)
    # 耳の付け根の落ち影
    P.fill([(J[0] - 14, J[1] + 34), J, (J[0] + 9, J[1] - 8), (J[0] + 14, J[1] + 4), (J[0] + 11, J[1] + 13), (J[0] + 9, J[1] + 22)], '#ec8a22', blur=.8, a=.55)
    q = H['dome'][-1]
    P.fill([(q[0] - 14, q[1] - 6), (q[0] - 5, q[1] + 6), (q[0] - 1, q[1] + 13), (q[0] + 12, q[1] + 22), (q[0] + 24, q[1] + 34), (q[0] + 60, q[1] + 50), (q[0] + 40, q[1])], '#ec8a22', blur=.8, a=.55)
    bl = smooth(H['blazeL'], 10); br = smooth(H['blazeR'], 10)
    ax0 = lerp(H['blazeL'][-1], H['blazeR'][-1], .5)
    def flow(x, y):
        i = np.abs(bl[:, 1] - y).argmin(); m = (bl[i, 0] + br[min(i, len(br) - 1), 0]) / 2
        return -np.pi / 2 + np.clip((x - m) / 75, -1.1, 1.1) - .12
    fur_strokes(P, S, flow, 90, ['#ffcb7d', '#ffc570', '#f3a040', '#f09a36'], L=(8, 16), a=(.15, .32))
    # 白い流星
    blaze = [tuple(p) for p in bl] + [tuple(p) for p in br[::-1]]
    P.fill(blaze, '#fff7ea')
    P.fill([tuple(p) for p in bl[-26:]] + [tuple(lerp(a, b, .3)) for a, b in zip(bl[-26:], br[-26:])][::-1], '#fbe6cb', blur=1., a=.7)
    for e, s_ in ((bl, -1), (br, 1)):
        P.taper([tuple(p) for p in e[::6]], '#cf8236', .75, tip=.1, a=.8)
    c.restore()
    design = P.np()
    design = seam_blend(design, sheet, keep, None)
    if two and H.get('earR'):
        ear = ear_piece(H, xf)
        design = over(design, ear)
    # ---- あごの下（ネクタイの結び目で隠れていた毛先）
    if H.get('chin'):
        ce, cs = tufts(H['chin'])
        P2 = Paint(xf); P2.fill(ce + H['chin_top'], '#ecc79b')
        for i, q in enumerate(cs):
            if i % 2 == 0: P2.taper(q, '#7a431f', .35, 1.15, a=.95)
            else: P2.taper(q, '#9a6232', .9, .3, a=.8)
        design = over(design, seam_blend(P2.np(), sheet, keep, None, reach=20))
    head = over(design, raster)
    if two and H.get('earR', {}).get('front'):         # 付け根の毛束は顔の上にかぶせる
        head = over(head, ear * mask(H['earR']['front'], xf, blur=1.2 * SS)[..., None])

    # ---- 主線（耳のふち〜頭頂）
    L = Paint(xf)
    e = H['ear']
    L.taper([(e[0][0], e[0][1], .5)] + [(x, y, 1.) for x, y in e[1:-2]] + [(J[0], J[1], 1.), (J[0] + 1.6, J[1] + 6, .5), (J[0] + 4, J[1] + 13, .1)], OL, H.get('lw', 2.7))
    D = [(J[0] - .5, J[1] - .6)] + H['dome'] + [H['rim'][1]]; d = [(x, y, [.7, 1][0 < i < len(D) - 1]) for i, (x, y) in enumerate(D)]
    L.taper(d, OL, H.get('lw', 2.7))
    if H.get('jointR'):
        L.taper(H['jointR'], OL, H.get('lw', 2.7))
    head = over(head, L.np())
    if two and H.get('earR'):                          # 右耳の輪郭が頭頂の線の手前に来る
        q = H['dome'][-1]
        head = over(head, ear * mask([(q[0] - 14, q[1] - 40), (q[0] + 40, q[1] - 40), (q[0] + 40, q[1] + 16), (q[0] - 14, q[1] + 16)], xf, blur=1 * SS)[..., None])
    return head


# ---------------------------------------------------------------- 体と腕
TIE = [(166, 409), (171, 423.5), (183, 433.5), (200, 444), (214, 451), (223, 455), (231, 466), (235, 474), (228, 492), (221, 530), (217, 556), (210, 614),
       (256, 665), (297, 614), (302, 602), (296, 545), (287, 500), (278, 474), (284, 453), (295, 445), (304, 437), (316, 424), (316, 409)]
ARM_IN = [(329.8, 478.5), (328, 486), (326.8, 494), (325.6, 502), (323.6, 511), (322.6, 519), (324, 527), (329, 537), (335, 547), (342, 555.5), (349, 560.3), (354.5, 561)]
ARM = [(350, 440), (351, 449.6), (345, 458.6), (338, 467.8)] + ARM_IN + [(380, 566), (432, 545), (432, 395), (342, 395), (344, 425)]


def build_body():
    xf = FRONT; sheet = warp(MATTE, xf); H = HEADS['laugh']; fr = head_cut(H)
    keep_poly = [(30, 396)] + fr + [(330.3, 413), (340, 409), (352, 420)] + ARM[1:4] + ARM_IN + [(420, 575), (420, 920), (30, 920)]
    tie = mask(TIE, xf); keep = mask(keep_poly, xf) * (1 - cv2.GaussianBlur(tie, (0, 0), 1.5))
    raster = sheet * keep[..., None]
    P = Paint(xf)
    # 右脇（腕の下）
    side = [(318, 440), (330, 413), (341, 424), (349, 440), (354, 455), (361, 485), (362, 515), (357, 545), (355, 563), (350, 590), (318, 560)]
    P.fill([tuple(p) for p in smooth(side, 6, True)], '#f29a33')
    P.fill([(318, 520), (358, 535), (357, 575), (318, 575)], '#d9791c', blur=6)
    P.taper([(351, 449, .9), (357, 465, 1), (362, 490, 1), (361, 520, 1), (356, 547, 1), (354.5, 562, 1)], OL, 2.7)
    # 首（頭を傾けても穴があかないように毛皮を延長）
    neck = smooth([(104.5, 396), (111, 388), (124, 378), (150, 372), (215, 368), (280, 372), (308, 384), (321, 398), (331, 413), (300, 470), (140, 470)], 8, True)
    P.fill([tuple(p) for p in neck], '#edc79c')
    P.taper([(104.8, 395.4, 1), (111, 388.6, 1), (120, 381, .9), (132, 375, .4)], OL, 2.5)
    P.taper([(330.3, 412.6, 1), (322, 401, 1), (313, 391, .9), (302, 383, .4)], OL, 2.5)
    # 胸の毛
    chest = [(150, 430), (190, 436), (330, 436), (322, 560), (318, 680), (196, 680), (190, 560)]
    P.fill(chest, '#fdecd2')
    sh, _ = tufts([(170, 424), (181, 439), (189, 436), (203, 452), (211, 448), (228, 464), (234, 455), (249, 468), (256, 458), (272, 466), (277, 453), (292, 457), (297, 444), (309, 447), (316, 428)], .12)
    P.fill(sh + [(316, 400), (170, 400)], '#edc79c')
    rng2 = np.random.default_rng(3)
    # たて襟（ラフ）の下端：毛先と落ち影
    low, _ = tufts([(206, 548), (217, 566), (223, 554), (233, 575), (241, 558), (250, 578), (258, 560), (267, 576), (274, 557), (285, 571), (290, 554), (299, 562), (303, 545)], .12)
    ruff, rs = tufts([(208, 538), (226.5, 559), (232, 540), (241, 562), (248, 541), (258.5, 565), (264, 541), (274, 560), (279, 539), (291, 554.5), (297, 538)], .15)
    P.fill(low + [(303, 520), (206, 520)], '#efcba3')
    P.fill(ruff + [(297, 500), (208, 500)], '#fdecd2')
    for i, q in enumerate(rs):
        P.taper(q if i % 2 == 0 else q, '#a86a3c', .3 if i % 2 == 0 else 1.0, 1.0 if i % 2 == 0 else .25, a=.85)
    def ticks(n, box, cols, ang, L):
        for _ in range(n):
            x, y = rng2.uniform(box[0], box[2]), rng2.uniform(box[1], box[3]); l = rng2.uniform(*L); t = ang + rng2.uniform(-.25, .25)
            P.taper([(x, y), (x + np.cos(t) * l / 2 + .8, y + np.sin(t) * l / 2), (x + np.cos(t) * l, y + np.sin(t) * l)], cols[rng2.integers(len(cols))], rng2.uniform(.6, 1.3), tip=.5, a=rng2.uniform(.35, .7))
    ticks(10, (236, 478, 284, 520), ['#f3d3ad', '#f0cda6'], np.pi / 2, (7, 15))
    ticks(12, (220, 585, 292, 650), ['#f3d3ad', '#f0cda6'], np.pi / 2, (8, 18))
    design = seam_blend(P.np(), sheet, keep, None, reach=26)
    body = over(design, raster)
    # 腕の下に隠れる外側ははみ出さない
    return body


def paw_open(sheet_arm, xf):
    """指し棒を消して、握った前足を描き直す"""
    P = Paint(xf)
    hole = [(380, 398), (400, 402), (393, 417.5), (386, 418), (380.5, 421.5), (377, 427), (376.4, 431), (379.5, 436), (374, 439.5), (370.6, 444.5), (369.2, 451), (370.4, 459), (374, 465.5), (381, 470.5), (386, 472.5),
            (382, 488), (374, 495), (364, 496), (356, 492), (355.5, 478), (358, 466), (363, 452), (364, 442), (369, 428), (374, 415.8), (376.5, 414.6)]
    P.fill(hole, '#fdebd1')
    P.fill([(376, 420), (377, 428), (377.5, 436), (371, 443), (368.8, 451), (370, 460), (374.5, 467), (384, 472.5), (381, 480), (370, 474), (363.5, 462), (363, 450), (367, 438), (373, 426)], '#f1cba2', blur=.5)
    m = mask(hole, xf, blur=1.2)
    a = P.np(); keep = 1 - m
    k = seam_blend(a, sheet_arm, keep, None, reach=14)
    ext = mask([(340, 419), (352, 419), (362, 414), (373, 413.2), (377, 415.3), (383, 416.4), (392, 414.6), (404, 416), (420, 430), (420, 600), (320, 600)], xf)
    r = over(k, sheet_arm * keep[..., None]) * ext[..., None]
    L = Paint(xf)
    L.taper([(364, 417.2, .8), (370, 414.6, 1), (374.5, 415.2, 1), (377, 418.5, .95), (376.8, 424, .8), (375.6, 429, .6)], OL, 2.6)
    L.taper([(396, 416.4, .9), (389, 416.6, 1), (383, 418.8, 1), (379, 422.6, 1), (376.4, 428, .9), (377, 432.6, .8), (379.6, 436.2, .5)], OL, 2.6)
    L.taper([(379.6, 436.4, .6), (373.8, 440.2, .9), (370.2, 445, 1), (368.9, 451.5, 1), (370.2, 459.5, 1), (374, 465.8, 1), (379.5, 469.8, .9), (385, 471.6, .35)], OL, 2.3)
    return over(r, L.np())


def arm_edge(xf):
    L = Paint(xf)
    L.taper([(330.2, 478, .9)] + [(x, y, .72) for x, y in ARM_IN[1:-1]] + [(354.5, 560.6, .9)], '#33180b', 2.3)
    return L.np()


def build_arm():
    xf = FRONT; sheet = warp(MATTE, xf)
    arm = paw_open(sheet, xf) * mask(ARM, xf)[..., None]
    return over(arm, arm_edge(xf))


if __name__ == '__main__':
    ap = argparse.ArgumentParser(); ap.add_argument('--x4'); ap.add_argument('--only', default=''); ap.add_argument('--debug')
    A = ap.parse_args()
    cache = Path(A.debug) / 'matte.npy' if A.debug else None
    if cache and cache.exists(): MATTE = np.load(cache).astype(np.float32)
    else:
        MATTE = matte_white(load_sheet(A.x4), shadow_y=868 * 4, seeds=[(218, 830), (218, 860)])
        if cache: np.save(cache, MATTE.astype(np.float16))
    only = set(A.only.split(',')) if A.only else None
    for n in HEADS:
        if only and n not in only: continue
        h = build_head(n)
        if A.debug: np.save(f'{A.debug}/h_{n}.npy', h.astype(np.float16))
        save_webp(h, OUT / f'head_{n}.webp')
    for n, fn in (('body', build_body), ('arm', build_arm)):
        if only and n not in only: continue
        h = fn()
        if A.debug: np.save(f'{A.debug}/{n}.npy', h.astype(np.float16))
        save_webp(h, OUT / f'{n}.webp')
