# 台本と部品の一覧（これだけ読めば書ける）

台本は `show.yaml` 1つ。`make.py` が検査 → 声 → 字幕 → 図 → 音 → 書き出し → 投稿文まで行う。

```yaml
key: N1                 # 出力の名前（半角）
size: v                 # v=縦長30〜60秒（短い記事） / h=横長60〜180秒（長い記事）
open: クイズ            # 入り方: 勘違い 問い 数字 場面 クイズ 反対 言葉（直近の動画と変える）
view: この動画だけの見方を1行で        # 記事の言い直しだけにしない
tag: 左上に出る短い題
bg: market              # ふだんの背景。場面ごとに bg: で変えられる。"#FFD98A" なら水玉の無地
yomi: {掉尾: ちょうび}   # 読みの直し（声だけに効く）
thumb: {text: "2行まで\n{強調}", sub: 小さい札, face: M.confused, bg: newyear}
post: {title: 題, lead: 1〜2文, points: [要点,要点], tags: [語を4〜8個。会社名・業種・話題。先頭4つは説明欄の#にもなる], ask: コメントでの問いかけ, src: 出典}
scenes:
- {pop: 1, fx: [rays], say: [{D.hype: "大きい文字の{ひとこと}っしょ！"}]}
- fig: {type: bars, t: 見出し, items: [[A社, 11.9],[B社, 4.2]], u: "%", hi: 0}
  ch: 目次に出す名前    # 横長だけ。10秒以上はなす
  say:
  - F.teach: まず全体の値動き。
  - wait: 0.6
  - K.check: ①A社だけが、{逆行高}。
- {look: end, kind: cards, bg: market, imgs: [絵の名前], say: [{F.smile: "A社とB社の比べ方は、{くわしくはnoteで}！"}]}
```

## せりふ
- `人物.表情: 文`。`{ }`＝強調、`|`＝字幕の切れ目（ふだんは自動で2行ずつに分かれる）、`=> 読み`＝その文だけ読みを変える、`wait: 秒`＝間
- せりふは引用符なしで書いてよい（`- F.teach: 文`）。`{ }` の行の中に書くとき（`say: [{F.teach: "文"}]`）は、必ず `"文"` と囲む（囲まないと、強調の `{ }` で文法エラーになる）
- `①②…`＝その言葉を言うときに、図の次の部分が出る。`⓪`＝図の最初の部分を遅らせる
- 1文は40字くらいまで。口に出して自然な言葉にする。「〜っしょ」はダイスケだけ、クロは「〜だよ／〜みて」、ミライは「〜ですか／〜ですね」
- 出せない言葉: おすすめ・買い時・狙い目・必ず上がる・目標株価・有料・口座の宣伝など。ダイスケが「上がる・買い・確実・勝てる」などと言ったら、直後2つのせりふのどちらかで、ほかの人が「でも・ところが・実は・違う・限らない・だけ・〜？」などで受ける（受けないと止まる）
- 最後の5つのせりふのどれかを、見る人への問いかけ（「？」で終わる）にする
- 最後の場面は「〇〇は、くわしくはnoteで！」の形。〇〇には、**記事を開けば読めるもの**を1つか2つ、具体的に言う（下の「noteへの誘い方」）
- 長さの目安は1秒に約5.4字。縦長 200〜300字、横長 400〜900字。最初のひとことは12字まで（3秒以内）

| 人物 | 表情（最初がふだん） |
|---|---|
| F コーギー先生 | teach 指を立てる／worry 困る／smile 手を振る／think 考える／surprise 驚く／point 棒で指す／proud 胸を張る |
| M ミライちゃん | wonder ふしぎ／shock 驚く／happy 喜ぶ／confused 首をかしげる／note 書きとめる／idea ひらめく／worry 不安 |
| D ダイスケ先輩 | hype 盛り上がる／panic 頭を抱える／phone スマホに夢中／smug 得意げ／cry 泣く／think 腕組み／rush 慌てて操作 |
| K クロさん | cool 腕組み／warn 虫めがね／smile にやり／explain 手で示す／think 考える／surprise 驚く／check 書類を見る |

