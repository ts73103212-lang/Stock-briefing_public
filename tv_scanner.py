"""
tv_scanner.py ── TradingView スキャナー API を requests で直接呼ぶ小さなクライアント
================================================================================

以前は PyPI の `tradingview-screener`（Query / col）を使っていたが、2026-12 に
PyPI から削除され pip install できなくなった。fetch_data.py・fetch_stophigh.py が
使っていた機能（列の選択・条件・並び順・件数）だけを、同じ書き方で使えるように
ここで実装する。外部パッケージは requests のみ。

    from tv_scanner import Query, col
    n, rows = (Query().set_markets("japan")
               .select("name", "close")
               .where(col("close") <= 2500, col("close") > col("VWAP"))
               .order_by("change", ascending=False)
               .limit(50)
               .get_scanner_data())

戻り値は (ヒット総数, 行のリスト)。各行は {"ticker": "TSE:6613", "name": ..., <選択した列>: 値}
の dict（旧ライブラリの DataFrame の1行と同じ列名・同じ値）。
"""

from __future__ import annotations

import requests

SCAN_URL = "https://scanner.tradingview.com/{market}/scan"
HEADERS = {
    "User-Agent": ("Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 "
                   "(KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36"),
    "Origin": "https://www.tradingview.com",
    "Referer": "https://www.tradingview.com/",
    "Accept": "application/json",
    "Content-Type": "application/json",
}


class Column:
    """col("close") <= 2500 のように条件式を組み立てる"""

    def __init__(self, name: str):
        self.name = name

    @staticmethod
    def _right(other):
        # 列同士の比較（col("close") > col("VWAP")）は列名を right に渡す
        return other.name if isinstance(other, Column) else other

    def _f(self, op, other):
        return {"left": self.name, "operation": op, "right": self._right(other)}

    def __gt__(self, other):
        return self._f("greater", other)

    def __ge__(self, other):
        return self._f("egreater", other)

    def __lt__(self, other):
        return self._f("less", other)

    def __le__(self, other):
        return self._f("eless", other)

    def __eq__(self, other):  # type: ignore[override]
        return self._f("equal", other)

    def __ne__(self, other):  # type: ignore[override]
        return self._f("nequal", other)

    __hash__ = object.__hash__

    def isin(self, values):
        return {"left": self.name, "operation": "in_range", "right": list(values)}


def col(name: str) -> Column:
    return Column(name)


class Query:
    def __init__(self):
        self.markets = ["america"]
        self.columns = ["name", "close", "volume", "market_cap_basic"]
        self.filters: list[dict] = []
        self.sort = None
        self.range = [0, 50]

    def set_markets(self, *markets: str) -> "Query":
        self.markets = list(markets)
        return self

    def select(self, *columns: str) -> "Query":
        self.columns = list(columns)
        return self

    def where(self, *filters: dict) -> "Query":
        self.filters = list(filters)
        return self

    def order_by(self, column: str, ascending: bool = True) -> "Query":
        self.sort = {"sortBy": column, "sortOrder": "asc" if ascending else "desc"}
        return self

    def limit(self, n: int) -> "Query":
        self.range = [self.range[0], self.range[0] + n]
        return self

    def offset(self, start: int) -> "Query":
        """件数を保ったまま開始位置を start にする（ページ送り用）"""
        size = self.range[1] - self.range[0]
        self.range = [start, start + size]
        return self

    def payload(self) -> dict:
        body = {
            "markets": self.markets,
            "symbols": {"query": {"types": []}, "tickers": []},
            "options": {"lang": "en"},
            "columns": self.columns,
            "range": self.range,
        }
        if self.filters:
            body["filter"] = self.filters
        if self.sort:
            body["sort"] = self.sort
        return body

    def url(self) -> str:
        market = self.markets[0] if len(self.markets) == 1 else "global"
        return SCAN_URL.format(market=market)

    def get_scanner_data(self, timeout: float = 30, retries: int = 3):
        last_err = None
        for _ in range(retries):
            try:
                r = requests.post(self.url(), json=self.payload(),
                                  headers=HEADERS, timeout=timeout)
                if r.status_code >= 400:
                    raise RuntimeError(
                        f"TradingView scanner HTTP {r.status_code}: {r.text[:300]}")
                return parse_response(r.json(), self.columns)
            except Exception as e:  # 通信・応答の失敗は数回やり直す
                last_err = e
        raise last_err  # type: ignore[misc]


def parse_response(data: dict, columns: list[str]):
    """API 応答 {"totalCount": n, "data": [{"s": "TSE:6613", "d": [...]}]} を
    (総数, 行dictのリスト) にする"""
    rows = []
    for item in data.get("data") or []:
        row = {"ticker": item.get("s")}
        row.update(zip(columns, item.get("d") or []))
        rows.append(row)
    return int(data.get("totalCount") or 0), rows
