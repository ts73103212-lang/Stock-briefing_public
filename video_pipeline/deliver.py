"""納品ページのフォルダを作る（標準ライブラリだけ）。公開は Claude が publish_files で行う。
使い方: python deliver.py <公開フォルダ> <日付 YYYY-MM-DD> <key,key,…> [--prev 前回の videos.json] [--days 3] [--from "1本目の記事の題" --from "2本目の記事の題" …]
- 動画は直近 --days 日ぶんだけ残す。ページ全体の上限（256MiB）に近づくときは、日数の内でも古い順に外す。外したものは題と型だけを記録に残し、次の動画が似すぎないように使う（30日で消す）
- 出力の最後に、送るファイルと消すファイルの名前を出す。消すのは1回目（先に場所を空けないと上限を超える）、一覧（videos.json）は最後の回"""
import argparse
import datetime
import json
import os
import shutil

B = os.path.dirname(os.path.abspath(__file__))
MAX = 32 * 1024 * 1024
TOTAL = 250e6  # ページ全体に置ける大きさは 256MiB（268MB）まで。2026-12-28 に確認


def weight(v):
    return v.get("mb", 30) * 1e6 + 0.6e6  # 動画＋サムネイル


def merge(prev, new, today, days, total=TOTAL):
    """前回の一覧に今日の分を足す。戻り値 (一覧, 消すファイル)"""
    ids = {v["id"] for v in new}
    gone, out = [], list(new)
    t = datetime.date.fromisoformat(today)
    used, full = 1e6 + sum(weight(v) for v in new), False
    for v in sorted(prev, key=lambda v: v["date"], reverse=True):
        if v["id"] in ids:
            continue
        age = (t - datetime.date.fromisoformat(v["date"])).days
        if v.get("file"):
            full = full or used + weight(v) > total  # 1本あふれたら、それより古いものも外す
            if age < days and not full:
                used += weight(v)
            else:
                gone += [v["file"], v["thumb"]]
                v = {k: v[k] for k in ("id", "date", "key", "title", "shape") if k in v}
        if age < 30:
            out.append(v)
    return sorted(out, key=lambda v: v["date"], reverse=True), gone


def batches(files, limit=60e6, size=os.path.getsize):
    """1回に送れる大きさ（64MiB）に収まるように、順番を変えずに分ける"""
    out, n = [[]], 0
    for f in files:
        s = size(f)
        if out[-1] and n + s > limit:
            out.append([])
            n = 0
        out[-1].append(f)
        n += s
    return out


def main():
    a = argparse.ArgumentParser()
    a.add_argument("pub"), a.add_argument("date"), a.add_argument("keys")
    a.add_argument("--prev"), a.add_argument("--days", type=int, default=3), a.add_argument("--from", dest="src", action="append", default=[])
    a = a.parse_args()
    os.makedirs(a.pub + "/v", exist_ok=True)
    new, send = [], ["index.html", "videos.json", "v/corgi.webp"]
    for i, k in enumerate(a.keys.split(",")):
        v = json.load(open(f"out/{k}.json", encoding="utf-8"))
        n = f"{a.date}-{k}"
        v.update(id=n, date=a.date, file=f"v/{n}.mp4", thumb=f"v/{n}.jpg", **({"from": a.src[i]} if i < len(a.src) else {}))
        if os.path.getsize(f"out/{k}.mp4") > MAX:
            raise SystemExit(f"{k}.mp4 が32MiBを超えている")
        shutil.copy(f"out/{k}.mp4", f"{a.pub}/{v['file']}")
        shutil.copy(f"out/{k}_thumb.jpg", f"{a.pub}/{v['thumb']}")
        send += [v["file"], v["thumb"]]
        new.append(v)
    prev = json.load(open(a.prev, encoding="utf-8")) if a.prev and os.path.exists(a.prev) else []
    L, gone = merge(prev, new, a.date, a.days)
    json.dump(L, open(a.pub + "/videos.json", "w", encoding="utf-8"), ensure_ascii=False, indent=0)
    shutil.copy(B + "/page.html", a.pub + "/index.html")
    shutil.copy(next(p for p in (B + "/parts/F_proud.webp", B + "/img/F_proud.webp") if os.path.exists(p)), a.pub + "/v/corgi.webp")
    B1 = batches([a.pub + "/" + f for f in send[3:]])
    for i, b in enumerate(B1 + [[a.pub + "/" + f for f in send[:3]]], 1):
        print(f"送る {i}回目:", *(f[len(a.pub) + 1:] for f in b), *(["／ 同時に消す:", *gone] if i == 1 and gone else []))
    print(f"ページ全体: 約{(1e6 + sum(weight(v) for v in L if v.get('file'))) / 1e6:.0f}MB（上限268MB）")


if __name__ == "__main__":
    main()
