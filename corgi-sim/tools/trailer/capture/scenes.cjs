// 場面6〜13。 node scenes.cjs 名前 ...
const { open, save, index, G } = require('./cap.cjs'); const fs = require('fs'), path = require('path');
const ART = require('path').resolve(__dirname, '../../../public/art'), imgs = ['frank', 'chars', 'items', 'rooms'].flatMap(d => fs.readdirSync(`${ART}/${d}`).filter(f => /\.(webp|svg)$/.test(f)).map(f => `./art/${d}/${f}`));
const DAY = '2026-11-05', CODE = 'WANW-9XR5';
/** 見栄えのする保存データ。余計な札（なつき度の物語・バトル案内・感想のお願い）は出ない状態にする */
const rich = (x = {}) => { const s = save(x.day || DAY, x.save || {}); s.settings = { ...s.settings, oneTap: true, coach: true, rivals: true, ...(x.settings || {}) }; return s; };
/** ひと月ほど遊び込んだ人の保存データ（すべて架空の成績） */
const PIDS = ['trend_up','trend_down','range','breakout','triangle','double_top','double_bottom','head_shoulders','yoriten','yorizoko','gap_fill','vwap_battle','round_number','lunch_flip','closing_drive','earnings_surge','revision_up','sell_the_news','bad_news_out','offering','rumor_spike','short_squeeze','inago_tower','creep_crash','panic_rebound','dead_cat','v_shape','market_shock','sector_rotation','quiet_day'];
const REPO = require('path').resolve(__dirname, '../../..'), rd = f => fs.readFileSync(`${REPO}/src/content/${f}.ts`, 'utf8'), ids = (f, re) => [...rd(f).matchAll(re)].map(m => m[1]);
const ITEMS = ids('items', /id: '((?:hat|face|neck|body|hand|room)_\w+)'/g), PROV = ids('proverbs', /id: '(\w+)'/g), ACH = [...rd('achievements').matchAll(/id: '(\w+)'.*?stat: '(\w+)', need: (\d+)/g)].map(m => [m[1], m[2], +m[3]]), CO = ids('companies', /name: '([^']+)'/g);
const vet = (x = {}) => {
  const s = rich(x); let r = 11; const R = () => (r = (r * 16807) % 2147483647) / 2147483647;
  s.xp = 9200; s.bones = 4820; s.bond = 64; s.stories = [5, 10, 15, 20, 25, 30, 40, 50, 60, 80, 100, 120, 150, 200, 300]; s.asked = true; s.last = null; s.active = null;
  let acc = 3e6; const n = s.records.length, at0 = s.updated; s.assets = [];
  s.records = s.records.map((q, i) => { const k = (n - 1 - i) / (n - 1), j = Math.round(52 + k * 34 + (R() - 0.5) * 16), pnl = Math.round((R() - 0.36) * (700 + k * 900)) * 100, rank = j >= 84 ? 'S' : j >= 72 ? 'A' : j >= 58 ? 'B' : 'C'; return { ...q, watch: false, pat: PIDS[Math.floor(R() * PIDS.length)], name: CO[Math.floor(R() * CO.length)], j, pnl, pct: pnl / 3e4, rank, q: pnl > 0 ? (j >= 60 ? 'skillWin' : 'luckyWin') : j >= 60 ? 'goodLoss' : 'badLoss', ax: [j - 5 + Math.round(R() * 6), Math.min(98, j + 6 + Math.round(R() * 8 - k * 5)), Math.round(j - 8 + k * 11), Math.min(97, Math.round(j + 5 - k * 5 + R() * 4))] }; });
  [...s.records].reverse().forEach(q => { acc += q.pnl; s.assets.push({ d: new Date(q.at).toISOString().slice(0, 10), v: acc }); }); s.account = acc;
  s.patterns = Object.fromEntries(PIDS.map((id, i) => { const tb = [27, 29].includes(i) ? 0 : 1 + Math.floor(R() * 3), bt = !tb || R() < 0.22 ? 0 : 1 + Math.floor(R() * 2), m = tb + bt, j = Math.round(60 + R() * 30); return [id, { n: m, tb, bt, sumJ: j * m, pnl: Math.round((R() - 0.35) * 900) * 100, drills: tb ? 3 : 0, hits: tb ? 2 : 0 }]; }));
  s.stages = Object.fromEntries([1, 2, 3, 4].flatMap(c => [1, 2, 3, 4, 5].map(k => [`${c}-${k}`, { stars: [true, R() < 0.9, R() < 0.8], best: 74 + Math.floor(R() * 22), plays: 1 }]))); delete s.stages['4-5'];
  s.stats = { sessions: 58, trades: 112, wins: 66, stopsHonored: 34, goodLosses: 19, bestScore: 96, sRanks: 7, aRanks: 16, skillWins: 41, drills: 86, drillHits: 57, loginDays: 38, bestStreak: 12, calmDays: 24, watchDays: 6, plannedTrades: 63, stagesCleared: 19, stars: 52, patternsSeen: 28, patternsBoth: 21, termsRead: 46, parallels: 31, reviews: 44, proverbs: 40, battleWins: 6, battleRank: 3, pets: 83, bond: 64, level: 18, beatDaisuke: 22, beatMirai: 14, beatKuro: 8, limitOrders: 15, shortTrades: 4, dailyDone: 21, itemsOwned: 39, items: 39, owned: 39, costumes: 39 };
  s.achievements = Object.fromEntries(ACH.filter(([, k, v]) => (s.stats[k] ?? 0) >= v).map(([k], i) => [k, at0 - i * 7e7]));
  s.proverbs = PROV.filter((_, i) => i % 6 !== 5); s.owned = [...ITEMS]; s.equip = { hat: 'hat_top', neck: 'neck_tie', hand: 'hand_pointer', room: 'room_study', ...(x.equip || {}) };
  s.battle = { cur: null, win: { mirai: 2, daisuke: 1, kuro: 1 }, lose: { daisuke: 1 }, seen: true }; s.login = { last: x.day || DAY, streak: 12 }; return s;
};
const boot = async (o = {}) => {
  const x = await open({ day: o.day || DAY, time: o.time, save: o.sv || (o.vet ? vet(o) : rich(o)), seed: o.seed }), { p } = x;
  await p.evaluate(async L => { window.keep = await Promise.all(L.map(async u => { const i = new Image(); i.src = u; try { await i.decode(); } catch {} return i; }));
    const css = document.createElement('style'); css.textContent = '.fx{width:100%;height:100%}.quote .last{animation:none!important}.dress .fit .rig{transform:none;translate:-52% 0}' /* 3つめ: 着替えのはねる動きの間、先生が右へずれる不具合の直し */ ; document.head.append(css); st.toasts.value = []; }, imgs);
  x.quiet = () => p.evaluate(() => { st.toasts.value = []; });
  x.still = async n => { await x.quiet(); await x.png(G + '/_' + n + '.jpg'); };
  return x;
};
/** 同じ相場の一日を、決めた売買で最後まで進めて成績画面へ。t: [{b,x,stop,q}] */
const playDay = (p, t) => p.evaluate(([code, T]) => {
  const i = { cfg: { code, difficulty: 3, patterns: ['inago_tower'], env: st.env.value, capital: 3000000 }, mode: 'free', leverage: 1, coach: true, assisted: false }; gm.startSession(i, () => i);
  const s = nav.play.s, k = s.sim.stocks[0]; let n = 0; while (!s.sim.closed) { const q = T[n]; if (q && s.ticks === q.b) s.act({ k: 'order', o: { stock: 0, side: 1, qty: q.q, stop: q.stop, target: null, tag: q.tag ?? null } }); if (q && s.ticks >= q.x) { if (s.broker.pos.get(0)) s.act({ k: 'close', i: 0 }); n++; } s.tick(); s.events.length = 0; }
  nav.play.out = st.finishSession(s); st.toasts.value = []; const r = s.result(); return { rank: r.rank, j: r.judgement, pnl: r.pnl, t: s.broker.trades.map(t => [t.entries[0].price, t.maxQty, t.stop0, t.exits.map(e => [e.price, e.pnl, e.why])]) };
}, [CODE, t]);
/** 毎コマ scrollTop を動かす。S = [[始コマ, 終コマ, 始位置, 終位置], ...]、出だしと終わりは緩やか */
const ease = t => t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2, soft = t => (1 - Math.cos(Math.PI * t)) / 2;
const at = (S, f, e = soft) => { let y = S[0][2]; for (const [a, b, u, v] of S) { if (f >= b) y = v; else if (f >= a) { y = u + (v - u) * e((f - a) / (b - a)); break; } } return y; };
const scr = (p, sel, y) => p.evaluate(([s, y]) => { const e = document.querySelector(s); e.style.scrollBehavior = 'auto'; e.scrollTop = y; }, [sel, y]);
module.exports = { boot, rich, vet, ITEMS, playDay, at, scr, ease, soft, index, G, DAY };

