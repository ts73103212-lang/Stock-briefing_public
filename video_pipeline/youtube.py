"""できた動画を YouTube に「非公開」で入れる。公開・公開予約はしない（ユーザーが Studio で行う）。

使い方: python youtube.py <key,key,…>     … out/<key>.json・.mp4・_thumb.jpg を使う。deliver.py の前に動かす
        python youtube.py --selftest       … 合鍵の受け渡しだけを試す（YouTube には何も送らない）
        python youtube.py --check          … 本物の合鍵が出るかだけを確かめる（YouTube には何も送らない）

- 合鍵（1時間で切れる）は .github/workflows/youtube_token.yml から、暗号化して受け取る。gh api が使えるセッションが要る
- 入れた動画の番号は out/<key>.json の "yt" に残る。"yt" があるものは二度入れない
- 失敗しても終了コードは 0（納品を止めない）。理由は「YouTube:」で始まる行に出す
"""
import base64, json, os, secrets, subprocess, sys, tempfile, time, urllib.error, urllib.request

REPO = "ts73103212-lang/Stock-briefing_public"
CHANNEL = "株コーギーのマーケット日記"
API = "https://www.googleapis.com/upload/youtube/v3"
NOTE = "くわしくは、プロフィールのリンクからnoteの記事へ。"


class Stop(Exception):
    pass


def gh(*a):
    r = subprocess.run(["gh", "api", *a], capture_output=True, text=True)
    if r.returncode:
        raise Stop(f"GitHub を使えない: {(r.stderr or r.stdout).strip()[:200]}")
    return json.loads(r.stdout) if r.stdout.strip() else None


def token(selftest=False, wait=300):
    """合鍵を1つ受け取る"""
    with tempfile.TemporaryDirectory() as d:
        k, p = f"{d}/k.pem", f"{d}/p.der"
        subprocess.run(["openssl", "genpkey", "-quiet", "-algorithm", "RSA", "-pkeyopt", "rsa_keygen_bits:4096", "-out", k], check=True, capture_output=True)
        subprocess.run(["openssl", "pkey", "-in", k, "-pubout", "-outform", "DER", "-out", p], check=True, capture_output=True)
        nonce, w = secrets.token_hex(6), f"repos/{REPO}/actions/workflows/youtube_token.yml"
        gh("-X", "POST", f"{w}/dispatches", "-f", "ref=main", "-f", f"inputs[nonce]={nonce}",
           "-f", f"inputs[pubkey]={base64.b64encode(open(p, 'rb').read()).decode()}", "-f", f"inputs[selftest]={'true' if selftest else 'false'}")
        end = time.time() + wait
        while time.time() < end:
            time.sleep(6)
            run = next((r for r in gh(f"{w}/runs?per_page=10")["workflow_runs"] if nonce in r["display_title"]), None)
            if run and run["status"] == "completed":
                break
        else:
            raise Stop("合鍵が時間内に届かなかった")
        job = gh(f"repos/{REPO}/actions/runs/{run['id']}/jobs")["jobs"][0]["id"]
        notes = gh(f"repos/{REPO}/check-runs/{job}/annotations")
        enc = next((n["message"] for n in notes if n["title"] == "token"), None)
        if not enc:
            raise Stop("合鍵が出なかった: " + next((n["message"] for n in notes if n["title"] == "youtube_token"), "理由は不明"))
        out = b""
        for c in enc.split("."):
            out += subprocess.run(["openssl", "pkeyutl", "-decrypt", "-inkey", k, "-pkeyopt", "rsa_padding_mode:oaep", "-pkeyopt", "rsa_oaep_md:sha256"],
                                  input=base64.b64decode(c), check=True, capture_output=True).stdout
        return out.decode()


def clean(s):
    return s.replace("<", "＜").replace(">", "＞")


def cut(s, n):
    """UTF-8 で n バイトまで（YouTube の説明欄の上限はバイト数）"""
    return s.encode()[:n].decode(errors="ignore")


