# 動画用の画像を少しずつ集める（毎日 10:40 ごろ、3枚まで）

Codex の残りが少ないので、**1日3枚まで**。漫画（16:30〜22:00）と Frank English の絵（22:30〜）に重ならない時間に動く。サブエージェントは使わない。リポジトリのルートで作業し、`W` はスクラッチパッドのフォルダ。

1. **GitHub**: `gh api repos/ts73103212-lang/Stock-briefing_public --jq .permissions.push` が `true` でなければ、`mcp__claude-code-remote__add_repo`（owner `ts73103212-lang`、repo `Stock-briefing_public`、access `push`）を試す。だめなら終了
2. **選ぶ**: `python3 video_pipeline/images.py next 3 $W/req.json`。「残りなし」なら 7 へ。「今日はもう集めた」なら終了
3. **頼む**: `gh api "repos/ts73103212-lang/Stock-briefing_public/actions/workflows/manga_render.yml/runs?per_page=10" --jq '[.workflow_runs[]|select(.status!="completed")]|length'` が 0 のときだけ頼む（ほかの描画が待っているときに割り込むと、待っている分が取り消される）。0 でなければ10分おきに3回まで見て、だめなら今日は終了
   ```bash
   python3 -c "import json,sys; r=json.load(open(sys.argv[1]))['request']; json.dump({'ref':'main','inputs':{'request':json.dumps(r,ensure_ascii=False)}},open(sys.argv[2],'w'))" $W/req.json $W/disp.json
   gh api -X POST repos/ts73103212-lang/Stock-briefing_public/actions/workflows/manga_render.yml/dispatches --input $W/disp.json
   ```
   頼むのは1日1回だけ。失敗しても、その日は頼み直さない（上限に当たっていることが多い）
4. **受け取る**: 終わるのを待ち（ふつう5〜10分）、`git fetch -q origin manga` と `git archive FETCH_HEAD manga/video/<今日>/stock | tar x -C $W`。道具は `python3 -m venv $W/v && $W/v/bin/pip install -q numpy scipy opencv-python-headless pillow`。続けて `$W/v/bin/python video_pipeline/images.py take $W/req.json $W/manga/video/<今日>/stock $W/sheet.jpg`
5. **見る**: `$W/sheet.jpg` を1回だけ見る。文字・数字・ロゴ・人物が入っている、小物が欠けている・名前と違う、は `images.py drop <名前>` で取り消す（あとの日に描き直す）
6. **入れる**: `python3 video_pipeline/images.py done` → `python3 -m pytest -q tests/video_pipeline` → `video_pipeline/` の `parts` `queue.json` `FIGS.md` だけをコミットし、`git pull --rebase origin main` してから main に push
7. **足りない絵を足す**（残りなしの日だけ。1週間に1回まで。`git log -1 --format=%cs --grep='画像の候補'` で前回の日を見る）: 動画の納品ページの `videos.json` で直近2週間の題と背景を見て、合う背景が無かった話題、3回以上くり返した背景があれば、`queue.json` に合わせて6枚分まで足す（書き方は下）。足りていれば何もしない。コミットの題は「動画: 画像の候補を足す」
8. 最後に、入れた絵・取り消した絵・残りの枚数を2行で書く。通知は送らない

`queue.json` の書き方は `images.py` の先頭。背景の `prompt` は英語で場所と光だけを書く（人物・文字を入れない決まりは自動で付く）。実在の会社・商品・人物・国旗は書かない。
