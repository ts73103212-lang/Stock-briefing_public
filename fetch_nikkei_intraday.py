"""
fetch_nikkei_intraday.py
------------------------
朝6時の GitHub Actions から実行する。前営業日の日経平均（^N225）の5分足を取得して
nikkei_intraday.json に保存する（朝ブリーフィングの「前日の答え合わせ」用）。

- 前営業日 = 取得した5分足のうち、今日（日本時間）より前で最も新しい日付。祝日カレンダーは使わない。
- prev_close = その日より前の日足の終値（前々営業日の終値）。
- 取得は2回まで。だめなら status=ERROR で保存し、終了コードは 0（他のデータのコミットを止めない）。

設計書: docs/superpowers/specs/2026-12-17-nikkei-band-forecast-design.md
実行: python fetch_nikkei_intraday.py [--out nikkei_intraday.json] [--today YYYY-MM-DD]
"""
from __future__ import annotations

import argparse
import json
import time
from datetime import date, datetime
from zoneinfo import ZoneInfo

JST = ZoneInfo("Asia/Tokyo")
TICKER = "^N225"
MIN_BARS = 30      # これより少なければ PARTIAL（1日はおよそ66本）
TRIES = 2


def download():
    """(5分足, 日足) を返す。どちらも index は日本時間。"""
    import yfinance as yf

    t = yf.Ticker(TICKER)
    intra = t.history(period="5d", interval="5m")
    daily = t.history(period="1mo", interval="1d")
    if intra is None or intra.empty:
        raise RuntimeError("5分足が空")
    return intra, daily


def _jst(df):
    idx = df.index
    idx = idx.tz_localize("UTC") if idx.tz is None else idx
    df = df.copy()
    df.index = idx.tz_convert(JST)
    return df


def build_payload(intra, daily, today: date) -> dict:
    intra = _jst(intra).dropna(subset=["Open", "High", "Low", "Close"])
    days = sorted({ts.date() for ts in intra.index if ts.date() < today})
    p = {"ticker": TICKER, "date": None, "prev_close": None, "bars": [], "status": "NO_DATA"}
    if not days:
        return p
    d = days[-1]
    sel = intra[[ts.date() == d for ts in intra.index]]
    p["date"] = d.isoformat()
    p["bars"] = [{"t": ts.strftime("%H:%M"), "o": round(float(r.Open), 2), "h": round(float(r.High), 2),
                  "l": round(float(r.Low), 2), "c": round(float(r.Close), 2)} for ts, r in sel.iterrows()]
    if daily is not None and not daily.empty:
        dd = _jst(daily).dropna(subset=["Close"])
        before = dd[[ts.date() < d for ts in dd.index]]
        if not before.empty:
            p["prev_close"] = round(float(before["Close"].iloc[-1]), 2)
    p["status"] = "OK" if len(p["bars"]) >= MIN_BARS else "PARTIAL"
    return p


def main(argv=None) -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--out", default="nikkei_intraday.json")
    ap.add_argument("--today", help="YYYY-MM-DD（試験用。省略時は日本時間の今日）")
    a = ap.parse_args(argv)
    today = date.fromisoformat(a.today) if a.today else datetime.now(JST).date()
    p, err = None, None
    for i in range(TRIES):
        try:
            intra, daily = download()
            p = build_payload(intra, daily, today)
            break
        except Exception as e:  # noqa: BLE001  取得の失敗はファイルに書いて止めない
            err = f"{type(e).__name__}: {e}"
            if i + 1 < TRIES:
                time.sleep(10)
    if p is None:
        p = {"ticker": TICKER, "date": None, "prev_close": None, "bars": [], "status": "ERROR", "error": err}
    p = {"fetched_at": datetime.now(JST).strftime("%Y-%m-%d %H:%M:%S JST"), **p}
    with open(a.out, "w", encoding="utf-8") as f:
        json.dump(p, f, ensure_ascii=False, indent=1)
    print(f"{a.out}: date={p['date']} bars={len(p['bars'])} status={p['status']}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
