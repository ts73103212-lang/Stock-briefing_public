"""render 依頼 JSON の検証と、コマごとの完全プロンプト・参考画像パスの組み立て（設計書 §7.2・§7.3）。

CLI: python -m manga_pipeline.request --request-file R.json --repo . --out jobs.json
"""
from __future__ import annotations

import argparse
import json
import re
from pathlib import Path

REF_FILES: dict[str, str] = {
    "corgi": "assets/manga/corgi_sensei_sheet.png",
    "mirai": "assets/manga/mirai_sheet.png",
    "gonda": "assets/manga/gonda_sheet.png",
    "kuro": "assets/manga/kuro_sheet.png",
}
COMMON_FILE = "docs/manga/prompt-common.md"
# track: どの用途の絵か（置き場所を分ける）。aspect: 絵の縦横比と共通文（設計書 2026-11-29 §7.2）
# track "video" / aspect "raw": 動画の部品（演技用の立ち絵・人物なしの背景）。描かれた大きさのまま残す（2026-12-28 試作）
TRACKS = {"morning", "note", "sheet", "fig", "video"}
ASPECTS = {"square", "wide", "sheet", "fig", "raw"}
COMMON_FILES = {"square": COMMON_FILE, "wide": "docs/manga/prompt-common-wide.md",
                "sheet": "docs/manga/prompt-sheet.md", "fig": "docs/figs/codex-figure-style.md",
                "raw": "docs/video/prompt-common-video.md"}
MAX_PROMPT = 1500
RUN_IDS = {"r1", "r2", "r3", "r4"}  # 初回＋描き直し最大3回（2026-12-02 に 2回から増やす）
# 記事の図（track "fig"）: Codex が作図コードを書いて PNG にする（docs/figs/README.md）。
# 図の依頼文はデータと注記を含むので長く、描き直しも多めに許す。出力は依頼の公開鍵で暗号化して置く。
FIG_MAX_PROMPT = 12000
# 図の部品（kind "part"）: 型V の図に貼る、文字のない絵（断面図・分解図・3D の物）を画像生成で描く（docs/figs/visual-figure-style.md）
FIG_KINDS = {"code", "part"}
PART_COMMON_FILE = "docs/figs/codex-part-style.md"
FIG_RUN_IDS = {f"r{i}" for i in range(1, 10)}
_PUBKEY = re.compile(r"-----BEGIN PUBLIC KEY-----\n[A-Za-z0-9+/=\n]+-----END PUBLIC KEY-----\n?")
MAX_SETTING = 300
_DATE = re.compile(r"\d{4}-\d{2}-\d{2}")
_SLOT = re.compile(r"[a-z0-9]{1,12}")  # note の置き場所を記事ごとに分ける（a1 / long / paid など）

# コマの絵を描く Codex のモデルと推論の強さ（2026-12-17〜。docs/manga/note-manga-phase.md「描画の設定と点検」）。
# 依頼の "model" / "reasoning_effort" で1回ごとに指定できる。指定が無いときは track ごとの既定を使い、
# 既定も無ければ codex exec に何も渡さない（Codex の既定のモデル・推論の強さ。2026-12-15〜は gpt-6.3-astra・none）。
# note の毎日の設定を変える／戻すときは、ここの値を1つ書き換える（{} に戻せば指定なしに戻る）。
# 2026-12-17 ユーザー判断：note は Astra 6.3 Medium（比較で時間・失敗・重なりは同じ、背景とコマのそろい方が少し上）。
# 戻すときは "note" の値を {} にする（変更前の、何も指定しない動きに戻る）。
IMAGE_DEFAULTS: dict[str, dict[str, str]] = {"note": {"model": "gpt-6.3-astra", "reasoning_effort": "medium"}}
EFFORTS = {"none", "minimal", "low", "medium", "high", "xhigh"}
_MODEL = re.compile(r"[a-z0-9][a-z0-9.\-]{0,47}")


