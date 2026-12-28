import { useState } from 'preact/hooks';
import type { Experience, Settings as S } from '../../game/save';
import { onboard, resetAll, save, setting, update } from '../../game/store';
import { Feedback } from '../components/Feedback';
import { FullRow, KeepCard } from '../components/Keep';
import { Btn, Confirm, Header, Seg, Toggle, Volume, type Ask } from '../components/ui';
import { setVolume } from '../lib/audio';
import { go } from '../nav';
declare const __APP_VERSION__: string;

export function Settings() {
  const s = save.value, c = s.settings, [ask, setAsk] = useState<Ask | null>(null), [fb, setFb] = useState(false);
  const row = ({ k, n, d, on }: { k: { [P in keyof S]: S[P] extends boolean ? P : never }[keyof S]; n: string; d?: string; on?: (v: boolean) => void }) => <div class="row opt"><div class="grow"><b>{n}</b>{d && <div class="xs t3">{d}</div>}</div><Toggle label={n} on={c[k]} set={v => { setting(k, v); on?.(v); }} /></div>;
  return <div class="screen"><Header title="設定" right={<span />} /><div class="scroll"><div class="wrap">
    <div class="card"><h2 style={{ fontSize: 17 }}>音と演出</h2>{row({ k: 'sound', n: '効果音' })}<div class="row opt"><div class="grow"><b>BGMの音量</b><div class="xs t3">左いっぱいで切れます</div></div><Volume /></div>{row({ k: 'haptics', n: '振動', d: '対応している端末のみ' })}{row({ k: 'motion', n: '動きの演出', d: '酔いやすい方は切ってください', on: v => { document.documentElement.dataset.motion = v ? 'on' : 'off'; } })}</div>
    <div class="card"><h2 style={{ fontSize: 17 }}>取引画面</h2><FullRow /><div class="opt" style={{ padding: '10px 0' }}><b>ローソク足の色</b><div style={{ marginTop: 6 }}><Seg label="ローソク足の色" v={c.colors} opts={[{ v: 'jp', name: '赤が上げ・青が下げ' }, { v: 'us', name: '緑が上げ・赤が下げ' }]} on={v => { setting('colors', v); document.documentElement.dataset.colors = v; }} /></div></div>{row({ k: 'oneTap', n: 'ワンタップ注文', d: 'おすすめの損切りと1%リスクの株数で、すぐに注文します' })}{row({ k: 'coach', n: '先生のひとこと', d: '次に始める相場から変わります。難しい相場では元々話しません' })}{row({ k: 'rivals', n: 'ライバルのひとこと' })}{row({ k: 'live', n: '仲間の売り買いをその場で表示', d: 'フリートレードに呼んだ仲間の分です。寄り付き前の画面でも切りかえられます' })}</div>
    <div class="card"><h2 style={{ fontSize: 17 }}>経験に合わせた機能</h2><p class="xs t3" style={{ marginBottom: 6 }}>上げると機能が開きます。一度開いた機能や記録は、下げても消えません。</p><Seg label="経験" v={s.exp} opts={[{ v: 'new' as Experience, name: '初めて' }, { v: 'some' as Experience, name: '少し経験あり' }, { v: 'pro' as Experience, name: '経験者' }]} on={v => { const a = save.value.assets; onboard(v); if (a.length) update(z => { z.assets = a; }); }} /></div>
    <KeepCard />
    <div class="card"><h2 style={{ fontSize: 17 }}>感想を送る</h2><p class="sm t2">おもしろかった所、分かりにくかった所を、ひとことでも教えてください。</p><Btn wide kind="sub" cls="mt" icon="heart" onClick={() => setFb(true)}>感想を書く</Btn></div>
    <div class="card"><h2 style={{ fontSize: 17 }}>このゲームについて</h2><p class="sm t2">登場する会社・株価・ニュースはすべて架空です。売買制度は東京証券取引所の仕組みを参考に簡略化しており、手数料・税金・金利は含みません。実際の投資の勧誘や助言ではなく、ゲームでの成績は、現実の成果を約束しません。</p><p class="xs t3" style={{ marginTop: 8 }}>遊んだ記録を集めたり、だれかに渡したりはしません。アカウント登録も広告もありません。記録が消えにくいよう、要点（レベルや骨コインなど）を短い記号にして、このページのアドレスやクッキーにも控えることがあります。アドレスを人に送ると、その控えも一緒に渡ります。フォント: Shippori Mincho / Zen Kaku Gothic New / Barlow Semi Condensed（SIL Open Font License 1.1）</p><p class="xs t3 num" style={{ marginTop: 6 }}>version {__APP_VERSION__}</p></div>
    <Btn kind="quiet" wide onClick={() => setAsk({ title: '最初からやり直しますか？', text: 'レベル、図鑑、衣装、日誌がすべて消えます。元には戻せません。先に控えを取ることをおすすめします。', ok: 'すべて消す', kind: 'sell', on: () => { resetAll(); setVolume(); go({ n: 'title' }); } })}>記録をすべて消す</Btn>
  </div></div>
    {ask && <Confirm a={ask} close={() => setAsk(null)} />}{fb && <Feedback close={() => setFb(false)} />}</div>;
}
