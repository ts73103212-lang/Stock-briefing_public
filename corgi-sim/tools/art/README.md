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

1. `items_hats / items_wear / items_body / items_hand / items_marks.mjs`（marks は口座の節目の品）のどれかに `def('<id>', [仮のthumb], {}, g => { … })` を足す。
   必ず笑顔の頭・立ち絵に合わせて描く。道具は `svgkit.mjs`（`g.ink` 主線つきの面、`g.gold` 金属、`g.clip` 影の切り抜き、`g.on('back'|'front')` レイヤー切替）
2. `node tools/art/build_items.mjs`
3. `node tools/art/preview.mjs <出力先> --only <id> --head all` で5表情ぶんを目で見る

約束: 主線 `#24130b`・太さ3前後 / 首まわりは y=390 付近まで伸ばして頭の下に隠す / `<text>` と外部参照は使わない / 1ファイル40KB未満。

## 頭と体の作り直し

`python tools/art/build_frank.py [--x4 4倍に拡大した設定画.png]`（numpy, opencv-python, pillow, skia-python）
元絵は `../assets/manga/corgi_sensei_sheet.png`。今の画像は realesrgan-x4plus-anime で4倍にした設定画から作った。
`--x4` を省くと Lanczos 拡大になり、線が少し甘くなる。

## ダニエレと「鬼」のフランク先生（動く絵）

`python tools/art/build_foe.py 拡大した絵を置いた所 [途中の画像を置く所]`（numpy, scipy, opencv-python-headless, pillow）

元絵は、利用者が用意した設定画3枚（`src/foe1.webp`＝鬼、`src/foe2.webp`＝ダニエレの立ち絵と顔、`src/foe3.webp`＝ダニエレの表情5つ）。
realesrgan-x4plus-anime で4倍（6144×4096）にして `s1.png` `s2.png` `s3.png` と名付けて置く。出てくるもの:
- `public/art/foe/{dan,oni}_*.webp` … 背景を抜いた絵。立ち絵（front, q34, side）は高さ1200、胸から上は高さ900
- `…_b` `…_1` `…_2` … まばたきと、口の動きの差分（絵の一部だけ）。`dan_front_w` は手に持つ時計、`dan_watch` は幕開けで大きく見せる時計
- `oni_aura` `oni_eyes` … 鬼が背負う影と、光る目。設定画の白地から、半透明の煙として取り出したもの
- `src/content/foe.json` … 絵の大きさと、差分を重ねる場所（高さ900の絵の上の座標）
- `public/art/chars/{daniele,oni}_*.webp` … 丸い顔アイコン

動かすのは `src/ui/components/Puppet.tsx`。絵を横の細い帯に分け、帯ごとに横ずれと縦の伸びを変えて描くので、頭と体を切り分けなくても、首のゆれ・息・笑い・ふるえが出る。
新しい表情を足すときは、`BOX`（設定画の切り出し位置）、`EYES`（目の形）、`MOUTH`（口の線）に座標を書く。

## 部屋「鬼の間」

`node tools/art/build_room_oni.mjs [出力先.webp]` … `rooms/room_oni.webp`（1600×1200）。一点透視で、`F`（床）`C`（天井）`W`（左右の壁）に奥行きを渡すと画面の位置が出る。兜・面・紋は着せ替えの部品（`hat_kabuto` `oniMask` `oniMon`）を使い回す。まんなかの下は先生が立つので空けておく。

## 部屋「黄金の茶室」「月夜の天守」

`node tools/art/build_rooms_marks.mjs [kin|tenshu] [出力先フォルダ]` … `rooms/room_kin.webp` と `room_tenshu.webp`（1600×1200）。縦長の画面では、まんなかの幅550ほどだけが見える。