def body(v):
    """YouTube に送る内容。必ず非公開・子ども向けではない・AIの使用あり"""
    d = v["desc"].replace("くわしくはnoteの記事で👇\n【noteのURL】", NOTE).replace("【noteのURL】", NOTE)
    tags, n = [], 0
    for t in filter(None, map(str.strip, clean(v.get("tags") or "").split(","))):
        n += len(t) + 3  # 空白を含むタグは引用符の分も数えられる
        if n > 480:
            break
        tags.append(t)
    return {
        "snippet": {"title": clean(v["title"])[:100], "description": cut(clean(d), 4900), "tags": tags,
                    "categoryId": "27", "defaultLanguage": "ja", "defaultAudioLanguage": "ja"},
        "status": {"privacyStatus": "private", "selfDeclaredMadeForKids": False, "containsSyntheticMedia": True},
    }


def call(url, tok, data, method="POST", **h):
    q = urllib.request.Request(url, data=data, method=method, headers={"Authorization": f"Bearer {tok}", **{k.replace("_", "-"): str(x) for k, x in h.items()}})
    try:
        return urllib.request.urlopen(q, timeout=600)
    except urllib.error.HTTPError as e:
        t = e.read().decode(errors="replace")
        try:
            g = json.loads(t)["error"]
            t = f"{g['errors'][0].get('reason')}: {g['message']}"
        except Exception:
            pass
        raise Stop(f"YouTube が断った（{e.code}）{t[:200]}")
    except (urllib.error.URLError, OSError) as e:
        raise Stop(f"YouTube につながらない: {e}")


def put(v, mp4, tok):
    """動画を1本入れて、YouTube の返事を返す"""
    data = open(mp4, "rb").read()
    r = call(f"{API}/videos?uploadType=resumable&part=snippet,status", tok, json.dumps(body(v)).encode(),
             Content_Type="application/json; charset=UTF-8", X_Upload_Content_Type="video/mp4", X_Upload_Content_Length=len(data))
    return json.load(call(r.headers["Location"], tok, data, "PUT", Content_Type="video/mp4"))


def one(k, tok):
    f = f"out/{k}.json"
    v = json.load(open(f, encoding="utf-8"))
    if v.get("yt"):
        return print(f"YouTube: {k} は入れてある（{v['yt']}）")
    r = put(v, f"out/{k}.mp4", tok)
    v["yt"] = r["id"]
    v["todo"] = ["YouTube に非公開で入れてあります。題・説明欄・タグ・AIの使用は設定ずみ。「YouTube で開く」から再生して確かめる",
                 "公開設定で「スケジュールを設定」を選び、公開の日時を決める", "note の記事を先に公開しておく", "公開されたら、コメントを1つ書く"]
    if v["size"] == "h":
        v["todo"].insert(2, "最後の約6秒に「終了画面」を付ける")
    save = lambda: json.dump(v, open(f, "w", encoding="utf-8"), ensure_ascii=False)
    save()  # サムネイルで失敗しても、二度入れないように先に残す
    print(f"YouTube: {k} を非公開で入れた https://studio.youtube.com/video/{r['id']}/edit")
    got = r.get("snippet", {}).get("channelTitle")
    if got != CHANNEL:
        print(f"YouTube: 注意 入れた先のチャンネルが「{got}」。「{CHANNEL}」ではない。ユーザーに知らせる")
    if r.get("status", {}).get("privacyStatus") != "private":
        print(f"YouTube: 注意 {k} が非公開になっていない。すぐユーザーに知らせる")
    try:
        call(f"{API}/thumbnails/set?videoId={r['id']}", tok, open(f"out/{k}_thumb.jpg", "rb").read(), Content_Type="image/jpeg")
    except (Stop, OSError) as e:
        v["todo"].insert(1, "サムネイルは付けられなかったので、この画面から保存して付ける")
        save()
        print(f"YouTube: {k} のサムネイルは付けられなかった: {e}")


def main(a):
    if not a:
        sys.exit(__doc__)
    try:
        tok = token("--selftest" in a)
    except (Stop, subprocess.CalledProcessError, OSError) as e:
        return print(f"YouTube: 入れなかった。{e}")
    if a[0].startswith("--"):
        return print("YouTube: 受け渡しはできた" if "--check" in a or tok == "selftest-" + "x" * 900 else "YouTube: 受け取った中身が違う")
    for k in a[0].split(","):
        try:
            one(k, tok)
        except (Stop, OSError, KeyError, ValueError) as e:
            print(f"YouTube: {k} は入れられなかった。{e}")


if __name__ == "__main__":
    main(sys.argv[1:])
