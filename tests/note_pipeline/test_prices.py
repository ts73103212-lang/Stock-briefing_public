import json
from datetime import date, datetime, timedelta, timezone

from note_pipeline import prices

JST = timezone(timedelta(hours=9))


def _resp(days, closes):
    ts = [int(datetime.fromisoformat(d).replace(hour=15, tzinfo=JST).timestamp()) for d in days]
    return json.dumps({"chart": {"result": [{"timestamp": ts, "indicators": {"quote": [
        {"close": closes, "volume": [1000] * len(days)}]}}]}})


def test_collect_aligns_and_reports_missing():
    full = ["2026-11-04", "2026-11-05", "2026-11-06"]

    def get(url):
        if "8035.T" in url:
            return _resp(["2026-11-04", "2026-11-06"], [10.0, 12.0])  # 11/5 が欠けた
        return _resp(full, [100.0, None, 102.0])  # null の終値は捨てる

    out = prices.collect(["^N225", "8035.T"], date(2026, 11, 4), date(2026, 11, 6), get=get)
    assert out["dates"] == full
    assert out["series"]["8035.T"]["close"] == [10.0, None, 12.0]
    assert out["missing"] == {"^N225": ["2026-11-05"], "8035.T": ["2026-11-05"]}


def test_fetch_failure_is_empty(monkeypatch):
    monkeypatch.setattr(prices.time, "sleep", lambda s: None)
    assert prices.fetch_daily("X", date(2026, 1, 1), date(2026, 1, 9), get=lambda u: "<html>") == {}
