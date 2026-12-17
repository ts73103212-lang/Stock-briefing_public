"""冒頭マンガの制作メモ（描き直し・失敗・時間・描画の設定）をまとめる（2026-12-17 ユーザー指示）。

納品ページの各記事に「漫画の制作メモ」として出し、ユーザーが毎回確かめられるようにする。
材料は Actions と組版が残す記録だけ（セリフや絵は入れない）:
  - <panels>/runs.jsonl : 依頼ごとの status.json（ワークフローが1行ずつ足す）
  - <panels>/p{n}.json  : コマごとの描画の記録（render.sh。モデル・推論の強さ・秒数・生成枚数）
  - <out>/manga.json    : 組版の結果（上の2つを "runs" / "render" に写したもの、"warnings"、"mask"）
目安（docs/manga/note-manga-phase.md「描画の設定と点検」）を超えたものは "alerts" に入れる。
"""
from __future__ import annotations

import json
from pathlib import Path

SLOW_SECS = 240          # 1コマの秒数の目安
RUN_MINUTES = {6: 20, 8: 27}   # 1回の依頼の描画時間の目安（分）。コマ数で決める


def _load(path: Path):
    try:
        return json.loads(path.read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return None


def _runs_from_file(panel_dir: Path) -> list[dict]:
    out = []
    try:
        lines = (panel_dir / "runs.jsonl").read_text(encoding="utf-8").splitlines()
    except OSError:
        return out
    for line in lines:
        try:
            out.append(json.loads(line))
        except ValueError:
            continue
    return out


def summarize(manga_dir: Path, expected: dict | None = None) -> dict | None:
    """WORK/manga/a{id}/ の記録から制作メモを作る。記録が何も無ければ None。
    expected は毎日の設定（manga_pipeline.request.IMAGE_DEFAULTS["note"]）。{} なら設定の照合はしない。"""
    manga_dir = Path(manga_dir)
    meta = _load(manga_dir / "out" / "manga.json")
    adopted = bool(meta and meta.get("images"))
    panel_dir = manga_dir / "panels"
    if adopted:
        runs, render = meta.get("runs") or [], meta.get("render") or {}
    else:
        runs = _runs_from_file(panel_dir)
        render = {}
        for p in sorted(panel_dir.glob("p*.json")):
            rec = _load(p)
            if isinstance(rec, dict) and isinstance(rec.get("n"), int):
                render[str(rec["n"])] = rec
    if not runs and not render:
        return None
    expected = dict(expected or {})
    alerts: list[str] = []

    run_rows = []
    for r in runs:
        panels = r.get("panels") or {}
        ok = sorted((int(n) for n, v in panels.items() if v == "ok"))
        failed = sorted((int(n) for n, v in panels.items() if v != "ok"))
        secs = sum(int((v or {}).get("secs") or 0) for v in (r.get("render") or {}).values())
        row = {"run_id": r.get("run_id", ""), "finished_at": r.get("finished_at", ""), "ok": ok, "failed": failed,
               "secs": secs, "auth": r.get("auth", "")}
        run_rows.append(row)
        if failed:
            alerts.append(f"{row['run_id']} で失敗したコマ：{','.join(map(str, failed))}")
        if row["auth"] and row["auth"] != "ok":
            alerts.append(f"{row['run_id']} のログイン状態：{row['auth']}")
        limit = RUN_MINUTES.get(len(panels))
        if limit and secs > limit * 60:
            alerts.append(f"{row['run_id']} の描画が {secs // 60}分（目安 {limit}分）")

    panel_rows = []
    for n in sorted(render, key=int):
        v = render[n] or {}
        row = {"n": int(n), "run_id": v.get("run_id"), "model": v.get("model"),
               "reasoning_effort": v.get("reasoning_effort"), "secs": v.get("secs"), "images": v.get("images")}
        panel_rows.append(row)
        if not render[n]:
            alerts.append(f"{n}コマ：描画の記録が無い")
            continue
        if (row["secs"] or 0) > SLOW_SECS:
            alerts.append(f"{n}コマ：遅い（{row['secs']}秒）")
        if (row["images"] or 0) >= 2:
            alerts.append(f"{n}コマ：Codex が {row['images']}枚描いた（中で描き直し）")
        for key in ("model", "reasoning_effort"):
            if expected.get(key) and row[key] != expected[key]:
                alerts.append(f"{n}コマ：{key} が {row[key]}（決めた設定は {expected[key]}）")

    redraws = max(0, len(run_rows) - 1)
    redrawn = sorted({n for r in run_rows[1:] for n in r["ok"] + r["failed"]})
    warn_panels = sorted({w.get("panel") for w in (meta or {}).get("warnings", []) if adopted})
    if warn_panels:
        alerts.append(f"吹き出しの重なりが残ったコマ：{','.join(map(str, warn_panels))}")
    if adopted and meta.get("mask") is False:
        alerts.append("人物の切り出しが使えず、旧方式で組版した")
    return {"adopted": adopted, "expected": expected, "runs": run_rows, "panels": panel_rows,
            "redraws": redraws, "redrawn": redrawn, "warnings": warn_panels,
            "mask": (meta or {}).get("mask") if adopted else None, "alerts": alerts}
