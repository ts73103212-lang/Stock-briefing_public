import { signal } from '@preact/signals';
import { miniCode, readMini, saveId } from './mini';
import { importCode, migrate, storageOk, type SaveData } from './save';

/**
 * 記録の置き場所を増やす。どこか1つが消えても、残った所から続きに戻れるようにする。
 *  端末の中（localStorage）… いつもの場所。記録のすべて
 *  予備（IndexedDB）… 記録のすべて。別の仕組みに置く
 *  クッキー、ページのアドレス（# から後ろ）… 短い控え（mini.ts）。別サイトの枠の中で動く版だけ
 * iPhone は、別サイトの枠の中で動くページの localStorage と IndexedDB を、ブラウザを閉じると消してしまう。そのときに短い控えが効く。
 */
export type Place = 'main' | 'spare' | 'cookie' | 'url';
export const PLACE_NAME: Record<Place, string> = { main: '端末の中', spare: '予備', cookie: 'クッキー', url: 'ページのアドレス' };
export const embed = !!globalThis.document?.querySelector?.('meta[name="corgi-embed"]');
/** 置き場所ごとの、最後の成否。まだ試していない所は出さない */
export const places = signal<Partial<Record<Place, boolean>>>({});
const mark = (p: Place, ok: boolean) => { if (places.value[p] !== ok) places.value = { ...places.value, [p]: ok }; };
/** 今回の記録が、どこから戻ったか（いつもの場所なら null） */
export const cameFrom = signal<Place | null>(null);
/** アドレスに入っていた、だれのものか分からない記録。続きから遊ぶかを、本人に確かめる */
export const offer = signal<SaveData | null>(null);

const DB = 'corgi-sim', CK = 'corgi-keep';
const open = () => new Promise<IDBDatabase>((ok, ng) => { const r = indexedDB.open(DB, 1); r.onupgradeneeded = () => r.result.createObjectStore('kv'); r.onsuccess = () => ok(r.result); r.onerror = () => ng(r.error); r.onblocked = () => ng(new Error('blocked')); });
let db: Promise<IDBDatabase> | null = null; const store = async (m: IDBTransactionMode) => { db ??= open(); try { return (await db).transaction('kv', m).objectStore('kv'); } catch (e) { db = null; throw e; } };
const done = <T,>(r: IDBRequest<T>) => new Promise<T>((ok, ng) => { r.onsuccess = () => ok(r.result); r.onerror = () => ng(r.error); });
const within = <T,>(p: Promise<T>, ms: number) => Promise.race([p, new Promise<never>((_, ng) => setTimeout(() => ng(new Error('timeout')), ms))]);

const setCookie = (v: string, age: number) => { document.cookie = `${CK}=${v}; path=/; max-age=${age}; Secure; ${embed ? 'SameSite=None; Partitioned' : 'SameSite=Lax'}`; };
const getCookie = () => { try { return new RegExp(`(?:^|; )${CK}=([^;]*)`).exec(document.cookie)?.[1] ?? ''; } catch { return ''; } };
const setHash = (v: string) => { const h = v ? '#' + v : ''; if (location.hash !== h) history.replaceState(history.state, '', h || location.pathname + location.search); };

// ───────── 書く ─────────
let last = 0, timer = 0, next: SaveData | null = null, code = '';
/** 記録が変わるたびに呼ぶ。続けて呼ばれても、2秒に1回までにまとめる */
export function mirror(s: SaveData, now = false) { if (!s.onboarded || !globalThis.document) return; next = s; clearTimeout(timer); const w = last + 2000 - Date.now(); if (now || w <= 0) copyOut(); else timer = setTimeout(copyOut, w) as unknown as number; }
function copyOut() {
  const s = next; next = null; last = Date.now(); if (!s) return;
  if (globalThis.indexedDB) void store('readwrite').then(o => done(o.put(JSON.stringify(s), 'save'))).then(() => mark('spare', true), () => mark('spare', false));
  if (!embed) return; code = miniCode(s);
  try { setCookie(code, 34e6); mark('cookie', getCookie() === code); } catch { mark('cookie', false); }
  showCode();
}
/** 画面を行き来すると、履歴に残っていた古い控えがアドレスに戻る。そのつど新しいものにする */
export function showCode() { if (!code || !embed) return; try { setHash(code); mark('url', location.hash === '#' + code); } catch { mark('url', false); } }
export function forget() {
  next = null; clearTimeout(timer); code = ''; offer.value = null; cameFrom.value = null; if (!globalThis.document) return;
  if (globalThis.indexedDB) void store('readwrite').then(o => done(o.delete('save'))).catch(() => {}); if (embed) { try { setCookie('', 0); setHash(''); } catch { /* 使えない環境では何もしない */ } }
}

// ───────── 読む ─────────
const spare = async () => { try { const t = await within(store('readonly').then(o => done(o.get('save') as IDBRequest<string | undefined>)), 900); mark('spare', true); return t ? migrate(JSON.parse(t)) : null; } catch { mark('spare', false); return null; } };
/** いつもの場所に記録がないとき、ほかの置き場所を探す。見つかれば返す */
export async function recover(): Promise<{ s: SaveData; from: Place } | null> {
  if (globalThis.indexedDB) { const s = await spare(); if (s?.onboarded) return { s, from: 'spare' }; } if (!embed) return null;
  const c = readMini(getCookie()), u = readMini(location.hash);
  // クッキーはこの端末にしか入らないので、確かめずに戻す。アドレスは人からもらったものかもしれない
  if (c && (!u || saveId(u) !== saveId(c) || c.updated >= u.updated)) return { s: c, from: 'cookie' }; if (c && u) return { s: u, from: 'url' }; if (u) offer.value = u; return null;
}
/** 控えのコードを読む。短いコード、短いコードの入ったアドレス、全部入りのコードのどれでもよい */
export const readCode = (t: string): { s: SaveData; full: boolean } | null => { const m = readMini(t); if (m) return { s: m, full: false }; const f = importCode(t); return f ? { s: f, full: true } : null; };
/** 感想に添える、保存の状態。原因を調べる手がかりになる */
export const keepNote = () => (['main', 'spare', 'cookie', 'url'] as const).map((p, i) => 'LICA'[i]! + ((p === 'main' ? storageOk.value : places.value[p]) === undefined ? '-' : (p === 'main' ? storageOk.value : places.value[p]) ? 'o' : 'x')).join('') + (cameFrom.value ? `<${cameFrom.value}` : '');
