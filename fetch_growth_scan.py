"""
fetch_growth_scan.py ── グロース／スタンダード銘柄の定量の発掘リスト
====================================================================
設計書: docs/superpowers/specs/2026-12-18-mailmag-growth-slot-design.md §6.1

JPX の上場銘柄一覧（市場区分）と TradingView（数値）を突き合わせ、
足切り・採点してグロース／スタンダードの上位銘柄を返す。
出力は WORK/growth/ に置く（リポジトリにはコミットしない）。
"""

from __future__ import annotations

from pathlib import Path

import openpyxl

TARGET_MARKETS = ("グロース", "スタンダード")
MIN_TURNOVER_OKU = 1.0       # 売買代金（終値×10日平均出来高）の下限、億円/日
MIN_MARKET_CAP_OKU = 100.0   # 時価総額の下限、億円
MAX_RSI = 80.0
TOP_N = 60


def normalize_market(raw: str) -> str:
    """「グロース（内国株式）」→「グロース」。ETF・REIT・外国株などはそのまま返す。"""
    s = str(raw).strip()
    for m in ("グロース", "スタンダード", "プライム"):
        if s == f"{m}（内国株式）":
            return m
    return s


def _code(v) -> str:
    if isinstance(v, float) and v.is_integer():
        v = int(v)
    return str(v).strip().upper()


def parse_jpx_universe(path) -> dict[str, dict]:
    """data_j.xlsx の全行 → {"1301": {"name","market","sector33"}}（コードは4文字の文字列）"""
    wb = openpyxl.load_workbook(Path(path), read_only=True, data_only=True)
    ws = wb.active
    rows = ws.iter_rows(values_only=True)
    header = [str(c).strip() if c is not None else "" for c in next(rows)]
    i_code = header.index("コード")
    i_name = header.index("銘柄名")
    i_mkt = header.index("市場・商品区分")
    i_sec = header.index("33業種区分")
    out: dict[str, dict] = {}
    for r in rows:
        if r is None or r[i_code] is None:
            continue
        code = _code(r[i_code])
        if len(code) != 4:
            continue
        out[code] = {"name": str(r[i_name]).strip(),
                     "market": normalize_market(r[i_mkt]),
                     "sector33": str(r[i_sec]).strip()}
    wb.close()
    return out


def _round(v, n=2):
    return None if v is None else round(v, n)


def build_row(entry: dict, tv: dict) -> dict:
    close = tv.get("close")
    vol = tv.get("volume")
    avg = tv.get("average_volume_10d_calc")
    cap = tv.get("market_cap_basic")
    ema5, ema25 = tv.get("EMA5"), tv.get("EMA25")
    vol_ratio = vol / avg if (vol is not None and avg) else None
    turnover = close * avg / 1e8 if (close is not None and avg is not None) else None
    cap_oku = cap / 1e8 if cap is not None else None
    dev25 = (close / ema25 - 1) * 100 if (close is not None and ema25) else None
    row = {
        "code": _code(tv.get("name")),
        "name": entry["name"],
        "market": entry["market"],
        "sector33": entry["sector33"],
        "close": close,
        "change": _round(tv.get("change")),
        "volume": vol,
        "vol_ratio": _round(vol_ratio),
        "turnover_oku": _round(turnover),
        "market_cap_oku": _round(cap_oku, 1),
        "rsi": _round(tv.get("RSI"), 1),
        "ema5": ema5,
        "ema25": ema25,
        "dev25": _round(dev25, 1),
        "perf_1m": _round(tv.get("Perf.1M"), 1),
        "perf_3m": _round(tv.get("Perf.3M"), 1),
    }
    row["score"] = score_row(row)
    row["passes"] = passes_filter(row)
    return row


def passes_filter(row: dict) -> bool:
    t, c, r = row.get("turnover_oku"), row.get("market_cap_oku"), row.get("rsi")
    if t is None or c is None or r is None:
        return False
    return t >= MIN_TURNOVER_OKU and c >= MIN_MARKET_CAP_OKU and r <= MAX_RSI


def score_row(row: dict) -> float:
    """初期値の採点（満点100）。None の項目は0点。"""
    s = 0.0
    vr = row.get("vol_ratio")
    if vr is not None:
        s += min(vr, 5) / 5 * 30
    e5, e25 = row.get("ema5"), row.get("ema25")
    if e5 is not None and e25 is not None and e5 > e25:
        s += 25
    p1 = row.get("perf_1m")
    if p1 is not None:
        s += min(max(p1, 0), 30) / 30 * 20
    dev = row.get("dev25")
    if dev is not None and -5 <= dev <= 25:
        s += 15
    p3 = row.get("perf_3m")
    if p3 is not None:
        if p3 >= 0:
            s += 10
        elif p3 >= -30:
            s += 5
    return round(s, 1)


def select_candidates(universe: dict, tv_rows: list[dict], top_n: int = TOP_N):
    """(足切りを通った件数, スコア降順の上位 top_n 行)。対象市場の銘柄だけ。"""
    rows = []
    for t in tv_rows:
        code = _code(t.get("name"))
        entry = universe.get(code)
        if not entry or entry["market"] not in TARGET_MARKETS:
            continue
        r = build_row(entry, t)
        if r["passes"]:
            rows.append(r)
    rows.sort(key=lambda r: r["score"], reverse=True)
    return len(rows), rows[:top_n]
