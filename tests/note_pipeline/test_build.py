import json
from pathlib import Path

from PIL import Image

from note_pipeline import build, history

FIX = Path(__file__).parent / "fixtures"


def _daily_with_proposals() -> dict:
    day = json.loads((FIX / "daily_sample.json").read_text(encoding="utf-8"))
    for a in day["articles"]:
        a["header_proposal"] = {"concept": "狙い", "prompt": "note記事の見出し画像を3パターン作ってください。"}
    return day


def _write(tmp_path, day) -> Path:
    inp = tmp_path / "day.json"
    inp.write_text(json.dumps(day, ensure_ascii=False), encoding="utf-8")
    return inp


def test_build_writes_index_and_images(tmp_path):
    rc = build.main(["--input", str(_write(tmp_path, _daily_with_proposals())), "--out", str(tmp_path / "o")])
    tmp_path = tmp_path / "o"
    assert rc == 0
    assert (tmp_path / "index.html").exists()
    imgs = sorted(p.relative_to(tmp_path / "img").as_posix() for p in (tmp_path / "img").rglob("*.jpg"))
    assert imgs == sorted([f"2026-11-04/a{i}_{n}.jpg" for i in (1, 2, 3) for n in ("header", "fig1", "fig2")])
    manifest = json.loads((tmp_path / "img_manifest.json").read_text(encoding="utf-8"))
    assert manifest["publish"] == ["img/" + p for p in imgs] == manifest["referenced"]
    for p in (tmp_path / "img").rglob("*.jpg"):
        assert p.stat().st_size <= 250_000, p
        assert Image.open(p).format == "JPEG"


def test_build_paid_mode(tmp_path):
    day = json.loads((FIX / "paid_sample.json").read_text(encoding="utf-8"))
    day["articles"][0]["header_proposal"] = {"concept": "狙い", "prompt": "3パターン作ってください。"}
    rc = build.main(["--input", str(_write(tmp_path, day)), "--out", str(tmp_path / "o"), "--mode", "paid"])
    tmp_path = tmp_path / "o"
    assert rc == 0
    imgs = sorted(p.relative_to(tmp_path / "img").as_posix() for p in (tmp_path / "img").rglob("*.jpg"))
    assert imgs == [f"{day['date']}/{n}.jpg" for n in ("fig1", "fig2", "header")]


def test_build_paid_keeps_past_days(tmp_path):
    day = json.loads((FIX / "paid_sample.json").read_text(encoding="utf-8"))
    day["articles"][0]["header_proposal"] = {"concept": "狙い", "prompt": "3パターン作ってください。"}
    build.main(["--input", str(_write(tmp_path, day)), "--out", str(tmp_path / "p1"), "--mode", "paid"])
    d1 = day["date"]
    day["date"] = "2026-11-08"
    day["articles"][0]["titles"][0] = "次の有料記事"
    assert build.main(["--input", str(_write(tmp_path, day)), "--out", str(tmp_path / "p2"), "--mode", "paid",
                       "--prev-page", str(tmp_path / "p1" / "index.html")]) == 0
    html = (tmp_path / "p2" / "index.html").read_text(encoding="utf-8")
    assert 'data-day-tab="2026-11-08"' in html and f'data-day-tab="{d1}"' in html
    manifest = json.loads((tmp_path / "p2" / "img_manifest.json").read_text(encoding="utf-8"))
    assert all(p.startswith("img/2026-11-08/") for p in manifest["publish"])
    assert f"img/{d1}/header.jpg" in manifest["referenced"]


def test_build_paid_missing_header_proposal_warns(tmp_path, capsys):
    rc = build.main(["--input", str(FIX / "paid_sample.json"), "--out", str(tmp_path), "--mode", "paid"])
    assert rc == 2
    assert "見出し画像の提案" in capsys.readouterr().err


def test_build_keeps_past_days_as_tabs(tmp_path):
    build.main(["--input", str(_write(tmp_path, _daily_with_proposals())), "--out", str(tmp_path / "d1")])
    second = _daily_with_proposals()
    second["date"] = "2026-11-05"
    second["articles"] = second["articles"][:1]
    second["articles"][0]["titles"][0] = "翌日の記事"
    assert build.main(["--input", str(_write(tmp_path, second)), "--out", str(tmp_path / "d2"),
                       "--prev-page", str(tmp_path / "d1" / "index.html")]) == 0
    html = (tmp_path / "d2" / "index.html").read_text(encoding="utf-8")
    assert html.index('data-day-tab="2026-11-05"') < html.index('data-day-tab="2026-11-04"')
    assert 'id="d-2026-11-04" data-day="2026-11-04" hidden' in html
    assert "翌日の記事" in html and 'id="a20261104-3"' in html
    manifest = json.loads((tmp_path / "d2" / "img_manifest.json").read_text(encoding="utf-8"))
    assert manifest["publish"] and all(p.startswith("img/2026-11-05/") for p in manifest["publish"])
    assert "img/2026-11-04/a3_header.jpg" in manifest["referenced"]


