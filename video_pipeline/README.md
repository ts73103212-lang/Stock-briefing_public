# 動画の道具（試作 2026-12-28）

note の記事と漫画の4人から、YouTube 用の MP4 を作る道具。**試作の段階**で、日次の作業にはまだ組み込んでいない。

台本・記事本文・図の数字・mp4 は**このリポジトリに置かない**（公開のため）。作業フォルダは外に作る。

## 使い方

```bash
bash video_pipeline/setup.sh /tmp/video-work
```

```bash
cd /tmp/video-work && v/bin/python tts.py S && node r.cjs s.html meta S_meta.json && v/bin/python mix.py S 120 && ./render.sh s.html S 180 4
```

1. `scripts.py` … 台本（せりふ・声・間）。`tts.py` が声と、字幕・口の形の時刻表を作る
2. `s.js` … 場面。`boot()` に場面の一覧を渡す。効果音は `sfx(時刻, 種類, 大きさ)`、曲は `SECS.push([時刻, 種類])`
3. `mix.py` … 声・曲・効果音を混ぜ、-14 LUFS にそろえる。口と声のずれも測る
4. `render.sh` … 4つに分けて同時に書き出し、つなぐ

## 仕組み

- **1枚の絵を動かす**: `eng.js` の `actor()` が、絵の口を上くちびるに向けて閉じ、上まぶたを下ろし、首・呼吸を揺らす。
  口違い・目閉じの絵は描かない。口とまぶたの線だけ `rig.py` に書く
- 口の開きは VOICEVOX の音の並び（母音と長さ）から決める。声の波形からの推定ではない
- すべて `render(t)` で時刻から決まるので、区間に分けて並列に書き出せる

## 部品（`parts/`）

| 絵 | 向き・表情 |
|---|---|
| `F_teach` `F_worry` | コーギー先生。左向き |
| `M_wonder` `M_shock` | ミライちゃん。右向き（右側に置くときは `flip:1`） |
| `D_hype` `D_panic` | ダイスケ先輩。右向き |
| `K_cool` `K_warn` | クロさん。左向き |

新しい絵は `manga_render.yml` に `"track":"video","aspect":"raw","slot":"<名前>"` で頼む（結果は `manga` ブランチの `manga/video/<日付>/<slot>/`）。
人物は「1人・腰から上・口は半開き・目は開く・緑一色の背景」（ダイスケ先輩は服が緑なのでマゼンタ）。
漫画のコマから人物を切り抜く方法は、足や尻尾が欠けるので使わない（コマは全画面で見せる）。

## 声

VOICEVOX。概要欄に `VOICEVOX:名前` のクレジットが要る。声ごとの規約は `vv/README.txt`。
No.7 は商用利用に事前の確認が要る。青山龍星は、企業が関わる場合に事前の確認が要る。
