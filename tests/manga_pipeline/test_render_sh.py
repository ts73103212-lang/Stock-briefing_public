"""render.sh を偽の codex（PATH 先頭に置いたスタブ）で動かして、status.json と出力を確かめる。"""
import json
import os
import stat
import subprocess
import sys
from pathlib import Path

REPO = Path(__file__).resolve().parents[2]
RENDER = REPO / "manga_pipeline" / "render.sh"

STUB_OK = r"""#!/usr/bin/env bash
# 偽 codex: 引数を記録し、CODEX_HOME/generated_images に PNG を1枚置く
echo "$@" >> "$CODEX_HOME/calls.txt"
cat > /dev/null   # プロンプト（stdin）を読み捨てる
d="$CODEX_HOME/generated_images/thread-$RANDOM$RANDOM"
mkdir -p "$d"
"$PYTHON" -c "from PIL import Image; Image.new('RGB',(1536,1024),'white').save('$d/ig_1.png')"
echo "done"
"""

STUB_FAIL_ON_2 = r"""#!/usr/bin/env bash
cat > /dev/null
n=$(( $(cat "$CODEX_HOME/count" 2>/dev/null || echo 0) + 1 )); echo $n > "$CODEX_HOME/count"
if [ "$n" = 2 ]; then echo "model error: something broke" >&2; exit 1; fi
d="$CODEX_HOME/generated_images/t$n"; mkdir -p "$d"
"$PYTHON" -c "from PIL import Image; Image.new('RGB',(1024,1024),'white').save('$d/a.png')"
"""

STUB_401 = r"""#!/usr/bin/env bash
cat > /dev/null
echo "ERROR: unexpected status 401 Unauthorized: Your access token could not be refreshed. Please log in again." >&2
exit 1
"""


def _run(tmp_path, stub, n_panels=2, aspect=None):
    bindir = tmp_path / "bin"
    bindir.mkdir()
    codex = bindir / "codex"
    codex.write_text(stub)
    codex.chmod(codex.stat().st_mode | stat.S_IEXEC)
    home = tmp_path / "codex_home"
    home.mkdir()
    ref = REPO / "assets/manga/corgi_sensei_sheet.png"
    jobs = [{"n": i, "prompt": f"scene {i}", "refs": [str(ref)], "out": f"p{i}.png"}
            for i in range(1, n_panels + 1)]
    if aspect:
        for j in jobs:
            j["aspect"] = aspect
    jf = tmp_path / "jobs.json"
    jf.write_text(json.dumps(jobs))
    out = tmp_path / "out"
    env = dict(os.environ, PATH=f"{bindir}:{os.environ['PATH']}", CODEX_HOME=str(home),
               PYTHON=sys.executable, MANGA_DATE="2026-11-24", MANGA_RUN_ID="r1")
    r = subprocess.run(["bash", str(RENDER), str(jf), str(out)], env=env,
                       capture_output=True, text=True)
    status = json.loads((out / "status.json").read_text())
    return r, status, out, home


def test_render_ok_writes_panels_and_status(tmp_path):
    from PIL import Image
    r, st, out, home = _run(tmp_path, STUB_OK)
    assert r.returncode == 0, r.stderr
    assert st["date"] == "2026-11-24" and st["run_id"] == "r1" and st["auth"] == "ok"
    assert st["panels"] == {"1": "ok", "2": "ok"}
    assert "finished_at" in st
    for i in (1, 2):
        with Image.open(out / f"p{i}.png") as im:
            assert im.size == (1024, 1024)
    calls = (home / "calls.txt").read_text()
    assert "--image=" in calls and "corgi_sensei_sheet.png" in calls


def test_render_panel_failure_continues(tmp_path):
    r, st, out, _ = _run(tmp_path, STUB_FAIL_ON_2, n_panels=3)
    assert st["panels"] == {"1": "ok", "2": "failed", "3": "ok"}
    assert st["auth"] == "ok"
    assert not (out / "p2.png").exists()
    assert r.returncode != 0   # 失敗コマがあればジョブを失敗扱いにする