// ---- 場面 ----
const S = {};
const typed = p => p.evaluate(() => document.querySelector('.say, .box')?.innerText);
const WIN = [{ b: 132, x: 552, stop: 1515, q: 1800 }], REAL = [{ b: 315, x: 683, stop: 1557, q: 1400 }];
/** 押す時刻の表から、rec の on を作る。T = [[効くコマ, セレクタ, {nth, dx, dy}], ...] 。位置は押す直前に測る */
const taps = (x, T) => { const on = {}, log = []; let t; for (const [f, sel, o] of T) { on[f - 3] = async () => { t = await x.tap(sel, o); log.push({ f, down: f - 3, x: t.x, y: t.y }); await t.down(); }; on[f] = async () => { await t.up(); }; on[f + 2] = async () => { await t.off(); }; } return { on, log }; };
const seedFor = async (x, go, want) => { for (let k = 1; k < 80; k++) { await x.p.evaluate(k => __V.seed(k), k); await go(); await x.w(120); const s = await typed(x.p); if (s && s.includes(want)) return k; } throw new Error('セリフが見つからない: ' + want); };

S.result = async () => { const x = await boot({ vet: 1 }), { p } = x; const r = await playDay(p, WIN); console.log(JSON.stringify(r)); const go = async () => { await p.evaluate(() => { nav.go({ n: 'home' }); }); await x.w(60); await p.evaluate(() => nav.go({ n: 'result' })); };
  const k = await seedFor(x, async () => { await p.evaluate(() => nav.go({ n: 'learn' })); await x.w(60); await p.evaluate(() => { window.seedNow?.(); nav.go({ n: 'result' }); }); }, '胸を張っていい勝ち'); console.log('種', k);
  await p.evaluate(() => nav.go({ n: 'learn' })); await x.w(2500); await x.quiet(); await x.freeze(); for (let i = 0; i < 6; i++) await p.evaluate(() => __V.step(16));
  await p.evaluate(k => { __V.seed(k); nav.go({ n: 'result' }); }, k); for (let i = 0; i < 20; i++) await p.evaluate(d => __V.step(d), 1000 / 60);
  const v = await x.rec('result', 180, { val: () => ({ point: document.querySelector('.jp')?.innerText.replace(/\s/g, '') }) });
  index('result', { n: 180, note: `成績画面。コマ 25 で「S」の勲章が押され、判断点が 0→96 へ数え上がり（25〜80）、コマ 41 から紙吹雪。本日の損益 +361,800円（元手比 +12.06%）。銘柄は場面1〜5 と同じ（別の売買をした一日）`, taps: [], best: [30, 55, 90, 150], points: v }); await x.end(); };

