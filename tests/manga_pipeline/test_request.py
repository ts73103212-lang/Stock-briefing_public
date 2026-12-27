import copy
import json
from pathlib import Path

import pytest

from manga_pipeline.request import REF_FILES, build_jobs, load_request

REPO = Path(__file__).resolve().parents[2]

OK = {"date": "2026-11-24", "run_id": "r1",
      "panels": [{"n": 1, "prompt": "Corgi sensei stands on the right, pointing at a falling chart.",
                  "refs": ["corgi"]}]}


def _req(mutate):
    r = copy.deepcopy(OK)
    mutate(r)
    return json.dumps(r)


def _panels(k):
    return [{"n": i, "prompt": "x", "refs": ["mirai"]} for i in range(1, k + 1)]


def test_load_request_ok():
    req = load_request(json.dumps(OK))
    assert req["date"] == "2026-11-24"
    assert req["panels"][0]["n"] == 1


@pytest.mark.parametrize("mutate", [
    lambda r: r["panels"][0].update(n=0),
    lambda r: r["panels"][0].update(n=9),
    lambda r: r.update(panels=[{"n": 2, "prompt": "a", "refs": ["corgi"]},
                               {"n": 2, "prompt": "b", "refs": ["corgi"]}]),
    lambda r: r.update(panels=[]),
    lambda r: r.update(panels=_panels(8) + [{"n": 1, "prompt": "x", "refs": ["mirai"]}]),
    lambda r: r["panels"][0].update(refs=[]),
    lambda r: r["panels"][0].update(refs=["bob"]),
    lambda r: r["panels"][0].update(prompt=""),
    lambda r: r["panels"][0].update(prompt="a" * 1501),
    lambda r: r.update(date="2026/11/24"),
    lambda r: r.update(run_id="r5"),
    lambda r: r.update(run_id="r0"),
], ids=["n0", "n9", "dup", "empty", "nine", "refs_empty", "refs_unknown",
        "prompt_empty", "prompt_long", "date_slash", "run_r5", "run_r0"])
def test_load_request_rejects(mutate):
    with pytest.raises(ValueError):
        load_request(_req(mutate))


def test_load_request_rejects_invalid_json():
    with pytest.raises(ValueError):
        load_request("{not json")


def test_build_jobs_prefixes_common():
    common = (REPO / "docs/manga/prompt-common.md").read_text(encoding="utf-8").strip()
    jobs = build_jobs(load_request(json.dumps(OK)), REPO)
    assert jobs[0]["prompt"].startswith(common)
    assert jobs[0]["prompt"].endswith("Scene: " + OK["panels"][0]["prompt"])
    assert jobs[0]["n"] == 1 and jobs[0]["out"] == "p1.png"


def test_build_jobs_ref_paths():
    req = _req(lambda r: r["panels"][0].update(refs=["corgi", "gonda"]))
    refs = build_jobs(load_request(req), REPO)[0]["refs"]
    assert len(refs) == 2
    for p in refs:
        assert Path(p).is_absolute() and Path(p).exists()
    assert refs[0].endswith(REF_FILES["corgi"])


def test_cli_writes_jobs(tmp_path):
    import subprocess, sys
    rf = tmp_path / "request.json"
    rf.write_text(json.dumps(OK), encoding="utf-8")
    out = tmp_path / "jobs.json"
    subprocess.run([sys.executable, "-m", "manga_pipeline.request", "--request-file", str(rf),
                    "--repo", str(REPO), "--out", str(out)], check=True, cwd=REPO)
    jobs = json.loads(out.read_text(encoding="utf-8"))
    assert jobs[0]["out"] == "p1.png"


# --- track / aspect / kuro（note 漫画・設定画。設計書 2026-11-29 §7.2） ---
from manga_pipeline.request import out_subdir  # noqa: E402


def test_track_and_aspect_defaults():
    req = load_request(json.dumps(OK))
    assert out_subdir(req) == "manga/2026-11-24"
    assert build_jobs(req, REPO)[0]["aspect"] == "square"


def test_note_wide_subdir_and_common():
    req = load_request(_req(lambda r: r.update(track="note", aspect="wide", slot="a1")))
    assert out_subdir(req) == "manga/note/2026-11-24/a1"
    jobs = build_jobs(req, REPO)
    assert jobs[0]["aspect"] == "wide"
    common = (REPO / "docs/manga/prompt-common-wide.md").read_text(encoding="utf-8").strip()
    assert jobs[0]["prompt"].startswith(common)


def test_sheet_allows_empty_refs():
    def m(r):
        r.update(track="sheet", aspect="sheet")
        r["panels"][0]["refs"] = []
    req = load_request(_req(m))
    assert out_subdir(req) == "manga/sheet/2026-11-24"
    jobs = build_jobs(req, REPO)
    assert jobs[0]["refs"] == [] and jobs[0]["aspect"] == "sheet"
    common = (REPO / "docs/manga/prompt-sheet.md").read_text(encoding="utf-8").strip()
    assert jobs[0]["prompt"].startswith(common)


