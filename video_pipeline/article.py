"""納品ページ（日次・有料）の index.html から、記事の本文と画像の名前を取り出す（標準ライブラリだけ）。
使い方: python article.py <index.html>                 … 記事の一覧（番号・題・字数・画像の数）
        python article.py <index.html> <番号> <出力.txt> … 本文を書き出し、画像の場所を表示
公開リポジトリに本文を置かないこと。出力先は作業フォルダにする"""
import html
import re
import sys


def articles(page):
    """[(番号, 題, 本文のHTML)] を新しい順に返す"""
    out = []
    for m in re.finditer(r'<article id="body(\d{8}-\d+)">(.*?)</article>', page, re.S):
        head = page[: m.start()]
        h = re.findall(r"<h2[^>]*>(.*?)</h2>", head, re.S)
        t = re.findall(rf'<p id="t{m[1]}-1">(.*?)</p>', page, re.S) or re.findall(r'<p id="t[^"]*">(.*?)</p>', head[-9000:], re.S)
        out.append((m[1], text(t[0] if t else h[-1] if h else ""), m[2]))
    return out


def text(s):
    s = re.sub(r"<(script|style).*?</\1>", "", s, flags=re.S)
    s = re.sub(r"</(p|h\d|li|tr|figcaption|div|blockquote)>|<br[^>]*>|<hr[^>]*>", "\n", s)
    s = html.unescape(re.sub(r"<[^>]+>", "", s))
    return re.sub(r"\n\s*\n+", "\n", re.sub(r"[ \t]+", " ", s)).strip()


def images(body, page="", num=""):
    head = re.findall(r'<img src="([^"]*header[^"]*)"', page[: page.find(f'id="body{num}"')]) if num else []
    return head[-1:] + re.findall(r'<img src="([^"]+)"', body)


if __name__ == "__main__":
    page = open(sys.argv[1], encoding="utf-8").read()
    A = articles(page)
    if len(sys.argv) < 4:
        for n, t, b in A:
            print(n, f"{len(text(b)):5d}字", f"画像{len(images(b))}", t)
    else:
        b = next((b for n, _, b in A if n == sys.argv[2]), None)
        if b is None:
            sys.exit("その番号の記事がない: " + sys.argv[2])
        open(sys.argv[3], "w", encoding="utf-8").write(text(b))
        print(f"{len(text(b))}字", *images(b, page, sys.argv[2]), sep="\n")
