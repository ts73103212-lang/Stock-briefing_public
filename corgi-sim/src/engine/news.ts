import type { Company, SectorId } from '../content/types';
import { Rng } from './rng';
import type { News } from './types';

const pct = (x: number) => { const n = Math.round(x); return `${n > 0 ? '+' : n < 0 ? '−' : '±'}${Math.abs(n)}%`; };

/** 決算。surprise(-1..1) は市場予想との差として本文の数字に必ず表れる */
export function earnings(r: Rng, c: Company, surprise: number, minute: number, yoy = r.range(8, 45)): News {
  const base = c.cap === 'large' ? r.range(400, 1600) : c.cap === 'mid' ? r.range(60, 260) : r.range(6, 38);
  const act = Math.round(base), cons = Math.max(1, Math.round(base / (1 + surprise * 0.26)));
  const diff = (act / cons - 1) * 100;
  const word = diff > 12 ? 'を大きく上回る' : diff > 3 ? 'を上回る' : diff > -3 ? 'とほぼ同じ' : diff > -12 ? 'に届かない' : 'を大きく下回る';
  const good = yoy > 0;
  return {
    minute, kind: 'earnings', scope: 'stock', surprise, tone: good ? (yoy > 25 ? 2 : 1) : (yoy < -25 ? -2 : -1),
    title: `${c.name}、${r.pick(['第1四半期', '上期', '第3四半期', '通期'])}営業利益 ${pct(yoy)}`,
    body: `営業利益は${act.toLocaleString()}億円（前年同期比${pct(yoy)}）。市場予想の${cons.toLocaleString()}億円${word}着地（予想比${pct(diff)}）。`,
  };
}
/** 予定より早く、予告なしに出た決算。朝から時刻が出ていた決算（reportNews）とは別物だと、見出しで分かるようにする */
export const early = (n: News): News => ({ ...n, planned: false, title: `【予告なし】${n.title}`, body: `決算の発表は来週の予定だったが、早めて公表した。${n.body}` });
const REASONS: Record<'gu' | 'gd' | 'bd' | 'bu', readonly (readonly [body: string, why: string])[]> = {
  gu: [['通期の予想も引き上げた。', '数字が予想を超え、通期の見通しも上がった。'], ['来期ぶんの注文も、前の年を超えていると説明した。', '数字が予想を超え、先の注文も増えていた。'], ['年間の配当を増やすことも、あわせて決めた。', '数字が予想を超え、配当も増えることになった。']],
  gd: [['ただし、通期の予想は据え置いた。', '数字は予想を超えたのに、通期の見通しは変わらなかった。「もっと上」を期待していた人が売った。'], ['ただし、利益の多くは土地を売った一度きりのもの。', '数字は予想を超えたが、続かない利益だった。本業の伸びを期待していた人が売った。'], ['ただし、次の四半期は伸びが鈍ると説明した。', '数字は予想を超えたが、会社が先行きに慎重だった。株価は、これからの利益を先に見る。']],
  bd: [['通期の予想も引き下げた。', '数字が予想に届かず、通期の見通しも下がった。'], ['回復には時間がかかると説明した。', '数字が予想に届かず、会社も先行きに慎重だった。'], ['年間の配当を減らすことも、あわせて決めた。', '数字が予想に届かず、配当も減ることになった。']],
  bu: [['ただし、通期の予想は据え置き、遅れは取り返せると説明した。', '数字は予想に届かなかったのに、通期の見通しは変わらなかった。もっと悪い話を心配していた人が買い戻した。'], ['ただし、赤字だった事業をやめることも決めた。', '数字は予想に届かなかったが、赤字のもとがなくなる。株価は、これからの利益を先に見る。'], ['ただし、自社の株を買い戻すことも決めた。', '数字は予想に届かなかったが、会社が自分の株を買うことになった。空売りしていた人が買い戻した。']],
};
/** 予定の決まっていた決算。数字の良し悪し（good）と、値段が動く向き（dir）は別。食い違うときは、その理由が本文に書いてある。surprise は、数字と先の見通しを合わせた受け止め */
export function reportNews(r: Rng, c: Company, good: boolean, dir: 1 | -1, str: number, minute: number): { news: News; why: string } {
  const gap = good ? r.range(0.25, 0.95) : -r.range(0.25, 0.85), n = earnings(r, c, gap, minute, good ? r.range(8, 45) : -r.range(6, 38)), [body, why] = r.pick(REASONS[good ? (dir > 0 ? 'gu' : 'gd') : dir > 0 ? 'bu' : 'bd']);
  return { news: { ...n, surprise: dir * str, body: n.body + body, planned: true }, why };
}
export function revisionUp(r: Rng, c: Company, surprise: number, minute: number): News {
  const old = Math.round(c.cap === 'large' ? r.range(800, 3000) : c.cap === 'mid' ? r.range(100, 400) : r.range(10, 60));
  const up = r.range(16, 32); const nw = Math.round(old * (1 + up / 100)); const cons = Math.round(nw / (1 + surprise * 0.24));
  const d = (nw / cons - 1) * 100;
  return {
    minute, kind: 'revision', scope: 'stock', surprise, tone: 2, title: `${c.name}、通期予想を上方修正 営業利益${pct(up)}`,
    body: `通期の営業利益予想を${old.toLocaleString()}億円から${nw.toLocaleString()}億円へ引き上げ。市場予想は${cons.toLocaleString()}億円だったので、予想比${pct(d)}${d > 8 ? 'のサプライズ' : d > 2 ? 'とやや上回る' : 'で、ほぼ想定の範囲'}。`,
  };
}
export function badNews(r: Rng, c: Company, surprise: number, minute: number): News {
  const down = r.range(14, 34);
  const t = r.pick([
    [`${c.name}、通期予想を下方修正 営業利益${pct(-down)}`, '原材料高と先行投資が重荷に。'],
    [`${c.name}、${r.pick(['主力製品の出荷を一時停止', '一部工場で操業を停止'])}`, '業績への影響は精査中。'],
    [`${c.name}、上期営業利益 ${pct(-down)}`, '一部案件の期ずれが響いた。'],
  ] as const);
  return { minute, kind: 'revision', scope: 'stock', surprise, tone: -2, title: t[0], body: `${t[1]}市場では${surprise < -0.45 ? '「想定よりかなり悪い」との声が多い。' : surprise < -0.2 ? '「やや想定より悪い」との受け止め。' : '「ある程度は予想されていた」との声も。'}` };
}
export function offering(r: Rng, c: Company, dilution: number, minute: number): News {
  return { minute, kind: 'offering', scope: 'stock', surprise: -Math.min(1, dilution / 16), tone: -2, title: `${c.name}、公募増資で最大${r.pick([80, 120, 200, 350])}億円を調達へ`, body: `新株発行で株式数は最大${dilution.toFixed(1)}%増える見込み。調達した資金は${r.pick(['新工場の建設', '海外企業の買収', '借入金の返済', '研究開発'])}に充てる。` };
}
export function rumor(r: Rng, c: Company, minute: number): News {
  const t = r.pick(['大手との資本提携を検討', 'MBO（経営陣による買収）を検討', '海外ファンドが大量取得か', '次世代製品の大型受注が内定か']);
  return { minute, kind: 'rumor', scope: 'stock', surprise: 0.45, tone: 2, title: `【観測】${c.name}、${t}`, body: '関係者の話として一部メディアが報道。会社からの正式な発表はまだない。' };
}
export function rumorReply(c: Company, ok: boolean, minute: number): News {
  return ok
    ? { minute, kind: 'other', scope: 'stock', surprise: 0.75, tone: 2, title: `${c.name}「決定次第すみやかに公表」 事実上認める`, body: '報道について、検討していることは事実とコメント。近く取締役会に諮る予定。' }
    : { minute, kind: 'denial', scope: 'stock', surprise: -0.5, tone: -2, title: `${c.name}「報道のような事実はない」`, body: '検討している事実も、決まった事実もないと、報道をはっきり否定した。' };
}
export function theme(r: Rng, c: Company, minute: number): News {
  const t = r.pick(['AI関連の「隠れ本命」とSNSで話題に', '著名投資家が注目との投稿が拡散', '新素材の関連銘柄として急に注目集まる', '国策テーマの出遅れ株として人気化']);
  return { minute, kind: 'other', scope: 'stock', surprise: 0.15, tone: 1, title: `${c.name}、${t}`, body: '業績への具体的な影響は、今のところ確認できていない。' };
}
export function rating(r: Rng, c: Company, up: boolean, minute: number): News {
  return { minute, kind: 'rating', scope: 'stock', surprise: up ? 0.35 : -0.35, tone: up ? 1 : -1, title: `${c.name}、${r.pick(['国内大手', '外資系', '中堅'])}証券が投資判断を${up ? '引き上げ' : '引き下げ'}`, body: up ? '利益率の改善が続くとの見方。' : '株価の割安感が薄れたとの見方。' };
}
export function order(r: Rng, c: Company, minute: number, surprise = 0.4): News {
  return { minute, kind: 'order', scope: 'stock', surprise, tone: 1, title: `${c.name}、${r.pick(['大口受注を獲得', '新製品の量産を開始', '海外大手との取引を拡大'])}`, body: `${surprise > 0.35 ? '今期の売上高の1割前後に当たる規模。' : '今期業績への影響は軽微としている。'}` };
}
export function sectorNews(sector: string, up: boolean, minute: number): News {
  return { minute, kind: 'sector', scope: 'sector', surprise: up ? 0.4 : -0.4, tone: up ? 1 : -1, title: `${sector}に${up ? '買い' : '売り'}広がる`, body: up ? '業界大手の好調な数字を受け、関連銘柄に資金が向かっている。' : '業界大手の慎重な見通しを受け、関連銘柄が軒並み安い。' };
}
export function marketNews(r: Rng, up: boolean, minute: number): News {
  const [title, macro] = r.pick<[string, News['macro']?]>(up
    ? [['米株先物が急反発、売り方が買い戻し', ['us', 1]], ['中央銀行が緩和継続を示唆、指数が急伸', ['rate', -1]], ['通商交渉が前進との報道、幅広く買い']]
    : [['米株先物が急落、リスク回避の売り広がる', ['us', -1]], ['為替が急変、輸出株を中心に売り', ['fx', -1]], ['海外で地政学リスク高まる、指数が急落'], ['要人発言を受け長期金利が急上昇、株式に売り', ['rate', 1]]]);
  return { minute, kind: 'market', scope: 'market', surprise: up ? 0.6 : -0.6, tone: up ? 2 : -2, title, ...(macro ? { macro } : {}), body: up ? '売り方の買い戻しも巻き込み、指数は急速に値を上げている。' : '個別の材料に関係なく、全面安の展開。' };
}

