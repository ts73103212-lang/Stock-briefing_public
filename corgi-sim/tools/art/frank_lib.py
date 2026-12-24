"""フランク先生リグ生成の共通部品（切り抜き・座標変換・ベクター描画）。"""
import numpy as np, cv2, skia
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]            # corgi-sim/
SHEET = ROOT.parent / 'assets/manga/corgi_sensei_sheet.png'
CW, CH = 800, 1000                                    # 論理キャンバス
SS = 3                                                # 作業時の拡大率


def load_sheet(x4_path=None):
    """設定画を 4 倍で読む。超解像済み(x4_path)があれば毛並みの質感を残して混ぜる。"""
    src = cv2.cvtColor(cv2.imread(str(SHEET)), cv2.COLOR_BGR2RGB)
    big = cv2.resize(src, None, fx=4, fy=4, interpolation=cv2.INTER_LANCZOS4).astype(np.float32)
    if x4_path and Path(x4_path).exists():
        sr = cv2.cvtColor(cv2.imread(str(x4_path)), cv2.COLOR_BGR2RGB).astype(np.float32)
        # 超解像の線＋元絵の細かい毛並み（高周波）を足す
        lo = cv2.GaussianBlur(big, (0, 0), 9)
        lo_sr = cv2.GaussianBlur(sr, (0, 0), 9)
        fur = np.clip(big - cv2.GaussianBlur(big, (0, 0), 5), -14, 14)
        edge = cv2.GaussianBlur(np.abs(sr - lo_sr).max(2), (0, 0), 3)
        w = np.clip(1 - edge / 26, 0, 1)[..., None]
        big = sr + (lo - lo_sr) * .6 + fur * w * .8
    else:
        big = big + .6 * (big - cv2.GaussianBlur(big, (0, 0), 3))
    return np.clip(big, 0, 255).astype(np.float32)


def matte_white(rgb, shadow_y=None, seeds=()):
    """白背景を抜き、輪郭のにじみから白を引き算した premultiplied RGBA(0..1) を返す。"""
    mn, mx = rgb.min(2), rgb.max(2)
    H, W = mn.shape
    free = mn > 236
    if shadow_y is not None:                          # 足もとの影も背景扱い
        yy = np.arange(H)[:, None]
        floor = (yy > shadow_y) & (mn > 165) & (mx - mn < 52)
        free |= floor
    free = free.astype(np.uint8)
    n, lab = cv2.connectedComponents(free, connectivity=4)
    edge = np.unique(np.concatenate([lab[0], lab[-1], lab[:, 0], lab[:, -1]]))
    ids = set(edge[edge > 0].tolist()) | {int(lab[int(y * 4), int(x * 4)]) for x, y in seeds}
    bg = np.isin(lab, [i for i in ids if i > 0])
    # 毛先の谷など、少し黄ばんだ細い白にも背景を広げる（輪郭線で止まる）
    soft = ((mn > 222) & (mx - mn < 34)).astype(np.uint8); g = bg.astype(np.uint8)
    for _ in range(18):
        g = cv2.dilate(g, np.ones((3, 3), np.uint8)) & (soft | g)
    bg = g > 0
    L = rgb.mean(2)
    # 輪郭線の外側の「にじみ帯」だけをたどる
    ramp = ((L > 78) & (mx - mn < 60)).astype(np.uint8)
    reach = bg.astype(np.uint8)
    k = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (3, 3))
    for _ in range(9):
        reach = cv2.dilate(reach, k) & (ramp | bg.astype(np.uint8))
    lo = cv2.erode(L, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (13, 13)))
    lo = np.minimum(lo, 150)
    a = np.ones((H, W), np.float32)
    band = reach > 0
    a[band] = np.clip((240 - L[band]) / (240 - lo[band]), 0, 1)
    a[bg] = 0
    a = cv2.GaussianBlur(a, (0, 0), .9)
    c = rgb / 255.
    A = np.maximum(a, 1e-3)[..., None]
    un = np.clip((c - (1 - a[..., None]) * .995) / A, 0, 1)
    dk = cv2.erode(c, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (13, 13)))   # 縁は線の色で塗る
    t = np.clip((1 - a) * 2.2, 0, 1)[..., None]
    un = un * (1 - t) + dk * t
    out = np.dstack([un * a[..., None], a])
    return out.astype(np.float32)


