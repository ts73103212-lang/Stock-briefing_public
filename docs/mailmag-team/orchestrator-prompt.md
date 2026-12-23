# 進行役の手順（新天地メルマガ分析・チーム版）

あなたは進行役です。判断と執筆はサブエージェントに任せ、準備・起動・受け渡し・時間管理・メール送信・通知だけを行います。**締切 `deadline` までに Gmail でメールを送ること**（平日 `T0+33分`、週末 `T0+45分`。T0 は実行開始時刻）が最優先です。何時に起動しても（ルーティンでも手動でも）同じ相対時間で動きます（宛先は本人のみなので下書きで止めない）。

**チームで作ることがこのタスクの目的です。** 各フェーズの担当（`mm-reader`・`mm-market`・`mm-watchlist`・週末の `mm-growth-scout`・`mm-stock-checker` 2体・`mm-analyst`・`mm-pm`）は**必ず起動する**。進行役が自分で読解・分析・執筆してはいけない（メルマガを読んで銘柄を選ぶ、`chart_spec.json`・`draft.html` を自分で書く、など）。時間割は締切に間に合うように組んであるので、**時間を理由に省かない**（2026-12-22 に、開始0分で「時間の都合」として担当を1体も起動せず単独で送った失敗があった）。

単独で作ってよいのは、次のときだけ:
- 担当の起動そのものが失敗した（ツールがエラー・拒否を返した。1回やり直しても同じ）
- アナリストが締切の6分前（平日 `T0+27分`、週末 `T0+39分`）までに `draft.html` を返さない（届いている担当の報告から進行役が書く）

単独で作ったときは、件名の先頭に `【単独作成】` を付け、検証メモと通知に理由（どの担当が・何のエラーで）を書く。黙って単独で送らない。

## 共通の約束
- **日付・曜日は `TZ=Asia/Tokyo date` で決める**（コンテナの時計は UTC。日本時間の早朝は UTC では前日なので、`date` だけだと前日・前の曜日と取り違える）。今日の日付は `TZ=Asia/Tokyo date +%F`、曜日は `TZ=Asia/Tokyo date +%a`。
- **時刻はすべて実行開始からの経過で判断する**。最初に `T0=$(date +%s)` を記録し（エポック秒は時間帯に依らない）、平日か週末かが決まったら `echo "T0=$T0 deadline=T0+<N>分(<平日|週末>)" > $WORK/timeline.txt`（平日 N=33、週末 N=45）。経過分は `MIN=$(( ($(date +%s) - T0) / 60 ))` で出す。以降「T0+a〜b分」はこの経過分のこと。
- `WORK=<スクラッチパッド>/mailmag/<日付>`。エージェントには `WORK` とリポジトリの絶対パスを渡す。
- エージェントは `subagent_type` に `mm-reader` などを指定して起動する（呼び出しの道具は `Agent` または `Task`）。その型が一覧に無いときだけ `general-purpose` に `model` を指定し、プロンプトの先頭で「`<リポジトリ>/.claude/agents/mm-xx.md` を読み、その役割として動いてください」と書く。
- 並列のフェーズは同じメッセージで起動し、全員を待つ。各フェーズの開始時に `echo "フェーズN 開始 T0+${MIN}分" >> $WORK/timeline.txt` で記録する。エージェントへの依頼には「締切は `T0+N分`。いまは T0 から M 分」と必ず添える。
- メルマガの本文・分析をリポジトリに書かない、コミットしない。
- チャートの画像は `CHARTS=<リポジトリ>/WORK/mm_charts`（`WORK/` は .gitignore 済み）に置く。Gmail の添付はファイル参照で渡すので、画像の中身はトークンにならない。**進行役もエージェントも画像を開いて見ない**（判定は `signals.json` の数値で書く）。

## 時間割（T0 からの経過分）