def test_build_lint_exit_code(tmp_path, capsys):
    day = _daily_with_proposals()
    day["articles"][0]["body_html"] += "<p>今が買い場です。</p>"
    inp = tmp_path / "day.json"
    inp.write_text(json.dumps(day, ensure_ascii=False), encoding="utf-8")
    rc = build.main(["--input", str(inp), "--out", str(tmp_path / "out")])
    assert rc == 2
    assert "買い場" in capsys.readouterr().err
    assert (tmp_path / "out" / "index.html").exists()


def test_build_missing_disclaimer_warns(tmp_path, capsys):
    day = _daily_with_proposals()
    day["articles"][1]["body_html"] = "<p>免責なし</p>"
    day["articles"][1]["figures"] = []
    inp = tmp_path / "day.json"
    inp.write_text(json.dumps(day, ensure_ascii=False), encoding="utf-8")
    assert build.main(["--input", str(inp), "--out", str(tmp_path / "out")]) == 2
    assert "免責文" in capsys.readouterr().err


def test_build_missing_header_proposal_warns(tmp_path, capsys):
    day = _daily_with_proposals()
    del day["articles"][0]["header_proposal"]
    inp = tmp_path / "day.json"
    inp.write_text(json.dumps(day, ensure_ascii=False), encoding="utf-8")
    assert build.main(["--input", str(inp), "--out", str(tmp_path / "out")]) == 2
    assert "見出し画像の提案" in capsys.readouterr().err


def test_history_carried(tmp_path):
    prev = tmp_path / "prev.html"
    prev.write_text(f"<html><head>{history.meta_tag({'2026-11-02': ['9999'], '2026-10-01': ['0000']})}</head></html>",
                    encoding="utf-8")
    out = tmp_path / "out"
    assert build.main(["--input", str(_write(tmp_path, _daily_with_proposals())), "--out", str(out), "--prev-page", str(prev)]) == 0
    h = history.parse_history((out / "index.html").read_text(encoding="utf-8"))
    assert h == {"2026-11-02": ["9999"], "2026-11-04": ["1111", "2222"]}


def test_digest_embedded_and_carried(tmp_path):
    prev = tmp_path / "prev.html"
    prev.write_text("<html><head>" + history.meta_tag(
        {"2026-11-03": [{"kind": "theme", "title": "前日", "summary": ""}]}, name=history.DIGEST_META)
        + "</head></html>", encoding="utf-8")
    out = tmp_path / "out"
    build.main(["--input", str(FIX / "daily_sample.json"), "--out", str(out), "--prev-page", str(prev)])
    dig = history.parse_meta((out / "index.html").read_text(encoding="utf-8"), history.DIGEST_META)
    assert dig["2026-11-03"][0]["title"] == "前日"
    assert [d["title"] for d in dig["2026-11-04"]] == ["ダミータイトル1-案1", "ダミータイトル2-案1", "ダミータイトル3-案1"]


def test_build_copies_manga_images(tmp_path):
    src = tmp_path / "m"
    src.mkdir()
    for k in (1, 2, 3):
        Image.new("RGB", (40, 46), "white").save(src / f"manga{k}.jpg")
    day = _daily_with_proposals()
    day["articles"][0]["manga"] = {"lead": "まずは6コマで要点をどうぞ🐾",
                                   "src": [str(src / f"manga{k}.jpg") for k in (1, 2, 3)],
                                   "alt": ["漫画 1〜2コマ目", "漫画 3〜4コマ目", "漫画 5〜6コマ目"]}
    build.build(day, tmp_path / "out", "daily")
    m = json.loads((tmp_path / "out/img_manifest.json").read_text())
    for k in (1, 2, 3):
        assert f"img/2026-11-04/a1_manga{k}.jpg" in m["publish"]
        assert f"img/2026-11-04/a1_manga{k}.jpg" in m["referenced"]


def test_build_refuses_wrong_prev_page(tmp_path, capsys):
    build.main(["--input", str(_write(tmp_path, _daily_with_proposals())), "--out", str(tmp_path / "d1")])
    day = json.loads((FIX / "paid_sample.json").read_text(encoding="utf-8"))
    rc = build.main(["--input", str(_write(tmp_path, day)), "--out", str(tmp_path / "p"), "--mode", "paid",
                     "--prev-page", str(tmp_path / "d1" / "index.html")])
    assert rc == 1 and "日次" in capsys.readouterr().err
