/**
 * 着せ替えアイテム。絵は public/art/items/<id>.svg（リグと同じ座標系。tools/art/README.md 参照）。
 * room は絵ファイル public/art/rooms/<id>.webp（または .svg）。
 * premium は将来の有料アイテム用。game/entitlements.ts を通して判定する。
 */
export type Slot = 'hat' | 'face' | 'neck' | 'body' | 'hand' | 'room';
export type Rarity = 1 | 2 | 3 | 4; // ブロンズ・シルバー・ゴールド・プラチナ

export interface Item {
  id: string;
  slot: Slot;
  name: string;
  desc: string;
  rarity: Rarity;
  price: number;           // 骨コイン。0 = 最初から所持 or 報酬専用
  level?: number;          // 店に並ぶレベル
  how?: string;            // 店で買えないものの入手方法
  owned?: boolean;         // 最初から持っている
  season?: number[];       // 店に並ぶ月（省略 = いつでも）
  premium?: boolean;
  secret?: boolean;        // 手に入れるまで、一覧にも出さない
}

export const ITEMS: Item[] = [
  // 帽子
  { id: 'hat_top', slot: 'hat', name: 'いつものシルクハット', desc: '金の帯が先生のトレードマーク。', rarity: 1, price: 0, owned: true },
  { id: 'hat_hunting', slot: 'hat', name: 'ハンチング帽', desc: '銘柄を嗅ぎ分ける名探偵の装い。', rarity: 1, price: 180 },
  { id: 'hat_straw', slot: 'hat', name: '麦わら帽子', desc: '夏枯れ相場も、のんびりいこう。', rarity: 1, price: 220, level: 2 },
  { id: 'hat_beret', slot: 'hat', name: '画家のベレー帽', desc: 'チャートは一枚の絵だからね。', rarity: 1, price: 260, level: 3 },
  { id: 'hat_hachimaki', slot: 'hat', name: '必勝はちまき', desc: '熱くなるのは額だけ。頭は冷静に。', rarity: 1, price: 300, level: 4 },
  { id: 'hat_headset', slot: 'hat', name: 'ディーラーのヘッドセット', desc: '「はい、こちら兜町」。', rarity: 2, price: 520, level: 6 },
  { id: 'hat_cap', slot: 'hat', name: '卒業の角帽', desc: 'アカデミー修了のあかし。', rarity: 3, price: 0, how: 'アカデミー第3章を修了' },
  { id: 'hat_bull', slot: 'hat', name: '強気の角', desc: 'ブル（雄牛）は角を下から突き上げる。', rarity: 2, price: 640, level: 8 },
  { id: 'hat_bear', slot: 'hat', name: '弱気のクマ耳', desc: 'ベア（熊）は手を振り下ろす。ふかふか。', rarity: 2, price: 640, level: 8 },
  { id: 'hat_santa', slot: 'hat', name: 'サンタ帽', desc: '年末ラリーの使者。', rarity: 2, price: 480, season: [11, 12] },
  { id: 'hat_flower', slot: 'hat', name: '花かんむり', desc: '春の訪れ。含み益も咲くかな。', rarity: 2, price: 560, level: 5 },
  { id: 'hat_wizard', slot: 'hat', name: '魔法使いの帽子', desc: '未来を当てる魔法は、無いんだけどね。', rarity: 3, price: 980, level: 12 },
  { id: 'hat_kabuto', slot: 'hat', name: '兜町の兜', desc: '金の前立て。相場師の風格。', rarity: 4, price: 2400, level: 18 },
  { id: 'hat_crown', slot: 'hat', name: '黄金の王冠', desc: '判断を極めた者だけが先生に贈れる。', rarity: 4, price: 0, how: 'アカデミー第6章を修了' },
  { id: 'hat_silver', slot: 'hat', name: '銀帯のシルクハット', desc: '「鬼」を越えた日の、少し背伸びした帽子。', rarity: 4, price: 0, how: 'バトルでフランク先生「鬼」に勝つ', secret: true },
  // 顔
  { id: 'face_round', slot: 'face', name: '丸メガネ', desc: '決算短信もくっきり。', rarity: 1, price: 160 },
  { id: 'face_silver', slot: 'face', name: '銀の片眼鏡', desc: '先生の机の奥にあった。だれのものだろう。', rarity: 4, price: 0, how: 'バトルでフランク先生に勝つ' },
  { id: 'face_monocle', slot: 'face', name: '金のモノクル', desc: '細部を見る目に、品格を。', rarity: 3, price: 880, level: 10 },
  { id: 'face_sun', slot: 'face', name: 'サングラス', desc: 'まぶしい上ヒゲも平気。', rarity: 2, price: 420, level: 5 },
  { id: 'face_star', slot: 'face', name: 'スターメガネ', desc: '今日の主役は先生だ。', rarity: 2, price: 460, level: 7 },
  // 首元
  { id: 'neck_tie', slot: 'neck', name: '紺と金のネクタイ', desc: '毎朝、自分で締めている（たぶん）。', rarity: 1, price: 0, owned: true },
  { id: 'neck_bow', slot: 'neck', name: '赤い蝶ネクタイ', desc: '司会もできそう。', rarity: 1, price: 200 },
  { id: 'neck_scarf', slot: 'neck', name: '手編みのマフラー', desc: 'ミライちゃんからの贈りもの。', rarity: 2, price: 0, how: 'なつき度30の物語' },
  { id: 'neck_bandana', slot: 'neck', name: '唐草のバンダナ', desc: '利益は風呂敷に包んで持ち帰る。', rarity: 1, price: 240, level: 3 },
  { id: 'neck_bell', slot: 'neck', name: '大引けの鈴', desc: '15:30になると鳴る…気がする。', rarity: 2, price: 440, level: 6 },
  { id: 'neck_medal', slot: 'neck', name: '規律のメダル', desc: '損切りを守り抜いた記念。', rarity: 3, price: 0, how: '実績「規律の人」' },
  // 服
  { id: 'body_vest', slot: 'body', name: '紺のベスト', desc: '仕立ての良い三つボタン。', rarity: 2, price: 600, level: 4 },
  { id: 'body_happi', slot: 'body', name: '兜町のはっぴ', desc: '大発会はこれで決まり。', rarity: 2, price: 680, level: 7 },
  { id: 'body_cape', slot: 'body', name: 'ヒーローマント', desc: '君の資金を、暴落から守る。', rarity: 3, price: 1100, level: 11 },
  { id: 'body_haori', slot: 'body', name: '紋付き羽織', desc: '家紋はもちろん、骨。', rarity: 3, price: 1300, level: 14 },
  { id: 'body_santa', slot: 'body', name: 'サンタの服', desc: '良い子の口座に利益を…とはいかない。', rarity: 2, price: 760, season: [11, 12] },
  { id: 'body_tuxedo', slot: 'body', name: '金刺繍のタキシード', desc: '最高値更新の祝賀会へ。', rarity: 4, price: 2600, level: 20 },
  { id: 'body_silver', slot: 'body', name: '銀刺繍の燕尾服', desc: '兄からのおさがり。少しだけ大きい。', rarity: 4, price: 0, how: 'バトルの、いちばん奥で勝つ', secret: true },
  // 持ち物
  { id: 'hand_pointer', slot: 'hand', name: '指し棒', desc: '大事なところは、ここだよ。', rarity: 1, price: 0, owned: true },
  { id: 'hand_bone', slot: 'hand', name: '特大の骨', desc: '授業の合間のお楽しみ。', rarity: 1, price: 150 },
  { id: 'hand_sensu', slot: 'hand', name: '大入の扇子', desc: '満員御礼、大商い。', rarity: 2, price: 380, level: 5 },
  { id: 'hand_loupe', slot: 'hand', name: '虫めがね', desc: 'クロさんとおそろい。', rarity: 1, price: 0, how: 'クロさんに判断点で10回勝つ' },
  { id: 'hand_soroban', slot: 'hand', name: '金のそろばん', desc: '損益は、必ず自分ではじく。', rarity: 3, price: 900, level: 13 },
  { id: 'hand_balloon', slot: 'hand', name: 'ハートの風船', desc: 'バブルじゃないよ、風船だよ。', rarity: 2, price: 360, level: 4 },
  // 部屋
  { id: 'room_study', slot: 'room', name: '兜町の書斎', desc: '夜景と本に囲まれた、先生の仕事場。', rarity: 1, price: 0, owned: true },
  { id: 'room_floor', slot: 'room', name: '昭和の立会場', desc: '手サインが飛び交った熱気の時代。', rarity: 3, price: 1500, level: 9 },
  { id: 'room_onsen', slot: 'room', name: '雪見の露天風呂', desc: '休むも相場。', rarity: 3, price: 1500, level: 12 },
  { id: 'room_sky', slot: 'room', name: '天空の展望ラウンジ', desc: '雲の上から、地合いを見渡す。', rarity: 4, price: 3000, level: 16 },
  { id: 'room_sakura', slot: 'room', name: '桜の縁側', desc: '節分天井、彼岸底。春はのどかに。', rarity: 3, price: 1200, level: 6 },
  // 「鬼」に勝ったごほうび（順番は記録の控えに使うので、新しい品はいつも末尾に足す）
  { id: 'hat_oni', slot: 'hat', name: '額の鬼面', desc: '顔はかくさない。本気は、額に上げておく。', rarity: 4, price: 0, how: 'バトルでフランク先生「鬼」に勝つ', secret: true },
  { id: 'body_oni', slot: 'body', name: '鬼の羽織', desc: 'すそは炎でも、頭の中は静かに。', rarity: 4, price: 0, how: 'バトルでフランク先生「鬼」に勝つ', secret: true },
  { id: 'room_oni', slot: 'room', name: '鬼の間', desc: '勝った人だけが通される、先生の奥座敷。', rarity: 4, price: 0, how: 'バトルでフランク先生「鬼」に勝つ', secret: true },
  // 口座の節目のごほうび（どの節目でもらうかは marks.ts）。次の節目の品だけ、着せ替えに並んで試着できる
  { id: 'neck_leaf', slot: 'neck', name: '若葉のブローチ', desc: '芽が出たら、水をやりすぎないこと。', rarity: 2, price: 0, how: '口座が350万円の節目に届く', secret: true },
  { id: 'hand_neko', slot: 'hand', name: '招き猫', desc: 'クロさんに、似ていると言わないこと。', rarity: 2, price: 0, how: '口座が400万円の節目に届く', secret: true },
  { id: 'hat_captain', slot: 'hat', name: '船長の帽子', desc: '風を読む人の、白い帽子。', rarity: 3, price: 0, how: '口座が500万円の節目に届く', secret: true },
  { id: 'body_captain', slot: 'body', name: '船長のコート', desc: '金ボタンは、無事に帰った航海の数。', rarity: 3, price: 0, how: '口座が700万円の節目に届く', secret: true },
  { id: 'hand_senryo', slot: 'hand', name: '千両箱', desc: '重い。けれど、しっぽは軽い。', rarity: 4, price: 0, how: '口座が1,000万円の節目に届く', secret: true },
  { id: 'body_kinran', slot: 'body', name: '金襴の陣羽織', desc: '大台に乗った日の、晴れ着。', rarity: 4, price: 0, how: '口座が1,000万円の節目に届く', secret: true },
  { id: 'room_kin', slot: 'room', name: '黄金の茶室', desc: '金の壁に、湯の音だけ。', rarity: 4, price: 0, how: '口座が2,000万円の節目に届く', secret: true },
  { id: 'hat_shachi', slot: 'hat', name: '金のしゃちほこ', desc: '天守のてっぺんから、火の用心。', rarity: 4, price: 0, how: '口座が3,000万円の節目に届く', secret: true },
  { id: 'body_royal', slot: 'body', name: '王さまのマント', desc: '引きずるほど長い。脚が短いから、なおさら。', rarity: 4, price: 0, how: '口座が5,000万円の節目に届く', secret: true },
  { id: 'room_tenshu', slot: 'room', name: '月夜の天守', desc: '城下の灯が、ぜんぶ見える。', rarity: 4, price: 0, how: '口座が1億円の節目に届く', secret: true },
];

export const itemById = (id: string): Item | undefined => ITEMS.find(i => i.id === id);