@pytest.mark.parametrize("mutate", [
    lambda r: r.update(track="x"),
    lambda r: r.update(aspect="x"),
    lambda r: r.update(track="note", aspect="sheet"),
    lambda r: r.update(track="sheet", aspect="wide"),
    lambda r: (r.update(track="note", aspect="wide", slot="a1"), r["panels"][0].update(refs=[])),
], ids=["track_bad", "aspect_bad", "note_sheet", "sheet_wide", "note_refs_empty"])
def test_track_aspect_rejects(mutate):
    with pytest.raises(ValueError):
        load_request(_req(mutate))


def test_kuro_ref_known():
    assert REF_FILES["kuro"] == "assets/manga/kuro_sheet.png"


def test_cli_rejects_track_or_aspect_other_than_expected(tmp_path):
    # note の依頼で track を書き忘れると朝マンガの置き場所に入ってしまう → CLI で note/wide を必須にできる
    import json as _json
    from manga_pipeline import request as _rq
    r = tmp_path / "r.json"
    r.write_text(_json.dumps({"date": "2026-11-30", "run_id": "r1",
                              "panels": [{"n": 1, "prompt": "x", "refs": ["corgi"]}]}), encoding="utf-8")
    import pytest as _pt
    with _pt.raises(SystemExit) as e:
        _rq.main(["--request-file", str(r), "--repo", ".", "--out", str(tmp_path / "j.json"),
                  "--track", "note", "--aspect", "wide"])
    assert "track" in str(e.value.code)  # argparse の使い方エラー（code 2）ではなく、track の不一致で止まる
    assert not (tmp_path / "j.json").exists()


@pytest.mark.parametrize("slot", [None, "", "A1", "a/1", "../x", "a" * 13])
def test_note_requires_a_simple_slot(slot):
    # 同じ日の記事どうし（日次の1本目・長文・週末の有料）でコマを混ぜないため、note は slot ごとに置き場所を分ける
    def m(r):
        r.update(track="note", aspect="wide")
        if slot is not None:
            r["slot"] = slot
    with pytest.raises(ValueError, match="slot"):
        load_request(_req(m))


def test_slot_only_for_note():
    with pytest.raises(ValueError, match="slot"):
        load_request(_req(lambda r: r.update(slot="a1")))


def test_setting_is_prefixed_to_every_panel():
    # 6〜8コマの背景をそろえるため、全コマ共通の場所の一文を場面文の前に付ける（2026-12-02）
    req = load_request(_req(lambda r: r.update(setting="A bright modern office with large windows.")))
    jobs = build_jobs(req, REPO)
    assert all("Setting (the same place in every panel): A bright modern office with large windows." in j["prompt"]
               for j in jobs)


@pytest.mark.parametrize("setting", ["", "x" * 301, 5])
def test_setting_must_be_short_text(setting):
    with pytest.raises(ValueError, match="setting"):
        load_request(_req(lambda r: r.update(setting=setting)))


def test_run_ids_allow_three_redraws():
    assert load_request(_req(lambda r: r.update(run_id="r4")))["run_id"] == "r4"


# --- track "fig"（記事の図を Codex の作図コードで描く。docs/figs/README.md） ---
PUB = "-----BEGIN PUBLIC KEY-----\nMIIBIjANBgkqhkiG9w0BAQEFAAOCAQ8AMIIBCgKCAQEA\n-----END PUBLIC KEY-----\n"


def _fig(mutate=lambda r: None):
    r = {"date": "2026-12-09", "run_id": "r5", "track": "fig", "aspect": "fig", "slot": "a1", "pubkey": PUB,
         "panels": [{"n": 1, "prompt": "x" * 5000}, {"n": 2, "prompt": "Dot plot", "refs": []}]}
    mutate(r)
    return json.dumps(r)


def test_fig_request_ok_and_jobs():
    req = load_request(_fig())
    jobs = build_jobs(req, REPO)
    assert [j["mode"] for j in jobs] == ["code", "code"]
    assert jobs[0]["out"] == "p1.png" and jobs[0]["refs"] == [] and jobs[0]["pubkey"] == PUB
    assert "House style" in jobs[1]["prompt"] and jobs[1]["prompt"].endswith("Dot plot")


def test_fig_out_subdir():
    from manga_pipeline.request import out_subdir
    assert out_subdir(load_request(_fig())) == "manga/fig/2026-12-09/a1"


@pytest.mark.parametrize("mutate", [
    lambda r: r.pop("pubkey"),
    lambda r: r.update(pubkey="not a key"),
    lambda r: r.pop("slot"),
    lambda r: r.update(aspect="wide"),
    lambda r: r.update(run_id="r10"),
    lambda r: r["panels"][0].update(prompt="x" * 12001),
    lambda r: r["panels"][0].update(refs=["corgi"]),
], ids=["no_pubkey", "bad_pubkey", "no_slot", "fig_wide", "run_id", "too_long", "refs"])
def test_fig_rejects(mutate):
    with pytest.raises(ValueError):
        load_request(_fig(mutate))


