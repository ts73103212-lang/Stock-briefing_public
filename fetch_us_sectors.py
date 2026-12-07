"""
fetch_us_sectors.py
-------------------
昨夜の米国市場の「セクター別の騰落」と主要個別株の騰落を取得する（朝ブリーフィング・メルマガ分析用）。
fetch_macro.py などの既存処理とは完全に独立しており、既存の JSON には触れない。
失敗しても既存のデータ取得を止めないよう、workflow では continue-on-error のステップで動かす。

出力: us_sectors_result.json
  - sectors[]: セクターETFごとの close / prev_close / change_pct / data_date / status
               （change_pct の降順）
  - leaders / laggards: 上位3・下位2セクターの名前（追い風・逆風の判定に使う）
  - stocks[]: 主要個別株の close / change_pct
実行: python fetch_us_sectors.py
依存: yfinance, pytz
"""

from __future__ import annotations

import json
import sys
from datetime import datetime

import pandas as pd
import pytz
import yfinance as yf

# セクター（米国のセクターETF）。名前は日本語で、日本株への連想に使う。
SECTORS = {
    "半導体": "SMH",
    "テクノロジー": "XLK",
    "通信・メディア": "XLC",
    "一般消費財": "XLY",
    "生活必需品": "XLP",
    "エネルギー": "XLE",
    "金融": "XLF",
    "ヘルスケア": "XLV",
    "資本財": "XLI",
    "素材": "XLB",
    "不動産": "XLRE",
    "公益": "XLU",
    "航空・防衛": "ITA",
    "原子力・ウラン": "URA",
}

STOCKS = {
    "エヌビディア": "NVDA",
    "ブロードコム": "AVGO",
    "マイクロン": "MU",
    "AMD": "AMD",
    "テスラ": "TSLA",
    "アップル": "AAPL",
    "マイクロソフト": "MSFT",
    "アルファベット": "GOOGL",
}

N_LEADERS, N_LAGGARDS = 3, 2


def jst_now() -> str:
    return datetime.now(pytz.timezone("Asia/Tokyo")).strftime("%Y-%m-%d %H:%M JST")


def last_two_closes(df: pd.DataFrame, ticker: str) -> dict:
    """日足から直近2本の終値を取り、騰落率を返す。"""
    try:
        c = df[ticker]["Close"] if isinstance(df.columns, pd.MultiIndex) else df["Close"]
        c = c.dropna()
        if len(c) < 2:
            return {"status": "NO_DATA"}
        last, prev = float(c.iloc[-1]), float(c.iloc[-2])
        return {
            "close": round(last, 2),
            "prev_close": round(prev, 2),
            "change_pct": round((last / prev - 1) * 100, 2),
            "data_date": c.index[-1].strftime("%Y-%m-%d"),
            "status": "OK",
        }
    except Exception as e:  # 1銘柄の失敗で全体を止めない
        return {"status": "ERROR", "error": str(e)[:200]}


def build(names: dict[str, str], df: pd.DataFrame) -> list[dict]:
    rows = []
    for name, t in names.items():
        r = {"name": name, "ticker": t}
        r.update(last_two_closes(df, t))
        rows.append(r)
    return rows


def main() -> int:
    tickers = list(SECTORS.values()) + list(STOCKS.values())
    try:
        df = yf.download(tickers, period="10d", interval="1d", group_by="ticker",
                         progress=False, auto_adjust=False, threads=True)
    except Exception as e:
        out = {"fetched_at": jst_now(), "status": "ERROR", "error": str(e)[:200],
               "sectors": [], "stocks": [], "leaders": [], "laggards": []}
        json.dump(out, open("us_sectors_result.json", "w"), ensure_ascii=False, indent=2)
        print(f"ERROR: {e}", file=sys.stderr)
        return 0  # ファイルは書いたので、workflow は止めない

    sectors = build(SECTORS, df)
    ok = sorted([s for s in sectors if s["status"] == "OK"], key=lambda s: -s["change_pct"])
    sectors = ok + [s for s in sectors if s["status"] != "OK"]
    stocks = build(STOCKS, df)
    out = {
        "fetched_at": jst_now(),
        "status": "OK" if ok else "NO_DATA",
        "note": "前日比は日足の直近2本の終値から計算。leaders=上位3セクター（追い風）、laggards=下位2セクター（逆風）",
        "leaders": [s["name"] for s in ok[:N_LEADERS]],
        "laggards": [s["name"] for s in ok[-N_LAGGARDS:]] if len(ok) > N_LEADERS + N_LAGGARDS else [],
        "sectors": sectors,
        "stocks": stocks,
    }
    with open("us_sectors_result.json", "w") as f:
        json.dump(out, f, ensure_ascii=False, indent=2)
    print(f"OK sectors={len(ok)}/{len(SECTORS)} leaders={out['leaders']} laggards={out['laggards']}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
