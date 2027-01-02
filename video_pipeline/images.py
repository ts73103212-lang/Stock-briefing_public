"""動画用の画像を、1日数枚ずつ Codex で集める。手順は docs/video/image-task-prompt.md。

python images.py next [枚数] [依頼の置き場所]   … 次に描く分を選び、manga_render.yml に渡す JSON を作る（リポジトリのルートで使う）
python images.py take <依頼.json> <絵のフォルダ> <確認用の絵.jpg>   … 届いた絵を部品にして parts/ に入れ、確認用の1枚を作る
python images.py drop <名前>                        … だめな絵を取り消す（あとの日に描き直す。2回だめなら候補から外す）
python images.py done                              … そろった分を queue.json から FIGS.md の一覧へ移す

queue.json の1件: 背景 {"name","kind":"bg","label","prompt"}（縦と横で2枚）／小物 {"name","kind":"obj","items":[[名前,説明,英語]×8]}（1枚を8個に切る）
"""
import datetime, json, os, subprocess, sys
from pathlib import Path

B = Path(__file__).resolve().parent
P, Q, F = B / "parts", B / "queue.json", B / "FIGS.md"
SIZE = {"v": (1080, 1920), "h": (1920, 1080)}
SHAPE = {"v": "Tall portrait picture (9:16).", "h": "Wide landscape picture (16:9)."}
BG = (" Background art only: no people, no animals, no text, no numbers, no logos, no flags. Keep the lower half calm and "
      "uncluttered (characters and captions are placed there). Deep perspective, rich light, a clear main motif in the upper half.")
OBJ = (" Exactly 8 separate objects in a grid of 4 columns and 2 rows, one object in the center of each cell, wide empty gaps between them, "
       "nothing touching or overlapping. Flat solid pure green (#00FF00) background everywhere, no shadows on the background, no green on the objects. "
       "Simple chunky shapes that read well at a small size. Order, left to right: ")


def load():
    return json.loads(Q.read_text(encoding="utf-8"))


def save(q):
    Q.write_text("[\n" + ",\n".join(json.dumps(x, ensure_ascii=False) for x in q) + "\n]\n", encoding="utf-8")


def lack(x):
    """まだ無い絵（背景は v・h、小物は o）"""
    if x["kind"] == "bg":
        return [s for s in "vh" if not (P / f"bg_{x['name']}_{s}.jpg").exists()]
    return [] if all((P / f"{i[0]}.webp").exists() for i in x["items"]) else ["o"]


def prompt(x, s):
    if s == "o":
        return OBJ.strip() + " " + "; ".join(f"{n}) {i[2]}" for n, i in enumerate(x["items"], 1)) + "."
    return f"{SHAPE[s]} {x['prompt']}{BG}"


def pick(q, n):
    return [(x["name"], s, prompt(x, s)) for x in q for s in lack(x)][:n]


def request(got, date, slot="stock"):
    # 推論の強さは low（Codex の使用量を抑える。2027-01-03）
    return {"date": date, "run_id": "r1", "track": "video", "aspect": "raw", "slot": slot, "reasoning_effort": "low",
            "panels": [{"n": i, "prompt": p, "refs": []} for i, (_, _, p) in enumerate(got, 1)]}


def fit(src, dst, size):
    from PIL import Image
    im = Image.open(src).convert("RGB")
    w, h = size
    if (im.width > im.height) != (w > h):
        raise ValueError(f"縦と横が逆（{im.width}x{im.height}）")
    k = max(w / im.width, h / im.height)
    im = im.resize((round(im.width * k), round(im.height * k)), Image.LANCZOS)
    a, b = (im.width - w) // 2, (im.height - h) // 2
    im.crop((a, b, a + w, b + h)).save(dst, quality=88, optimize=True, progressive=True)


