import type { Company } from '../content/types';
import { Rng } from './rng';
import type { News } from './types';

const pct = (x: number) => `${x > 0 ? '+' : x < 0 ? '−' : '±'}${Math.abs(x).toFixed(0)}%`;

/** 決算。surprise(-1..1) は市場予想との差として本文の数字に必ず表れる */
export function earnings(r: Rng, c: Company, surprise: number, minute: number, yoy = r.range(8, 45)): News {
  const base = c.cap === 'large' ? r.range(400, 1600) : c.cap === 'mid' ? r.range(60, 260) : r.range(6, 38);
  const act = Math.round(base), cons = Math.max(1, Math.round(base / (1 + surprise * 0.26)));
  const diff = (act / cons - 1) * 100;
  const word = diff > 12 ? '市場予想を大きく上回る' : diff > 3 ? '市場予想を上回る' : diff > -3 ? '市場予想並み' : diff > -12 ? '市場予想に届かず' : '市場予想を大きく下回る';
  const good = yoy > 0;
  return {
    minute, kind: 'earnings', scope: 'stock', surprise, tone: good ? (yoy > 25 ? 2 : 1) : (yoy < -25 ? -2 : -1),
    title: `${c.name}、${r.pick(['第1四半期', '上期', '第3四半期', '通期'])}営業利益 ${pct(yoy)}`,
    body: `営業利益は${act.toLocaleString()}億円（前年同期比${pct(yoy)}）。市場予想の${cons.toLocaleString()}億円に対して${word}着地（予想比${pct(diff)}）。`,
  };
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
    : { minute, kind: 'denial', scope: 'stock', surprise: -0.5, tone: -2, title: `${c.name}「当社が発表したものではない」`, body: '報道されたような事実は現時点で決定していない、と否定に近いコメントを出した。' };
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
  const t = up
    ? r.pick(['米株先物が急反発、売り方が買い戻し', '中央銀行が緩和継続を示唆、指数が急伸', '通商交渉が前進との報道、幅広く買い'])
    : r.pick(['米株先物が急落、リスク回避の売り広がる', '為替が急変、輸出株を中心に売り', '海外で地政学リスク高まる、指数が急落', '要人発言を受け長期金利が急上昇、株式に売り']);
  return { minute, kind: 'market', scope: 'market', surprise: up ? 0.6 : -0.6, tone: up ? 2 : -2, title: t, body: up ? '売り方の買い戻しも巻き込み、指数は急速に値を上げている。' : '個別の材料に関係なく、全面安の展開。' };
}
