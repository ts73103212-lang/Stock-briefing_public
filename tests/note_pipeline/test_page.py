import json
from pathlib import Path

from note_pipeline import archive, page

FIX = Path(__file__).parent / "fixtures"


def load(name):
    return json.loads((FIX / name).read_text(encoding="utf-8"))


def names(day, mode):
    return page.image_names(day, mode)


def test_daily_renders_three_cards_and_index():
    day = load("daily_sample.json")
    html = page.render_daily(day, names(day, "daily"), "")
    for i in (1, 2, 3):
        assert f'id="a20261104-{i}"' in html
        assert f'href="#a20261104-{i}"' in html
    assert 'src="img/2026-11-04/a1_fig1.jpg"' in html
    assert 'src="img/2026-11-04/a2_header.jpg"' in html
    assert "選外ダミーA" in html and "材料が裏付けできない" in html
    assert "ダミーの注記" in html


def test_daily_with_one_article():
    day = load("daily_sample.json")
    day["articles"] = day["articles"][:1]
    html = page.render_daily(day, names(day, "daily"), "")
    assert html.count('class="card"') == 1
    assert html.count('class="toc-item"') == 1
    assert "1本" in html


def test_titles_escaped():
    day = load("daily_sample.json")
    day["articles"][0]["titles"][0] = 'A<b>&"'
    day["articles"][0]["xposts"][0] = "<script>x</script>"
    html = page.render_daily(day, names(day, "daily"), "")
    assert "A&lt;b&gt;&amp;&quot;" in html
    assert "<script>x</script>" not in html
    assert "<b>ダミーの強調</b>" in html  # 本文 HTML はそのまま


def test_fig_marker_replaced():
    day = load("daily_sample.json")
    html = page.render_daily(day, names(day, "daily"), "")
    assert "<!--fig:" not in html
    assert "［図①：ダミー指標］" in html


def test_paid_has_paywall_and_disclaimer_kept():
    day = load("paid_sample.json")
    html = page.render_paid(day, names(day, "paid"))
    assert 'class="paywall"' in html
    assert "🐾投資判断はご自身で🐾" in html
    d = day["date"]
    assert f'src="img/{d}/header.jpg"' in html and f'src="img/{d}/fig2.jpg"' in html
    assert "300円（案）" in html


def test_paid_page_keeps_past_days_as_tabs():
    day = load("paid_sample.json")
    d = day["date"]
    first = page.render_paid(day, names(day, "paid"))
    assert f'data-day-tab="{d}"' in first and f'id="body{d.replace("-", "")}-' in first
    from datetime import date, timedelta
    nxt = (date.fromisoformat(d) + timedelta(days=1)).isoformat()
    day2 = dict(day, date=nxt)
    day2["articles"] = [dict(day["articles"][0], titles=["翌日の有料記事", "b", "c"])]
    html = page.render_paid(day2, names(day2, "paid"), past_days=archive.parse_days(first))
    assert html.index(f'data-day-tab="{nxt}"') < html.index(f'data-day-tab="{d}"')
    assert f'id="d-{d}" data-day="{d}" hidden' in html
    assert "翌日の有料記事" in html and html.count('class="paywall"') == 2


def test_paid_page_keeps_seven_days():
    day = load("paid_sample.json")
    from datetime import date, timedelta
    old = (date.fromisoformat(day["date"]) - timedelta(days=7)).isoformat()
    html = page.render_paid(day, names(day, "paid"), past_days={old: "<p>old</p>"})
    assert f'data-day-tab="{old}"' not in html


def test_empty_paid_page():
    html = page.render_paid_archive({})
    assert "まだ記事はありません" in html and "role=\"tab\"" not in html


def test_no_bulk_download():
    for f, mode in (("daily_sample.json", "daily"), ("paid_sample.json", "paid")):
        day = load(f)
        html = page.render(day, mode, names(day, mode), "")
        assert "一括ダウンロード" not in html
        assert "download" not in html.lower()


def test_history_meta_embedded():
    day = load("daily_sample.json")
    html = page.render_daily(day, names(day, "daily"), '<meta name="note-pipeline:history" content="{}">')
    assert 'name="note-pipeline:history"' in html.split("</head>")[0]