S.reveal = async () => { let R6; const x = await boot({ vet: 1 }), { p } = x; console.log(JSON.stringify(await playDay(p, REAL))); await x.go({ n: 'result' }, 4500); await x.quiet(); await x.freeze(); await p.evaluate(() => document.querySelector('.steps li:nth-child(2) button').click()); for (let i = 0; i < 6; i++) await p.evaluate(d => __V.step(d), 1000 / 60);
  const T = taps(x, [[44, '.dots button', { nth: 1 }], [88, '.dots button', { nth: 6 }], [136, '.steps li:nth-child(3) button']]);
  await x.rec('reveal', 180, { on: T.on, each: async f => { if (f < 146) return; const b = R6 ||= await p.evaluate(() => { const r = [...document.querySelectorAll('.flow .fr0')].find(e => e.textContent.includes('イナゴ個人')).querySelector('svg').getBoundingClientRect(); return [r.left, r.top, r.width, r.height]; }); await p.mouse.move(b[0] + b[2] * at([[146, 179, 0.03, 0.42]], f), b[1] + b[3] / 2); } });
  index('reveal', { n: 180, note: '種明かし。0〜「今日の正体は『イナゴタワー』」、44〜 9:17「SNSで人気に火がつく」、88〜 10:37「イナゴタワーの崩壊」、136〜「だれが動かしていた？」（参加者ごとの売り買いの帯。146〜 いちばん下の「イナゴ個人」の帯を指でなぞり、時刻と株数が出る）。上のチャートの番号と光る帯が順に動く。場面2〜5 と同じ一日・同じ売買（買と売の印が付いている）', taps: T.log, best: [30, 75, 120, 170], chart: [0, 65, 390, 274] }); await x.end(); };

