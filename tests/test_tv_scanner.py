"""tv_scanner（TradingView スキャナー API の直接呼び出し）のオフラインテスト"""
import unittest
from unittest import mock

import tv_scanner
from tv_scanner import Query, col


class TestPayload(unittest.TestCase):
    def test_screening_payload(self):
        q = (Query().set_markets("japan")
             .select("name", "close", "VWAP")
             .where(col("close") <= 2500, col("close") > col("VWAP"),
                    col("change") >= 3, col("RSI") < 80,
                    col("name").isin(["6613", "7203"]))
             .order_by("change", ascending=False)
             .limit(50))
        p = q.payload()
        self.assertEqual(q.url(), "https://scanner.tradingview.com/japan/scan")
        self.assertEqual(p["markets"], ["japan"])
        self.assertEqual(p["columns"], ["name", "close", "VWAP"])
        self.assertEqual(p["range"], [0, 50])
        self.assertEqual(p["sort"], {"sortBy": "change", "sortOrder": "desc"})
        self.assertEqual(p["filter"], [
            {"left": "close", "operation": "eless", "right": 2500},
            {"left": "close", "operation": "greater", "right": "VWAP"},
            {"left": "change", "operation": "egreater", "right": 3},
            {"left": "RSI", "operation": "less", "right": 80},
            {"left": "name", "operation": "in_range", "right": ["6613", "7203"]},
        ])

    def test_parse_response(self):
        n, rows = tv_scanner.parse_response(
            {"totalCount": 7, "data": [{"s": "TSE:6613", "d": ["6613", 1234.5, None]}]},
            ["name", "close", "RSI"])
        self.assertEqual(n, 7)
        self.assertEqual(rows, [{"ticker": "TSE:6613", "name": "6613",
                                 "close": 1234.5, "RSI": None}])
        self.assertEqual(tv_scanner.parse_response({"totalCount": 0, "data": []}, ["name"]),
                         (0, []))

    def test_get_scanner_data_posts_and_retries(self):
        ok = mock.Mock(status_code=200)
        ok.json.return_value = {"totalCount": 1, "data": [{"s": "TSE:1", "d": ["1"]}]}
        bad = mock.Mock(status_code=500, text="busy")
        with mock.patch.object(tv_scanner.requests, "post", side_effect=[bad, ok]) as post:
            n, rows = Query().set_markets("japan").select("name").get_scanner_data()
        self.assertEqual((n, rows), (1, [{"ticker": "TSE:1", "name": "1"}]))
        self.assertEqual(post.call_count, 2)
        self.assertEqual(post.call_args.args[0], "https://scanner.tradingview.com/japan/scan")


if __name__ == "__main__":
    unittest.main()


def test_offset_keeps_size():
    from tv_scanner import Query
    assert Query().limit(50).offset(100).payload()["range"] == [100, 150]
