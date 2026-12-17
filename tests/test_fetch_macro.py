"""fetch_macro.py: KOSPI・ビットコインの追加と、任意項目の失敗で全体を止めないこと。"""
import json
import os

import pytest

import fetch_macro as fm


def test_kospi_and_bitcoin_are_fetched():
    assert fm.SYMBOLS["韓国KOSPI"] == "^KS11"
    assert fm.SYMBOLS["ビットコイン"] == "BTC-USD"
    assert {"韓国KOSPI", "ビットコイン"} <= fm.OPTIONAL
    for name in ("韓国KOSPI", "ビットコイン"):
        assert fm.COMMENTS[name]


def _fake(failing):
    def fetch(name, ticker):
        row = {"name": name, "ticker": ticker, "close": 1.0, "prev_close": 1.0,
               "change_pct": 0.0, "data_date": None, "source": "fast_info",
               "comment": "", "status": "OK"}
        if name in failing:
            row.update(close=None, prev_close=None, change_pct=None, source=None,
                       status="NO_DATA")
        return row
    return fetch


def _run(monkeypatch, tmp_path, failing):
    monkeypatch.chdir(tmp_path)
    monkeypatch.setattr(fm, "fetch_symbol", _fake(failing))
    with pytest.raises(SystemExit) as e:
        fm.main()
    out = json.loads((tmp_path / "macro_result.json").read_text(encoding="utf-8"))
    return e.value.code, out


def test_optional_failure_does_not_fail_the_run(monkeypatch, tmp_path):
    code, out = _run(monkeypatch, tmp_path, {"韓国KOSPI", "ビットコイン"})
    assert code == 0
    assert out["status"].startswith("PARTIAL_ERROR")
    names = [r["name"] for r in out["macro"]]
    assert "韓国KOSPI" in names and "ビットコイン" in names


def test_required_failure_still_fails(monkeypatch, tmp_path):
    code, _ = _run(monkeypatch, tmp_path, {"日経225"})
    assert code == 1


def test_all_ok(monkeypatch, tmp_path):
    code, out = _run(monkeypatch, tmp_path, set())
    assert code == 0 and out["status"] == "OK"
