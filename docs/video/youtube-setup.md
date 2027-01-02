# YouTube へ非公開で自動アップロードする（2027-01-03）

動画ができたら `video_pipeline/youtube.py` が YouTube に**非公開**で入れる。公開・公開予約・コメントはユーザーが行う。

## しくみ

1. 長く使える鍵3つは GitHub の Secrets にだけ置く（`YT_CLIENT_ID` `YT_CLIENT_SECRET` `YT_REFRESH_TOKEN`）。クラウド環境には置かない
2. `youtube.py` が `youtube_token.yml` を動かし、1時間で切れる合鍵を暗号化して受け取る
3. 合鍵で動画・題・説明欄・タグ・サムネイルを入れる。許可の範囲は「アップロードだけ」（`youtube.upload`。読む・消す・公開中の動画を変えることはできない）

## ユーザーが1回だけすること（パソコン）

1. https://console.cloud.google.com で新しいプロジェクトを作り、「YouTube Data API v3」を有効にする
2. 「Google Auth Platform」で、アプリ名とメールを入れ、対象は「外部」。「対象」の画面で**「アプリを公開」**を押し「本番環境」にする（テストのままだと7日で切れる）
3. 「クライアント」→ 作成 → 種類は「ウェブ アプリケーション」。「承認済みのリダイレクト URI」に `https://developers.google.com/oauthplayground` を入れる。出てきた ID とシークレットを控える
4. https://developers.google.com/oauthplayground を開き、右上の歯車 →「Use your own OAuth credentials」に ID とシークレットを入れる
5. 左の入力欄に `https://www.googleapis.com/auth/youtube.upload` を入れて「Authorize APIs」。**「株コーギーのマーケット日記」を選ぶ**。「確認されていません」と出たら「詳細」→ 進む（自分で作ったアプリのため）
6. 「Exchange authorization code for tokens」を押し、「Refresh token」を控える
7. https://github.com/ts73103212-lang/Stock-briefing_public/settings/secrets/actions で「New repository secret」を3回。名前は上の3つ

鍵をチャット・リポジトリ・環境変数に書かない。

## 確かめ方・困ったとき

- `python video_pipeline/youtube.py --check` … 鍵が使えるかだけを確かめる（何も送らない）。`--selftest` は鍵なしで受け渡しだけを試す
- `invalid_grant` … 許可が切れた。4〜7 をやり直し、`YT_REFRESH_TOKEN` だけを入れ替える
- 止めたいとき … https://myaccount.google.com/connections でこのアプリの許可を消す
