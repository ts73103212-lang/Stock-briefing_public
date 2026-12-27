# フランク先生の着せ替えリグ

キャンバスは全レイヤー共通で **800×1000**。同じ大きさの `<img>` を重ねるだけで着せ替わる。

## 重ね順（下 → 上）

1. `body_back` / `neck_back` / `hand_back`（あれば `<id>_back.svg`）
2. 手持ち `<hand>.svg`
3. `frank/body.webp`
4. 服 `<body>.svg` → 首元 `<neck>.svg`
5. `frank/arm.webp`（指を立てる絵は `point.webp`）
6. `<body>_front.svg`（袖口）→ `<hand>_front.svg`（指の手前に見える柄）
7. 頭グループ（`neckPivot` を中心に ±4° まで回せる）
   `<hat>_back.svg` → `frank/head_<表情>.webp` → 顔 `<face>.svg` → 帽子 `<hat>.svg`

実装の見本は `preview.mjs` の `frank()`。`_front` を省くと袖口が腕の後ろに回るので、省かないこと。
手持ちを持ったまま `point.webp` にすると握りが合わない。指差しのときは手持ちを外す。

## rig.json

- `heads.<表情>.hat / .face` … 笑顔(`laugh`)で描いた帽子・顔アイテムを、その表情へ移す変換。
  `transform-origin: hatOrigin(faceOrigin)`、`translate(x,y) rotate(rot) scale(scale*sx, scale)`
- `heads.<表情>.tuck` … 片耳を帽子に隠した頭。`index.json` で `"tuck": true` の帽子（シルクハット）で使う
- `neckPivot` 首の回転中心、`hand` 握りこぶしの中心

## items/index.json

`{ "<id>": { "thumb": [x,y,w,h], "back": bool, "front": bool, "tuck"?: true } }`
`thumb` は実際に描かれた範囲から自動計算する。ショップの絵は `_back` → 本体 → `_front` の順に重ねる。

## アイテムの足し方

1. `items_hats / items_wear / items_body / items_hand.mjs` のどれかに `def('<id>', [仮のthumb], {}, g => { … })` を足す。
   必ず笑顔の頭・立ち絵に合わせて描く。道具は `svgkit.mjs`（`g.ink` 主線つきの面、`g.gold` 金属、`g.clip` 影の切り抜き、`g.on('back'|'front')` レイヤー切替）
2. `node tools/art/build_items.mjs`
3. `node tools/art/preview.mjs <出力先> --only <id> --head all` で5表情ぶんを目で見る

約束: 主線 `#24130b`・太さ3前後 / 首まわりは y=390 付近まで伸ばして頭の下に隠す / `<text>` と外部参照は使わない / 1ファイル40KB未満。

## 頭と体の作り直し

`python tools/art/build_frank.py [--x4 4倍に拡大した設定画.png]`（numpy, opencv-python, pillow, skia-python）
元絵は `../assets/manga/corgi_sensei_sheet.png`。今の画像は realesrgan-x4plus-anime で4倍にした設定画から作った。
`--x4` を省くと Lanczos 拡大になり、線が少し甘くなる。

## ダニエレと「鬼」のフランク先生

`python tools/art/build_daniele.py` … `chars/daniele_{normal,sharp,closed,sneer,glare}.webp` と `daniele_stand34.webp`
`python tools/art/build_oni.py` … `frank/oni.webp`（胸像）と `oni_stand34.webp`（立ち絵）

どちらも笑顔の頭から目・眉・口を消し（`face_lib.py` の `erase`）、その上に描き直す（`face_svg.mjs` の `eye` `brow` `taper` `under`）。
表情を変えるときは `build_daniele.mjs` の `E`（目）・`B`（眉）・`mouth`（口）を直す。`ART_OUT=<出力先>` を付けると、公開用の絵に触れずに試し書きできる。
