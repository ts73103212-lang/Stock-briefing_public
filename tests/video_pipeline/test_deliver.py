import sys
from pathlib import Path

B = Path(__file__).resolve().parents[2] / "video_pipeline"
sys.path.insert(0, str(B))

import article  # noqa: E402
import deliver  # noqa: E402

PAGE = """<h2 id="h">1. 見出し</h2><p id="t20990101-1-1">見本の&amp;題</p><img src="img/a1_header.jpg">
<article id="body20990101-1"><p>一段目<b>太字</b></p><figure><img src="img/a1_manga1.jpg"></figure><p>二段目</p></article>
<p id="t20990101-2-1">二つ目</p><article id="body20990101-2"><p>本文</p></article>"""


def test_articles_reads_title_and_text():
    a = article.articles(PAGE)
    assert [x[0] for x in a] == ["20990101-1", "20990101-2"]
    assert a[0][1] == "見本の&題"
    assert article.text(a[0][2]) == "一段目太字\n二段目"


def test_images_puts_header_first():
    a = article.articles(PAGE)
    assert article.images(a[0][2], PAGE, "20990101-1") == ["img/a1_header.jpg", "img/a1_manga1.jpg"]


def v(date, key="A1", **k):
    n = f"{date}-{key}"
    return dict(id=n, date=date, key=key, title="題", desc="説明", file=f"v/{n}.mp4", thumb=f"v/{n}.jpg", shape={"open": "問い", "figs": []}, **k)


def test_merge_keeps_recent_and_drops_old_files():
    prev = [v("2099-01-09"), v("2099-01-05")]
    out, gone = deliver.merge(prev, [v("2099-01-10")], "2099-01-10", 3)
    assert [x["date"] for x in out] == ["2099-01-10", "2099-01-09", "2099-01-05"]
    assert gone == ["v/2099-01-05-A1.mp4", "v/2099-01-05-A1.jpg"]
    assert "file" not in out[2] and out[2]["shape"]["open"] == "問い" and "desc" not in out[2]


def test_merge_does_not_delete_twice_and_forgets_after_a_month():
    old = {k: x for k, x in v("2099-01-05").items() if k in ("id", "date", "key", "title", "shape")}
    out, gone = deliver.merge([old, v("2098-12-01")], [v("2099-01-10")], "2099-01-10", 3)
    assert gone == ["v/2098-12-01-A1.mp4", "v/2098-12-01-A1.jpg"]
    assert [x["date"] for x in out] == ["2099-01-10", "2099-01-05"]


def test_merge_replaces_a_redo_of_the_same_video():
    out, gone = deliver.merge([v("2099-01-10", mb=9)], [v("2099-01-10", mb=5)], "2099-01-10", 3)
    assert len(out) == 1 and out[0]["mb"] == 5 and gone == []


def test_uploads_are_split_by_size_and_keep_order():
    size = {"a": 30e6, "a.jpg": 1e6, "b": 30e6, "b.jpg": 1e6, "c": 20e6}.get
    got = deliver.batches(["a", "a.jpg", "b", "b.jpg", "c"], limit=60e6, size=size)
    assert got == [["a", "a.jpg"], ["b", "b.jpg", "c"]]
    assert sum(got, []) == ["a", "a.jpg", "b", "b.jpg", "c"]


def test_page_total_stays_under_the_limit():
    """1日4本が続いても、ページ全体の上限（256MiB）を超えない。消すのは古い順"""
    page = []
    for d in range(10, 17):
        day = f"2099-01-{d}"
        new = [v(day, k, mb=29.9) for k in ("V1", "V2", "V3", "H1")]
        page, gone = deliver.merge(page, new, day, 3)
        kept = [x for x in page if x.get("file")]
        assert sum(deliver.weight(x) for x in kept) <= 256 * 2**20
        assert [x["id"] for x in kept[:4]] == [x["id"] for x in new]
        dates = [x["date"] for x in kept]
        assert dates == sorted(dates, reverse=True) and len(kept) >= min(8, 4 * (d - 9))
    assert not {f for x in page if x.get("file") for f in (x["file"], x["thumb"])} & set(gone)


def test_small_days_still_keep_three_days():
    page = []
    for d in range(10, 15):
        page, _ = deliver.merge(page, [v(f"2099-01-{d}", mb=28)], f"2099-01-{d}", 3)
    assert [x["date"] for x in page if x.get("file")] == ["2099-01-14", "2099-01-13", "2099-01-12"]
