"""手順書の時刻と参照先が食い違わないことを確かめる（設計書 2026-11-29 §6）。"""
from pathlib import Path

REPO = Path(__file__).resolve().parents[1]  # パスはすべて REPO 起点にする


def _t(rel):
    return (REPO / rel).read_text(encoding="utf-8")


def test_evening_manga_starts_at_2005():
    # ネタ選び（締切20:00）を読むため、制作は20:05開始（2026-11-27 ネタ選び設計書）
    t = _t("docs/manga/evening-task-prompt.md")
    assert "平日 20:05 JST" in t and "21:35 で打ち切り" in t and "22:00" in t
    assert "17:45" not in t and "18:00 JST" not in t and "-ge 2135" in t and "-ge 900" in t


def test_morning_manga_design_uses_new_times():
    t = _t("docs/superpowers/specs/2026-11-23-morning-manga-design.md")
    assert "18:00  夕方の漫画タスク" in t and "19:45 までに" in t and "17:45  夕方" not in t


def test_daily_prompt_has_manga_phase_and_deadlines():
    t = _t("docs/note-pipeline/daily-task-prompt.md")
    # 2026-12-02：漫画の描き直しを増やすため、打ち切り 17:40→18:00、通知 17:50→18:10
    # 2026-12-17：選んだ通常記事すべてに漫画を付けるため、打ち切り 18:00→18:30、通知 18:10→18:40
    assert "docs/manga/note-manga-phase.md" in t and "18:30 で打ち切り" in t and "〜18:40" in t
    assert "17:40" not in t and "17:50" not in t
    assert "18:00 で打ち切り" not in t and "〜18:10" not in t and "18:10 JST までに通知" not in t
    assert "17:30 JST までに通知" not in t


def test_weekly_prompt_references_manga_phase():
    assert "docs/manga/note-manga-phase.md" in _t("docs/note-pipeline/weekly-paid-prompt.md")


def test_agent_files_exist():
    assert (REPO / ".claude/agents/note-manga.md").exists()
    pm = _t(".claude/agents/note-pm.md")
    assert "漫画レビュー" in pm and '"manga": 6' in pm and '"manga": 8' in pm


def test_manga_phase_waits_on_note_path():
    t = _t("docs/manga/note-manga-phase.md")
    assert "manga/note/" in t and "compose_note" in t and "18:30" in t


def test_kuro_in_evening_cast():
    assert "`kuro`" in _t("docs/manga/evening-task-prompt.md")


def test_kuro_guarded_until_sheet_exists():
    """設定画（kuro_sheet.png）が置かれる前に main に入っても、クロを使わないようにしておく（レビュー指摘3）。"""
    for rel in ("docs/manga/evening-task-prompt.md", ".claude/agents/note-manga.md"):
        assert "kuro_sheet.png` が無ければ" in _t(rel), rel


def test_daily_long_article_has_manga_and_2000_deadline():
    # 2026-11-30 ユーザー判断：日次の長文にも漫画を付け、締切は 20:00
    t = _t("docs/note-pipeline/daily-task-prompt.md")
    phase9 = t.split("## フェーズ9")[1].split("## 失敗時の動き")[0]
    assert "冒頭マンガは付けない" not in phase9 and "8コマ" in phase9 and "`long`" in phase9
    assert "20:30" in phase9 and "20:20" in phase9 and "19:30" not in phase9 and "20:00 JST" not in phase9


def test_manga_phase_pins_track_and_aspect():
    assert "--track note --aspect wide" in _t("docs/manga/note-manga-phase.md")


def test_manga_phase_uses_slots_and_rechecks():
    t = _t("docs/manga/note-manga-phase.md")
    assert '"slot"' in t and "manga/note/$D/$SLOT" in t and "--strip-components=4" in t
    assert "`1830`" in t and "`2020`" in t      # 日次・日次の長文の打ち切り（日次は 2026-12-17 に 18:30 へ延長）
    assert "`1800`" not in t and "LIMIT=1800" not in t
    assert "cancelled" in t                     # 待ち行列で取り消された依頼を出し直す
    assert "PM が `script.json` を直したら" in t  # PM の修正後に検証をかけ直す


def test_evening_manga_handles_cancelled_run():
    assert "cancelled" in _t("docs/manga/evening-task-prompt.md")


def test_readme_and_examples_match_limits():
    assert "17:30" not in _t("docs/note-pipeline/README.md")
    assert "描き直し2）" not in _t("docs/note-pipeline/daily-task-prompt.md")
    assert "描き直し3）" not in _t("docs/note-pipeline/weekly-paid-prompt.md")


