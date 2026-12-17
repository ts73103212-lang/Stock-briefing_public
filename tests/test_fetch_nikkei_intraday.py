"""fetch_nikkei_intraday.py: 前営業日の5分足の選び方と、失敗しても止めないこと（設計書 §4-1・§14-4,5）。"""
import json
from datetime import date

import pandas as pd
import pytest

import fetch_nikkei_intraday as fni


def _bars(day, n=66, start="09:00", base=50000.0):
    idx = pd.date_range(f"{day} {start}", periods=n, freq="5min", tz="Asia/Tokyo")
    v = [base + i for i in range(n)]
    return pd.DataFrame({"Open": v, "High": [x + 5 for x in v], "Low": [x - 5 for x in v], "Close": v}, index=idx)


def _daily(days_closes):
    idx = pd.DatetimeIndex([pd.Timestamp(d, tz="Asia/Tokyo") for d, _ in days_closes])
    return pd.DataFrame({"Close": [c for _, c in days_closes]}, index=idx)


def test_picks_latest_day_before_today_monday_gives_friday():
    intra = pd.concat([_bars("2026-12-10"), _bars("2026-12-11", base=51000)])
    daily = _daily([("2026-12-09", 49000.0), ("2026-12-10", 50065.0), ("2026-12-11", 51065.0)])
    p = fni.build_payload(intra, daily, today=date(2026, 12, 14))  # 月曜
    assert p["date"] == "2026-12-11" and p["status"] == "OK"
    assert p["prev_close"] == 50065.0
    assert p["bars"][0] == {"t": "09:00", "o": 51000.0, "h": 51005.0, "l": 50995.0, "c": 51000.0}
    assert len(p["bars"]) == 66


def test_today_bars_are_ignored():
    intra = pd.concat([_bars("2026-12-16"), _bars("2026-12-17")])
    daily = _daily([("2026-12-15", 1.0), ("2026-12-16", 2.0), ("2026-12-17", 3.0)])
    p = fni.build_payload(intra, daily, today=date(2026, 12, 17))
    assert p["date"] == "2026-12-16" and p["prev_close"] == 1.0


def test_few_bars_is_partial_and_none_is_no_data():
    p = fni.build_payload(_bars("2026-12-16", n=10), _daily([("2026-12-15", 1.0)]), today=date(2026, 12, 17))
    assert p["status"] == "PARTIAL"
    p = fni.build_payload(_bars("2026-12-17"), _daily([("2026-12-15", 1.0)]), today=date(2026, 12, 17))
    assert p["status"] == "NO_DATA" and p["bars"] == []


def test_nan_rows_are_dropped():
    b = _bars("2026-12-16")
    b.iloc[3] = float("nan")
    p = fni.build_payload(b, _daily([("2026-12-15", 1.0)]), today=date(2026, 12, 17))
    assert len(p["bars"]) == 65


def test_fetch_errors_still_write_file_and_exit_zero(monkeypatch, tmp_path):
    calls = []

    def boom(*a, **k):
        calls.append(1)
        raise RuntimeError("network")

    monkeypatch.setattr(fni, "download", boom)
    monkeypatch.setattr(fni.time, "sleep", lambda s: None)
    out = tmp_path / "nikkei_intraday.json"
    assert fni.main(["--out", str(out), "--today", "2026-12-17"]) == 0
    d = json.loads(out.read_text(encoding="utf-8"))
    assert d["status"] == "ERROR" and "network" in d["error"] and len(calls) == 2
    assert d["fetched_at"]
