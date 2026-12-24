/** 既存の自動取得データ（リポジトリ直下のJSON）から、ゲーム用の「今日の地合い」を作る。
 *  数値そのものは出力せず、方向・荒さ・業種の強弱を数段階に丸めたものだけを書き出す。
 *  使い方: npx vite-node tools/build-market-env.ts [出力先]   データがなければ何も書かず正常終了（ゲームは内部生成に切り替わる） */
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { envLabel, parseEnv, SECTOR_IDS } from '../src/engine/env';
import type { SectorId } from '../src/content/types';

const root = join(dirname(fileURLToPath(import.meta.url)), '../..'), out = process.argv[2] ?? join(root, 'corgi-sim/public/market-env.json');
interface Row { name: string; close: number; change_pct: number; status?: string }
interface Macro { fetched_at: string; macro: Row[] }
const load = <T>(f: string): T | null => { try { return existsSync(join(root, f)) ? (JSON.parse(readFileSync(join(root, f), 'utf8')) as T) : null; } catch { return null; } };
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v)), mean = (a: number[]) => a.reduce((x, y) => x + y, 0) / a.length;
const get = (m: Macro, n: string) => m.macro.find(r => r.name === n && isFinite(r.close) && isFinite(r.change_pct));

const now = load<Macro>('macro_result_closing.json'); if (!now?.macro?.length) { console.log('市況データなし。内部生成に任せます'); process.exit(0); }
/** 直近1週間: 同じファイルの過去の版から、日付ごとの最後の値を拾う（履歴が浅ければ当日だけで判断） */
const past = new Map<string, Macro>(); past.set(now.fetched_at.slice(0, 10), now);
try {
  const ids = execFileSync('git', ['log', '-n', '30', '--format=%H', '--', 'macro_result_closing.json'], { cwd: root, encoding: 'utf8' }).trim().split('\n');
  for (const id of ids) { if (past.size >= 7) break; try { const m = JSON.parse(execFileSync('git', ['show', `${id}:macro_result_closing.json`], { cwd: root, encoding: 'utf8', maxBuffer: 1e7 })) as Macro, d = m.fetched_at?.slice(0, 10); if (d && !past.has(d)) past.set(d, m); } catch { /* その版が読めなければ飛ばす */ } }
} catch { /* gitの履歴がない環境 */ }
const days = [...past.entries()].sort((a, b) => (a[0] < b[0] ? 1 : -1)).slice(0, 6).map(x => x[1]);
const nk = days.map(d => get(d, '日経225')).filter((r): r is Row => !!r), day = nk[0]?.change_pct ?? 0, first = nk.at(-1);
const week = nk.length >= 3 && first ? (nk[0]!.close / first.close - 1) * 100 : day, real = nk.length ? mean(nk.map(r => Math.abs(r.change_pct))) : 0.8, vix = get(now, 'VIX')?.close ?? 18;
const trend = clamp(Math.round(day * 0.75 + week * 0.32), -2, 2), vol = clamp(Math.round((vix - 12) / 8 + (real - 0.8) * 0.8), 0, 3);

/** 米国の業種の強弱を、ゲームの14業種へ写す（全体の動きを差し引いた相対の強さ） */
const MAP: Record<string, SectorId[]> = { 半導体: ['semi'], テクノロジー: ['tech'], '通信・メディア': ['game'], 一般消費財: ['auto', 'retail'], 金融: ['bank'], エネルギー: ['energy', 'trading'], ヘルスケア: ['pharma'], 生活必需品: ['food'], 不動産: ['realestate'], 資本財: ['machinery', 'shipping'], 素材: ['chemical'] };
const us = load<{ fetched_at: string; sectors: Row[] }>('us_sectors_result.json'), sectors: Partial<Record<SectorId, number>> = {}, rows = us?.sectors?.filter(r => MAP[r.name] && isFinite(r.change_pct)) ?? [];
if (rows.length > 5) { const m = mean(rows.map(r => r.change_pct)); for (const r of rows) { const v = clamp(Math.round((r.change_pct - m) / 0.8), -2, 2); if (v) for (const k of MAP[r.name]!) sectors[k] = v; } }

const notes: string[] = []; const best = [...rows].sort((a, b) => b.change_pct - a.change_pct);
if (nk.length >= 3) notes.push(Math.abs(week) < 1 ? 'この1週間の日本株は、ほぼ横ばい' : `この1週間の日本株は、${Math.abs(week) > 3 ? '大きく' : ''}${week > 0 ? '上向き' : '下向き'}`);
if (best.length > 5) notes.push(`米国では${best[0]!.name}が強く、${best.at(-1)!.name}が弱め`);
const fx = get(now, 'ドル円')?.change_pct ?? 0; if (Math.abs(fx) >= 0.4) notes.push(fx > 0 ? '円安が進んだ' : '円高が進んだ');
notes.push(vix < 14 ? '投資家の不安は小さい' : vix < 20 ? '投資家の不安は平常の範囲' : vix < 28 ? '投資家の不安がやや高い' : '投資家の不安が大きい');

const [d, t] = now.fetched_at.split(' '), env = { v: 1, asOf: d!, trend, vol, label: envLabel(trend), sectors, notes };
if (Object.keys(sectors).some(k => !SECTOR_IDS.includes(k as SectorId)) || !parseEnv(env, Date.parse(d!) + 3600e3)) throw new Error('作った市況データがゲームの形式に合いません');
writeFileSync(out, JSON.stringify(env, null, 1) + '\n'); console.log(`${d} ${t ?? ''} 参照${nk.length}日分 →`, JSON.stringify(env));
