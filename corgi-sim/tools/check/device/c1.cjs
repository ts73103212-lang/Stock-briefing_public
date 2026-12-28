// 画面の巡回 その1: ホームまわり・相場・学ぶ
const { run, rich } = require('./kit.cjs');
run(async x => { const { p, w, chk, go } = x;
  await chk('title'); await p.click('.titlepg'); await w(700); await chk('home');
  await p.click('.duo .mini >> nth=0'); await w(400); await chk('mission'); await p.keyboard.press('Escape'); await w(250);
  await go({ n: 'market' }); await chk('market'); await p.click('text=今日の地合い'); await w(400); await chk('season'); await p.keyboard.press('Escape'); await w(250);
  await p.click('.btn:has-text("相場コード")'); await w(400); await chk('code'); await p.keyboard.press('Escape'); await w(250);
  await p.click('[aria-label="銘柄の数"] button:has-text("3銘柄")'); await w(400); await chk('market3', false);
  await go({ n: 'learn' }); await chk('learn'); await go({ n: 'academy', chapter: 1 }); await chk('acad'); await p.click('.slots button:nth-child(5)'); await w(300); await chk('acad5', false);
  await go({ n: 'book' }); await chk('book'); await p.click('.pat:not(.un)'); await w(400); await chk('bookp'); await p.keyboard.press('Escape'); await w(250);
  await go({ n: 'terms' }); await chk('terms'); await p.evaluate(() => { nav.term.value = 'vwap'; }); await w(400); await chk('term'); await p.keyboard.press('Escape'); await w(250);
  await p.evaluate(() => st.update(z => { z.bond = 76; z.stories = [5, 15, 30, 50]; z.seenItems = []; })); await go({ n: 'memories' }); await w(300); await chk('memo'); await go({ n: 'market' }); await w(300); await chk('mk1'); await p.click('text=くわしく見る'); await w(400); await chk('ways'); await p.click('.sheet .btn.wide'); await w(300); await chk('mk2');
  await go({ n: 'proverbs' }); await chk('prov'); await p.click('.pat:not(.un)'); await w(400); await chk('provp'); await p.keyboard.press('Escape'); await w(250);
  await go({ n: 'achievements' }); await chk('ach');
}, 'c1', process.argv[2].split(''), { save: rich() });