## 場面
- `look`: solo（1人。`pop: 1` で大きな文字。大きな文字は solo だけ）／duo（2人）／fig（図＋話す人。`fig:` があれば自動）／title（題だけ。`title` `sub`）／end（最後。`kind`: cards 記事の絵／crew 4人／phone 記事をスクロール）
- `cut`（場面の変わり目）: none wipe flash slide　`cam`: in out punch shake still　`side: l`＝人物を左に
- `fx`: rays 放射線／q はてな（大きな文字が2行のときは重なるので使わない）／coins 金貨／snow 雪／rain 雨／up down 矢印／speed 集中線／sweat 汗／shake ゆれ
- 背景（縦も横も同じ名前）: 相場＝market 取引所　wallst 米国の金融街　bank 日本の金融街　storm 雷雲の街（急落・波乱）　gov 官庁（政策・規制）／業種＝fab 半導体工場　server データセンター　lab 研究所　care 病院（医療・医薬）　factory 自動車・ロボット工場　plant エネルギー・化学　build 建設現場（建設・不動産）　dock 造船所（造船・防衛）　space 宇宙　port 港・貿易　airport 空港（旅行・空運）　shop 商店街・小売　food レストラン（外食・食品）　game ゲーム・アニメの制作室　show 自動車の展示場／場面＝desk 夜の自室（板・デイトレ）　class 黒板の教室（テクニック）　studio スタジオ　newyear 神社の新年　bright 川辺の公園　strait 海峡とタンカー（原油・中東・地政学）
- 小物（`img:` や obj に使う）: o_wafer 半導体の板　o_chip チップ　o_server サーバー　o_phone スマホ　o_robot ロボット　o_motor モーター　o_lock 錠と盾　o_satellite 衛星　o_battery 電池　o_tower 送電鉄塔　o_wind 風車　o_barrel 原油　o_flask フラスコ　o_medicine 薬　o_plane 飛行機　o_ship 貨物船　o_digger ショベルカー　o_factory 工場　o_house 家　o_basket 買い物かご　o_bank 銀行　o_coins 金貨　o_cash 札束　o_gold 金の延べ棒　o_scale てんびん　o_hourglass 砂時計　o_clock 時計　o_signal 黄信号　o_umbrella 傘（守り）　o_balloon 風船（期待）　o_domino ドミノ（連鎖）　o_bucket バケツ（水を差す）　o_tanker 石油タンカー　o_truck トラック　o_train 新幹線　o_commuter 通勤電車　o_rocket ロケット　o_crystal 結晶　o_lens 虫めがね　o_doc 書類

## 図（`fig: {type: …}`）
共通: `t` 見出し　`s` 副題　`src` 出典　`skin` paper（白）/night（夜）/board（黒板）。色は up（緑＝上昇）down（赤＝下落）acc blue purple gold gray。記事の図と同じ色。①の数は、図の「合図」の列と合わせる（過不足は自動で知らせる）

