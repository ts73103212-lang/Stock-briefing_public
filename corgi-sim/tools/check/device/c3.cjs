// 取引画面: 1銘柄
const { run, rich, freeze } = require('./kit.cjs');
run(async x => { const { p, w, chk, go } = x;
  await p.click('.titlepg'); await w(400);
  await p.evaluate(() => { const i = st.freeInit('TESTCODE1', 3, 1); gm.startSession(i, () => i); }); await w(600); await chk('brief');
  await p.click('text=取引を始める'); await w(700); await chk('open'); await p.evaluate(() => adv(60)); await w(2300); await chk('run');
  await freeze(p); await w(300); await chk('paused');
  const cat = async (n, sel) => { if (await p.locator(sel).count()) { await p.click(sel); await w(350); await chk(n); return true; } return false; };
  if (await cat('board', '[aria-label="板"]')) { await p.click('[aria-label="板"]'); await w(150); }
  for (const [n, s] of [['ind', '[aria-label="分析ツール"]'], ['news', '[aria-label="ニュース"]'], ['log', '.calm']]) { await cat(n, s); await p.keyboard.press('Escape'); await w(250); }
  await p.click('.trio .buy'); await w(500); await chk('order');
  await p.click('.order .minis >> text=遠'); await w(150); await p.click('.order .seg >> text=指値'); await w(350); await chk('limit');
  await p.click('.order .of:nth-of-type(3) .val'); await w(350); await chk('pad'); await p.click('.pad .btn:has-text("決定")'); await w(300); await p.keyboard.press('Escape'); await w(200);
  if (await p.locator('.order').count()) { await p.click('.order .btn.wide'); await w(500); await chk('pend'); }
  await p.click('.trio .buy'); await w(500); await p.click('.order .btn.wide'); await w(500); await chk('hold');
  await p.click('.lns .stop'); await w(350); await chk('padstop'); await p.click('.sheet >> text="なし"'); await w(150); await chk('padnone'); await p.click('.sheet >> text="決定"'); await w(400); await chk('nostop');
  await p.click('.trio .buy'); await w(450); await chk('add'); await p.click('[aria-label="注文をやめる"]'); await w(250);
  await p.click('[aria-label="メニュー"]'); await w(350); await chk('menu'); await p.click('.sheet >> text=やめる'); await w(350); await chk('quit'); await p.keyboard.press('Escape'); await w(200); await p.keyboard.press('Escape'); await w(200);
  await p.click('[aria-label="大引けまで早送り"]'); await w(350); await chk('skip'); await p.keyboard.press('Escape'); await w(200);
}, 'c3', process.argv[2].split(''), { save: rich() });