const rub = (p, x, sel, a, b, y0 = 0.25, y1 = 0.75) => { let r; return async f => { if (f < a || f > b) return; r ||= await x.box(sel); const t = (f - a) / (b - a); await p.mouse.move(r[0] + (r[2] - 66) * (0.35 + 0.6 * t), r[1] + r[3] * (y0 + (y1 - y0) * (0.5 - 0.5 * Math.cos(t * Math.PI * 2)))); }; };
S.fan = async () => { const x = await boot({ vet: 1 }), { p } = x; await playDay(p, REAL); await x.go({ n: 'result' }, 3500); await p.click('.steps li:nth-child(2) button'); await x.w(500); await p.click('.dots button:nth-child(3)'); await x.w(700); const B = '48回試す';
  await p.evaluate(() => { const e = document.querySelector('.dbody'); e.scrollTop = e.scrollHeight; }); await x.w(200); await p.evaluate(B => { [...document.querySelectorAll('.dbody .btn')].find(b => b.textContent.includes(B)).id = 'fanb'; }, B); await x.quiet(); await x.freeze(); await slow(p);
  const T = taps(x, [[14, '#fanb']]); await x.rec('fan', 180, { on: T.on, each: rub(p, x, '.sheet canvas', 96, 176) });
  index('fan', { n: 180, note: '（おまけ）パラレル相場。コマ 14 で「48回試す」を押すと、同じ瞬間から先を48回やり直した線が1本ずつ広がっていく。金の線が実際の値動き。最後に勝てた割合が出て、96〜 は指でなぞった線が光る', taps: T.log, best: [40, 70, 130], chart: await x.box('.sheet canvas') }); await x.end(); };
/** 扇形の図は「9ミリ秒ぶん計算したら次のコマへ」という作り。仮想時計では1コマで全部終わってしまうので、時計を見るたびに少し進める（1コマに1本） */
const slow = p => p.evaluate(() => { let lt = -1, n = 0; performance.now = () => { if (__V.t !== lt) { lt = __V.t; n = 0; } return __V.t + (n++) * 9.5; }; });

S.lesson = async () => { const x = await boot({ vet: 1 }), { p } = x; await p.evaluate(async () => { const m = await import(performance.getEntriesByType('resource').find(e => e.name.includes('/src/content/stages.ts')).name); window.stg = m; const s = m.stageById('1-1'); nav.go({ n: 'story', title: `${s.id} ${s.title}`, lines: s.intro, then: () => {} }); }); await x.w(3200); await x.quiet(); await x.freeze(); for (let i = 0; i < 3; i++) await p.evaluate(() => __V.step(16));
  const T = taps(x, [[78, '.story .box', { dx: 0.8, dy: 0.7 }]]); await x.rec('lesson', 180, { on: { 0: () => p.evaluate(() => document.querySelector('.screen.story').click()), ...T.on } });
  index('lesson', { n: 180, note: '授業 1-1 の会話。フランク先生「縦に並ぶ棒がローソク足。…」が一文字ずつ出る（口が動く）→ コマ 78 で画面を押すと、ミライちゃんの質問へ', taps: T.log, best: [45, 70, 120] }); await x.end(); };
S.lesson2 = async () => { const x = await boot({ vet: 1 }), { p } = x; await p.evaluate(async () => { const m = await import(performance.getEntriesByType('resource').find(e => e.name.includes('/src/content/stages.ts')).name); const s = m.stageById('4-2'); nav.go({ n: 'story', title: `${s.id} ${s.title}`, lines: s.intro, then: () => {} }); }); await x.w(3200); await x.quiet(); await x.freeze(); for (let i = 0; i < 3; i++) await p.evaluate(() => __V.step(16));
  const T = taps(x, [[92, '.story .box', { dx: 0.8, dy: 0.7 }]]); await x.rec('lesson2', 180, { on: { 0: () => p.evaluate(() => document.querySelector('.screen.story').click()), ...T.on } });
  index('lesson2', { n: 180, note: '（別版）授業 4-2「イナゴの塔」の会話。ダイスケ先輩「…いや、待つ。オレだって学んだっしょ。3分だけ待つ」→ コマ 92 → フランク先生が大笑い「3分！ ダイスケくんの新記録だよ！」', taps: T.log, best: [60, 130] }); await x.end(); };