class Xf:
    """設定画座標 → キャンバス座標の相似変換"""
    def __init__(s, k, tx, ty, rot=0, about=(0, 0)):
        r = np.deg2rad(rot); c, q = np.cos(r) * k, np.sin(r) * k
        ax, ay = about
        s.m = np.array([[c, -q, tx - c * ax + q * ay], [q, c, ty - q * ax - c * ay]], np.float64)
        s.k = k; s.rot = rot
    def pt(s, x, y):
        return tuple(s.m @ np.array([x, y, 1.]))


def warp(sheet4, xf):
    """4倍シート → キャンバス*SS"""
    m = xf.m.copy() * SS
    m[:, :2] /= 4
    m[:, 2] += (m[:, 0] + m[:, 1]) * 0.
    sc = np.hypot(m[0, 0], m[1, 0])
    src = sheet4
    if sc < .8:
        src = cv2.GaussianBlur(sheet4, (0, 0), .35 / sc)
    return cv2.warpAffine(src, m, (CW * SS, CH * SS), flags=cv2.INTER_CUBIC, borderValue=0)


# ---- skia 描画 -------------------------------------------------------------
class Paint:
    """キャンバス*SS の透明レイヤーに、任意の座標系(xf)で描く"""
    def __init__(s, xf=None):
        s.surf = skia.Surface.MakeRaster(skia.ImageInfo.Make(CW * SS, CH * SS, skia.kRGBA_F32_ColorType, skia.kPremul_AlphaType))
        s.c = s.surf.getCanvas()
        s.c.clear(0)
        s.c.scale(SS, SS)
        if xf is not None:
            m = xf.m
            s.c.concat(skia.Matrix.MakeAll(m[0, 0], m[0, 1], m[0, 2], m[1, 0], m[1, 1], m[1, 2], 0, 0, 1))
    def fill(s, path, col, blur=0, a=1.):
        p = skia.Paint(AntiAlias=True, Color4f=rgba(col, a))
        if blur: p.setMaskFilter(skia.MaskFilter.MakeBlur(skia.kNormal_BlurStyle, blur))
        s.c.drawPath(aspath(path), p); return s
    def grad(s, path, p0, p1, cols, pos=None):
        sh = skia.GradientShader.MakeLinear([skia.Point(*p0), skia.Point(*p1)], [rgba(c).toColor() if not isinstance(c, int) else c for c in cols], pos)
        s.c.drawPath(aspath(path), skia.Paint(AntiAlias=True, Shader=sh)); return s
    def line(s, path, col, w, a=1., cap='round'):
        p = skia.Paint(AntiAlias=True, Color4f=rgba(col, a), Style=skia.Paint.kStroke_Style, StrokeWidth=w,
                       StrokeCap=skia.Paint.kRound_Cap if cap == 'round' else skia.Paint.kButt_Cap, StrokeJoin=skia.Paint.kRound_Join)
        s.c.drawPath(aspath(path), p); return s
    def taper(s, pts, col, w0, w1=None, a=1., tip=.0):
        """筆圧つきの線。pts=[(x,y,w倍率)...] または [(x,y)...]"""
        path, caps = taper_path(pts, w0, w1, tip); pt = skia.Paint(AntiAlias=True, Color4f=rgba(col, a))
        if a < 1: s.c.drawPath(path, pt); return s
        s.c.drawPath(path, pt)
        for (x, y), r in caps: s.c.drawCircle(x, y, r, pt)
        return s
    def np(s):
        a = np.asarray(s.surf.makeImageSnapshot().toarray(colorType=skia.kRGBA_F32_ColorType)) if False else None
        info = skia.ImageInfo.Make(CW * SS, CH * SS, skia.kRGBA_F32_ColorType, skia.kPremul_AlphaType)
        buf = np.zeros((CH * SS, CW * SS, 4), np.float32)
        s.surf.readPixels(info, buf, CW * SS * 16, 0, 0)
        return buf


def rgba(c, a=1.):
    if isinstance(c, str):
        c = c.lstrip('#'); c = tuple(int(c[i:i + 2], 16) for i in (0, 2, 4))
    return skia.Color4f(c[0] / 255, c[1] / 255, c[2] / 255, a)


def aspath(p):
    if isinstance(p, skia.Path): return p
    if isinstance(p, str): return skia.ParsePath.FromSVGString(p) if hasattr(skia, 'ParsePath') else skia.Path()
    q = skia.Path(); q.moveTo(*p[0][:2])
    for t in p[1:]: q.lineTo(*t[:2])
    q.close(); return q


