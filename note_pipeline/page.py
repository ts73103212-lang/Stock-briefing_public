"""納品ページ（非公開アーティファクト）の HTML を作る（設計書 §6）。

雛形は初回有料記事（中間選挙）の納品ページ。日次ページはその記事ブロックを
1〜3本並べ、冒頭に一覧、末尾に選外のネタ候補を置く。

記事 dict のキー:
  id, kind("theme"|"stock"|"paid"), label, titles[3], summary, header{title, lead},
  body_html（<!--fig:N--> で図の位置、<!--paywall--> で有料エリア境界）,
  figures[chart spec], xposts[2], sources[{label,url}], notes[str], codes[str]（注目銘柄のみ）
"""
from __future__ import annotations

import re
from datetime import date
from html import escape
from pathlib import Path

from . import archive
from .style import circled

TEMPLATES = Path(__file__).parent / "templates"
FONTS_LINK = ('<link rel="stylesheet" href="https://fonts.googleapis.com/css2?'
              'family=Noto+Sans+JP:wght@400;700&family=Noto+Serif+JP:wght@700&display=swap">')
KIND_LABEL = {"theme": "テーマ", "stock": "注目銘柄", "paid": "有料"}
_FIG_RE = re.compile(r"<!--\s*fig:(\d+)\s*-->")
_PAYWALL_RE = re.compile(r"<!--\s*paywall\s*-->")
PAYWALL_HTML = '<div class="paywall">― ここから有料（noteの「有料エリア指定」をこの位置に）―</div>'


def _e(s) -> str:
    return escape(str(s), quote=True)


def jp_date(iso: str) -> str:
    d = date.fromisoformat(iso)
    return f"{d.year}年{d.month}月{d.day}日"


def image_names(day: dict, mode: str) -> dict[str, dict]:
    """記事 id → {"header": ファイル名, "figs": [ファイル名…]}。

    過去の日もタブで残すため、日付のフォルダに分ける（日次 2026-11-25/a1_header.jpg、有料 2026-11-25/header.jpg）。"""
    out = {}
    for a in day["articles"]:
        prefix = f"{day['date']}/" if mode == "paid" else f"{day['date']}/a{a['id']}_"
        out[str(a["id"])] = {
            "header": f"{prefix}header.jpg",
            "figs": [f"{prefix}fig{n}.jpg" for n in range(1, len(a.get("figures", [])) + 1)],
            "manga": [f"{prefix}manga{k}.jpg" for k in range(1, len((a.get("manga") or {}).get("src", [])) + 1)],
        }
    return out


def body_with_figures(a: dict, names: dict) -> str:
    figs = a.get("figures", [])

    def fig(m: re.Match) -> str:
        n = int(m.group(1))
        if n < 1 or n > len(figs):
            return f"<p>［図{circled(n)}］</p>"
        f = figs[n - 1]
        alt = f"図{circled(n)}：{f.get('title', '')}"
        if f.get("alt"):
            alt += f"。{f['alt']}"
        return (f"<p>［図{circled(n)}：{_e(f.get('title', ''))}］</p>\n"
                f'<figure><img src="img/{names["figs"][n - 1]}" alt="{_e(alt)}" loading="lazy">'
                f"<figcaption>図{circled(n)}</figcaption></figure>")

    body = _PAYWALL_RE.sub(PAYWALL_HTML, _FIG_RE.sub(fig, a["body_html"]))
    return add_section_dividers(body)


_H2_RE = re.compile(r"(?=<h2[\s>])")


def add_section_dividers(body: str) -> str:
    """節（h2）の前に区切り線を入れる（2026-11-09 ユーザー指示）。本文の先頭が h2 のときは入れない。"""
    parts = _H2_RE.split(body)
    out = parts[0]
    for part in parts[1:]:
        out += ("<hr>\n" if out.strip() else "") + part
    return out


def _manga_block(a: dict, names: dict) -> str:
    """記事の冒頭マンガ（lead の1行＋画像）。本文コピーでは page.js が figure を除くので lead だけが残る。"""
    m = a.get("manga") or {}
    files = names.get("manga") or []
    if not m or not files:
        return ""
    alts = m.get("alt") or []
    imgs = "\n".join(
        f'<figure class="manga"><img src="img/{f}" alt="{_e(alts[i] if i < len(alts) else "漫画")}" loading="lazy"></figure>'
        for i, f in enumerate(files))
    return f"<p>{_e(m['lead'])}</p>\n{imgs}\n"


