// 3銘柄・バトル・結果4ページ・会話・道場
const { run, rich } = require('./kit.cjs');
const A = process.argv[3] || 'mrbd';
run(async x => { const { p, w, chk, go } = x;
  await p.click('.titlepg'); await w(400);
  const kill = async () => { for (let i = 0; i < 12; i++) { if (!(await p.locator('.veil').count())) break; await p.keyboard.press('Escape'); await w(120); } };
  if (A.includes('m')) { await p.evaluate(() => { const i = st.freeInit('MULTI-77', 3, 3); gm.startSession(i, () => i); }); await w(600); await chk('m_brief'); await p.click('text=取引を始める'); await p.evaluate(() => adv(40)); await w(2300); await p.click('.pp').catch(() => {}); await w(200); await chk('m_run');
    if (await p.locator('.trio .buy').count()) { await p.click('.trio .buy'); await w(450); await p.click('.order .seg >> text=指値'); await w(350); await chk('m_limit'); await p.click('.order .btn.wide'); await w(400); await chk('m_pend'); await p.click('.trio .buy'); await w(700); await p.click('.order .btn.wide'); await w(400); await chk('m_hold');
    if (await p.locator('[aria-label="板"]').count()) { await p.click('[aria-label="板"]'); await w(200); await chk('m_board'); await p.click('[aria-label="板"]'); } }
    await p.click('.stabs button:nth-child(2)'); await w(200); await p.click('.trio .sell'); await w(450); await chk('m_short'); await p.click('[aria-label="注文をやめる"]'); await w(300); }
  const toRes = async () => { await p.evaluate(async () => { const s = nav.play.s; while (!s.sim.closed) s.tick(); const o = st.finishSession(s); nav.play.out = o; nav.go({ n: 'result' }); }); await w(2400); };
  const pages = async t => { await chk(t + '1'); await p.click('.steps li:nth-child(2) button'); await w(500); const n = await p.locator('.dots button').count(); const seen = {}; for (let i = 0; i < n; i++) { const k = await p.evaluate(() => { const b = document.querySelector('.dbody'); return b.querySelector('.gauge') ? 'fork' : b.querySelector('.alts') ? 'trade' : b.querySelector('.cert') ? 'cert' : 'beat'; }); await chk(`${t}2_${k}${i}`, !seen[k]); if (k === 'fork' && !seen[k]) { await p.click('text=パラレル相場で48回試す'); await w(1500); await chk(t + '2_par'); await p.keyboard.press('Escape'); await w(200); } seen[k] = 1; const b = p.locator('.dnav .btn:last-child'); if ((await b.textContent()).includes('種明かし')) break; await b.click(); await w(300); }
    await p.click('.steps li:nth-child(3) button'); await w(400); await p.click('[aria-label="封印を開ける"]'); await w(200); await chk(t + '3'); await p.click('.steps li:nth-child(4) button'); await w(1500); await kill(); await w(300); await chk(t + '4'); };
  if (A.includes('r')) { if (!(await p.evaluate(() => !!nav.play.s))) { await p.evaluate(() => { const i = st.freeInit('MULTI-77', 3, 3); gm.startSession(i, () => i); }); await w(300); } await toRes(); await pages('r'); await kill(); }
}, 'c4', process.argv[2].split(''), { save: rich() });