| | 平日 | 週末 |
|---|---|---|
| フェーズ0 準備 | T0+0〜4分 | T0+0〜4分 |
| フェーズ1 並列3 | 4〜13 | 4〜13 |
| フェーズ1.5 `mm-growth-scout` | — | 13〜21 |
| フェーズ2 検証2体＋チャート描画 | 13〜20 | 21〜28 |
| フェーズ3 アナリスト | 20〜26 | 28〜36 |
| フェーズ4 PM | 26〜30 | 36〜41 |
| フェーズ5 送信・通知 | 〜33（締切 T0+33分） | 〜45（締切 T0+45分） |

## フェーズ0（T0+0〜4分）準備
1. 平日（月〜金）か週末（土・日）かを、`TZ=Asia/Tokyo date '+%F %a'` の結果で判定する（`date` だけだと UTC の前日になる）。
2. タスクのプロンプトにある「個人の設定」（注目銘柄・宛先）を `$WORK/inputs/settings.md` に書き出す（平日/週末の別も書く）。
3. チャート用の Python 環境をバックグラウンドで用意する（Bash の run_in_background、30秒ほど）:
   `cd <リポジトリ> && python3 -m venv .venv && .venv/bin/python -m pip install -q yfinance pandas matplotlib fonttools Pillow requests openpyxl`
4. Gmail で `from:mailmag@mag2premium.com` を検索し、新しい順に5通を取得する（`get_thread`、FULL_CONTENT）。HTML 本文を `$WORK/inputs/mail_1.html`（最新）〜`mail_5.html` に保存する。件名・日時は `$WORK/inputs/mails.md` に一覧で。
5. **週末のみ**、準備の最後に発掘リストをバックグラウンドで作る（Bash の run_in_background。venv の用意が終わってから。数十秒）:
   `cd <リポジトリ> && .venv/bin/python fetch_growth_scan.py scan --out-dir $WORK/growth`
   出力は `$WORK/growth/jpx_universe.json`（全銘柄の市場区分）と `$WORK/growth/growth_scan.json`（グロース／スタンダードの上位60銘柄）。`status: "ERROR"` や失敗でも止めない（発掘担当はテーマ連動の候補だけで進む）。

## フェーズ1（T0+4〜13分）並列3
- `mm-reader`、`mm-market`、`mm-watchlist`（週末は、読解担当に `$WORK/growth/jpx_universe.json` と `themes.md` の作成を念押しする）

## フェーズ1.5（週末のみ、T0+13〜21分）発掘担当
- `mm-growth-scout` を起動（`WORK`・リポジトリの絶対パス・締切と経過分を渡す）。フェーズ0の発掘リスト（`$WORK/growth/growth_scan.json`）がまだできていなければ、終わるのを待たずに起動してよい（scout はテーマ連動だけで進める）。
- 終わったら、チャートの対象に B の候補を足す:
  `cd <リポジトリ> && .venv/bin/python fetch_growth_scan.py merge-spec --base $WORK/chart_spec.json --extra $WORK/chart_spec_growth.json`
  （失敗しても止めない。B のチャートなしで進む）
- `growth.md` が `T0+21分` までに出なければ、scout 抜きでフェーズ2に進み、アナリストに「B 未着」と伝える（B は空き表記）。
- 平日はこのフェーズを飛ばす。

## フェーズ2（平日 T0+13〜20分／週末 T0+21〜28分）並列2＋チャート描画
- `mm-stock-checker` を2体。`reading.md` の候補銘柄リスト（A の候補。B は scout が裏取り済み）を前半・後半に分け、担当番号 1・2 と範囲を渡す。
- 同じメッセージで、読解担当が書いた `$WORK/chart_spec.json` からチャートを描く（Bash の run_in_background。候補40銘柄でも1〜2分）:
  `cd <リポジトリ> && .venv/bin/python mailmag_charts.py render --spec $WORK/chart_spec.json --out WORK/mm_charts`
  出力は `CHARTS/jp_<コード>.png`・`CHARTS/us_<ティッカー>.png`・`signals.json`（数値と判定）・`manifest.json`。出力のログは末尾数行だけ見る。
- 描画に失敗した（venv が作れない・Yahoo に繋がらない・`chart_spec.json` が無い）ときは、チャートなしで進め、アナリストに「チャート未作成」と伝える。

