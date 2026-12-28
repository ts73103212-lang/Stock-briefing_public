"""動画の台本の決まり（video_pipeline/rules.py）と、部品の一覧が食い違っていないかの確認。数字と会社名は架空"""
import copy
import importlib.util
import json
import re
import sys
from pathlib import Path

import pytest

V = Path(__file__).resolve().parents[2] / "video_pipeline"


def _load(name):
    spec = importlib.util.spec_from_file_location(name, V / f"{name}.py")
    m = importlib.util.module_from_spec(spec)
    sys.modules[name] = m
    spec.loader.exec_module(m)
    return m


rules = _load("rules")
OK = dict(
    size="v", open="クイズ", view="見方", bg="market",
    thumb=dict(text="年末は\n{強い}？", face="M.confused"), post=dict(title="26回を数えた"),
    scenes=[
        dict(pop=1, say=[{"M.wonder": "年末は、強いんですか？"}]),
        dict(fig=dict(type="bars", t="A社", items=[["A社", 11.9], ["B社", 4.2]], u="%"), say=[{"K.check": "A社は11.9%。"}]),
        dict(say=[{"D.hype": "じゃあ{上がる}っしょ！"}]),
        dict(say=[{"K.warn": "そうとは{限らない}よ。"}, {"F.think": "あなたは、どう見る？"}]),
        dict(look="end", kind="cards", say=[{"F.smile": "続きは、noteの記事で！"}]),
    ],
)


def spec(**kw):
    s = copy.deepcopy(OK)
    s.update(kw)
    return s


def with_line(who, text, at=0):
    s = copy.deepcopy(OK)
    s["scenes"][at]["say"] = [{who: text}]
    return s


def test_good_script_passes():
    e, w = rules.lint(OK)
    assert e == [] and w == []


@pytest.mark.parametrize("text", ["この株がおすすめ。", "いまが買い時だよ。", "続きは有料部分で。", "必ず上がるよ。", "目標株価は500円。", "口座開設はこちら。", "一緒に買いましょう。", "買っておこう。"])
def test_advice_and_ads_are_stopped(text):
    assert rules.lint(with_line("K.cool", text))[0]


@pytest.mark.parametrize("who,text", [("F.teach", "A社の株は、来週上がるよ。"), ("M.happy", "日経平均は戻りますね。"), ("K.cool", "相場は下がるはず。")])
def test_forecast_is_stopped(who, text):
    assert any("予想" in x for x in rules.lint(with_line(who, text))[0])


@pytest.mark.parametrize("text", ["A社の株は、12%上がった。", "上がるとは限らないよ。", "26回中17回は上がったんだ。"])
def test_facts_are_allowed(text):
    assert rules.lint(with_line("K.cool", text))[0] == []


def test_daisuke_must_be_corrected():
    s = copy.deepcopy(OK)
    s["scenes"][3]["say"] = [{"K.cool": "次の話だよ。"}, {"M.note": "わかりました。"}]
    assert any("正していない" in x for x in rules.lint(s)[0])


def test_must_end_with_guide_scene_and_known_parts():
    s = copy.deepcopy(OK)
    s["scenes"].pop()
    assert any("end" in x for x in rules.lint(s)[0])
    assert any("表情" in x for x in rules.lint(with_line("F.angry", "はい。"))[0])
    assert any("話者" in x for x in rules.lint(with_line("X", "はい。"))[0])
    assert rules.lint(spec(open="いつもの"))[0]


def test_numbers_must_be_in_article():
    art = "A社は11.9％上がり、B社は4.2％。26回を数えた。"
    assert rules.check_numbers(OK, art) == []
    assert ("図 bars", "4.2") in rules.check_numbers(OK, "A社は11.9％。26回。")
    s = with_line("K.cool", "売上は1,234億円。")
    assert ("せりふ", "1234") in rules.check_numbers(s, art)
    assert rules.check_numbers(s, art + "売上は１，２３４億円") == []


def test_similar_to_recent_video_is_reported():
    a = rules.shape(OK)
    assert rules.similar(OK, [a])
    b = dict(a, open="数字", end="crew", first="D", figs=["candle"], bg=["fab"])
    assert rules.similar(OK, [b]) == []


def test_docs_and_parts_agree():
    md = (V / "FIGS.md").read_text(encoding="utf-8")
    figs = set(re.findall(r"^FIG\.(\w+)=", (V / "figs.js").read_text(encoding="utf-8"), re.M))
    assert len(figs) >= 25
    row = " ".join(m for m in re.findall(r"^\| ([a-z][a-z /]*) \|", md, re.M))
    assert figs - set(re.findall(r"[a-z]+", row)) == set(), "FIGS.md に説明のない図"
    rig = json.loads((V / "rig.json").read_text(encoding="utf-8"))
    want = {f"{w}_{f}" for w, fs in rules.FACES.items() for f in fs}
    assert want == set(rig), "表情の一覧と rig.json が違う"
    for n in want:
        assert (V / "parts" / f"{n}.webp").exists(), n
    for w, fs in rules.FACES.items():
        line = next(x for x in md.splitlines() if x.startswith(f"| {w} "))
        assert all(f in line for f in fs)