def test_note_manga_agent_has_relaxed_limits_and_no_emoji():
    t = _t(".claude/agents/note-manga.md")
    assert "1行18字" in t and "4行" in t and "100字" in t and "絵文字" in t and '"slot"' in t
    assert "1コマ合計100字" in _t(".claude/agents/note-pm.md")


def test_no_cutesy_sentence_endings():
    # 2026-11-30 ユーザー判断：先生の「ワン」、クロの「にゃ」はやめる（文字数を説明に使う）。朝マンガも同じ
    for rel in (".claude/agents/note-manga.md", "docs/manga/evening-task-prompt.md",
                "docs/superpowers/specs/2026-11-23-morning-manga-design.md",
                "docs/superpowers/specs/2026-11-29-note-manga-design.md"):
        t = _t(rel)
        assert "〜ワン" not in t and "ワン？" not in t and "…にゃ" not in t, rel


def test_note_manga_uses_spoken_numbers_not_cards():
    # 2026-12-10 ユーザー判断：カードは使わず数字はセリフで言い、要の数字だけ **…** で色付きの太字にする。
    # カードの場所を空けさせる指示が背景の途切れを生んでいたので、その指示も書かない。
    t = _t(".claude/agents/note-manga.md")
    assert "数字カードは使わない" in t and "`**…**`" in t and "何もない場所を空けさせる指示は書かない" in t
    assert "the right third of the panel is plain empty wall" not in t
    assert "`**…**`" in _t("docs/manga/note-manga-phase.md")


def test_common_prompts_state_relative_heights():
    for rel in ("docs/manga/prompt-common.md", "docs/manga/prompt-common-wide.md"):
        t = _t(rel)
        assert "slightly taller than Corgi Sensei" in t and "a little smaller than Corgi Sensei" in t, rel


def test_manga_docs_cover_setting_board_styles_and_warnings():
    m = _t(".claude/agents/note-manga.md")
    assert '"setting"' in m
    ph = _t("docs/manga/note-manga-phase.md")
    assert "warnings" in ph and "r4" in ph
    assert '"setting"' in _t("docs/manga/evening-task-prompt.md")


def test_render_dispatch_has_gh_api_fallback():
    # 2026-12-02：組み込みの GitHub MCP が使えないセッションでは gh api で依頼・確認する
    for rel in ("docs/manga/note-manga-phase.md", "docs/manga/evening-task-prompt.md"):
        t = _t(rel)
        assert "actions/workflows/manga_render.yml/dispatches" in t and "actions/workflows/manga_render.yml/runs" in t, rel


def test_manga_warnings_not_adopted_while_time_and_redraws_remain():
    # 2026-12-09 ユーザー判断：時間と描き直しの回数が残る間は warnings を残したまま採用しない。
    # 上限に来たら最後の組版を採用し、通知に「重なり残り」を書く。
    t = _t("docs/manga/note-manga-phase.md")
    assert "時間と描き直しの回数が残っている間は、`warnings` が1つでも残った漫画を採用してはいけない" in t
    assert "18:10" in t and "20:00" in t and "重なり残り：3,4コマ" in t
    assert "17:40" not in t
    assert "`warnings` は残ったまま採用してよい" not in t
    assert "重なり残り" in _t("docs/note-pipeline/daily-task-prompt.md")
    assert "重なり残り" in _t("docs/note-pipeline/weekly-paid-prompt.md")


def test_note_manga_bubbles_avoid_characters_not_background():
    # 2026-12-16：背景は上の端まで描かせ、吹き出しは人物だけを避ける（背景には重なってよい）
    wide = _t("docs/manga/prompt-common-wide.md")
    assert "simple background for speech bubbles" not in wide and "plain background" not in wide
    assert "continues naturally up to the top edge" in wide
    ph = _t("docs/manga/note-manga-phase.md")
    assert "figure_mask" in ph and '"mask"' in ph and "as plain background" not in ph
    assert "onnxruntime" in _t("requirements-note.txt")


def test_render_settings_are_recorded_and_checked_daily():
    # 2026-12-17：コマの絵のモデル・推論の強さを request.py の IMAGE_DEFAULTS で決め、実際の値・秒数を
    # manga.json の "render" に残して毎日点検する。戻すときは IMAGE_DEFAULTS の値を1つ戻す。
    ph = _t("docs/manga/note-manga-phase.md")
    assert "IMAGE_DEFAULTS" in ph and '"render"' in ph and "## 戻し方（描画の設定）" in ph
    assert "240秒" in ph and "20分" in ph and "27分" in ph
    assert "人物が小さく全身で" in ph and "背景が上の端まで描き込まれ" in ph and "前のコマと同じ部屋" in ph
    agent = _t(".claude/agents/note-manga.md")
    assert '`"reasoning_effort"`' in agent and "IMAGE_DEFAULTS" in agent
    assert "描画：遅い" in _t("docs/note-pipeline/daily-task-prompt.md")
    rq = _t("manga_pipeline/request.py")
    assert "IMAGE_DEFAULTS" in rq


