import { save } from '../../game/store';
import { Say } from './Frank';
import { Btn, Icon, Pic, Sheet } from './ui';

/** ひとことで言うと、どんな場所か。相場の画面の見出しと、「遊び方のちがい」で同じ言葉を使う */
export const ROLE = { stage: '習う場所', free: '練習と、口座を育てる場所', daily: '1日1回の腕試し', battle: '仲間との真剣勝負' } as const;
type Way = { k: keyof typeof ROLE; name: string; icon: preact.ComponentChildren; text: string; cap: string; times: string; acct: string };
const WAYS: Way[] = [
  { k: 'stage', name: '授業', icon: <Icon n="book" />, text: '「学ぶ」のアカデミー。物語を読みながら、値動きの型を1つずつ試します。負けても、口座は減りません。', cap: '300万円', times: '何度でも', acct: '動かない' },
  { k: 'free', name: 'フリートレード', icon: <Icon n="candles" />, text: '銘柄、難易度、銘柄の数を、自分で選びます。口座のお金をそのまま使うので、勝ちも負けも残ります。', cap: '口座のお金', times: '何度でも', acct: '損益が入る' },
  { k: 'daily', name: '今日の相場', icon: <Pic n="dailySun" />, text: '毎日入れ替わる1銘柄に、一発勝負でいどみます。終わったあとは復習だけができて、復習では口座は動きません。', cap: '300万円', times: '1日1回', acct: '損益が入る' },
  { k: 'battle', name: 'バトル', icon: <Icon n="crown" />, text: '同じ相場を、同じ元手で仲間も売買します。何日かの合計で勝ち負けが決まります。', cap: '相手ごと', times: '何度でも', acct: '初勝利で賞金' },
];
/** 「遊び方のちがい」。授業・フリートレード・今日の相場・バトルを、同じ項目で見比べる */
export function WaysSheet({ close }: { close: () => void }) {
  const s = save.value, shut: Partial<Record<Way['k'], string>> = { ...(s.features.includes('free') ? {} : { free: '授業 1-3 を終えると開きます' }), ...(s.features.includes('daily') ? {} : { daily: '授業 1-5 を終えると開きます' }) };
  return <Sheet label="遊び方のちがい" onClose={close}><h2>遊び方のちがい</h2><p class="sm t2">「相場」は、取引に出る場所の名前です。そこに、フリートレード、今日の相場、バトルの3つがあります。</p>
    <div class="ways">{WAYS.map(w => <section class="way" key={w.k}><div class="t">{w.icon}<div class="grow"><h3>{w.name}</h3><div class="role">{ROLE[w.k]}</div></div></div><p class="sm t2">{w.text}</p>{shut[w.k] && <p class="xs row" style={{ gap: 5, color: 'var(--gold-hi)' }}><Icon n="lock" />{shut[w.k]}</p>}<dl><div><dt>元手</dt><dd>{w.cap}</dd></div><div><dt>回数</dt><dd>{w.times}</dd></div><div><dt>口座</dt><dd>{w.acct}</dd></div></dl></section>)}</div>
    <Say who="frank" mood="teach" text="迷ったら、授業で習って、フリートレードで試して、今日の相場で腕試し。自信がついたら、バトルだね" size={46} /><Btn wide cls="mt" onClick={close}>わかった</Btn></Sheet>;
}
