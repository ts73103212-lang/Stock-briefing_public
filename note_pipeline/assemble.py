"""サブエージェントの成果物（WORK/ 配下）を day.json にまとめる。

  python -m note_pipeline.assemble --work WORK --out WORK/day.json

WORK/plan.json            PM のネタ決定（date, mode, price, meta, articles[{id, kind, …}], candidates, notes）
WORK/drafts/a{id}.json    証券アナリストの記事（page.py の記事 dict。figure_requests は除去する）
WORK/figs/a{id}.json      視覚化スペシャリストの図 spec の配列
WORK/figs/a{id}_header.json 見出し画像の提案 {concept, prompt, callouts}（任意）
WORK/review/verdict.json  PM の最終判定 {"a1": "approve" | "drop"}（任意）
WORK/manga/a{id}/out/manga.json と manga{k}.jpg  冒頭マンガ（任意。画像が全部そろったときだけ載せる）
WORK/manga/a{id}/panels/runs.jsonl・p{n}.json      漫画の制作メモ（描き直し・失敗・時間。見送りの日も出す）
"""
from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path

KIND_NAME = {"theme": "テーマ", "stock": "注目銘柄", "paid": "有料"}
PLAN_KEYS = ("date", "mode", "price", "meta")

# 見出し画像プロンプトの末尾に必ず付ける決まり（2026-12-03 ユーザー指示、2026-12-19・12-23・2027-01-02 改定）。
# 視覚化担当が書き漏らしても、納品ページのプロンプトに必ず入るようにする。
# 2026-12-19: 3枚ともコーギーあり（場面とテイストは3枚で変える）。比率は「1280×670px」とだけ書く
# （16:9 は 1280×670 と厳密には違い、文字切れの原因だった）。縁からの余白の制限はなくした。
# 2027-01-02: テイストは固定（1=欧米のクラシック絵本風、2=セミリアルなデジタルペインティング調、3=水彩・温かい色調）。
HEADER_RULES_MARK = "【必ず守ること】"
HEADER_RULES = (
    HEADER_RULES_MARK + "\n"
    "・コーギー: 3枚すべてにウェルシュ・コーギーを必ず登場させてください。"
    "ただし3枚を同じ場面にせず、記事のテーマに沿った別々の場面にしてください。"
    "コーギーの服装・小道具・しぐさも、記事の銘柄やテーマに合わせて3枚で変えてください（毎回同じ格好にしない）。\n"
    "・テイスト: パターン1は欧米のクラシック絵本風、パターン2はセミリアルなデジタルペインティング調、パターン3は情景の水彩画（温かい色調）にしてください。\n"
    "・サイズ: 1280×670px で作ってください。"
)


def with_header_rules(prompt: str) -> str:
    """プロンプトの末尾に決まりを付ける（付いていれば何もしない）。"""
    if not prompt or HEADER_RULES_MARK in prompt:
        return prompt
    return prompt.rstrip() + "\n" + HEADER_RULES


def _load(path: Path, default=None):
    if not path.exists():
        return default
    return json.loads(path.read_text(encoding="utf-8"))


def _manga(work: Path, aid: str) -> dict | None:
    """WORK/manga/a{id}/out/ の漫画。manga.json が無い・画像が1枚でも欠けていれば None（設計書 2026-11-29 §7.4）。"""
    out = work / "manga" / f"a{aid}" / "out"
    meta = _load(out / "manga.json")
    if not meta or not meta.get("lead") or not meta.get("images"):
        return None
    src = [(out / n).resolve() for n in meta["images"]]
    if not all(p.exists() for p in src):
        return None
    return {"lead": meta["lead"], "src": [str(p) for p in src],
            "alt": [f"漫画 {2 * k - 1}〜{2 * k}コマ目" for k in range(1, len(src) + 1)]}


def _manga_log(work: Path, aid: str) -> dict | None:
    """漫画の制作メモ（描き直し・失敗・時間・描画の設定。manga_pipeline/render_log.py）。記録が無ければ None。"""
    from manga_pipeline.render_log import summarize
    from manga_pipeline.request import IMAGE_DEFAULTS
    return summarize(work / "manga" / f"a{aid}", IMAGE_DEFAULTS.get("note", {}))


def assemble(work: Path) -> dict:
    work = Path(work)
    plan = _load(work / "plan.json")
    if plan is None:
        raise FileNotFoundError(work / "plan.json")
    verdict = _load(work / "review" / "verdict.json", {}) or {}
    day = {k: plan[k] for k in PLAN_KEYS if k in plan}
    day.setdefault("mode", "daily")
    notes = list(plan.get("notes", []))
    articles = []
    for p in plan.get("articles", []):
        aid = str(p["id"])
        label = f"記事{aid}（{KIND_NAME.get(p.get('kind'), p.get('kind', ''))}）"
        draft = _load(work / "drafts" / f"a{aid}.json")
        if verdict.get(f"a{aid}") == "drop":
            notes.append(f"{label}はレビューで見送り")
            continue
        if draft is None:
            notes.append(f"{label}は未完成のため見送り")
            continue
        draft.pop("figure_requests", None)
        draft["id"] = aid
        draft.setdefault("kind", p.get("kind"))
        draft["figures"] = _load(work / "figs" / f"a{aid}.json", []) or []
        proposal = _load(work / "figs" / f"a{aid}_header.json")
        if proposal:
            draft["header_proposal"] = {k: proposal[k] for k in ("concept", "prompt") if k in proposal}
            if draft["header_proposal"].get("prompt"):
                draft["header_proposal"]["prompt"] = with_header_rules(draft["header_proposal"]["prompt"])
            if proposal.get("callouts"):
                draft.setdefault("header", {})["callouts"] = proposal["callouts"]
        draft.pop("manga_log", None)
        log = _manga_log(work, aid)
        if log:
            draft["manga_log"] = log
        draft.pop("manga", None)  # plan の "manga": 6 などが下書きに残っていても使わない（漫画は out/ から組む）
        manga = _manga(work, aid)
        if manga:
            draft["manga"] = manga
        elif (work / "manga" / f"a{aid}" / "out" / "manga.json").exists():
            notes.append(f"{label}の漫画は画像がそろわず見送り")
        articles.append(draft)
    day["articles"] = articles
    day["candidates"] = plan.get("candidates", [])
    day["notes"] = notes
    return day


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(prog="python -m note_pipeline.assemble")
    ap.add_argument("--work", required=True, type=Path)
    ap.add_argument("--out", required=True, type=Path)
    args = ap.parse_args(argv)
    day = assemble(args.work)
    args.out.write_text(json.dumps(day, ensure_ascii=False, indent=1), encoding="utf-8")
    for n in day["notes"]:
        print(f"注記: {n}")
    print(f"記事 {len(day['articles'])} 本 → {args.out}")
    return 0 if day["articles"] else 1


if __name__ == "__main__":
    sys.exit(main())