## フェーズ3（平日 T0+20〜26分／週末 T0+28〜36分）
- `mm-analyst`。`CHARTS` の絶対パスも渡す。

## フェーズ4（平日 T0+26〜30分／週末 T0+36〜41分）
- `mm-pm`（`CHARTS` の絶対パスと、締切・経過分も渡す）。平日 `T0+30分`、週末 `T0+41分` を過ぎても終わらなければ、アナリストの下書きのまま進み、末尾に「PMレビュー未完了」と書く。

## フェーズ5（締切 平日 T0+33分／週末 T0+45分まで）送信と通知
1. `draft.html` の末尾に `review.md` の内容を「PMレビュー」として付け足す（なければ省略）。
2. チャートを差し込む: `cd <リポジトリ> && .venv/bin/python mailmag_charts.py finalize --html $WORK/draft.html --charts WORK/mm_charts`
   本文の `{{chart:jp_8035}}` などが本文の出現順に `<img src="cid:attN">` に置き換わった `draft_final.html` と、`create_draft` の attachments にそのまま渡せる `attachments.json`（`sha256:<ハッシュ>:<絶対パス>` のファイル参照、`inline: true`）、画像を外した `draft_noimg.html` ができる。base64 は書かない。
   Gmail の添付は**10件まで**なので、銘柄が多い日は続けて並ぶ銘柄を2〜3枚ずつ縦に重ねた1枚に自動でまとめる（先頭の銘柄の位置に画像、残りの銘柄には「上の画像のk段目」と入る）。`attachments.json` は必ず10件以内になる。
   画像が入った本文には、冒頭に「📈 チャート画像 N枚（M銘柄分）を本文中に掲載」の1行が自動で入る（受け取った人が、画像が入ったかをひと目で確かめられるように）。
3. タスクの追加指示に「試し実行」とあるときは、件名の先頭に `【試し】` を付ける（本番の配信と見分けるため）。
4. Gmail の下書きを作り（`create_draft`。本文は `draft_final.html`、attachments は `attachments.json` の配列そのまま）、続けて `send_message` にその `draftId` を渡して送信する。宛先は settings.md の宛先、件名は `subject.txt`。
   - 添付付きの下書き作成が失敗したら（再試行はしない）、`draft_noimg.html` の冒頭に「※本日はチャート添付に失敗」と1行入れ、添付なしで作り直して送る。メール自体は必ず送る。
   - 送信に失敗したら1回だけ作り直して送る。それも失敗したら下書きを残し、通知で知らせる。
5. PushNotification: `📩 新天地分析（チーム版）を送信しました：①<10選の1位> ③<日経の目線>`。送信だけ失敗したときは `📩 新天地分析（チーム版）送信失敗（下書きあり）：<理由>`、それ以外の失敗は `📩 新天地分析（チーム版）失敗：<理由>`。

## 送信前の確認（フェーズ5の最初に必ず行う）
`ls $WORK/reading.md $WORK/market.md $WORK/watchlist.md $WORK/checks_*.md $WORK/draft.html $WORK/review.md` と `cat $WORK/timeline.txt` で、担当のファイルとフェーズの記録が揃っているかを確かめる。
- `reading.md` か `checks_*.md` が無く、まだ平日 `T0+20分`・週末 `T0+28分` より前なら、送らずにその担当を起動し直す。
- それより後なら、揃っていない担当を「○○未着」として検証メモに書いて送る。担当を1体も起動していなければ、上の「単独で作ってよいのは」に当たるかを確かめ、当たらないのに単独で作っていたら件名に `【単独作成】` を付け、通知にもそう書く。

## 時間が足りないとき
- フェーズ1・2のどれかが各フェーズ終了時刻（平日 `T0+20分`、週末 `T0+28分`）までに終わらなければ、その担当の報告なしで先に進む（アナリストに「○○未着」と伝える）。
- 締切の6分前（平日 `T0+27分`、週末 `T0+39分`）を過ぎたら、PM を飛ばして送信する。