| type | 使いどころ | 指定 | 合図 |
|---|---|---|---|
| big | 大きな数字1〜3個 | items: [[名前,値,単位,色]], plus: 1, note | 2個目から1つずつ、note |
| bars | 大きさ比べ（マイナス可） | items: [[名前,値,色]], u, dir: h（横棒。名前が長い・7個以上なら自動）, hi: 目立たせる番号（ほかは薄くなる）, note: 上に出る札, each: 1（1本ずつ） | hi、note |
| share / waffle | 割合・シェア | items: [[名前,割合,色]]。share は hi, mid | hi／2個目から |
| dots | 勝ち負け・回数 | n, cols, groups: [[個数,色,記号,説明],…]（左上から順に塗る。例 [[17,up,▲,上がった 17回],[9,down,▼,下がった 9回]]）。並びに意味があるときは、個数の代わりに 0 から始まる番号の列 | 組ごと |
| fall | 利益の増減の内わけ | items: [[名前,値],[名前,値,total]], u, each: 1, note | note |
| line | 推移の比較 | series: [[名前,[値…],色]], x: [[番号,文字]], marks: [[番号,文字]], base, band | band、marks |
| candle | ローソク足・テクニック | d: [[始,高,安,終,出来高]], ma: [5,25], bb: 20, sub: rsi, lines: [[値,名前,色]], marks: [[番号,文字,d]], cut: [番号], fake: 1（模式図） | cut→lines→marks |
| hist | 分布・過去の結果 | items: [[名前,回数]], split, hi, hiT | hi |
| day | 1日の時間帯のくせ | pts: [["9:00",80]], zones: [[始,終,文字,色]], fake: 1 | zones ごと |
| book | 板 | ask/bid: [[値段,株数]], hi: [[番号,文字]], gone: [番号], fake: 1 | hi、gone |
| range | 値動きの範囲と節目（記事にある範囲だけ。先の予想には使わない） | lo, hi, now, u, marks: [[値,文字]] | now、marks |
| gauge | 過熱感・温度感 | v: 0〜1, labels: [左,中,右], text | text |
| heat | 業種の強弱 | items: [[名前,騰落率]], hi | hi |
| radar | 会社の比較（5軸） | axes, series: [[名前,[1〜5…]]] | 2社目 |
| vs | 2つを並べる | items: [{t,img,lines,c,st}]×2（st＝判子） | 2つ目→判子 |
| check | 点検表 | items: [[文,o/x/t,補足]] | 2つ目から |
| flow | 順番・供給網・仕組み | items: [{t,s,img}]×3〜5, hot, each: 0（一度に出す） | 2つ目から、hot |
| fork | 分かれ道 | from, items: [[条件,結果]]×2 | 2つ |
| scale | てんびん（期待と実績） | l/r: {t,img,c}, tilt: -1〜1（正＝右が重い）, note | 右、傾き、note |
| time | 日付の順 | items: [[日付,文,色]]×2〜5 | 2つ目から |
| cal | カレンダー | y, m, band: [始,終,文字], marks: {日: [4文字まで,色]}, off: [日] | band、marks |
| obj / pic | 小物を並べる／絵1枚 | items: [[小物,文字]] ／ img | 2つ目から／なし |
| word | 言葉の意味 | small, big, sub | sub |
| quiz | 3択 | q, items: [3つ], ans: 番号（0から） | 答え（前に wait: 1.4 ほど） |
| rank | 順位 | items: [[名前,値]], hi, rev: 1 | hi |

模式図（架空の値動き・板）には `fake: 1` を付ける。「模式図」と画面に出る。
図の数字は記事の本文と照合される。記事にない数字（目もりや作図用）は注意として出るので、1つずつ理由を確かめる。

## noteへの誘い方
見終わった人が「おもしろかった。もう少し知りたい」と思う形にする。答えを隠してじらすだけの動画にしない。
1. **1つは答え切る**: 最初に出した「え？」には、動画の中で答える（満足がないと、だれも記事を開かない）
2. **答えのすぐあとに、次の「？」を作る**: 答えを知ったから気になること。例「じゃあ、前に同じことが起きたときは？」
3. **記事にあるものを名前で言う**: 「続きはnoteで」だけにしない。例「1回ずつの値動きの表は、くわしくはnoteで！」「どの会社が作っているかは、くわしくはnoteで！」
- 長文記事は、境目より後ろの話から**目玉を1つ**見せてよい（動画の山場に使う）。残りの目玉は、名前だけ出して問いにする
- 境目のすぐ前に「後ろで何が読めるか」の箇条書きがあれば、最後のせりふの材料にする（言い回しは、口に出して自然な形に直す）。前半にも書いてある話は、目玉に数えない
- 「有料」とは、せりふ・図・題・説明欄・コメントのどこにも書かない。値段や購入の話もしない（検査で止まる）。最後の場面に使う絵の中にもないか、目で確かめる

## 記事の種類ごとの組み合わせ例
- 個別株: big（株価と業績）→ bars か fall（部門・増減）→ flow か vs（技術・立ち位置）→ scale か fork（期待と論点）
- 相場: heat か bars（業種）→ line か range（指数・節目）→ time か cal（予定）→ fork（分かれ道）
- テクニック: word か quiz（言葉）→ candle・book・day（形）→ dots か hist（過去の勝ち負け）→ check（点検）
- 米国株: 背景 wallst／夜の skin: night。円換算や時差は day・vs で
