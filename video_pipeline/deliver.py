"""納品ページのフォルダを作る（標準ライブラリだけ）。公開は Claude が publish_files で行う。
使い方: python deliver.py <公開フォルダ> <日付 YYYY-MM-DD> <key,key,…> [--prev 前回の videos.json] [--days 3] [--from "記事の題"]
- 動画は直近 --days 日ぶんだけ残す。それより古いものは題と型だけを記録に残し、次の動画が似すぎないように使う（30日で消す）
- 出力の最後に、送るファイルと消すファイルの名前を出す"""
import argparse
import datetime
import json
import os
import shutil

B = os.path.dirname(os.path.abspath(__file__))
MAX = 32 * 1024 * 1024


def merge(prev, new, today, days):
    """前回の一覧に今日の分を足す。戻り値 (一覧, 消すファイル)"""
    ids = {v["id"] for v in new}
    gone, out = [], list(new)
    t = datetime.date.fromisoformat(today)
    for v in prev:
        if v["id"] in ids:
            continue
        age = (t - datetime.date.fromisoformat(v["date"])).days
        if age >= days and v.get("file"):
            gone += [v["file"], v["thumb"]]
            v = {k: v[k] for k in ("id", "date", "key", "title", "shape") if k in v}
        if age < 30:
            out.append(v)
    return sorted(out, key=lambda v: v["date"], reverse=True), gone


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
    print("送る:", *send, "\n消す:", *(gone or ["なし"]))


if __name__ == "__main__":
    main()
