"""fetch_growth_scan.py のオフラインテスト（設計書 2026-12-18 §6.1）。"""
import json
from unittest import mock

import openpyxl

import fetch_growth_scan as g
from fetch_growth_scan import (
    build_row, normalize_market, parse_jpx_universe, passes_filter,
    score_row, select_candidates,
)

HEADER = ["日付", "コード", "銘柄名", "市場・商品区分", "33業種コード", "33業種区分",
          "17業種コード", "17業種区分", "規模コード", "規模区分"]


def make_xlsx(path, rows):
    wb = openpyxl.Workbook()
    ws = wb.active
    ws.append(HEADER)
    for code, name, market, sector in rows:
        ws.append([20261130, code, name, market, 1, sector, 1, sector, 1, "-"])
    wb.save(path)
    return path


def tv(code, close=1000, vol=300000, avg=100000, cap=20e9, rsi=60, ema5=110,
       ema25=100, p1=10, p3=5, change=1.0):
    return {"ticker": f"TSE:{code}", "name": code, "close": close, "change": change,
            "volume": vol, "average_volume_10d_calc": avg, "market_cap_basic": cap,
            "RSI": rsi, "EMA5": ema5, "EMA25": ema25, "Perf.1M": p1, "Perf.3M": p3}


def test_normalize_market():
    assert normalize_market("グロース（内国株式）") == "グロース"
    assert normalize_market("スタンダード（内国株式）") == "スタンダード"
    assert normalize_market("プライム（内国株式）") == "プライム"
    assert normalize_market("ETF・ETN") == "ETF・ETN"


def test_parse_jpx_universe_mixes_numeric_and_alnum_codes(tmp_path):
    x = make_xlsx(tmp_path / "d.xlsx", [
        (1301, "極洋", "プライム（内国株式）", "水産・農林業"),
        ("285A", "キオクシアHD", "プライム（内国株式）", "電気機器"),
    ])
    u = parse_jpx_universe(x)
    assert u["1301"] == {"name": "極洋", "market": "プライム", "sector33": "水産・農林業"}
    assert "285A" in u and all(len(k) == 4 for k in u)


def test_score_row_pinned_example():
    row = {"vol_ratio": 3.0, "ema5": 110, "ema25": 100, "perf_1m": 15.0, "dev25": 10.0, "perf_3m": 5.0}
    assert score_row(row) == 78.0


def test_score_row_all_none_is_zero_and_does_not_raise():
    assert score_row({k: None for k in ("vol_ratio", "ema5", "ema25", "perf_1m", "dev25", "perf_3m")}) == 0.0


def test_passes_filter_boundaries():
    base = {"turnover_oku": 1.0, "market_cap_oku": 100.0, "rsi": 80.0}
    assert passes_filter(base)
    assert not passes_filter({**base, "turnover_oku": 0.99})
    assert not passes_filter({**base, "market_cap_oku": 99.9})
    assert not passes_filter({**base, "rsi": 80.1})
    assert not passes_filter({**base, "rsi": None})


def test_build_row_with_missing_values_does_not_raise():
    entry = {"name": "新規", "market": "グロース", "sector33": "情報・通信業"}
    t = tv("1111", avg=None, ema25=None, p3=None)
    r = build_row(entry, t)
    assert r["vol_ratio"] is None and r["dev25"] is None and r["perf_3m"] is None
    assert r["passes"] is False


def test_build_row_computes_values():
    entry = {"name": "A", "market": "グロース", "sector33": "x"}
    r = build_row(entry, tv("3905", close=1000, vol=300000, avg=100000, cap=20e9, ema25=100))
    assert r["code"] == "3905"
    assert r["vol_ratio"] == 3.0
    assert r["turnover_oku"] == 1.0          # 1000 * 100000 / 1e8
    assert r["market_cap_oku"] == 200.0
    assert r["dev25"] == 900.0
    assert r["passes"] is True


def test_select_candidates_keeps_only_target_markets_sorted_and_capped():
    universe = {
        "1001": {"name": "P", "market": "プライム", "sector33": "x"},
        "2001": {"name": "G1", "market": "グロース", "sector33": "x"},
        "2002": {"name": "G2", "market": "グロース", "sector33": "x"},
        "3001": {"name": "S1", "market": "スタンダード", "sector33": "x"},
        "3002": {"name": "Sx", "market": "スタンダード", "sector33": "x"},
    }
    rows = [
        tv("1001"),
        tv("2001", close=1000, ema5=110, ema25=1000, vol=100000, p1=0, p3=-50),   # 低スコア
        tv("2002", close=1000, vol=500000, ema5=1050, ema25=1000, p1=20, p3=10),  # 高スコア
        tv("3001", vol=300000),
        tv("3002", avg=10),   # 売買代金未達
    ]
    hits, out = select_candidates(universe, rows, top_n=2)
    assert hits == 3
    assert len(out) == 2
    assert all(r["market"] in ("グロース", "スタンダード") for r in out)
    assert out[0]["score"] >= out[1]["score"]
    assert out[0]["code"] == "2002"