def smooth(pts, n=10, closed=False):
    """Catmull-Rom で通る滑らかな折れ線 (列は x,y[,w])"""
    P = np.array(pts, float)
    if closed: Q = np.vstack([P[-1], P, P[0], P[1]])
    else: Q = np.vstack([2 * P[0] - P[1], P, 2 * P[-1] - P[-2]])
    out = []
    for i in range(1, len(Q) - 2):
        p0, p1, p2, p3 = Q[i - 1], Q[i], Q[i + 1], Q[i + 2]
        for t in np.linspace(0, 1, n, endpoint=False):
            out.append(.5 * ((2 * p1) + (-p0 + p2) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t ** 2 + (-p0 + 3 * p1 - 3 * p2 + p3) * t ** 3))
    if not closed: out.append(Q[-2])
    return np.array(out)


def taper_path(pts, w0, w1=None, tip=.0):
    P = np.array(pts, float)
    if P.shape[1] == 2:
        P = smooth(P) if len(P) > 2 else np.array([P[0] + (P[1] - P[0]) * t for t in np.linspace(0, 1, 8)])
        n = len(P); t = np.linspace(0, 1, n)
        w = (w0 + ((w1 if w1 is not None else w0) - w0) * t)
        if tip: w = w * np.clip(np.minimum(t, 1 - t) / tip, .12, 1)
    else:
        P3 = smooth(P); P, w = P3[:, :2], np.maximum(P3[:, 2], .02) * w0
    d = np.gradient(P, axis=0); d /= np.maximum(np.hypot(d[:, 0], d[:, 1]), 1e-6)[:, None]
    nrm = np.stack([-d[:, 1], d[:, 0]], 1) * (w / 2)[:, None]
    poly = np.vstack([P + nrm, (P - nrm)[::-1]])
    path = aspath(poly)
    path.setFillType(skia.PathFillType.kWinding)
    return path, [((float(P[0][0]), float(P[0][1])), float(w[0] / 2)), ((float(P[-1][0]), float(P[-1][1])), float(w[-1] / 2))]


def over(dst, src):
    return src + dst * (1 - src[..., 3:4])


def mask(path, xf, blur=0.):
    p = Paint(xf); p.fill(path, (255, 255, 255)); m = p.np()[..., 3]
    if blur: m = cv2.GaussianBlur(m, (0, 0), blur)
    return m


def clean_soles(m, y0, y1, x1, reach=26):
    """足裏の主線より下に残った床の影を消す。列ごとに一番下の暗い線から reach px 以内で最も太い線を主線とみなし、その下を透明にする"""
    r = m[y0:y1, :x1]; a = r[..., 3]
    dark = (a > .6) & (r[..., :3].max(-1) < 105 / 255 * a)
    cut = np.full(r.shape[1], -1, np.float32)
    for x in range(r.shape[1]):
        ys = np.flatnonzero(dark[:, x])
        if not len(ys): continue
        runs = np.split(ys, np.flatnonzero(np.diff(ys) > 1) + 1)
        cut[x] = max((q for q in runs if ys[-1] - q[-1] <= reach), key=len)[-1]
    pad = np.pad(cut, 20, mode='edge')                  # 指の線と交わる列の切れ込みをならす
    med = np.median(np.lib.stride_tricks.sliding_window_view(pad, 41), axis=1)
    cut = np.where(cut >= 0, np.maximum(cut, med), cut)
    r[np.arange(r.shape[0])[:, None] > cut[None]] = 0


def save_webp(img, path, box=None, size=None, q=88):
    from PIL import Image
    if size is None: size = (CW, CH)
    small = cv2.resize(img, size, interpolation=cv2.INTER_AREA)
    a = small[..., 3:4]
    rgb = np.where(a > 1e-3, small[..., :3] / np.maximum(a, 1e-3), 0)
    # 透明部の色を近傍の色で埋めておく（縁のにじみ防止）
    out = np.dstack([np.clip(rgb, 0, 1), np.clip(a, 0, 1)])
    out[..., 3][out[..., 3] < .012] = 0
    u8 = (out * 255 + .5).astype(np.uint8)
    Path(path).parent.mkdir(parents=True, exist_ok=True)
    im = Image.fromarray(u8, 'RGBA')
    im.save(path, 'WEBP', quality=q, method=6, alpha_quality=95, exact=False)
    return im
