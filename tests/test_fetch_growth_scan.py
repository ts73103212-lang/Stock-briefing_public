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


# ---------------- Task 2: CLI ----------------

def _setup_scan(tmp_path, tv_rows):
    x = make_xlsx(tmp_path / "d.xlsx", [
        (1001, "プライム社", "プライム（内国株式）", "x"),
        (2001, "グロース1", "グロース（内国株式）", "情報・通信業"),
        (2002, "グロース2", "グロース（内国株式）", "情報・通信業"),
        (3001, "標準1", "スタンダード（内国株式）", "x"),
        ("285A", "ETF的", "ETF・ETN", "-"),
    ])
    return x


def _run(argv, xlsx, tv_rows):
    with mock.patch.object(g, "download_jpx", lambda dest: __import__("shutil").copy(xlsx, dest) and dest), \
         mock.patch.object(g, "fetch_tv_rows", lambda codes=None: tv_rows):
        return g.main(argv)


def test_scan_writes_universe_and_growth_scan(tmp_path):
    x = _setup_scan(tmp_path, None)
    rows = [tv("1001"), tv("2001"), tv("2002", vol=500000), tv("3001")]
    d = tmp_path / "out"
    assert _run(["scan", "--out-dir", str(d)], x, rows) == 0
    gs = json.loads((d / "growth_scan.json").read_text(encoding="utf-8"))
    assert gs["status"] == "OK" and gs["total_hits"] == 3
    assert {s["code"] for s in gs["stocks"]} == {"2001", "2002", "3001"}
    assert gs["universe_counts"] == {"グロース": 2, "スタンダード": 1}
    u = json.loads((d / "jpx_universe.json").read_text(encoding="utf-8"))
    assert {"1001", "2001", "2002", "3001"} <= set(u)


def test_scan_zero_hits_is_ok_not_error(tmp_path):
    x = _setup_scan(tmp_path, None)
    d = tmp_path / "out"
    assert _run(["scan", "--out-dir", str(d)], x, [tv("2001", avg=1)]) == 0
    gs = json.loads((d / "growth_scan.json").read_text(encoding="utf-8"))
    assert gs["status"] == "OK" and gs["stocks"] == [] and gs["total_hits"] == 0


def test_scan_error_is_written_and_returns_1(tmp_path):
    d = tmp_path / "out"
    with mock.patch.object(g, "download_jpx", side_effect=RuntimeError("boom")):
        assert g.main(["scan", "--out-dir", str(d)]) == 1
    gs = json.loads((d / "growth_scan.json").read_text(encoding="utf-8"))
    assert gs["status"] == "ERROR" and "boom" in gs["error"]


def test_codes_mode_lists_missing(tmp_path):
    x = _setup_scan(tmp_path, None)
    d = tmp_path / "out"
    rows = [tv("2001"), tv("1001")]
    assert _run(["scan", "--out-dir", str(d), "--codes", "2001,9999,1001,2002"], x, rows) == 0
    gc = json.loads((d / "growth_codes.json").read_text(encoding="utf-8"))
    assert [s["code"] for s in gc["stocks"]] == ["2001"]
    assert set(gc["missing"]) == {"9999", "1001", "2002"}
    assert gc["missing_reason"] == {"9999": "JPX一覧に無い", "1001": "対象外の市場（プライム等）",
                                    "2002": "TradingViewに無い"}


def test_merge_chart_spec_dedupes_by_code_and_keeps_us_and_inputs():
    base = {"jp": [{"code": "1001", "name": "A"}], "us": [{"symbol": "NVDA"}]}
    extra = {"jp": [{"code": "1001", "name": "dup"}, {"code": "2001", "name": "B"}], "us": [{"symbol": "X"}]}
    import copy
    b0, e0 = copy.deepcopy(base), copy.deepcopy(extra)
    m = g.merge_chart_spec(base, extra)
    assert [j["code"] for j in m["jp"]] == ["1001", "2001"] and m["jp"][0]["name"] == "A"
    assert m["us"] == base["us"]
    assert base == b0 and extra == e0


def test_merge_spec_cli_overwrites_base(tmp_path):
    b, e = tmp_path / "b.json", tmp_path / "e.json"
    b.write_text(json.dumps({"jp": [{"code": "1001"}], "us": []}), encoding="utf-8")
    e.write_text(json.dumps({"jp": [{"code": "2001"}], "us": []}), encoding="utf-8")
    assert g.main(["merge-spec", "--base", str(b), "--extra", str(e)]) == 0
    assert [j["code"] for j in json.loads(b.read_text(encoding="utf-8"))["jp"]] == ["1001", "2001"]