/** 値幅制限をねらうほどの突発のIR。str は「張り付きが続く」ほうへの重み、note はその理由（本文から読み取れること）、direct は一度も寄らずに制限まで行く割合 */
export interface BigNews { news: News; str: number; note: string; direct: number }
type Big = [title: string, body: string, str: number, note: string, direct: number, kind?: News['kind']];
const MAKERS: SectorId[] = ['semi', 'auto', 'pharma', 'food', 'machinery', 'chemical'];
/** その会社に似合い、朝までのニュースと食い違わない材料だけから選ぶ。だれも予想していない前提なので、事前の手がかりはない */
export function bigNews(r: Rng, c: Company, dir: 1 | -1, minute: number, prevClose: number, limit: number, had: News[]): BigNews {
  const S = c.sector, n = `${c.name}、`, seen = (...k: News['kind'][]) => had.some(x => x.scope === 'stock' && k.includes(x.kind)), is = (...k: SectorId[]) => k.includes(S), pool: [number, () => Big][] = [];
  const add = (w: number, ok: boolean, f: () => Big) => { if (ok) pool.push([w, f]); }, oku = (a: number, b: number, z: number) => Math.round(c.cap === 'large' ? r.range(a, b) * 10 : c.cap === 'mid' ? r.range(a, b) : r.range(a, b) / z), Y = (x: number) => x.toLocaleString();
  if (dir > 0) {
    add(1.3, c.cap !== 'large' && !seen('rumor', 'denial', 'offering'), () => { const p = Math.round((limit * r.range(1.05, 1.2)) / 10) * 10; return [`${c.name}に公開買付け（TOB） 1株${Y(p)}円で全株取得へ`, `${r.pick(['同業の大手', '国内の投資ファンド', '創業家の資産管理会社', '長年の取引先'])}が、すべての株を1株${Y(p)}円で買い取ると発表。前日の終値より${Math.round((p / prevClose - 1) * 100)}%高い値段で、会社側も賛同している。`, 1.1, '買い取りの値段が、今日の上限よりさらに高い', 1]; });
    add(1.2, !seen('earnings', 'revision'), () => { const o = oku(60, 240, 8), x = r.range(1.7, 2.5), w = Math.round(o * x), k = Math.round(o * r.range(1.02, 1.15)); return [`${n}通期予想を大幅に上方修正 営業利益は従来の${x.toFixed(1)}倍`, `通期の営業利益予想を${Y(o)}億円から${Y(w)}億円へ引き上げ。市場予想は${Y(k)}億円だった。年間配当も${r.pick([2, 2.5, 3])}倍に増やす。`, 0.65, '市場予想をはるかに超え、値段の見直しに時間がかかる', 0.5, 'revision']; });
    add(1, !seen('rumor', 'denial'), () => [`${n}${r.pick(['世界的な大手', '国内最大手', '海外の巨大企業'])}と資本業務提携`, `新しい株を引き受けてもらい、共同開発と販売網の相互利用で合意した。${r.pick(['3年後の売上高を今の2倍にする目標', '来年から海外での販売を始める計画'])}。今期の業績予想は変えていない。`, 0.1, '夢は大きいが、利益になるのは先の話', 0.4]);
    add(0.9, !is('bank', 'realestate', 'retail', 'food', 'energy') && !seen('order'), () => [`${n}過去最大の大型契約を獲得 年間売上高の${r.int(6, 14) * 10}%に相当`, `${r.pick(['海外の大手企業', '海外の政府系機関', '国内の大手グループ'])}から、今後${r.int(2, 5)}年分をまとめて受注。業績予想への反映は精査中としている。`, 0.15, '金額は大きいが、もうけの幅はまだ分からない', 0.4, 'order']);
    add(0.8, !seen('offering'), () => { const x = r.int(15, 25); return [`${n}発行済み株式の${x}%を自社株買い`, `これまでで最大の株主還元。明日から1年かけて買い付け、取得した株はすべて消却する。1株の取り分は、単純計算でおよそ${Math.round((1 / (1 - x / 100) - 1) * 100)}%増える。`, 0.4, '会社自身が、これから1年買い続ける', 0.4, 'buyback']; });
    add(2, is('pharma'), () => [`${n}主力候補薬の最終治験で主要目標を達成`, '対象の患者で、統計的にはっきりした改善を確認。年内に承認を申請する。発売されれば、会社の売上高は数倍になるとの試算もある。', 0.6, '会社の姿が変わるほどの成果', 0.55]);
    add(1.5, is('game'), () => [`${n}新作が発売3日で世界${r.int(3, 9) * 100}万本`, '会社の年間計画を3日で超えた。追加の生産と続編の開発を決定。業績予想は「大幅に上回る見込み」とし、近く修正する。', 0.5, '計画を大きく超えたことが、数字で出ている', 0.5]);
  } else {
    add(1.3, true, () => [`${n}不適切な会計処理の疑い 第三者委員会を設置`, `過去${r.int(3, 6)}年分の売上高に、実態のない取引が含まれていた可能性があると公表。今期の業績予想は「未定」に改め、次の決算発表も延期する。`, 0.85, '影響の大きさを、会社自身もまだ説明できない', 0.65]);
    add(1.2, !seen('earnings', 'revision'), () => { const o = oku(60, 240, 8), l = Math.max(1, Math.round(o * r.range(0.4, 1.1))); return [`${n}通期予想を大幅に下方修正 一転して赤字へ`, `通期の営業損益を${Y(o)}億円の黒字から${Y(l)}億円の赤字へ引き下げ。市場予想は${Y(Math.round(o * r.range(0.98, 1.1)))}億円の黒字だった。年間配当は見送る。`, 0.6, '黒字の前提が崩れ、値段の見直しに時間がかかる', 0.5, 'revision']; });
    add(1.1, (is(...MAKERS) || is('retail')) && !seen('revision'), () => [`${n}主力${is('food') ? '商品' : '製品'}を全面回収 販売も停止`, `安全にかかわる不具合が見つかった。出荷済みの約${r.int(4, 60)}万${is('auto', 'machinery') ? '台' : is('pharma', 'food', 'chemical') ? '箱' : '個'}が対象で、売上高の約${r.int(3, 6)}割を占める。再開の時期は決まっていない。`, 0.4, '回収の費用と再開の時期が、まだ読めない', 0.4]);
    add(0.8, is(...MAKERS, 'energy') && !seen('revision'), () => [`${n}主力${is('energy') ? '設備' : '工場'}で火災 操業を停止`, `けが人はいない。${is('energy') ? '供給' : '生産'}の約${r.int(5, 8)}割を担う拠点で、復旧には数か月かかる見込み。保険でどこまで補えるかは精査中としている。`, 0.1, '一時的な損で済むという見方も残る', 0.4]);
    add(1, is('semi', 'tech', 'auto', 'trading', 'shipping', 'machinery', 'chemical', 'game') && !seen('order'), () => [`${n}最大の取引先が契約を打ち切り`, `売上高の約${r.int(3, 5)}割を占める契約が、来月末で終わる。会社は「代わりの取引先を探している」と説明し、今期の業績予想をいったん取り下げた。`, 0.35, '抜けた売上を埋めるあてが、まだない', 0.45, 'order']);
    add(1.4, is('bank', 'realestate', 'retail', 'pharma', 'tech', 'energy', 'shipping'), () => [`${n}主力事業に${r.pick([3, 6])}か月の業務停止命令`, '法令違反が見つかり、主力事業の新しい契約を止めるよう命じられた。会社は再発防止策をまとめ、経営陣の責任も検討する。', 0.5, '止まっている間、売上が入らない', 0.5]);
    add(2, is('pharma'), () => [`${n}主力候補薬の最終治験が失敗 開発を中止`, '期待された効果を確認できなかった。開発費の全額を今期の損失に計上する。会社の将来の売上計画の大半を、この薬が占めていた。', 0.8, '将来の売上の柱が、丸ごと消えた', 0.6]);
    add(1.5, is('game'), () => [`${n}看板作品の発売を無期限で延期`, '品質が目標に届かず、作り直しを決めた。今期の売上高の約6割を見込んでいた作品で、業績予想は取り下げる。', 0.45, '今期の柱が消え、次の予定も立っていない', 0.5]);
  }
  const [title, body, str, note, direct, kind = 'other'] = r.weighted(pool, x => x[0])[1]();
  return { news: { minute, kind, scope: 'stock', surprise: dir, tone: (dir * 2) as 2 | -2, title, body }, str, note, direct };
}
