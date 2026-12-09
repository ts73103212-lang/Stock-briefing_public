"""fig_run.sh の待機と取り出し（FIG_DISPATCHED=1。gh を使わない経路）を、ローカルの manga ブランチで確かめる。"""
import json
import shutil
import subprocess
from pathlib import Path

import pytest

ROOT = Path(__file__).resolve().parents[2]
SCRIPT = ROOT / "manga_pipeline" / "fig_run.sh"

pytestmark = pytest.mark.skipif(not (shutil.which("openssl") and shutil.which("git")),
                                reason="openssl と git が要る")


def sh(*args, cwd=None):
    subprocess.run(args, cwd=cwd, check=True, capture_output=True)


def bundle(tmp, n, pub, files):
    """render.sh と同じ形の暗号化の束を作る。"""
    b = tmp / f"b{n}"
    b.mkdir()
    for name, data in files.items():
        (b / name).write_bytes(data)
    sh("tar", "-cf", str(tmp / "plain.tar"), "-C", str(b), ".")
    sh("openssl", "rand", "-out", str(tmp / "key"), "-hex", "32")
    sh("openssl", "enc", "-aes-256-cbc", "-pbkdf2", "-salt", "-pass", f"file:{tmp / 'key'}",
       "-in", str(tmp / "plain.tar"), "-out", str(tmp / f"bundle_{n}.data.enc"))
    sh("openssl", "pkeyutl", "-encrypt", "-pubin", "-inkey", str(pub), "-pkeyopt", "rsa_padding_mode:oaep",
       "-pkeyopt", "rsa_oaep_md:sha256", "-in", str(tmp / "key"), "-out", str(tmp / f"bundle_{n}.key.enc"))
    out = tmp / f"p{n}.png"
    sh("tar", "-cf", str(out), "-C", str(tmp), f"bundle_{n}.key.enc", f"bundle_{n}.data.enc")
    return out


@pytest.fixture
def setup(tmp_path):
    work = tmp_path / "codex"
    (work / "a1_f1").mkdir(parents=True)
    (work / "a2_f1").mkdir()
    (work / "a1_f1" / "fix.md").write_text("- bigger labels\n")
    sh("openssl", "genpkey", "-algorithm", "RSA", "-pkeyopt", "rsa_keygen_bits:2048", "-out", str(work / "key.pem"))
    sh("openssl", "pkey", "-in", str(work / "key.pem"), "-pubout", "-out", str(work / "pub.pem"))
    req = {"date": "2026-12-10", "run_id": "r2", "slot": "d"}
    (work / "req.json").write_text(json.dumps(req))
    (work / "map.json").write_text(json.dumps({"1": "a1_f1", "2": "a2_f1"}))

    origin = tmp_path / "origin"
    sh("git", "init", "-q", "-b", "manga", str(origin))
    d = origin / "manga" / "fig" / "2026-12-10" / "d"
    d.mkdir(parents=True)
    enc = tmp_path / "enc"
    enc.mkdir()
    shutil.copy(bundle(enc, 1, work / "pub.pem", {"p1.png": b"PNG1", "fig.py": b"print(1)\n", "codex.log": b"log"}),
                d / "p1.png")
    (d / "status.json").write_text(json.dumps({
        "date": "2026-12-10", "run_id": "r2", "finished_at": "2026-12-10T16:50:00+09:00",
        "auth": "ok", "panels": {"1": "ok", "2": "failed"}}))
    sh("git", "-c", "user.name=t", "-c", "user.email=t@t", "add", "-A", cwd=origin)
    sh("git", "-c", "user.name=t", "-c", "user.email=t@t", "commit", "-qm", "x", cwd=origin)

    clone = tmp_path / "clone"
    sh("git", "init", "-q", str(clone))
    sh("git", "remote", "add", "origin", str(origin), cwd=clone)
    return work, clone


def run(work, clone, t0):
    env = {"PATH": "/usr/bin:/bin:/usr/local/bin", "HOME": str(clone),
           "FIG_DISPATCHED": "1", "FIG_T0": t0, "TZ": "Asia/Tokyo"}
    return subprocess.run(["bash", str(SCRIPT), str(work), str(work / "req.json"), "2359"],
                          cwd=clone, env=env, capture_output=True, text=True, timeout=120)


def test_extracts_ok_items_and_reports_failed(setup):
    work, clone = setup
    r = run(work, clone, "2026-12-10T16:40:00+09:00")
    assert r.returncode == 1, r.stdout + r.stderr          # 2 は描けていない
    dest = work / "a1_f1" / "r2"
    assert (dest / "p.png").read_bytes() == b"PNG1"
    assert (dest / "fig.py").read_text() == "print(1)\n"
    assert (dest / "fix.md").exists() and not (work / "a1_f1" / "fix.md").exists()
    assert "a2_f1: 描けませんでした" in r.stdout
    assert (work / "runs.txt").read_text().split() == ["r2"]


def test_timeout_when_status_is_older_than_t0(setup):
    work, clone = setup
    # 打ち切りをすでに過ぎた時刻にして、古い status.json を待ち続けずに 3 で終わることを見る
    env_limit = "0000"
    r = subprocess.run(["bash", str(SCRIPT), str(work), str(work / "req.json"), env_limit], cwd=clone,
                       env={"PATH": "/usr/bin:/bin:/usr/local/bin", "HOME": str(clone), "FIG_DISPATCHED": "1",
                            "FIG_T0": "2026-12-10T17:00:00+09:00", "TZ": "Asia/Tokyo"},
                       capture_output=True, text=True, timeout=120)
    assert r.returncode == 3, r.stdout + r.stderr
