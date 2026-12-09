"""記事の図（track "fig"）の依頼 JSON を、作業フォルダの依頼文から組み立てる（docs/figs/README.md）。

作業フォルダ（例 $WORK/figs/codex/）の中に、図ごとのフォルダを置く:

    a1_f2/brief.md   視覚化担当が書いた依頼文（必須）
    a1_f2/fix.md     描き直しの指示（あれば。次の回で送る）
    a1_f2/r1/        描いた結果（fig_run.sh が置く: p.png, fig.py, codex.log, 送った fix.md）

送るもの:
- まだ1回も描いていない図 → brief.md をそのまま
- fix.md がある図 → 最後の回の fig.py と fix.md から「描き直し」の依頼文を作る

CLI: python -m manga_pipeline.figreq --dir $WORK/figs/codex --date 2026-12-09 --slot d --out req.json
     → req.json と map.json（{"1": "a1_f2", ...}）を書く。送るものが無ければ終了コード 3。
"""
from __future__ import annotations

import argparse
import json
import re
import subprocess
from pathlib import Path

from .request import FIG_MAX_PROMPT, FIG_RUN_IDS, load_request

MAX_PANELS = 5          # 1回の依頼で描く図の数（1枚4〜5分。ワークフローの 40 分に収める）
_ITEM = re.compile(r"a[0-9a-z]{1,4}_f\d{1,2}")
_ROUND = re.compile(r"r(\d)")

REVISION = """REVISION of a figure you drew earlier. Below is the script `fig.py` you wrote last time (it already
follows the house style and has all the data). Recreate it as `fig.py` in the current directory, apply ONLY the
changes listed, run it, look at the image and check it as before (including that the changes did not create new
overlaps).

Changes:
{fix}

Previous fig.py:
```python
{code}
```
"""


def rounds(item: Path) -> list[int]:
    """描き終えた回の番号（r1→1）を昇順で。"""
    return sorted(int(m.group(1)) for p in item.iterdir() if p.is_dir() and (m := _ROUND.fullmatch(p.name))
                  and (p / "p.png").exists())


def pending(root: Path) -> list[tuple[str, str]]:
    """送る図の (名前, 依頼文) を名前順で。"""
    out = []
    for item in sorted(p for p in Path(root).iterdir() if p.is_dir() and _ITEM.fullmatch(p.name)):
        done = rounds(item)
        fix = item / "fix.md"
        if not done:
            brief = item / "brief.md"
            if brief.exists():
                out.append((item.name, brief.read_text(encoding="utf-8").strip()))
        elif fix.exists() and fix.read_text(encoding="utf-8").strip():
            code = (item / f"r{done[-1]}" / "fig.py").read_text(encoding="utf-8")
            out.append((item.name, REVISION.format(fix=fix.read_text(encoding="utf-8").strip(), code=code)))
    return out


def next_run_id(root: Path) -> str:
    runs = Path(root) / "runs.txt"
    used = runs.read_text().split() if runs.exists() else []
    n = len(used) + 1
    rid = f"r{n}"
    if rid not in FIG_RUN_IDS:
        raise SystemExit(f"run_id の上限（r9）に来ました: {used}")
    return rid


def ensure_key(root: Path) -> str:
    """暗号化の鍵を（なければ作って）公開鍵の PEM を返す。秘密鍵は作業フォルダから出さない。"""
    key, pub = Path(root) / "key.pem", Path(root) / "pub.pem"
    if not key.exists():
        subprocess.run(["openssl", "genpkey", "-algorithm", "RSA", "-pkeyopt", "rsa_keygen_bits:3072",
                        "-out", str(key)], check=True, capture_output=True)
        key.chmod(0o600)
    if not pub.exists():
        subprocess.run(["openssl", "pkey", "-in", str(key), "-pubout", "-out", str(pub)], check=True,
                       capture_output=True)
    return pub.read_text()


def build(root: Path, date: str, slot: str, only: list[str] | None = None) -> tuple[dict, dict]:
    items = [(name, text) for name, text in pending(root) if not only or name in only]
    if not items:
        raise LookupError("送る図がありません（brief.md が無いか、描き直しの fix.md がありません）")
    if len(items) > MAX_PANELS:
        items = items[:MAX_PANELS]   # 残りは次の回で送る（返答に出す）
    for name, text in items:
        if len(text) > FIG_MAX_PROMPT:
            raise ValueError(f"{name}: 依頼文が {len(text)} 字（上限 {FIG_MAX_PROMPT}）。データや説明を削ってください")
    req = {"date": date, "run_id": next_run_id(root), "track": "fig", "aspect": "fig", "slot": slot,
           "pubkey": ensure_key(root),
           "panels": [{"n": n, "prompt": text} for n, (_, text) in enumerate(items, 1)]}
    load_request(json.dumps(req))   # ワークフローと同じ検証
    return req, {str(n): name for n, (name, _) in enumerate(items, 1)}


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(prog="python -m manga_pipeline.figreq", description=__doc__)
    ap.add_argument("--dir", required=True, type=Path)
    ap.add_argument("--date", required=True)
    ap.add_argument("--slot", required=True, help="置き場所（日次 d、日次の長文 long、週末の有料 paid）")
    ap.add_argument("--only", help="この図だけ送る（カンマ区切り。例 a1_f2,a2_f1）")
    ap.add_argument("--out", required=True, type=Path)
    a = ap.parse_args(argv)
    try:
        req, mp = build(a.dir, a.date, a.slot, a.only.split(",") if a.only else None)
    except LookupError as e:
        print(e)
        return 3
    a.out.write_text(json.dumps(req, ensure_ascii=False), encoding="utf-8")
    a.out.with_name("map.json").write_text(json.dumps(mp, ensure_ascii=False), encoding="utf-8")
    left = [n for n, _ in pending(a.dir) if n not in mp.values() and (not a.only or n in a.only.split(","))]
    print(f"{req['run_id']}: " + ", ".join(f"{k}={v}" for k, v in mp.items())
          + (f"（次の回に回す: {', '.join(left)}）" if left else ""))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