def test_pubkey_only_for_fig():
    with pytest.raises(ValueError):
        load_request(_req(lambda r: r.update(pubkey=PUB)))


def test_fig_part_kind_builds_image_job():
    req = load_request(_fig(lambda r: r["panels"][1].update(kind="part", prompt="Cutaway of a turbofan")))
    jobs = build_jobs(req, REPO)
    assert [j["mode"] for j in jobs] == ["code", "part"]
    assert "Absolutely no text" in jobs[1]["prompt"] and jobs[1]["prompt"].endswith("Cutaway of a turbofan")
    assert jobs[1]["pubkey"] == PUB and jobs[1]["refs"] == []


def test_fig_rejects_unknown_kind():
    with pytest.raises(ValueError):
        load_request(_fig(lambda r: r["panels"][0].update(kind="photo")))


# --- コマの絵のモデルと推論の強さ（2026-12-17） ---

def _note(**extra):
    r = {"date": "2026-12-17", "run_id": "r1", "track": "note", "aspect": "wide", "slot": "cmp",
         "panels": [{"n": 1, "prompt": "x", "refs": ["mirai"]}], **extra}
    return load_request(json.dumps(r))


def test_note_default_is_astra_medium():
    """2026-12-17 ユーザー判断：note の毎日の設定は Astra 6.3 Medium。朝マンガには付けない。"""
    from manga_pipeline import request as rq
    assert rq.IMAGE_DEFAULTS == {"note": {"model": "gpt-6.3-astra", "reasoning_effort": "medium"}}
    job = build_jobs(_note(), REPO)[0]
    assert job["model"] == "gpt-6.3-astra" and job["reasoning_effort"] == "medium"


def test_empty_default_passes_nothing(monkeypatch):
    """既定を {} に戻せば（戻し方）、job にモデル・推論の強さを入れない（Codex の既定のまま描く）。"""
    from manga_pipeline import request as rq
    monkeypatch.setitem(rq.IMAGE_DEFAULTS, "note", {})
    job = build_jobs(_note(), REPO)[0]
    assert "model" not in job and "reasoning_effort" not in job
    job = build_jobs(load_request(json.dumps(OK)), REPO)[0]
    assert "model" not in job and "reasoning_effort" not in job


def test_request_model_and_effort_reach_jobs():
    job = build_jobs(_note(model="gpt-6.3-astra", reasoning_effort="medium"), REPO)[0]
    assert job["model"] == "gpt-6.3-astra" and job["reasoning_effort"] == "medium"


def test_track_default_applies_and_request_overrides(monkeypatch):
    from manga_pipeline import request as rq
    monkeypatch.setitem(rq.IMAGE_DEFAULTS, "note", {"model": "gpt-6.3-astra", "reasoning_effort": "medium"})
    job = build_jobs(_note(), REPO)[0]
    assert job["model"] == "gpt-6.3-astra" and job["reasoning_effort"] == "medium"
    job = build_jobs(_note(reasoning_effort="none"), REPO)[0]
    assert job["reasoning_effort"] == "none"
    job = build_jobs(load_request(json.dumps(OK)), REPO)[0]     # 朝マンガには note の既定は効かない
    assert "reasoning_effort" not in job


@pytest.mark.parametrize("extra", [{"reasoning_effort": "max"}, {"reasoning_effort": 1},
                                   {"model": "GPT 6"}, {"model": "a;rm -rf /"}, {"model": ""}])
def test_rejects_bad_model_or_effort(extra):
    with pytest.raises(ValueError):
        _note(**extra)


# --- 動画の部品（track video / aspect raw、2026-12-28 試作） ---

def _video(mutate=lambda r: None):
    r = {"date": "2026-12-28", "run_id": "r1", "track": "video", "aspect": "raw", "slot": "bg",
         "panels": [{"n": 1, "prompt": "Background art only.", "refs": []},
                    {"n": 2, "prompt": "Waist-up shot.", "refs": ["kuro"]}]}
    mutate(r)
    return json.dumps(r)


def test_video_request_ok_and_subdir():
    req = load_request(_video())
    assert str(out_subdir(req)) == "manga/video/2026-12-28/bg"
    jobs = build_jobs(req, REPO)
    assert [j["aspect"] for j in jobs] == ["raw", "raw"]
    assert jobs[0]["prompt"].startswith("Japanese anime style")


@pytest.mark.parametrize("mutate", [
    lambda r: r.update(aspect="wide"),
    lambda r: r.update(track="note"),
    lambda r: r.pop("slot"),
    lambda r: r.update(slot="../x"),
])
def test_video_rejects(mutate):
    with pytest.raises(ValueError):
        load_request(_video(mutate))
