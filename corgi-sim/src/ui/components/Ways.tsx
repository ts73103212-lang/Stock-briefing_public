import { battleState, save } from '../../game/store';
import { Say } from './Frank';
import { Btn, Icon, Pic, Sheet } from './ui';

/** ひとことで言うと、どんな場所か。相場の画面の見出しと、「遊び方のちがい」で同じ言葉を使う */
export const ROLE = { stage: '習う場所', free: '何度でも練習できる場所', daily: '1日1回、口座のお金で挑む本番', battle: '仲間との真剣勝負' } as const;
/** 「遊び方のちがい」を読んだ印（seenItems）。決まりが変わったら名前を変えて、もう一度だけ見せる */
export const WAYS_SEEN = 'ways2';
type Way = { k: keyof typeof ROLE; name: string; icon: preact.ComponentChildren; text: string; cap: string; times: string; acct: string };
const WAYS: Way[] = [
  { k: 'stage', name: '授業', icon: <Icon n="book" />, text: '「学ぶ」のアカデミー。物語を読みながら、値動きの型を1つずつ試します。負けても、口座は減りません。全部の話で★を1つ以上取ると、口座に賞金100万円が入ります。', cap: '300万円', times: '何度でも', acct: '賞金だけ' },
  { k: 'free', name: 'フリートレード', icon: <Icon n="candles" />, text: '銘柄と条件を、自分で選びます。バトルで勝ち進むと、元手・銘柄・日数の選べる幅が広がり、勝った相手とも一緒に取引できます。', cap: '300万円から', times: '何度でも', acct: '動かない' },
  { k: 'daily', name: '今日の相場', icon: <Pic n="dailySun" />, text: '毎日入れ替わる相場に、一発勝負でいどみます。銘柄の数と、現物か信用かを選べます。取引で口座のお金が増えたり減ったりするのは、ここだけです。終わったあとは、復習だけができます。', cap: '口座のお金', times: '1日1回', acct: '損益が入る' },
  { k: 'battle', name: 'バトル', icon: <Icon n="crown" />, text: '同じ相場を、同じ元手で仲間も売買します。何日かの合計で勝ち負けが決まります。フランク先生にはじめて勝つと、口座に賞金が入ります。', cap: '相手ごと', times: '何度でも', acct: '賞金だけ' },
];
/** 「遊び方のちがい」。授業・フリートレード・今日の相場・バトルを、同じ項目で見比べる */
export function WaysSheet({ close }: { close: () => void }) {
  const s = save.value, shut: Partial<Record<Way['k'], string>> = { ...(s.features.includes('free') ? {} : { free: '授業 1-3 を終えると開きます' }), ...(s.features.includes('daily') ? {} : { daily: '授業 1-5 を終えると開きます' }) };
  return <Sheet label="遊び方のちがい" onClose={close}><h2>遊び方のちがい</h2><p class="sm t2">「相場」は、取引に出る場所の名前です。そこに、フリートレード、今日の相場、バトルの3つがあります。</p>
    <div class="ways">{WAYS.map(w => <section class="way" key={w.k}><div class="t">{w.icon}<div class="grow"><h3>{w.name}</h3><div class="role">{ROLE[w.k]}</div></div></div><p class="sm t2">{w.text}</p>{shut[w.k] && <p class="xs row" style={{ gap: 5, color: 'var(--gold-hi)' }}><Icon n="lock" />{shut[w.k]}</p>}<dl><div><dt>元手</dt><dd>{w.cap}</dd></div><div><dt>回数</dt><dd>{w.times}</dd></div><div><dt>口座</dt><dd>{w.k === 'battle' && battleState(s, 'oni') === 'open' ? '賞金と挑戦料' : w.acct}</dd></div></dl></section>)}</div>
    <Say who="frank" mood="teach" text="迷ったら、授業で習って、フリートレードで試す。1日の締めくくりに、今日の相場。自信がついたら、バトルだね" size={46} /><Btn wide cls="mt" onClick={close}>わかった</Btn></Sheet>;
}