def take(req, src, sheet):
    from PIL import Image
    q = {x["name"]: x for x in load()}
    shown = []
    st = Path(src) / "status.json"
    ok = json.loads(st.read_text(encoding="utf-8"))["panels"] if st.exists() else {}
    for p in json.loads(Path(req).read_text(encoding="utf-8"))["what"]:
        x, s, f = q[p["name"]], p["shape"], Path(src) / f"p{p['n']}.png"
        if not f.exists() or ok.get(str(p["n"]), "ok") != "ok":
            print(f"{x['name']} {s}: 届いていない（あとの日に回る）")
            continue
        try:
            if s == "o":
                subprocess.run([sys.executable, "cutobj.py", str(f.resolve()), ",".join(i[0] for i in x["items"]), str(P)], cwd=B, check=True, capture_output=True, text=True)
            else:
                fit(f, P / f"bg_{x['name']}_{s}.jpg", SIZE[s])
            shown.append(f)
            print(f"{x['name']} {s}: 部品にした")
        except (subprocess.CalledProcessError, ValueError, OSError) as e:
            print(f"{x['name']} {s}: 部品にできない {getattr(e, 'stderr', '') or e}"[:400])
            drop(x["name"])
    if shown:
        I = [Image.open(f).convert("RGB") for f in shown]
        I = [i.resize((round(i.width * 620 / i.height), 620)) for i in I]
        out = Image.new("RGB", (sum(i.width + 8 for i in I), 620), "white")
        a = 0
        for i in I:
            out.paste(i, (a, 0))
            a += i.width + 8
        out.save(sheet, quality=85)
        print(f"確認用: {sheet}（左から {len(I)}枚）")


def drop(name):
    q = load()
    x = next(i for i in q if i["name"] == name)
    for f in ([P / f"bg_{name}_{s}.jpg" for s in "vh"] if x["kind"] == "bg" else [P / f"{i[0]}.webp" for i in x["items"]]):
        f.unlink(missing_ok=True)
    x["bad"] = x.get("bad", 0) + 1
    if x["bad"] >= 2:
        q.remove(x)
        print(f"{name}: 2回だめだったので候補から外した")
    save(q)


def done():
    q, t = load(), F.read_text(encoding="utf-8")
    ok = [x for x in q if not lack(x)]
    L = t.split("\n")
    for x in ok:
        i = next(n for n, l in enumerate(L) if l.startswith("- 背景（" if x["kind"] == "bg" else "- 小物（"))
        L[i] += f"　{x['name']} {x['label']}" if x["kind"] == "bg" else "".join(f"　{a} {b}" for a, b, _ in x["items"])
    F.write_text("\n".join(L), encoding="utf-8")
    save([x for x in q if x not in ok])
    print(f"一覧に足した: {', '.join(x['name'] for x in ok) or 'なし'}／残り {sum(len(lack(x)) for x in q)}枚")


def today_done():
    """今日（日本時間）parts/ に絵を入れたコミットがあるか。同じ日に二重で頼まないため"""
    d = (datetime.datetime.now(datetime.timezone.utc) + datetime.timedelta(hours=9)).strftime("%Y-%m-%d")
    r = subprocess.run(["git", "log", "-1", f"--since={d}T00:00:00+09:00", "--format=%h", "--", str(P)], cwd=B, capture_output=True, text=True)
    return bool(r.stdout.strip())


def main(a):
    if a[:1] == ["next"]:
        n, out = int(a[1]) if len(a) > 1 else 3, Path(a[2] if len(a) > 2 else "request.json")
        if today_done():
            return print("今日はもう集めた")
        got = pick(load(), min(n, 8))
        if not got:
            return print("残りなし")
        d = (datetime.datetime.now(datetime.timezone.utc) + datetime.timedelta(hours=9)).strftime("%Y-%m-%d")
        r = request(got, d)
        out.write_text(json.dumps({"what": [{"n": i, "name": m, "shape": s} for i, (m, s, _) in enumerate(got, 1)], "request": r}, ensure_ascii=False), encoding="utf-8")
        print(f"{len(got)}枚: " + "、".join(f"{m} {s}" for m, s, _ in got) + f"\n置き場所: manga ブランチの manga/video/{d}/stock/")
    elif a[:1] == ["take"] and len(a) == 4:
        take(*a[1:])
    elif a[:1] == ["drop"] and len(a) == 2:
        drop(a[1])
    elif a == ["done"]:
        done()
    else:
        sys.exit(__doc__)


if __name__ == "__main__":
    main(sys.argv[1:])
