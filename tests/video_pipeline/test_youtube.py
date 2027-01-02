import json
import sys
from pathlib import Path

B = Path(__file__).resolve().parents[2] / "video_pipeline"
sys.path.insert(0, str(B))

import youtube  # noqa: E402


def v(**k):
    return dict(dict(key="H1", size="h", title="題<1>", desc="前文\nくわしくはnoteの記事で👇\n【noteのURL】\n後ろ", tags="日本株,株式投資", comment="c", todo=[]), **k)


def test_body_is_always_private_and_declares_ai():
    s = youtube.body(v())["status"]
    assert s == {"privacyStatus": "private", "selfDeclaredMadeForKids": False, "containsSyntheticMedia": True}


def test_body_replaces_note_url_and_bad_characters():
    s = youtube.body(v())["snippet"]
    assert "【noteのURL】" not in s["description"] and youtube.NOTE in s["description"]
    assert s["title"] == "題＜1＞" and s["tags"] == ["日本株", "株式投資"]


def test_body_keeps_limits():
    s = youtube.body(v(title="あ" * 200, desc="あ" * 9000, tags=",".join(["あ" * 30] * 40)))["snippet"]
    assert len(s["title"]) == 100 and len(s["description"].encode()) <= 5000 and len(",".join(s["tags"])) < 500


def setup(tmp_path, monkeypatch, thumb_ok=True, channel=youtube.CHANNEL):
    monkeypatch.chdir(tmp_path)
    (tmp_path / "out").mkdir()
    (tmp_path / "out/H1.json").write_text(json.dumps(v()), encoding="utf-8")
    (tmp_path / "out/H1_thumb.jpg").write_bytes(b"j")
    sent = []
    monkeypatch.setattr(youtube, "token", lambda *_: "t")
    monkeypatch.setattr(youtube, "put", lambda *_: sent.append(1) or {"id": "abc", "snippet": {"channelTitle": channel}, "status": {"privacyStatus": "private"}})

    def call(*a, **k):
        if not thumb_ok:
            raise youtube.Stop("だめ")
    monkeypatch.setattr(youtube, "call", call)
    return sent


def test_uploads_once_and_records_id(tmp_path, monkeypatch, capsys):
    sent = setup(tmp_path, monkeypatch)
    youtube.main(["H1"]), youtube.main(["H1"])
    assert sent == [1] and json.loads((tmp_path / "out/H1.json").read_text(encoding="utf-8"))["yt"] == "abc"
    assert "注意" not in capsys.readouterr().out


def test_thumbnail_failure_keeps_id_and_wrong_channel_warns(tmp_path, monkeypatch, capsys):
    setup(tmp_path, monkeypatch, False, "別のチャンネル")
    youtube.main(["H1"])
    d = json.loads((tmp_path / "out/H1.json").read_text(encoding="utf-8"))
    assert d["yt"] == "abc" and "サムネイルは付けられなかった" in d["todo"][1]
    assert "別のチャンネル" in capsys.readouterr().out


def test_no_key_does_not_stop_delivery(tmp_path, monkeypatch, capsys):
    monkeypatch.setattr(youtube, "token", lambda *_: (_ for _ in ()).throw(youtube.Stop("Secrets not set")))
    youtube.main(["V1"])
    assert "入れなかった" in capsys.readouterr().out