def test_render_auth_expired_stops(tmp_path):
    r, st, out, home = _run(tmp_path, STUB_401, n_panels=3)
    assert st["auth"] == "expired"
    assert st["panels"] == {"1": "failed", "2": "failed", "3": "failed"}
    assert r.returncode != 0


def test_render_sh_has_no_xtrace():
    text = RENDER.read_text()
    assert "set -euo pipefail" in text
    assert "set -x" not in text


STUB_TALL = STUB_OK.replace("(1536,1024)", "(1024,1536)")


def _img_size(path):
    from PIL import Image
    with Image.open(path) as im:
        return im.size


def test_render_wide_crops_to_16_9(tmp_path):
    r, st, out, _ = _run(tmp_path, STUB_OK, n_panels=1, aspect="wide")
    assert r.returncode == 0, r.stderr
    assert _img_size(out / "p1.png") == (1920, 1080)


def test_render_wide_from_square_source(tmp_path):
    r, st, out, _ = _run(tmp_path, STUB_FAIL_ON_2, n_panels=1, aspect="wide")
    assert r.returncode == 0, r.stderr
    assert _img_size(out / "p1.png") == (1920, 1080)


def test_render_wide_crops_center_not_stretch(tmp_path):
    """縦長の元画像（上下が赤、中央が白）→ 中央の白い帯だけが残る。"""
    stub = STUB_OK.replace(
        "Image.new('RGB',(1536,1024),'white').save('$d/ig_1.png')",
        "im=Image.new('RGB',(1024,1536),'red'); im.paste('white',(0,400,1024,1136)); im.save('$d/ig_1.png')")
    r, st, out, _ = _run(tmp_path, stub, n_panels=1, aspect="wide")
    from PIL import Image
    with Image.open(out / "p1.png") as im:
        assert im.size == (1920, 1080)
        assert im.getpixel((960, 5)) == (255, 255, 255) and im.getpixel((960, 1074)) == (255, 255, 255)


def test_render_sheet_keeps_3_2(tmp_path):
    r, st, out, _ = _run(tmp_path, STUB_TALL, n_panels=1, aspect="sheet")
    assert r.returncode == 0, r.stderr
    assert _img_size(out / "p1.png") == (1536, 1024)


def test_render_without_aspect_is_square(tmp_path):
    r, st, out, _ = _run(tmp_path, STUB_OK, n_panels=1)
    assert _img_size(out / "p1.png") == (1024, 1024)


# --- 記事の図（mode "code"）: 偽 codex が fig.py と PNG を書く → 暗号化した束を fig_open.sh で開ける ---
STUB_FIG = r"""#!/usr/bin/env bash
cat > /dev/null
echo "$@" >> "$CODEX_HOME/calls.txt"
env | grep -E '^FIG_FONT_(REGULAR|BOLD)=.' >> "$CODEX_HOME/env.txt"
while [ $# -gt 0 ]; do if [ "$1" = -C ]; then cd "$2"; break; fi; shift; done
echo "print('draw')" > fig.py
"$PYTHON" -c "from PIL import Image; Image.new('RGB',(1000,1000),'white').save('p1.png')"
echo "SECRET LABEL 2026年末"
"""


