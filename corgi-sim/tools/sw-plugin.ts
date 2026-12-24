import { createHash } from 'node:crypto';
import { readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import type { Plugin } from 'vite';

const walk = (d: string): string[] => readdirSync(d).flatMap(f => { const p = join(d, f); return statSync(p).isDirectory() ? walk(p) : [p]; });

/** ビルドした全ファイルの一覧つき Service Worker を作る。2回目以降は完全オフラインで遊べる */
export function serviceWorker(version: string): Plugin {
  let out = 'dist';
  return {
    name: 'corgi-sw', apply: 'build', configResolved(c) { out = c.build.outDir; },
    closeBundle() {
      const files = walk(out).map(f => relative(out, f).replace(/\\/g, '/')).filter(f => f !== 'sw.js' && f !== 'market-env.json').sort();
      const h = createHash('sha1'); for (const f of files) h.update(f).update(readFileSync(join(out, f))); const id = `corgi-${version}-${h.digest('hex').slice(0, 10)}`;
      writeFileSync(join(out, 'sw.js'), `// 自動生成（tools/sw-plugin.ts）
const CACHE = '${id}';
const FILES = ${JSON.stringify(['./', ...files])};
self.addEventListener('install', e => e.waitUntil(caches.open(CACHE).then(async c => { for (let i = 0; i < FILES.length; i += 8) await Promise.all(FILES.slice(i, i + 8).map(f => c.add(new Request(f, { cache: 'reload' })))); })));
self.addEventListener('message', e => { if (e.data === 'update') self.skipWaiting(); });
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('corgi-') && k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url); if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  if (u.pathname.endsWith('/market-env.json')) { // 市況だけは新しいものを優先し、だめなら前回分
    e.respondWith(fetch(e.request).then(r => { if (r.ok) { const k = r.clone(); caches.open(CACHE + '-env').then(c => c.put(e.request.url.split('?')[0], k)); } return r; }).catch(() => caches.match(e.request.url.split('?')[0]).then(r => r || new Response('null', { headers: { 'content-type': 'application/json' } })))); return;
  }
  e.respondWith(caches.match(e.request, { ignoreSearch: true }).then(r => r || (e.request.mode === 'navigate' ? caches.match('./') : null) || fetch(e.request)));
});
`);
    },
  };
}