def test_captions_fit_two_lines():
    pytest.importorskip("budoux")
    build = _load("build")
    text = "でも、海外勢は休み。人が減った市場は、{夜の商店街}みたいなものだよ。"
    pages = build.pages(text, 13.5)
    assert all(len(p.split("\n")) <= 2 for p, _ in pages)
    assert all(build.half(x) <= 14 for p, _ in pages for x in p.split("\n"))
    joined = "".join(p for p, _ in pages).replace("\n", "")
    drop = lambda s: re.sub(r"[、。{}]", "", s)
    assert drop(joined) == drop(text) and "{夜の商店街}" in joined


def test_quoted_and_plain_lines_read_the_same(tmp_path):
    yaml = pytest.importorskip("yaml")  # noqa: F841
    import build

    p = tmp_path / "a.yaml"
    p.write_text('scenes:\n- say:\n  - F.teach: ①{17回}。26回中: です\n  - F.teach: "①{17回}。26回中: です"\n', encoding="utf-8")
    a, b = build.load(str(p))["scenes"][0]["say"]
    assert a == b == {"F.teach": "①{17回}。26回中: です"}


def test_question_from_anyone_counts():
    s = spec()
    s["scenes"][-1]["say"] = [{"M.wonder": "あなたは、どちらを見る？"}, {"F.smile": "続きは、noteの記事で！"}]
    assert not [w for w in rules.lint(s)[1] if "問いかけ" in w]


def _paid_spec(line):
    return {"scenes": [{"say": [{"K.explain": line}]}]}


def test_words_only_behind_the_paid_line_are_listed():
    art = "無料の話。会社の利益は32%減りました。\n― ここから有料（noteの指定）―\n足りないのはアルファ樹脂で、作り手は甲乙化学です。42%不足します。"
    got = rules.check_paid(_paid_spec("足りないのはアルファ樹脂。甲乙化学が作り、{42%}不足"), art)
    assert {"アルファ", "甲乙化学", "42"} <= set(got)
    assert rules.check_paid(_paid_spec("会社の利益は{32%}減りました"), art) == []


def test_no_paid_line_means_nothing_to_list():
    assert rules.check_paid(_paid_spec("アルファ樹脂が不足"), "アルファ樹脂が不足。") == []


def _whole(end="くわしい表は、くわしくはnoteで！", **more):
    return {"size": "v", "open": "問い", "view": "x", "thumb": {"text": "題"}, "post": {"title": "題"}, "scenes": [
        {"say": [{"M.wonder": "どうして？"}]},
        {"say": [{"K.explain": "理由は1つだよ"}, {"F.teach": "あなたなら、どう見ますか？"}]},
        {"look": "end", "say": [{"F.smile": end}]}], **more}


def test_paid_word_is_refused_everywhere():
    assert not [e for e in rules.lint(_whole())[0] if "有料" in e]
    for more in ({"post": {"title": "題", "points": ["有料部分の話"]}}, {"post": {"title": "題", "ask": "有料でも読む？"}}, {"tag": "有料記事"}):
        assert [e for e in rules.lint(_whole(**more))[0] if "有料" in e], more
    assert not [e for e in rules.lint(_whole(view="有料の後半から目玉を1つ"))[0] if "有料" in e]


def test_ending_must_point_to_note():
    assert not [w for w in rules.lint(_whole())[1] if "note" in w]
    assert [w for w in rules.lint(_whole(end="また見てね！"))[1] if "note" in w]


def test_two_videos_on_the_same_day_are_compared():
    a = rules.shape(_whole())
    assert rules.similar(_whole(), [a], "同じ日の動画")[0].startswith("同じ日の動画と型が似ている")


def test_small_counts_are_checked_with_their_unit():
    art = "大きさの違う2つの箱が並んでいます。くじは9回。"
    assert ("せりふ", "3つの箱") in rules.check_numbers(_paid_spec("3つの箱を開けた答え"), art)
    assert rules.check_numbers(_paid_spec("2つの箱と、9回のくじ"), art) == []


def test_example_in_the_guide_can_be_read():
    yaml = pytest.importorskip("yaml")
    guide = (Path(rules.__file__).parent / "FIGS.md").read_text(encoding="utf-8")
    src = guide.split("```yaml\n")[1].split("```")[0]
    import build
    import tempfile, os
    with tempfile.NamedTemporaryFile("w", suffix=".yaml", delete=False, encoding="utf-8") as f:
        f.write(src)
    try:
        spec = build.load(f.name)
    finally:
        os.unlink(f.name)
    assert spec["scenes"][-1]["look"] == "end" and rules.lines(spec)
    assert not [e for e in rules.lint(spec)[0]]