def test_render_fig_code_job_encrypts_bundle(tmp_path):
    import shutil
    key = tmp_path / "priv.pem"
    pub = tmp_path / "pub.pem"
    subprocess.run(["openssl", "genpkey", "-algorithm", "RSA", "-pkeyopt", "rsa_keygen_bits:2048", "-out", str(key)],
                   check=True, capture_output=True)
    subprocess.run(["openssl", "pkey", "-in", str(key), "-pubout", "-out", str(pub)], check=True, capture_output=True)
    bindir = tmp_path / "bin"
    bindir.mkdir()
    codex = bindir / "codex"
    codex.write_text(STUB_FIG)
    codex.chmod(codex.stat().st_mode | stat.S_IEXEC)
    home = tmp_path / "codex_home"
    home.mkdir()
    jf = tmp_path / "jobs.json"
    jf.write_text(json.dumps([{"n": 1, "prompt": "brief", "refs": [], "out": "p1.png", "aspect": "fig",
                               "mode": "code", "pubkey": pub.read_text()}]))
    out = tmp_path / "out"
    env = dict(os.environ, PATH=f"{bindir}:{os.environ['PATH']}", CODEX_HOME=str(home), PYTHON=sys.executable,
               MANGA_DATE="2026-12-09", MANGA_RUN_ID="r1", NOTE_PIPELINE_CACHE=str(tmp_path / "cache"))
    # フォントの取得（ネットワーク）を避けるため、note_pipeline.fonts を偽物に差し替える
    sitedir = tmp_path / "site"
    (sitedir / "note_pipeline").mkdir(parents=True)
    (sitedir / "note_pipeline" / "__init__.py").write_text("")
    (sitedir / "note_pipeline" / "fonts.py").write_text(
        "def ensure_fonts():\n    return {'regular': '/x/R.ttf', 'bold': '/x/B.ttf'}\n")
    env["PYTHONPATH"] = str(sitedir)
    (tmp_path / "manga_pipeline").mkdir()
    shutil.copy(RENDER, tmp_path / "manga_pipeline" / "render.sh")
    r = subprocess.run(["bash", str(tmp_path / "manga_pipeline" / "render.sh"), str(jf), str(out)], env=env,
                       capture_output=True, text=True)
    assert r.returncode == 0, r.stderr
    status = json.loads((out / "status.json").read_text())
    assert status["panels"] == {"1": "ok"}
    assert "SECRET LABEL" not in r.stdout + r.stderr          # Codex の出力は公開ログに出さない
    assert "workspace-write" in (home / "calls.txt").read_text()
    assert "FIG_FONT_BOLD=/x/B.ttf" in (home / "env.txt").read_text()
    opened = tmp_path / "opened"
    subprocess.run(["bash", str(REPO / "manga_pipeline" / "fig_open.sh"), str(out / "p1.png"), str(key), str(opened)],
                   check=True, capture_output=True)
    from PIL import Image
    assert Image.open(opened / "p1.png").size == (1920, 1080)
    assert (opened / "fig.py").read_text().strip() == "print('draw')"
    assert "SECRET LABEL" in (opened / "codex.log").read_text()


def test_render_fig_part_job_generates_and_encrypts(tmp_path):
    key = tmp_path / "priv.pem"
    pub = tmp_path / "pub.pem"
    subprocess.run(["openssl", "genpkey", "-algorithm", "RSA", "-pkeyopt", "rsa_keygen_bits:2048", "-out", str(key)],
                   check=True, capture_output=True)
    subprocess.run(["openssl", "pkey", "-in", str(key), "-pubout", "-out", str(pub)], check=True, capture_output=True)
    bindir = tmp_path / "bin"
    bindir.mkdir()
    codex = bindir / "codex"
    codex.write_text(STUB_OK)
    codex.chmod(codex.stat().st_mode | stat.S_IEXEC)
    home = tmp_path / "codex_home"
    home.mkdir()
    jf = tmp_path / "jobs.json"
    jf.write_text(json.dumps([{"n": 1, "prompt": "cutaway", "refs": [], "out": "p1.png", "aspect": "fig",
                               "mode": "part", "pubkey": pub.read_text()}]))
    out = tmp_path / "out"
    env = dict(os.environ, PATH=f"{bindir}:{os.environ['PATH']}", CODEX_HOME=str(home), PYTHON=sys.executable,
               MANGA_DATE="2026-12-11", MANGA_RUN_ID="r1")
    r = subprocess.run(["bash", str(RENDER), str(jf), str(out)], env=env, capture_output=True, text=True)
    assert r.returncode == 0, r.stderr
    assert json.loads((out / "status.json").read_text())["panels"] == {"1": "ok"}
    calls = (home / "calls.txt").read_text()
    assert "image_generation" in calls and "read-only" in calls
    opened = tmp_path / "opened"
    subprocess.run(["bash", str(REPO / "manga_pipeline" / "fig_open.sh"), str(out / "p1.png"), str(key), str(opened)],
                   check=True, capture_output=True)
    from PIL import Image
    assert Image.open(opened / "p1.png").size == (1536, 1024)               # 生成されたままの大きさ


# --- コマの絵のモデルと推論の強さ（2026-12-17） ---

