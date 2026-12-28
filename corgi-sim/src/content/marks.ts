/**
 * 口座の節目。フリートレードと「今日の相場」の損益、バトルの賞金で育てた口座が、その額に届いた日に1度だけ、称号と着せ替えを渡す。
 * あとで口座が減っても、取り上げない。額は小さい順。順番は短い控え（mini.ts）に使うので、足すときは末尾（いちばん大きい額）に足す。
 */
import { frank, kuro, mirai, daisuke } from './lines';
import type { Line } from './types';

export interface Mark { yen: number; /** 12字以内 */ title: string; note: string; items: string[]; say: Line }
const man = (n: number) => n * 10_000;
export const MARKS: Mark[] = [
  { yen: man(350), title: '種をまく人', note: '芽が出るまで、掘り返さなかったね', items: ['neck_leaf'], say: frank('laugh', '最初の芽だ！ 小さいけれど、君が自分で育てた分だよ') },
  { yen: man(400), title: '兜町の顔なじみ', note: 'のれんをくぐると、席が空いている', items: ['hand_neko'], say: kuro('doubt', '…その招き猫、私に似ていると言いたいのかな') },
  { yen: man(500), title: '順風の船乗り', note: '風のない日に、漕がなかった人', items: ['hat_captain'], say: daisuke('hype', '500万！？ オレの口座と、行き先が逆っしょ！') },
  { yen: man(700), title: '夜明けの船長', note: '港に帰るまでが、航海だ', items: ['body_captain'], say: mirai('happy', '船長さん、出航の号令をお願いします！') },
  { yen: man(1000), title: '千両役者', note: '大台の夜も、いつもの夕飯', items: ['hand_senryo', 'body_kinran'], say: frank('wonder', '一千万円…。ぼくがその数字を見たときは、手が震えたよ。君は、どうだい') },
  { yen: man(2000), title: '黄金の茶人', note: '静かな部屋ほど、よく聞こえる', items: ['room_kin'], say: kuro('smile', 'ここまで来ると、自分の注文で値が動く。静かに入るのも、腕のうちだね') },
  { yen: man(3000), title: '天守のあるじ', note: '高い所は、風も強い', items: ['hat_shachi'], say: daisuke('cool', '先輩って呼んでいいっすか。…いや、オレが先輩だったっしょ') },
  { yen: man(5000), title: '兜町の伝説', note: '語るのは、いつも周りの人', items: ['body_royal'], say: mirai('surprise', '後輩たちが、教科書のとなりに先輩の名前を書いています！') },
  { yen: man(10000), title: '億り人', note: 'それでも明日は、9時に始まる', items: ['room_tenshu'], say: frank('smile', 'おめでとう。…ねえ、いちばん最初の、あの350万円の日を覚えているかい') },
];
/** 節目に届いた記録。d は日付（短い控えから戻すと空）。g は、前の節目からの道のりで口座がどれだけ減ったか。2=金（5%以内） 1=銀（10%以内） 0=なし */
export interface MarkLog { d: string; g: 0 | 1 | 2 }
export const GUARD_NAME = ['', '銀の守り', '金の守り'] as const;
export const guardOf = (dd: number): 0 | 1 | 2 => (dd <= 0.05 + 1e-9 ? 2 : dd <= 0.1 + 1e-9 ? 1 : 0);
/** まだ届いていない、いちばん近い節目 */
export const nextMark = (got: Record<string, MarkLog>): Mark | null => MARKS.find(m => !got[m.yen]) ?? null;
export const markOf = (yen: number) => MARKS.find(m => m.yen === yen);
/** その品をくれる節目 */
export const markOfItem = (id: string) => MARKS.find(m => m.items.includes(id));
