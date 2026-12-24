const { open, base } = require('./lib.cjs'); const [W, H, tag] = [+process.argv[2], +process.argv[3], process.argv[4]];
(async () => { const x = await open(W, H, tag, { save: base({ exp: 'some', asked: true }) }), { p, w, shot } = x; p.setDefaultTimeout(8000);
  await p.click('.titlepg'); await w(500); await p.click('.tabs button:nth-child(3)'); await w(300); await p.click('text=先読み道場'); await w(400); await p.click('text=5問に挑戦する'); await w(1500); await shot('dj_0');
  for (const n of ['5分', '10分', '日足']) { await p.click(`.seg.tiny [aria-label="${n}"]`); await w(400); await shot('dj_' + n); }
  console.log('横はみ出し', await p.evaluate(() => document.documentElement.scrollWidth - innerWidth)); await x.end(); })().catch(e => { console.error('NG', e.message.slice(0, 1500)); process.exit(1); });