def load_request(text: str) -> dict:
    """依頼 JSON を検証して返す。不正なら ValueError。"""
    try:
        req = json.loads(text)
    except json.JSONDecodeError as e:
        raise ValueError(f"request is not valid JSON: {e}") from e
    if not isinstance(req, dict):
        raise ValueError("request must be an object")
    if not isinstance(req.get("date"), str) or not _DATE.fullmatch(req["date"]):
        raise ValueError("date must be YYYY-MM-DD")
    track = req.setdefault("track", "morning")
    run_ids = FIG_RUN_IDS if track in ("fig", "video") else RUN_IDS
    if req.get("run_id") not in run_ids:
        raise ValueError(f"run_id must be one of {sorted(run_ids)}")
    aspect = req.setdefault("aspect", "square")
    if track not in TRACKS:
        raise ValueError(f"track must be one of {sorted(TRACKS)}")
    if aspect not in ASPECTS:
        raise ValueError(f"aspect must be one of {sorted(ASPECTS)}")
    for pair in ("sheet", "fig"):
        if (track == pair) != (aspect == pair):
            raise ValueError(f"aspect '{pair}' is used with track '{pair}' only (and vice versa)")
    if (track == "video") != (aspect == "raw"):
        raise ValueError("aspect 'raw' is used with track 'video' only (and vice versa)")
    slot = req.get("slot")
    if track == "fig":
        if not isinstance(slot, str) or not _SLOT.fullmatch(slot):
            raise ValueError("fig requests need slot: 1..12 of [a-z0-9] (e.g. a1)")
        key = req.get("pubkey")
        if not isinstance(key, str) or not _PUBKEY.fullmatch(key):
            raise ValueError("fig requests need pubkey: a PEM public key (outputs are encrypted with it)")
    elif "pubkey" in req:
        raise ValueError("pubkey is used with track 'fig' only")
    if track in ("note", "video"):
        if not isinstance(slot, str) or not _SLOT.fullmatch(slot):
            raise ValueError(f"{track} requests need slot: 1..12 of [a-z0-9] (e.g. a1, long, paid)")
    elif slot is not None and track != "fig":
        raise ValueError("slot is used with track 'note' or 'fig' only")
    model, effort = req.get("model"), req.get("reasoning_effort")
    if model is not None and (not isinstance(model, str) or not _MODEL.fullmatch(model)):
        raise ValueError("model must be a model name like gpt-6.3-astra ([a-z0-9.-], up to 48 chars)")
    if effort is not None and effort not in EFFORTS:
        raise ValueError(f"reasoning_effort must be one of {sorted(EFFORTS)}")
    if track == "fig" and (model is not None or effort is not None):
        raise ValueError("model / reasoning_effort are for panel images (not track 'fig')")
    setting = req.get("setting")
    if setting is not None and (not isinstance(setting, str) or not setting.strip() or len(setting) > MAX_SETTING):
        raise ValueError(f"setting must be 1..{MAX_SETTING} chars")
    panels = req.get("panels")
    max_prompt = FIG_MAX_PROMPT if track == "fig" else MAX_PROMPT
    if not isinstance(panels, list) or not 1 <= len(panels) <= 8:
        raise ValueError("panels must have 1..8 items")
    seen: set[int] = set()
    for p in panels:
        n = p.get("n") if isinstance(p, dict) else None
        if not isinstance(n, int) or isinstance(n, bool) or not 1 <= n <= 8:
            raise ValueError(f"panel n must be 1..8: {n!r}")
        if n in seen:
            raise ValueError(f"duplicate panel n: {n}")
        seen.add(n)
        prompt = p.get("prompt")
        if not isinstance(prompt, str) or not prompt.strip() or len(prompt) > max_prompt:
            raise ValueError(f"panel {n}: prompt must be 1..{max_prompt} chars")
        if track == "fig":
            if p.setdefault("refs", []):
                raise ValueError(f"panel {n}: fig requests take no refs")
            if p.setdefault("kind", "code") not in FIG_KINDS:
                raise ValueError(f"panel {n}: kind must be one of {sorted(FIG_KINDS)}")
            continue
        refs = p.get("refs")
        if (not isinstance(refs, list) or (not refs and track not in ("sheet", "video"))
                or any(r not in REF_FILES for r in refs)):
            raise ValueError(f"panel {n}: refs must be a non-empty subset of {sorted(REF_FILES)}")
    return req