def test_render_memo_on_delivery_page_and_medium_default():
    # 2026-12-17 ユーザー判断：note の描画は Astra 6.3 Medium。描き直し・失敗の記録は納品ページの制作メモに出す。
    ph = _t("docs/manga/note-manga-phase.md")
    assert "2026-12-17 から `gpt-6.3-astra`・推論の強さ `medium`" in ph
    assert "漫画の制作メモ" in ph and "runs.jsonl" in ph and "`$A/panels/` は消さない" in ph
    assert '"reasoning_effort": "medium"' in _t("manga_pipeline/request.py")


def test_nikkei_forecast_docs_match_program():
    """日経の値動き予想: 書式シート・手順書がプログラムの設定・コマンドと食い違わない（設計書 2026-12-17）。"""
    import nikkei_forecast as nf
    readme = _t("docs/nikkei-forecast/README.md")
    prompt = _t("docs/nikkei-forecast/forecaster-prompt.md")
    snippet = _t("docs/nikkei-forecast/routine-snippet.md")
    assert f"±{nf.STYLE['band_pct']:g}%" in readme and nf.STYLE["c_band"] in readme and nf.STYLE["c_alt"] in readme
    assert f"幅 {nf.STYLE['width_px']}px" in readme
    for cmd in ("review --memo", "review-html --out", "forecast --spec"):
        assert f"nikkei_forecast.py {cmd}" in prompt
    for f in ("forecast_normal.png", "forecast_alt.png", "review_normal_2026-12-17.png", "review_big_miss.png"):
        assert f in readme and (REPO / "assets/nikkei_forecast" / f).exists()
    for f in ("forecast_normal.json", "forecast_alt.json"):
        nf.validate(__import__("json").loads(_t(f"docs/nikkei-forecast/examples/{f}")))
    assert "{{chart:nk_review}}" in readme and "{{chart:nk_forecast}}" in readme
    assert "8分" in prompt and "8分" in snippet and "opus" in snippet
    assert "nk_review.png" in _t("docs/briefing-charts.md")
    wf = _t(".github/workflows/Fetch_morning_r2.yml")
    assert "python fetch_nikkei_intraday.py" in wf and "git add nikkei_intraday.json" in wf


def test_daily_manga_on_every_selected_article():
    """2026-12-17 ユーザー判断：日次は、ユーザーが選んだ通常記事すべてに6コマの漫画を付ける（1本目だけではない）。
    描画は1本ずつ順番なので、打ち切りを 18:30（新しい描き直しは 18:10 まで）、通知を 18:40（18:45 を超えない）に延ばす。
    ナレーション枠（下部の細長い枠）は人物の足などに掛かってもよい（直さない・描き直さない）。"""
    t = _t("docs/note-pipeline/daily-task-prompt.md")
    assert "選ばれた通常記事すべて" in t and '"manga": 6' in t
    assert '最初の記事（`id: "1"`）にだけ' not in t and "記事（1本）" not in t
    assert "18:45 を超えない" in t and "18:15 を超えない" not in t
    ph = _t("docs/manga/note-manga-phase.md")
    assert "通常記事の1本目" not in ph and "SLOT=a1;" not in ph
    assert "全記事の `r1` を先に出す" in ph
    assert "ナレーション枠" in ph and "掛かってもよい" in ph
    assert "1本目" not in _t(".claude/agents/note-pm.md").split("冒頭マンガ：")[1].split("\n")[0]
    readme = _t("docs/note-pipeline/README.md")
    assert "18:40" in readme and "18:10" not in readme and "選んだ通常記事すべて" in readme
    spec = _t("docs/superpowers/specs/2026-11-29-note-manga-design.md")
    assert "2026-12-17" in spec and "選んだ通常記事すべて" in spec


import re
MM_AGENTS = ["mm-reader", "mm-market", "mm-stock-checker", "mm-watchlist", "mm-analyst", "mm-pm"]