S.lesson_chart = async () => { const sv = vet(); sv.tutorial = false; const x = await boot({ sv }), { p } = x; await p.evaluate(async () => { const m = await import(performance.getEntriesByType('resource').find(e => e.name.includes('/src/content/stages.ts')).name), s = m.stageById('1-1'); gm.startSession(st.stageInit(s), () => st.stageInit(s)); }); await x.w(900); await p.evaluate(() => [...document.querySelectorAll('.sheet .btn')].find(b => b.textContent.includes('取引を始める')).click()); await x.w(600); await x.quiet(); await x.freeze();
  const T = taps(x, [[62, '.tut .btn'], [122, '.tut .btn']]); await x.rec('lesson_chart', 180, { on: T.on });
  index('lesson_chart', { n: 180, note: '授業 1-1 の取引画面。フランク先生が画面の読み方を、光の枠で指しながら教える（チャート → 株価 → VWAP）', taps: T.log, best: [30, 90, 150] }); await x.end(); };

S.dojo = async () => { const x = await boot({ vet: 1 }), { p } = x; await x.go({ n: 'dojo' }, 600); await p.evaluate(() => { const o = Date.now; Date.now = () => 1021; [...document.querySelectorAll('.btn')].find(b => b.textContent.includes('5問に挑戦')).click(); Date.now = o; }); await x.w(800); await x.quiet(); await x.freeze(); await slow(p); const chart = await x.box('.cbox');
  const T = taps(x, [[36, '.ansb button', { nth: 3 }], [150, '.dbody .btn']]); const R = rub(p, x, '.dbody canvas', 104, 140); await x.rec('dojo', 180, { on: T.on, each: async f => { if (f >= 62 && f < 145) await scr(p, '.dbody', at([[62, 96, 0, 236]], f)); await R(f); } });
  index('dojo', { n: 180, note: '先読み道場。問題「ボックス上限4,752円を上に抜けた。このまま走る？」→ コマ 36 で「60%・やや高い」を選ぶ →「読みが近い！ 97点」、見込みの目盛り、追い風と向かい風 → 62〜96 で下へ流すと、この先を48回やり直した扇形の図が広がる → 150 で次の問題へ', taps: T.log, best: [25, 56, 100, 170], chart }); await x.end(); };

S.zukan = async () => { const x = await boot({ vet: 1 }), { p } = x; await x.go({ n: 'book' }, 1200); const m = await p.evaluate(() => { const c = [...document.querySelectorAll('.pat')].find(b => b.textContent.includes('イナゴタワー')), s = document.querySelector('.scroll'); window.pt = c; c.id = 'ino'; return Math.min(s.scrollHeight - s.clientHeight, c.offsetTop - 420); }); await x.freeze(); console.log(m);
  const T = taps(x, [[140, '#ino']]); await x.rec('zukan', 180, { on: T.on, each: f => scr(p, '.scroll', at([[6, 126, 0, m]], f)) });
  index('zukan', { n: 180, note: '相場図鑑の一覧（値動きの型30種。両方のスタンプがそろったページが並ぶ）をコマ 6〜126 で縦に流す → コマ 140 で「イナゴタワー」の札を押すと、解説のページが開く', taps: T.log, best: [50, 75, 100, 175] }); await x.end(); };