def _manga_log_block(a: dict) -> str:
    """漫画の制作メモ（描き直し・失敗・時間・描画の設定。2026-12-17 ユーザー指示）。本文の外に置くのでコピーされない。
    目安を超えたものがあれば開いた状態で出す。"""
    log = a.get("manga_log") or {}
    if not log:
        return ""
    alerts = log.get("alerts") or []
    exp = log.get("expected") or {}
    setting = "・".join(v for v in (exp.get("model"), exp.get("reasoning_effort")) if v) or "指定なし（Codex の既定）"
    state = "採用" if log.get("adopted") else "見送り"
    redraw = (f"描き直し{log['redraws']}回（{','.join(map(str, log['redrawn']))}コマ）" if log.get("redraws")
              else "描き直しなし")
    runs = "\n".join(
        f"<li>{_e(r['run_id'])}（{_e(r.get('finished_at', '')[11:16])}完了）："
        f"成功 {_e(','.join(map(str, r['ok'])) or 'なし')}"
        + (f"・<b>失敗 {_e(','.join(map(str, r['failed'])))}</b>" if r["failed"] else "")
        + f"・描画 {r['secs']}秒</li>" for r in log.get("runs", []))
    rows = "\n".join(
        f"<li>{p['n']}コマ：{_e(p.get('run_id') or '?')}・{_e(p.get('model') or '?')}・{_e(p.get('reasoning_effort') or '?')}"
        f"・{_e(p.get('secs') if p.get('secs') is not None else '?')}秒・{_e(p.get('images') if p.get('images') is not None else '?')}枚</li>"
        for p in log.get("panels", []))
    alert_html = ("\n".join(f'<p class="notice">⚠ {_e(x)}</p>' for x in alerts) if alerts
                  else '<p class="note">目安を超えたものはありません。</p>')
    return f"""
  <details class="panel manga-log"{' open' if alerts else ''}>
    <summary>漫画の制作メモ（{state}・{redraw}{'・要確認 ' + str(len(alerts)) + '件' if alerts else ''}）</summary>
    <p class="note">描画の設定：{_e(setting)}</p>
    {alert_html}
    <p class="note">依頼ごとの結果</p>
    <ul>
{runs}
    </ul>
    <p class="note">コマごとの記録（回・モデル・推論の強さ・秒数・生成枚数）</p>
    <ul>
{rows}
    </ul>
  </details>"""


def _article_block(a: dict, names: dict, heading_tag: str = "h2", uid: str | None = None) -> str:
    aid = _e(uid or a["id"])
    titles = "\n".join(
        f'<div class="row"><p id="t{aid}-{i}">{_e(t)}</p><button data-copy="t{aid}-{i}">コピー</button></div>'
        for i, t in enumerate(a.get("titles", []), 1))
    xposts = "\n".join(
        f'<div class="row"><pre class="xpost" id="x{aid}-{i}">{_e(x)}</pre>'
        f'<button data-copy="x{aid}-{i}">コピー</button></div>'
        for i, x in enumerate(a.get("xposts", []), 1))
    sources = "\n".join(
        f'<li><a href="{_e(s["url"])}" target="_blank" rel="noopener">{_e(s["label"])}</a></li>' if s.get("url")
        else f"<li>{_e(s['label'])}</li>" for s in a.get("sources", []))
    notes = "\n".join(f"<li>{_e(n)}</li>" for n in a.get("notes", []))
    hdr_alt = _e(f"見出し画像：{a.get('header', {}).get('title', '')}")
    prop = a.get("header_proposal") or {}
    proposal = ""
    if prop.get("prompt"):
        proposal = f"""
  <section class="panel">
    <{heading_tag} class="ph">見出し画像の提案（画像生成AI用）</{heading_tag}>
    <p class="note">{_e(prop.get('concept', ''))}</p>
    <div class="row"><pre class="xpost" id="hp{aid}">{_e(prop['prompt'])}</pre><button data-copy="hp{aid}">コピー</button></div>
  </section>"""
    return f"""
  <section class="panel">
    <{heading_tag} class="ph">タイトル案</{heading_tag}>
    {titles}
  </section>
  <section class="panel">
    <{heading_tag} class="ph">見出し画像（note推奨 1280×670）</{heading_tag}>
    <img src="img/{names['header']}" alt="{hdr_alt}">
    <p class="hint">仮の見出し画像です。長押し（PCは右クリック）で保存できます。</p>
  </section>{proposal}
  <div class="bar">
    <button class="primary" data-copy-body="body{aid}" data-status="st{aid}">本文をコピー（見出し・太字つき）</button>
    <button data-copy-plain="body{aid}" data-status="st{aid}">プレーンテキストでコピー</button>
    <span class="status" id="st{aid}" role="status"></span>
  </div>
  <article id="body{aid}">
{_manga_block(a, names)}{body_with_figures(a, names)}
  </article>
  <section class="panel">
    <{heading_tag} class="ph">X投稿文（noteのURLを末尾に足してください）</{heading_tag}>
    {xposts}
  </section>
{_manga_log_block(a)}
  <details class="panel">
    <summary>使った材料と出典（事実確認用）</summary>
    <ul>
{sources}
{notes}
    </ul>
  </details>"""