STUB_HEADER = r"""#!/usr/bin/env bash
# 偽 codex: 引数を記録し、本物と同じ形のログの先頭を出して PNG を1枚置く
echo "$@" >> "$CODEX_HOME/calls.txt"
cat > /dev/null
model=gpt-6.3-astra; effort=none
while [ $# -gt 0 ]; do
  case "$1" in
    -m) model=$2; shift ;;
    -c) case "$2" in model_reasoning_effort=*) effort=${2#*=} ;; esac; shift ;;
  esac
  shift
done
echo "model: $model"; echo "reasoning effort: $effort"
d="$CODEX_HOME/generated_images/thread-$RANDOM$RANDOM"; mkdir -p "$d"
"$PYTHON" -c "from PIL import Image; Image.new('RGB',(1536,1024),'white').save('$d/ig_1.png')"
"""


def _run_jobs(tmp_path, stub, extra):
    bindir = tmp_path / "bin"
    bindir.mkdir()
    codex = bindir / "codex"
    codex.write_text(stub)
    codex.chmod(codex.stat().st_mode | stat.S_IEXEC)
    home = tmp_path / "codex_home"
    home.mkdir()
    ref = REPO / "assets/manga/corgi_sensei_sheet.png"
    jobs = [{"n": 1, "prompt": "scene", "refs": [str(ref)], "out": "p1.png", "aspect": "wide", **extra}]
    jf = tmp_path / "jobs.json"
    jf.write_text(json.dumps(jobs))
    out = tmp_path / "out"
    env = dict(os.environ, PATH=f"{bindir}:{os.environ['PATH']}", CODEX_HOME=str(home),
               PYTHON=sys.executable, MANGA_DATE="2026-12-17", MANGA_RUN_ID="r2")
    r = subprocess.run(["bash", str(RENDER), str(jf), str(out)], env=env, capture_output=True, text=True)
    return r, json.loads((out / "status.json").read_text()), out, home


def test_render_without_settings_passes_no_model_flags(tmp_path):
    r, st, out, home = _run_jobs(tmp_path, STUB_HEADER, {})
    assert r.returncode == 0, r.stderr
    calls = (home / "calls.txt").read_text()
    assert " -m " not in calls and "model_reasoning_effort" not in calls
    rec = json.loads((out / "p1.json").read_text())
    assert rec["model"] == "gpt-6.3-astra" and rec["reasoning_effort"] == "none"
    assert rec["requested"] == {"model": None, "reasoning_effort": None}
    assert rec["run_id"] == "r2" and rec["images"] == 1 and rec["result"] == "ok"
    assert st["render"]["1"]["reasoning_effort"] == "none"


def test_render_passes_model_and_effort_and_records_them(tmp_path):
    r, st, out, home = _run_jobs(tmp_path, STUB_HEADER, {"model": "gpt-6.3-astra", "reasoning_effort": "medium"})
    assert r.returncode == 0, r.stderr
    calls = (home / "calls.txt").read_text()
    assert "-m gpt-6.3-astra" in calls and "-c model_reasoning_effort=medium" in calls
    rec = json.loads((out / "p1.json").read_text())
    assert rec["reasoning_effort"] == "medium" and rec["requested"]["reasoning_effort"] == "medium"
    assert st["render"]["1"] == {"model": "gpt-6.3-astra", "reasoning_effort": "medium",
                                 "secs": rec["secs"], "images": 1}


def test_failed_panel_is_recorded_in_status_but_has_no_sidecar(tmp_path):
    stub = STUB_HEADER.replace('d="$CODEX_HOME', 'exit 3\nd="$CODEX_HOME')
    r, st, out, _ = _run_jobs(tmp_path, stub, {"reasoning_effort": "medium"})
    assert r.returncode != 0
    assert st["panels"] == {"1": "failed"} and st["render"]["1"]["images"] == 0
    assert not (out / "p1.json").exists()


def test_workflow_publishes_render_records():
    wf = (REPO / ".github/workflows/manga_render.yml").read_text()
    assert 'panels/p*.json "$PUB/$MANGA_SUBDIR/"' in wf
    assert '>> "$PUB/$MANGA_SUBDIR/runs.jsonl"' in wf