def test_mailmag_deadlines_are_relative_to_start():
    files = ["docs/mailmag-team/README.md", "docs/mailmag-team/orchestrator-prompt.md"] + \
            [f".claude/agents/{a}.md" for a in MM_AGENTS]
    for rel in files:
        assert not re.search(r"\b[78]:\d\d", _t(rel)), f"{rel} に固定の時刻が残っている"
    o = _t("docs/mailmag-team/orchestrator-prompt.md")
    assert "T0=$(date +%s)" in o and "T0+33分" in o and "T0+45分" in o and "timeline.txt" in o
    for a in MM_AGENTS:
        assert "進行役から渡される締切" in _t(f".claude/agents/{a}.md"), a


def test_output_format_weekend_ab_blocks():
    t = _t("docs/mailmag-team/output-format.md")
    for s in ("A プライム10選", "B グロース／スタンダード10選", "当チームの発掘枠・新天地さんの見立てではありません",
              "テーマ連動6", "発掘4", "メルマガ言及", "◎/○/発掘", "A上位5＋B上位5",
              "空き", "プライムで埋めない", "★3", "逆指値", "安全チェック", "増資", "継続企業", "Aブロックだけ"):
        assert s in t, s
    assert "（プライム10・グロース10）" not in t


def test_reader_market_and_prep_for_growth_slot():
    r = _t(".claude/agents/mm-reader.md")
    for s in ("WORK/themes.md", "株探のテーマ名", "関連する技術・キーワード", "3〜5", "市場区分", "jpx_universe.json", "不明"):
        assert s in r, s
    m = _t(".claude/agents/mm-market.md")
    for s in ("グロース市場の地合い", "2516", "ラッセル2000", "取得不可"):
        assert s in m, s
    o = _t("docs/mailmag-team/orchestrator-prompt.md")
    assert "requests openpyxl" in o and "fetch_growth_scan.py scan --out-dir $WORK/growth" in o


def test_growth_scout_agent_and_phase_1_5():
    a = _t(".claude/agents/mm-growth-scout.md")
    assert a.startswith("---") and "name: mm-growth-scout" in a and "model: sonnet" in a
    for s in ("進行役から渡される締切", "WORK/themes.md", "growth_scan.json", "jpx_universe.json",
              "https://kabutan.jp/themes/?theme=", "fetch_growth_scan.py scan --out-dir", "--codes",
              "テーマ連動", "発掘", "15銘柄", "WORK/growth.md", "chart_spec_growth.json", "安全チェック", "8分以内"):
        assert s in a, s
    o = _t("docs/mailmag-team/orchestrator-prompt.md")
    for s in ("フェーズ1.5", "mm-growth-scout", "T0+13〜21分", "fetch_growth_scan.py merge-spec", "chart_spec_growth.json"):
        assert s in o, s


def test_analyst_and_pm_weekend_ab_rules():
    a = _t(".claude/agents/mm-analyst.md")
    for s in ("WORK/growth.md", "A プライム10選", "B グロース／スタンダード10選", "メルマガの裏付けは要らない",
              "プライムで埋めない", "空き", "A上位5＋B上位5", "★3"):
        assert s in a, s
    p = _t(".claude/agents/mm-pm.md")
    for s in ("A10・B10", "空き", "市場区分", "安全チェック", "当チームの独自提案", "Aブロックだけ", "A5＋B5", "★3"):
        assert s in p, s


def test_mailmag_readme_lists_growth_scout_and_scan():
    t = _t("docs/mailmag-team/README.md")
    for s in ("mm-growth-scout", "fetch_growth_scan.py", "フェーズ1.5", "T0+45分", "T0+33分", "テーマ連動6"):
        assert s in t, s
    for a in MM_AGENTS + ["mm-growth-scout"]:
        assert (REPO / f".claude/agents/{a}.md").exists(), a


def test_briefing_docs_avoid_advice_words():
    """投資助言と受け取られないよう、朝ブリーフィングの手順書で売買を勧める見出しを使わない（2026-12-20）。"""
    t = _t("docs/briefing-charts.md")
    assert "════" not in t and "【注目理由】" in t
    assert "3/4で絶対的" not in _t("docs/nikkei-forecast/routine-snippet.md")  # ルールの文に「絶対的」を使わない


def test_mailmag_orchestrator_must_spawn_subagents():
    # 2026-12-22 の実行で、進行役が開始0分で「時間の都合」と判断し、担当を1体も起動せずに単独で送った
    o = _t("docs/mailmag-team/orchestrator-prompt.md")
    for s in ("必ず起動する", "時間を理由に省かない", "進行役が自分で読解・分析・執筆してはいけない",
              "単独で作ってよいのは", "【単独作成】", "送信前の確認", "reading.md", "checks_", "review.md"):
        assert s in o, s
    assert "使えればそれを使い" not in o