const wear = async (name, base, T0, own, note) => { const sv = vet({ equip: base }); sv.owned = [...new Set([...Object.values(base), 'hat_top', 'neck_tie', 'hand_pointer', 'room_study', ...own])].filter(Boolean); const x = await boot({ sv }), { p } = x; await x.go({ n: 'dress' }, 900);
  for (const n of [2, 3, 4, 5, 6, 1]) { await p.click(`.slots button:nth-child(${n})`); await x.w(350); } await p.evaluate(names => { for (const e of document.querySelectorAll('.itm')) e.dataset.x = 1; }, []); await x.w(600); await x.quiet(); await x.freeze();
  const N = Object.fromEntries([...rd('items').matchAll(/id: '(\w+)', slot: '\w+', name: '([^']+)'/g)].map(m => [m[1], m[2]])), TAB = { hat: 1, face: 2, neck: 3, body: 4, hand: 5, room: 6 }; const L = T0.map(([f, k]) => TAB[k] ? [f, `.slots button:nth-child(${TAB[k]})`] : [f, `[data-id="${k}"]`]);
  const mark = () => p.evaluate(N => { for (const e of document.querySelectorAll('.itm')) { const t = e.querySelector('b').textContent; for (const [k, v] of Object.entries(N)) if (v === t) e.dataset.id = k; } }, N);
  const T = taps(x, L); await x.rec(name, 180, { on: T.on, each: mark }); const cut = T0.filter(([, k]) => !TAB[k]); index(name, { n: 180, note: note + '。着替わるコマ: ' + cut.map(([f, k]) => `${f} ${N[k]}`).join('、'), taps: T.log, best: cut.map(([f]) => f + 20), changes: cut.map(([f, k]) => ({ f, id: k, name: N[k] })) }); await x.end(); };
S.closet = () => wear('closet', { hat: 'hat_top', neck: 'neck_tie', hand: 'hand_pointer', room: 'room_study' }, [[30, 'hat_kabuto'], [44, 'body'], [60, 'body_haori'], [74, 'room'], [90, 'room_sakura'], [104, 'hand'], [120, 'hand_sensu'], [134, 'face'], [150, 'face_sun']], ['hat_kabuto', 'hat_crown', 'hat_wizard', 'body_haori', 'body_cape', 'room_sakura', 'room_sky', 'room_onsen', 'hand_sensu', 'hand_bone', 'face_sun', 'face_star'], '着せ替え（和の装い）。30 コマ（0.5 秒）ごとに1つずつ替わる');
S.closet2 = () => wear('closet2', { hat: 'hat_top', neck: 'neck_tie', hand: 'hand_pointer', room: 'room_study' }, [[30, 'hat_santa'], [44, 'body'], [60, 'body_santa'], [74, 'room'], [90, 'room_onsen'], [104, 'face'], [120, 'face_star'], [134, 'hand'], [150, 'hand_balloon']], ['hat_santa', 'hat_bear', 'hat_wizard', 'body_santa', 'body_cape', 'room_onsen', 'room_sky', 'room_floor', 'hand_balloon', 'hand_bone', 'face_star', 'face_sun'], '着せ替え（冬の装い）');
S.closet3 = () => wear('closet3', { hat: 'hat_top', neck: 'neck_tie', hand: 'hand_pointer', room: 'room_study' }, [[30, 'hat_crown'], [44, 'body'], [60, 'body_tuxedo'], [74, 'room'], [90, 'room_sky'], [104, 'face'], [120, 'face_monocle'], [134, 'hand'], [150, 'hand_soroban']], ['hat_crown', 'hat_bull', 'hat_wizard', 'body_tuxedo', 'body_cape', 'room_sky', 'room_floor', 'hand_soroban', 'hand_bone', 'face_monocle', 'face_sun'], '着せ替え（金の装い）');

S.home = async () => { const x = await boot({ vet: 1 }), { p } = x; const k = await p.evaluate(async () => { const L = await import(performance.getEntriesByType('resource').find(e => e.name.includes('/src/content/lines.ts')).name), A = L.GREETINGS.evening; for (let k = 1; k < 400; k++) { __V.seed(k); if (A[Math.floor(Math.random() * A.length)].text.includes('肩の力を抜いて')) return k; } return 0; }); console.log('種', k); await p.evaluate(() => nav.go({ n: 'learn' })); await x.w(500); await x.quiet(); await x.freeze(); for (let i = 0; i < 3; i++) await p.evaluate(() => __V.step(16));
  await p.evaluate(k => { __V.seed(k); nav.go({ n: 'home' }); }, k); for (let i = 0; i < 14; i++) await p.evaluate(d => __V.step(d), 1000 / 60);
  const T = taps(x, [[66, '.hero', { dx: 0.4, dy: 0.3 }]]); await x.rec('home', 120, { on: { ...T.on, 64: () => p.evaluate(() => __V.seed(3)) }, each: x.quiet });
  index('home', { n: 120, note: '自分の部屋（夜の書斎）。フランク先生「おかえり。今日もおつかれさま。まずは肩の力を抜いていこう」→ コマ 66 で先生をなでると、ハートが飛んで先生がはねる。となりはクロさん', taps: T.log, best: [50, 80, 115] }); console.log(await typed(p)); await x.end(); };

S.map = async () => { const sv = vet(); const x = await boot({ sv }), { p } = x; await x.go({ n: 'academy', chapter: 1 }, 1200); await x.quiet(); await x.freeze(); const T = taps(x, [1, 2, 3, 4].map(i => [i * 30, `.slots button:nth-child(${i + 1})`])); await x.rec('map', 150, { on: T.on });
  index('map', { n: 150, note: '授業の一覧。30 コマ（0.5 秒）ごとに 1章 → 2章 → 3章 → 4章 → 5章 とめくる（授業は全部で6章・30話）', taps: T.log, best: [20, 50, 80, 110, 140] }); await x.end(); };

S.records = async () => { const x = await boot({ vet: 1 }), { p } = x; await x.go({ n: 'records' }, 1500); const m = await p.evaluate(() => { const s = document.querySelector('.scroll'); return s.scrollHeight - s.clientHeight; }); await x.quiet(); await x.freeze(); await x.rec('records', 120, { each: f => scr(p, '.scroll', at([[12, 104, 0, m]], f)) });
  index('records', { n: 120, note: '成長の記録。レベルと称号、勝率、判断点の移り変わり → 4つの力 → 運用口座の折れ線へ、縦に流れる', taps: [], best: [6, 60, 112] }); await x.end(); };
S.records2 = async () => { const x = await boot({ vet: 1 }), { p } = x; await x.go({ n: 'achievements' }, 1200); await x.quiet(); await x.freeze(); const m = await p.evaluate(() => { const s = document.querySelector('.scroll'); return s.scrollHeight - s.clientHeight; }); await x.rec('records2', 120, { each: f => scr(p, '.scroll', at([[0, 120, m - 1500, m]], f)) });
  index('records2', { n: 120, note: '（別版）実績の一覧。達成した勲章が縦に流れる', taps: [], best: [40, 80] }); await x.end(); };

// 対戦。3日目（最終日）まで来て、点は 270 対 281 で少し負けている
const DP = (pnl, judge, pct) => ({ pnl, judge, total: pnl + judge, pct });
const VS = { key: 'daisuke', id: 'Y9C6-KALG', me: [DP(74, 81, 1.2), DP(38, 77, -0.6)], foe: [DP(168, 44, 5.9), DP(6, 63, -2.2)] };
const battleOn = async (V, o = {}) => { const sv = vet(); sv.settings.speed = 8; sv.battle = { ...sv.battle, cur: { key: V.key, id: V.id, me: V.me, foe: V.foe } }; const x = await boot({ sv, ...o });
  await x.p.evaluate(() => { const P = gm.Game.prototype, S0 = P.start; P.start = function () { window.g = this; return S0.call(this); }; const H0 = P.handle; P.handle = function (ev) { __V.seed(this.s.ticks * 7919); return H0.call(this, ev); }; window.lg = []; const Y0 = P.say; P.say = function (l, m) { lg.push([this.s.ticks, l.who, l.text]); return Y0.call(this, l, m); };
    window.ff = n => { while (g.s.ticks < n) { g.s.tick(); g.quietUntil -= 1000 / 48; g.handle(g.s.drain()); } g.acc = 0; g.flash.value = null; g.frame.value++; }; }); return x; };
S.vs1 = async () => { const x = await boot({ vet: 1 }), { p } = x; await x.go({ n: 'battle' }, 1200); const m = await p.evaluate(() => { const s = document.querySelector('.scroll'); const b = [...document.querySelectorAll('.bcard .btn')].find(b => b.textContent.includes('挑戦する')); b.id = 'go'; return s.scrollHeight - s.clientHeight; }); await x.quiet(); await x.freeze();
  const T = taps(x, [[78, '#go']]); await x.rec('vs1', 180, { on: T.on, each: f => f < 78 ? scr(p, '.scroll', at([[8, 62, 0, m]], f)) : 0 });
  index('vs1', { n: 180, note: '対戦相手の一覧（ミライちゃん → ダイスケ先輩 → クロさん → フランク先生）を流し、コマ 78 で先生に「挑戦する」→「ぼくと勝負？ …うれしいなあ。」と先生が驚いて喜ぶ', taps: T.log, best: [10, 40, 70, 130] }); await x.end(); };
S.vs1b = async () => { const x = await battleOn(VS), { p } = x; await x.go({ n: 'battle' }, 1200); await x.quiet(); await x.freeze(); await p.evaluate(() => { gm.startSession(st.battleInit(), null); }); for (let i = 0; i < 4; i++) await p.evaluate(d => __V.step(d), 1000 / 60);
  const T = taps(x, [[72, '.sheet .btn.mt']]); await x.rec('vs1b', 180, { on: T.on });
  index('vs1b', { n: 180, note: '対戦の直前。最終日の作戦会議（点数表は 270 対 281 で少し負けている）→ コマ 72 で「取引を始める」→ 鐘と「寄り付き」で取引画面へ', taps: T.log, best: [45, 66, 110] }); await x.end(); };
S.vs3 = async () => { const x = await battleOn(VS), { p } = x; const r = await p.evaluate(() => { const i = st.battleInit(); gm.startSession(i, null); const s = nav.play.s; while (!s.sim.closed) { if (s.ticks === 384) s.act({ k: 'order', o: { stock: 0, side: 1, qty: 1300, stop: 2133, target: null, tag: null } }); if (s.ticks === 600) s.act({ k: 'close', i: 0 }); s.tick(); s.events.length = 0; } nav.play.out = st.finishSession(s); st.toasts.value = []; const q = s.result(); return [q.rank, q.judgement, q.pnl, nav.play.out.battle]; }); console.log(JSON.stringify(r));
  await x.go({ n: 'learn' }, 800); await x.quiet(); await x.freeze(); await p.evaluate(() => { __V.seed(7); nav.go({ n: 'result' }); }); for (let i = 0; i < 8; i++) await p.evaluate(d => __V.step(d), 1000 / 60);
  await x.rec('vs3', 180, { each: async f => { await x.quiet(); if (f >= 70) await scr(p, '.scroll', at([[70, 120, 0, 396]], f)); } });
  index('vs3', { n: 180, note: '対戦の決着。「君の勝ち！」と合計点、最終日の点と元手比、3日分の点数表 → 70〜120 で下の売買報告書へ流れる', taps: [], best: [20, 60, 150] }); await x.end(); };
S.vs2 = async () => { const x = await battleOn(VS), { p } = x, A = +(process.env.A || 408), BUY = +(process.env.BUY || A - 24); await p.evaluate(() => { gm.startSession(st.battleInit(), null); }); await x.w(900); await x.freeze(); await p.evaluate(() => [...document.querySelectorAll('.sheet .btn')].find(b => b.textContent.includes('取引を始める')).click()); for (let i = 0; i < 3; i++) await p.evaluate(() => __V.step(0));
  await p.evaluate(b => { ff(b); const U0 = gm.Game.prototype.submit; g.submit = function (d, now) { return U0.call(this, d && now ? { ...d, rr: 0, qty: 1300 } : d, now); }; g.until = 0; [...document.querySelectorAll('.trio .buy')][0].click(); g.until = 0; }, BUY); await p.evaluate(a => ff(a), A - 24); for (let i = 0; i < 80; i++) { if ((await p.evaluate(() => g.s.ticks)) >= A) break; await p.evaluate(d => __V.step(d), 1000 / 60); } await p.evaluate(() => { g.acc = 0.02; }); await x.quiet();
  const v = await x.rec('vs2', 180, { each: () => p.evaluate(() => { if (g.flash.value?.kind === 'news') g.flash.value = null; }), val: () => { const b = g.s.broker, f = g.s.rivals[0].broker, q = b.pos.get(0); return { pl: Math.round(b.equity - 3e6), price: g.stock.last, foe: Math.round(((f.equity - 3e6) / 3e6) * 1e4) / 100, me: Math.round(((b.equity - 3e6) / 3e6) * 1e4) / 100, time: gm.nowClock(g.s), tick: g.s.ticks, side: f.pos.get(0)?.side ?? 0, q: q?.qty }; } });
  console.log(v.filter((_, i) => i % 3 === 0).map(z => `${z.f}: ${z.price} 君${z.me}% 相手${z.foe}%(${z.side})`).join('\n')); console.log(JSON.stringify(await p.evaluate(() => lg.slice(-8))));
  index('vs2', { n: 180, note: '対戦中の取引画面（ダイスケ先輩との最終日）。はじめは相手が +1.96% で先行 → 急騰で、空売りしていた相手は −9.62% まで沈み、自分の含み益が伸びて大逆転。左上の名前の下が相手の成績。終わりぎわにダイスケ先輩「デカい…。負けもデカい…」。values の me / foe は、自分と相手の元手比（%）', taps: [], best: [10, 90, 179], chart: await x.box('.cbox'), values: v }); await x.end(); };
module.exports.S = S; module.exports.taps = taps; module.exports.slow = slow;
if (require.main === module) (async () => { for (const n of process.argv.slice(2)) await S[n](); })().catch(e => { console.error(e); process.exit(1); });