def out_subdir(req: dict) -> str:
    """ブランチ manga の中の置き場所。朝マンガ manga/<date>、note manga/note/<date>/<slot>、記事の図 manga/fig/<date>/<slot>、設定画 manga/sheet/<date>。"""
    track = req.get("track", "morning")
    if track == "morning":
        return f"manga/{req['date']}"
    if track in ("note", "fig", "video"):
        return f"manga/{track}/{req['date']}/{req['slot']}"
    return f"manga/{track}/{req['date']}"


def image_settings(req: dict) -> dict[str, str]:
    """コマの絵に使うモデルと推論の強さ（依頼の指定 → track の既定 → 指定なし の順）。値が無いキーは入れない。"""
    out = dict(IMAGE_DEFAULTS.get(req.get("track", "morning"), {}))
    for key in ("model", "reasoning_effort"):
        if req.get(key) is not None:
            out[key] = req[key]
    return out


def build_jobs(req: dict, repo: Path) -> list[dict]:
    """コマごとに共通文＋場面文のプロンプトと、参考画像の絶対パスを返す。"""
    repo = Path(repo).resolve()
    aspect = req.get("aspect", "square")
    common = (repo / COMMON_FILES[aspect]).read_text(encoding="utf-8").strip()
    jobs = []
    for p in sorted(req["panels"], key=lambda p: p["n"]):
        refs = []
        for key in p["refs"]:
            path = repo / REF_FILES[key]
            if not path.exists():
                raise FileNotFoundError(path)
            refs.append(str(path))
        if req.get("track") == "fig":
            if p.get("kind", "code") == "part":
                part_common = (repo / PART_COMMON_FILE).read_text(encoding="utf-8").strip()
                jobs.append({"n": p["n"], "prompt": f"{part_common}\n\n# Part brief\n\n{p['prompt'].strip()}",
                             "refs": [], "out": f"p{p['n']}.png", "aspect": aspect, "mode": "part",
                             "pubkey": req["pubkey"]})
                continue
            jobs.append({"n": p["n"], "prompt": f"{common}\n\n# Figure brief\n\n{p['prompt'].strip()}",
                         "refs": [], "out": f"p{p['n']}.png", "aspect": aspect, "mode": "code",
                         "pubkey": req["pubkey"]})
            continue
        setting = f" Setting (the same place in every panel): {req['setting'].strip()}" if req.get("setting") else ""
        jobs.append({"n": p["n"], "prompt": f"{common}{setting} {p['prompt'].strip()}",
                     "refs": refs, "out": f"p{p['n']}.png", "aspect": aspect, **image_settings(req)})
    return jobs


def main(argv: list[str] | None = None) -> None:
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("--request-file", required=True, type=Path)
    ap.add_argument("--repo", default=".", type=Path)
    ap.add_argument("--out", required=True, type=Path)
    ap.add_argument("--track", choices=sorted(TRACKS), help="この値でなければエラー（note の依頼で track の書き忘れを防ぐ）")
    ap.add_argument("--aspect", choices=sorted(ASPECTS), help="この値でなければエラー")
    a = ap.parse_args(argv)
    req = load_request(a.request_file.read_text(encoding="utf-8"))
    for key in ("track", "aspect"):
        want = getattr(a, key)
        if want and req[key] != want:
            raise SystemExit(f"request {key} is {req[key]!r}, expected {want!r}")
    jobs = build_jobs(req, a.repo)
    a.out.write_text(json.dumps(jobs, ensure_ascii=False, indent=1), encoding="utf-8")


if __name__ == "__main__":
    main()
