"""
fetch_growth_scan.py ── グロース／スタンダード銘柄の定量の発掘リスト
====================================================================
設計書: docs/superpowers/specs/2026-12-18-mailmag-growth-slot-design.md §6.1

JPX の上場銘柄一覧（市場区分）と TradingView（数値）を突き合わせ、
足切り・採点してグロース／スタンダードの上位銘柄を返す。
出力は WORK/growth/ に置く（リポジトリにはコミットしない）。
"""

from __future__ import annotations

import argparse
import copy
import json
import sys
import tempfile
from datetime import datetime, timedelta, timezone
from pathlib import Path

import openpyxl
import requests

TARGET_MARKETS = ("グロース", "スタンダード")
MIN_TURNOVER_OKU = 1.0       # 売買代金（終値×10日平均出来高）の下限、億円/日
MIN_MARKET_CAP_OKU = 100.0   # 時価総額の下限、億円
MAX_RSI = 80.0
TOP_N = 60

JPX_URL = "https://www.jpx.co.jp/markets/statistics-equities/misc/tvdivq0000001vg2-att/data_j.xlsx"
TV_COLUMNS = ["name", "close", "change", "volume", "average_volume_10d_calc",
              "market_cap_basic", "RSI", "EMA5", "EMA25", "Perf.1M", "Perf.3M"]
TV_PAGE = 500
TV_MAX_PAGES = 8
JST = timezone(timedelta(hours=9))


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


# ---------------- 取得と CLI ----------------

def now_jst() -> str:
    return datetime.now(JST).strftime("%Y-%m-%d %H:%M JST")


def download_jpx(dest: Path) -> Path:
    r = requests.get(JPX_URL, headers={"User-Agent": "Mozilla/5.0"}, timeout=60)
    r.raise_for_status()
    dest = Path(dest)
    dest.write_bytes(r.content)
    return dest


def fetch_tv_rows(codes: list[str] | None = None) -> list[dict]:
    from tv_scanner import Query, col
    if codes:
        _, rows = (Query().set_markets("japan").select(*TV_COLUMNS)
                   .where(col("name").isin(codes)).limit(max(len(codes), 1)).get_scanner_data())
        return rows
    rows: list[dict] = []
    for page in range(TV_MAX_PAGES):
        _, chunk = (Query().set_markets("japan").select(*TV_COLUMNS)
                    .where(col("market_cap_basic") >= MIN_MARKET_CAP_OKU * 1e8)
                    .order_by("market_cap_basic", ascending=False)
                    .limit(TV_PAGE).offset(page * TV_PAGE).get_scanner_data())
        rows.extend(chunk)
        if len(chunk) < TV_PAGE:
            break
    return rows


def merge_chart_spec(base: dict, extra: dict) -> dict:
    out = copy.deepcopy(base)
    seen = {str(j.get("code")) for j in out.get("jp", [])}
    out.setdefault("jp", [])
    for j in extra.get("jp", []):
        if str(j.get("code")) not in seen:
            out["jp"].append(copy.deepcopy(j))
            seen.add(str(j.get("code")))
    return out


def _write(path: Path, obj: dict) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(obj, ensure_ascii=False, indent=2), encoding="utf-8")


def _scan(out_dir: Path, codes: list[str] | None) -> None:
    with tempfile.TemporaryDirectory() as td:
        xlsx = download_jpx(Path(td) / "data_j.xlsx")
        universe = parse_jpx_universe(xlsx)
    fetched = now_jst()
    if codes:
        tv_rows = fetch_tv_rows(codes)
        by_code = {_code(t.get("name")): t for t in tv_rows}
        stocks, missing, reason = [], [], {}
        for c in codes:
            entry = universe.get(c)
            if entry is None:
                missing.append(c); reason[c] = "JPX一覧に無い"
            elif entry["market"] not in TARGET_MARKETS:
                missing.append(c); reason[c] = "対象外の市場（プライム等）"
            elif c not in by_code:
                missing.append(c); reason[c] = "TradingViewに無い"
            else:
                stocks.append(build_row(entry, by_code[c]))
        _write(out_dir / "growth_codes.json", {
            "fetched_at": fetched, "status": "OK", "stocks": stocks,
            "missing": missing, "missing_reason": reason})
        return
    tv_rows = fetch_tv_rows()
    hits, top = select_candidates(universe, tv_rows)
    counts = {m: sum(1 for v in universe.values() if v["market"] == m) for m in TARGET_MARKETS}
    _write(out_dir / "jpx_universe.json", universe)
    _write(out_dir / "growth_scan.json", {
        "fetched_at": fetched, "status": "OK", "total_hits": hits,
        "universe_counts": counts, "stocks": top})


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(description="グロース／スタンダード発掘リスト")
    sub = ap.add_subparsers(dest="cmd", required=True)
    sp = sub.add_parser("scan")
    sp.add_argument("--out-dir", required=True)
    sp.add_argument("--codes", default="")
    mp = sub.add_parser("merge-spec")
    mp.add_argument("--base", required=True)
    mp.add_argument("--extra", required=True)
    a = ap.parse_args(argv)
    if a.cmd == "scan":
        out = Path(a.out_dir)
        codes = [_code(c) for c in a.codes.split(",") if c.strip()] or None
        name = "growth_codes.json" if codes else "growth_scan.json"
        try:
            _scan(out, codes)
            return 0
        except Exception as e:  # 失敗は ERROR として書き、呼び出し側は止まらない
            _write(out / name, {"fetched_at": now_jst(), "status": "ERROR", "error": str(e)})
            print(f"ERROR: {e}", file=sys.stderr)
            return 1
    try:
        base = json.loads(Path(a.base).read_text(encoding="utf-8"))
        extra = json.loads(Path(a.extra).read_text(encoding="utf-8"))
        _write(Path(a.base), merge_chart_spec(base, extra))
        return 0
    except Exception as e:
        print(f"ERROR: {e}", file=sys.stderr)
        return 1


if __name__ == "__main__":
    raise SystemExit(main())
