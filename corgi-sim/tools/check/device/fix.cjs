// 直し方の案を、ページにCSSを足して試す（アプリのファイルは変えない）
const kit = require('./c6.cjs'); const { run, rich } = kit; kit.SIZES.y = [844, 340];
const CSS = `
.duo{grid-template-columns:repeat(2,minmax(0,1fr))!important}.duo .mini{min-width:0}
@media (max-width:374px){.duo .mini .pic,.duo .mini img{width:26px!important;height:26px!important}}
@media (min-width:620px) and (max-height:520px){
 .home .bub{position:absolute;top:2px;left:14px!important;right:auto;width:calc(100% - 14px)!important}
 .home .hero{height:calc(100% - 40px)!important}
 .desk .tr:has(.order) .strip{display:none}
 .desk .order .of.mk{display:none}
 .desk .order .tags{display:flex;overflow-x:auto;flex-wrap:nowrap} .desk .order .tags button{flex:none}
}
@media (min-width:620px) and (max-width:760px) and (max-height:520px){
 .desk .tr{width:318px!important}
 .desk .ctool{margin-top:0!important;padding-left:8px!important}
 .desk .of .step button{width:32px}
 .desk .order > .row:first-child h2{font-size:16px;white-space:nowrap}
}
@media (max-width:0){}`;
run(async ({ p, w, go, chk, shot, tag }) => { await p.addStyleTag({ content: CSS }); await p.click('.titlepg'); await w(1800); await p.evaluate(() => st.update(z => { z.battle = { ...z.battle, seen: false }; })); await w(400); await chk('home'); await p.evaluate(() => st.update(z => { z.battle = { ...z.battle, seen: true }; z.asked = true; })); await w(400); await chk('home2'); await p.evaluate(() => { const i = st.freeInit('ZX-8', 3, 1); gm.startSession(i, () => i); }); await w(500); await p.click('text=取引を始める'); await p.evaluate(() => adv(40)); await w(2200); await p.click('.trio .buy'); await w(400); await chk('order'); }, 'fix', process.argv[2].split(''), { save: rich() });
