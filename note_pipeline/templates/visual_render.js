// 型V（note_pipeline/visual.py）の描画と文字の自己チェック。
//   node visual_render.js <in.html> <out.png> <最小の文字px>
// 1920×1080 で開き、フォントの読み込みを待って PNG を撮る。<text> ごとの外枠を調べ、
// 文字どうしの重なり・画面外へのはみ出し・小さすぎる文字を JSON（最終行）で返す。
const { chromium } = require('playwright');

(async () => {
  const [, , input, out, minPx] = process.argv;
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 1 });
    await page.goto('file://' + input);
    await page.evaluate(() => document.fonts.ready);
    await page.waitForTimeout(200);
    const rep = await page.evaluate((minPx) => {
      const W = 1920, H = 1080;
      const items = [...document.querySelectorAll('svg text')].map((el) => {
        const r = el.getBoundingClientRect();
        const roleEl = el.closest('[data-role]');
        return {
          text: el.textContent, role: roleEl ? roleEl.getAttribute('data-role') : 'body',
          size: parseFloat(el.getAttribute('font-size') || getComputedStyle(el).fontSize),
          x0: r.left, y0: r.top, x1: r.right, y1: r.bottom,
        };
      }).filter((t) => t.text.trim().length > 0 && t.x1 > t.x0);
      const issues = [];
      // 文字の外枠は上下に行間ぶんの余白を含むので、縦を 20% ずつ縮めてから重なりを見る
      const shrink = (t) => { const p = (t.y1 - t.y0) * 0.2; return { x0: t.x0, x1: t.x1, y0: t.y0 + p, y1: t.y1 - p }; };
      for (let i = 0; i < items.length; i++) {
        const a = items[i];
        if (a.x0 < -1 || a.y0 < -1 || a.x1 > W + 1 || a.y1 > H + 1)
          issues.push({ kind: 'outside', text: a.text, msg: `「${a.text}」が画面の外にはみ出す` });
        if (a.role !== 'frame' && a.size < minPx)
          issues.push({ kind: 'small', text: a.text, size: a.size, msg: `「${a.text}」の文字が ${a.size}px（${minPx}px 以上に）` });
        for (let j = i + 1; j < items.length; j++) {
          const A = shrink(a), B = shrink(items[j]);
          const w = Math.min(A.x1, B.x1) - Math.max(A.x0, B.x0), h = Math.min(A.y1, B.y1) - Math.max(A.y0, B.y0);
          if (w > 2 && h > 2)
            issues.push({ kind: 'overlap', text: [a.text, items[j].text], msg: `「${a.text}」と「${items[j].text}」が重なる` });
        }
      }
      const body = items.filter((t) => t.role !== 'frame');
      return {
        issues,
        body_chars: body.reduce((n, t) => n + [...t.text.replace(/\s/g, '')].length, 0),
        texts: items.map((t) => ({ text: t.text, role: t.role, size: t.size, box: [t.x0, t.y0, t.x1, t.y1].map(Math.round) })),
      };
    }, Number(minPx || 26));
    await page.screenshot({ path: out });
    console.log(JSON.stringify(rep));
  } finally {
    await browser.close();
  }
})().catch((e) => { console.error(String(e && e.stack || e)); process.exit(1); });
