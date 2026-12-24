import preact from '@preact/preset-vite';
import { defineConfig } from 'vite';
import { readFileSync } from 'node:fs';
import { serviceWorker } from './tools/sw-plugin';

const pkg = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8')) as { version: string };
export default defineConfig({
  base: './',
  plugins: [preact(), serviceWorker(pkg.version)],
  define: { __APP_VERSION__: JSON.stringify(pkg.version) },
  build: { target: 'es2021', assetsInlineLimit: 0, chunkSizeWarningLimit: 900 },
});