def test_header_proposal_panel_escaped():
    day = load("daily_sample.json")
    day["articles"][0]["header_proposal"] = {"concept": "構図<案>", "prompt": 'prompt "x" & y'}
    html = page.render_daily(day, names(day, "daily"), "")
    assert "見出し画像の提案" in html
    assert "構図&lt;案&gt;" in html and "prompt &quot;x&quot; &amp; y" in html
    assert html.count("見出し画像の提案") == 1


def test_section_dividers_before_each_h2():
    a = {"id": "1", "body_html": "<p>はじめに</p><h2>1. A</h2><p>a</p><h2>2. B</h2><p>b</p>", "figures": []}
    html = page.body_with_figures(a, {"figs": []})
    assert html.count("<hr>") == 2
    assert html.index("<hr>") < html.index("<h2>1. A</h2>")


def test_no_leading_divider_when_body_starts_with_h2():
    a = {"id": "1", "body_html": "<h2>1. A</h2><p>a</p>", "figures": []}
    assert "<hr>" not in page.body_with_figures(a, {"figs": []})


# --- 冒頭マンガ（設計書 2026-11-29 §7.4） ---
def _with_manga(src_dir=None):
    day = load("daily_sample.json")
    srcs = [str(Path(src_dir or "/x") / f"manga{k}.jpg") for k in (1, 2, 3)]
    day["articles"][0]["manga"] = {"lead": "まずは6コマで要点をどうぞ🐾", "src": srcs,
                                   "alt": ["漫画 1〜2コマ目", "漫画 3〜4コマ目", "漫画 5〜6コマ目"]}
    return day


def test_daily_manga_names():
    day = _with_manga()
    n = names(day, "daily")
    assert n["1"]["manga"] == [f"2026-11-04/a1_manga{k}.jpg" for k in (1, 2, 3)]
    assert n["2"]["manga"] == []


def test_paid_manga_names():
    day = load("paid_sample.json")
    day["articles"][0]["manga"] = {"lead": "まずは8コマで", "src": ["/x/manga1.jpg"], "alt": ["漫画 1〜2コマ目"]}
    assert names(day, "paid")[day["articles"][0]["id"]]["manga"] == [f"{day['date']}/manga1.jpg"]


def test_manga_at_top_of_article():
    day = _with_manga()
    html = page.render(day, "daily", names(day, "daily"))
    body = html.split('id="body', 1)[1]
    assert body.index("まずは6コマで要点をどうぞ🐾") < body.index('class="manga"') < body.index("<h2")
    assert 'src="img/2026-11-04/a1_manga1.jpg"' in html and 'alt="漫画 3〜4コマ目"' in html


def test_article_without_manga_unchanged():
    day = load("daily_sample.json")
    html = page.render(day, "daily", names(day, "daily"))
    assert 'class="manga"' not in html


def test_manga_log_is_shown_outside_the_copied_body():
    day = _with_manga()
    day["articles"][0]["manga_log"] = {
        "adopted": True, "expected": {"model": "gpt-6.3-astra", "reasoning_effort": "medium"},
        "runs": [{"run_id": "r1", "finished_at": "2026-12-17T16:40:00+09:00", "ok": [1, 2], "failed": [3], "secs": 140,
                  "auth": "ok"}],
        "panels": [{"n": 1, "run_id": "r1", "model": "gpt-6.3-astra", "reasoning_effort": "medium", "secs": 70,
                    "images": 1}],
        "redraws": 1, "redrawn": [3], "warnings": [], "mask": True, "alerts": ["r1 で失敗したコマ：3"]}
    html = page.render(day, "daily", names(day, "daily"))
    assert "漫画の制作メモ（採用・描き直し1回（3コマ）・要確認 1件）" in html
    assert "<details class=\"panel manga-log\" open>" in html and "gpt-6.3-astra・medium" in html
    body = html.split('id="body', 1)[1].split("</article>", 1)[0]
    assert "制作メモ" not in body           # 本文コピーに入らない
    assert "漫画の制作メモ" not in page.render(load("daily_sample.json"), "daily", names(load("daily_sample.json"), "daily"))
