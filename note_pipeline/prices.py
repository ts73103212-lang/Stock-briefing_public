"""日足の終値・出来高をまとめて取る（2026-12-20〜。図の途中が欠ける事故の対策）。

Yahoo Finance の chart API（query1.finance.yahoo.com）で、期間を指定して1回で取る。
Yahoo!ファイナンスの時系列ページ（1ページ20営業日）を何ページもめくる取り方は、
ページの取りこぼしで途中が欠けやすい（2026-12-20 の図①で 10/31〜11/9・12/1〜12/9 が欠けた）。

    .venv/bin/python -m note_pipeline.prices --codes ^N225,8035.T,6857.T --from 2026-10-13 --to 2026-12-18 --out prices.json

出力: {"dates": [...], "series": {"8035.T": {"close": [...], "volume": [...]}}, "missing": {"8035.T": ["2026-11-04", ...]},
       "source": "..."}。dates は全銘柄の取引日の和。missing が空でなければ終了コード 2（図に使う前に取り直すか、範囲を変える）。
"""
from __future__ import annotations

import argparse
import json
import subprocess
import sys
import time
from datetime import date, datetime, timedelta, timezone
from urllib.parse import quote

JST = timezone(timedelta(hours=9))
API = "https://query1.finance.yahoo.com/v8/finance/chart/{sym}?period1={p1}&period2={p2}&interval=1d"


def _curl(url: str) -> str:
    out = subprocess.run(["curl", "-s", "-m", "20", "-A", "Mozilla/5.0", url],
                         capture_output=True, text=True, check=False)
    return out.stdout


def fetch_daily(sym: str, start: date, end: date, get=_curl, tries: int = 3) -> dict[str, tuple[float, float | None]]:
    """{日付: (終値, 出来高)}。取れなければ空の dict。"""
    p1 = int(datetime(start.year, start.month, start.day, tzinfo=JST).timestamp())
    p2 = int(datetime(end.year, end.month, end.day, tzinfo=JST).timestamp()) + 86400
    url = API.format(sym=quote(sym, safe=".="), p1=p1, p2=p2)
    for k in range(tries):
        try:
            r = json.loads(get(url))["chart"]["result"][0]
            q = r["indicators"]["quote"][0]
            rows = {}
            for t, c, v in zip(r.get("timestamp") or [], q.get("close") or [], q.get("volume") or []):
                if c is None:
                    continue
                d = datetime.fromtimestamp(t, JST).date()
                if start <= d <= end:
                    rows[d.isoformat()] = (c, v)
            return rows
        except (ValueError, KeyError, IndexError, TypeError):
            if k + 1 < tries:
                time.sleep(2)
    return {}


def is_japan(code: str) -> bool:
    return code.endswith(".T") or code in ("^N225", "^TPX")


def tse_days(start: date, end: date) -> list[str]:
    """東証の営業日（土日・祝日・年末年始を除く）。"""
    from .market import is_tse_closed
    days, d = [], start
    while d <= end:
        if not is_tse_closed(d):
            days.append(d.isoformat())
        d += timedelta(days=1)
    return days


def collect(codes: list[str], start: date, end: date, get=_curl) -> dict:
    raw = {c: fetch_daily(c, start, end, get=get) for c in codes}
    dates = set().union(*raw.values()) if raw else set()
    if codes and all(is_japan(c) for c in codes):
        # 日本株だけなら東証の営業日を物差しにする（全銘柄が同じ日を取り損ねても欠けとして見つかる）
        dates |= set(tse_days(start, end))
    dates = sorted(dates)
    series, missing = {}, {}
    for c, rows in raw.items():
        series[c] = {"close": [rows[d][0] if d in rows else None for d in dates],
                     "volume": [rows[d][1] if d in rows else None for d in dates]}
        lack = [d for d in dates if d not in rows]
        if lack or not rows:
            missing[c] = lack or ["（取得できず）"]
    return {"dates": dates, "series": series, "missing": missing,
            "source": f"Yahoo Finance 日足（{start}〜{end}、{datetime.now(JST):%Y-%m-%d}取得）"}


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    ap.add_argument("--codes", required=True, help="カンマ区切り（例 ^N225,8035.T,NVDA）")
    ap.add_argument("--from", dest="start", required=True)
    ap.add_argument("--to", dest="end", required=True)
    ap.add_argument("--out", required=True)
    a = ap.parse_args(argv)
    data = collect([c.strip() for c in a.codes.split(",") if c.strip()],
                   date.fromisoformat(a.start), date.fromisoformat(a.end))
    with open(a.out, "w", encoding="utf-8") as f:
        json.dump(data, f, ensure_ascii=False, indent=1)
    print(json.dumps({"days": len(data["dates"]), "missing": {k: len(v) for k, v in data["missing"].items()}},
                     ensure_ascii=False))
    return 2 if data["missing"] else 0


if __name__ == "__main__":
    sys.exit(main())
