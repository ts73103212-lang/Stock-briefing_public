# 予告編（縦 1080×1920・60fps・50秒）の作り直し方
どの時刻のコマも `render(t)` だけで決まる。2秒ごとの区間に分けて書き出すので、変えた所だけ作り直せる。mp4・連番画像・音はリポジトリに入れない。

```bash
export TR_WORK=/作業フォルダ && mkdir -p $TR_WORK/{lib,hi/in,hi/out,hi/fin,game,seg,out} && cp -r audio $TR_WORK/
(cd $TR_WORK/lib && npm i three upscaler @upscalerjs/esrgan-medium @tensorflow/tfjs @tensorflow/tfjs-backend-wasm \
  @fontsource/{shippori-mincho,dela-gothic-one,zen-kaku-gothic-new,barlow-semi-condensed,yuji-syuku})
```

1. **大写し用の絵**（`hi/fin/`）: `upscale/` の `prep.py in` → `up.cjs`（`up.html` と一緒に `$TR_WORK/hi/` に置いて動かす）→ `prep.py fin` → `wink.py`
2. **ゲーム画面の連番**（`game/<場面>/00000.jpg` と `index.json`）: アプリで `npx vite --port 5200` を立てて、`node capture/trade.cjs open buy surge crash cut`、`node capture/scenes.cjs result reveal lesson dojo zukan closet vs2 home records`。時計と乱数を固定して撮るので、毎回同じ絵になる
3. **曲と効果音**（`audio/mix.wav` と、絵が使う `audio/env.json`）: `cd $TR_WORK/audio && python make.py`（numpy・scipy・soundfile・mido・pyloudnorm、`fluidsynth` と `musescore-general-soundfont`）
4. **確認**: `node shot.cjs 一覧.png 6.05,13,44` → **書き出し**: `./segs.sh 3 $(seq 0 24)` → **仕上げ**: `./deliver.sh` → **検査**: `python verify.py 動画.mp4`、`python flash.py`（光の明滅。作業フォルダで動かす）

| ファイル | 中身 |
|---|---|
| `core.js` | 動きの計算、1文字ずつ動く文字、粒子、着せ替えのフランク先生、立体のスマホ |
| `city.js` | ローソク足でできた夜の街（three.js） |
| `scenes1.js` / `scenes2.js` | 各場面（18秒まで / 18秒から）。`pats.js` は図鑑の30型 |
| `main.js` | 時間割、閃光・揺れ・場面転換 |

## 決めごと
- 金額を大きく出す所には「※ゲーム内の仮想のお金です」を必ず添える。「無料」「もうかる」は書かない。遊べる場所のURLは動画に入れず、投稿やメッセージに添える
- 黒い影の正体（隠しキャラ）は、名前も顔も出さない
- 大事な文字は、上250px・下350pxにだけ置かない（SNSのボタンで隠れる）
- 光の明滅は、同じ場所で1秒に3回以内を目安にする（`flash.py` で25%未満。完成版は最大20%）

## 使っている素材
曲と効果音は自作。楽器の音は MuseScore_General（MIT）。書体は Shippori Mincho、Dela Gothic One、Zen Kaku Gothic New、Yuji Syuku、Barlow Semi Condensed（いずれも SIL OFL）。three.js と UpscalerJS は MIT。絵とゲーム画面はこのアプリのもの。