def _document(title: str, history_meta: str, content: str) -> str:
    css = (TEMPLATES / "page.css").read_text(encoding="utf-8")
    js = (TEMPLATES / "page.js").read_text(encoding="utf-8")
    return f"""<!doctype html>
<html lang="ja">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<title>{_e(title)}</title>
<meta name="claude:search" content="note 記事の納品ページ。上の日付タブで日を切り替え、記事ごとにタイトル案・見出し画像・本文・図・X投稿文をコピーや長押しで持ち出す。白地にネイビーの見出しのカード型ページ。">
{history_meta}
{FONTS_LINK}
<style>
{css}
</style>
</head>
<body>
<div class="wrap">
{content}
</div>
<script>
{js}
</script>
</body>
</html>
"""


def _uid(day_iso: str, aid) -> str:
    """要素の id。過去の日と同じページに並ぶので日付を入れて重複を防ぐ。"""
    return f"{day_iso.replace('-', '')}-{aid}"


def render_day(day: dict, img_names: dict) -> str:
    """1日分のブロックの中身（一覧・記事カード・選外候補）。"""
    arts = day["articles"]
    d = day["date"]
    toc = "\n".join(
        f'<li class="toc-item"><a href="#a{_e(_uid(d, a["id"]))}"><img src="img/{img_names[str(a["id"])]["header"]}" alt="">'
        f'<div><span class="kind kind-{_e(a["kind"])}">{_e(KIND_LABEL.get(a["kind"], a["kind"]))}</span>'
        f'<b>{_e(a["titles"][0])}</b><span>{_e(a.get("summary", ""))}</span></div></a></li>'
        for a in arts)
    notices = "\n".join(f'<p class="notice">{_e(n)}</p>' for n in day.get("notes", []))
    cards = "\n".join(
        f"""<section class="card" id="a{_e(_uid(d, a['id']))}" aria-labelledby="h{_e(_uid(d, a['id']))}">
  <span class="kind kind-{_e(a['kind'])}">{_e(a.get('label') or KIND_LABEL.get(a['kind'], ''))}</span>
  <h2 id="h{_e(_uid(d, a['id']))}">{i}. {_e(a['titles'][0])}</h2>
  {_article_block(a, img_names[str(a['id'])], heading_tag='h3', uid=_uid(d, a['id']))}
</section>""" for i, a in enumerate(arts, 1))
    cands = day.get("candidates", [])
    cand_html = ""
    if cands:
        items = "\n".join(f"<li>{_e(c['title'])}<br><span>{_e(c.get('reason', ''))}</span></li>" for c in cands)
        cand_html = f'<section class="panel"><h2>選外のネタ候補</h2><ol class="cands">{items}</ol></section>'
    return f"""<div class="eyebrow">{jp_date(d)}のnote ・ {len(arts)}本</div>
{notices}
<ul class="toc">
{toc}
</ul>
{cards}
{cand_html}"""


