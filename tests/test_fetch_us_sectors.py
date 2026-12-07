"""fetch_us_sectors の騰落計算（ネットワークなし）。"""
import pandas as pd

import fetch_us_sectors as fu


def _df(closes):
    idx = pd.to_datetime(["2026-12-03", "2026-12-04", "2026-12-07"][-len(closes):])
    cols = pd.MultiIndex.from_product([["SMH"], ["Close"]])
    return pd.DataFrame([[c] for c in closes], index=idx, columns=cols)


def test_change_from_last_two_closes():
    r = fu.last_two_closes(_df([100.0, 104.0]), "SMH")
    assert r["status"] == "OK" and r["change_pct"] == 4.0 and r["data_date"] == "2026-12-07"


def test_missing_data_does_not_raise():
    assert fu.last_two_closes(_df([100.0]), "SMH")["status"] == "NO_DATA"
    assert fu.last_two_closes(_df([100.0, 101.0]), "XLK")["status"] == "ERROR"
