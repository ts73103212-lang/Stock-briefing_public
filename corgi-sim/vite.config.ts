import preact from '@preact/preset-vite';
import { defineConfig, type Plugin } from 'vite';
import { readFileSync } from 'node:fs';
import { serviceWorker } from './tools/sw-plugin';

const pkg = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8')) as { version: string };
/** 埋め込み版（npm run build:embed）: PWAの部品を外し、ファイルの書き出しを使わない */
const embed = (lab: boolean): Plugin => ({
  name: 'corgi-embed', transformIndexHtml: { order: 'post', handler: h => h.replace('</title>', '</title>\n<meta name="claude:search" content="コーギー先生の株取引シミュレーター。フランク先生と学ぶ、架空の日本株で遊ぶデイトレード練習ゲーム。チャート売買、授業35本、仲間とのバトル、先読み道場、着せ替え、成長記録。">\n<meta name="corgi-embed" content="1">' + (lab ? '\n<meta name="corgi-lab" content="1">' : '')).replace(/<link rel="manifest"[^>]*>\n?/, '') },
});
export default defineConfig(({ mode }) => ({
  base: './',
  plugins: [preact(), mode === 'embed' || mode === 'lab' ? embed(mode === 'lab') : serviceWorker(pkg.version)],
  define: { __APP_VERSION__: JSON.stringify(pkg.version) },
  build: { target: 'es2021', assetsInlineLimit: 0, chunkSizeWarningLimit: 900 },
}));