def render_daily(day: dict, img_names: dict, history_meta: str, past_days: dict[str, str] | None = None) -> str:
    """日付タブつきの日次ページ。past_days は前回ページから取り出した {日付: ブロックの中身}。"""
    days = archive.merge_days(past_days or {}, day["date"], render_day(day, img_names))
    latest = next(iter(days))
    tabs = "\n".join(
        f'<button type="button" role="tab" data-day-tab="{k}" aria-controls="d-{k}" '
        f'aria-selected="{"true" if k == latest else "false"}">{archive.tab_label(k)}</button>'
        for k in days)
    blocks = "\n".join(archive.wrap(k, v, hidden=(k != latest)) for k, v in days.items())
    content = f"""<h1>今日のnote</h1>
<p class="meta">上の日付を選ぶと、その日の記事が出ます。各記事の「本文をコピー」で note に貼り付け、図は［図○］の位置に差し込んでください。画像は長押し（PCは右クリック）で保存できます。</p>
<nav class="days" role="tablist" aria-label="日付">
{tabs}
</nav>
{blocks}"""
    return _document(f"今日のnote {jp_date(day['date'])}", history_meta, content)


def render_paid_day(day: dict, img_names: dict) -> str:
    """有料記事1日分のブロックの中身（1日1本）。"""
    a = day["articles"][0]
    d = day["date"]
    names = img_names[str(a["id"])]
    eyebrow = f"有料記事 ・ {_e(day.get('price', '100〜300円'))} ・ {jp_date(d)}作成"
    meta = f'<p class="meta">{_e(day["meta"])}図はタップ（スマホは長押し）で保存し、本文の［図○］の位置に貼ってください。</p>' \
        if day.get("meta") else ""
    return f"""<div class="eyebrow">{eyebrow}</div>
<h2 class="paid-title">{_e(a['header'].get('title') or a['titles'][0])}</h2>
{meta}
{_article_block(a, names, heading_tag='h3', uid=_uid(d, a['id']))}"""


PAID_PAGE_MARK = "<h1>有料記事</h1>"


def render_paid_archive(days: dict[str, str], history_meta: str = "") -> str:
    """日付タブつきの有料記事ページ。days は {日付: ブロックの中身}（新しい順）。記事が無ければ空のページ。"""
    if not days:
        content = '<h1>有料記事</h1>\n<p class="meta">まだ記事はありません。週末・祝日と平日の長文（有料）記事が、できた日ごとにここへタブで加わります。</p>'
        return _document("有料記事", history_meta, content)
    latest = next(iter(days))
    tabs = "\n".join(
        f'<button type="button" role="tab" data-day-tab="{k}" aria-controls="d-{k}" '
        f'aria-selected="{"true" if k == latest else "false"}">{archive.tab_label(k)}</button>'
        for k in days)
    blocks = "\n".join(archive.wrap(k, v, hidden=(k != latest)) for k, v in days.items())
    content = f"""<h1>有料記事</h1>
<p class="meta">上の日付を選ぶと、その日の有料記事が出ます（直近{archive.PAID_KEEP_DAYS}日分）。「本文をコピー」で note に貼り付け、図は［図○］の位置に差し込んでください。画像は長押し（PCは右クリック）で保存できます。</p>
<nav class="days" role="tablist" aria-label="日付">
{tabs}
</nav>
{blocks}"""
    return _document(f"有料記事 {jp_date(latest)}", history_meta, content)


def render_paid(day: dict, img_names: dict, history_meta: str = "", past_days: dict[str, str] | None = None) -> str:
    """有料記事のページ。past_days は前回ページから取り出した {日付: ブロックの中身}。"""
    days = archive.merge_days(past_days or {}, day["date"], render_paid_day(day, img_names),
                              keep_days=archive.PAID_KEEP_DAYS)
    return render_paid_archive(days, history_meta)


def render(day: dict, mode: str, img_names: dict, history_meta: str = "",
           past_days: dict[str, str] | None = None) -> str:
    if mode == "paid":
        return render_paid(day, img_names, history_meta, past_days)
    return render_daily(day, img_names, history_meta, past_days)


_IMG_SRC_RE = re.compile(r'src="(img/[^"]+)"')


def referenced_images(page_html: str) -> list[str]:
    """ページが参照している画像の公開パス。公開時に、これ以外の古い画像を消すのに使う。"""
    return sorted(set(_IMG_SRC_RE.findall(page_html)))
