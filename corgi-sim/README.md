# コーギー先生の株取引シミュレーター

遊んでいるうちに、自然と株取引が上手になる。架空の会社だけを使う、仮想の日本株デイトレードゲームです。

- 1日の相場を数分〜十数分に圧縮して売買し、終わったらフランク先生が「なぜ動いたか」「その判断は良かったか」を解説します
- 慣れてきたら「バトル」。同じ相場で仲間と3〜7日間戦い、クロさんまでは損益と判断の合計、フランク先生から上はもうけた金額だけで勝敗を決めます
- スマホ（iPhone / Android）・タブレット・PC のブラウザで動き、ホーム画面に追加すればアプリのように、オフラインでも遊べます
- アカウント不要。記録は遊ぶ人の端末の中だけ。サーバー費用・データ料金・AI利用料はかかりません

## GitHub Pages で公開する場合（いまは使っていません）

1. このブランチを `main` に取り込む
2. GitHub の **Settings → Pages → Build and deployment → Source** を **GitHub Actions** にする
3. **Actions → Corgi Sim (test & deploy) → Run workflow** を押す

数分後に `https://ts73103212-lang.github.io/Stock-briefing_public/` で遊べます。以後は `corgi-sim/` を更新するたびに自動で公開し、平日夕方に「今日の地合い」だけ更新します。公開されるのは `corgi-sim/dist` の中身だけです。

スマホでは、開いたあと iPhone は「共有 → ホーム画面に追加」、Android は「アプリをインストール」を選びます。

## 開発

```bash
npm ci
npm run dev           # 開発サーバー
npm test              # テスト
npm run build         # 本番ビルド（dist/）
npm run calibrate     # 見込み確率が当たっているかの検査
npm run balance       # 無謀な遊び方が得にならないかの検査
npm run battle-sim oni 160    # バトルの相手の強さの検査（相手と戦数）
npm run market-env    # 取得済みの市況から public/market-env.json を作る
```

設計と再開の手引きは [docs/PROGRESS.md](docs/PROGRESS.md)、変更点は [docs/CHANGELOG.md](docs/CHANGELOG.md)。

### よくある追加

| やりたいこと | 触る場所 |
|---|---|
| 授業を足す | `src/content/stages.ts` |
| 値動きの型を足す | `src/content/patterns.ts`（説明）と `src/engine/patterns*`（展開） |
| 用語・格言・セリフ | `src/content/glossary.ts` / `proverbs.ts` / `lines.ts` |
| バトルの相手 | `src/content/battles.ts`（日数・セリフ・ごほうび）と `src/engine/rivals.ts`（売買の癖） |
| BGM | `src/ui/lib/bgm.ts`（曲は数字の配列） |
| 衣装 | `src/content/items.ts` と `tools/art/README.md` |
| 有料機能 | `src/game/entitlements.ts` |

文章を大きく変えたら `tools/fonts.py` でフォントの文字を作り直してください（使う文字だけを入れて軽くしています）。

## 注意

- 教育とゲームを目的としたもので、投資の勧誘や助言ではありません。ゲームの成績は現実の成果を約束しません
- 市況の反映は、既存の自動取得データを「やや強気」などの段階に丸めて使っています。有料化するときは、元データの利用条件を確認してください（使わなくても内部生成で動きます）
- フォントは SIL Open Font License 1.1（`public/fonts/OFL-*.txt`）
