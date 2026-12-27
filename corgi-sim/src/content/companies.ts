import type { Company, React, SectorId } from './types';

/** 業種。color は濃紺の背景で読める明るさにそろえてある。 */
export const SECTORS: Record<SectorId, { name: string; short: string; color: string; note: string }> = {
  semi: { name: '半導体・電子部品', short: '半導体', color: '#4FC3F7', note: '値動きが荒く、地合いに真っ先に反応する。' },
  tech: { name: '情報通信・ソフト', short: '情報通信', color: '#8C9EFF', note: '期待で買われ、期待が冷めると下げも速い。' },
  game: { name: 'ゲーム・娯楽', short: 'ゲーム', color: '#F48FD6', note: '新作の評判しだい。急騰と急落がつきもの。' },
  auto: { name: '自動車・部品', short: '自動車', color: '#FF7566', note: '円安で買われ、円高で売られやすい。' },
  bank: { name: '銀行・金融', short: '銀行', color: '#E8C15A', note: '金利の上昇に強い。大型は動きがゆっくり。' },
  trading: { name: '商社・卸', short: '商社', color: '#C8965E', note: '資源の値段と為替で動く。押し目買いが多い。' },
  pharma: { name: '医薬・バイオ', short: '医薬', color: '#5FE3B0', note: '地合いに左右されにくいが、治験の結果で飛ぶ。' },
  retail: { name: '小売・サービス', short: '小売', color: '#FFB59A', note: '毎月の売上発表で動く。値動きは中くらい。' },
  food: { name: '食品・飲料', short: '食品', color: '#F6F09A', note: '値動きが小さく、荒れた日の避難先になる。' },
  energy: { name: '電力・エネルギー', short: 'エネルギー', color: '#FF9A2E', note: '原油の値段と国の方針に敏感。' },
  shipping: { name: '海運・物流', short: '海運', color: '#2FB8AC', note: '運賃しだいで一方向に走りやすい。' },
  realestate: { name: '不動産・住宅', short: '不動産', color: '#C9A7F7', note: '金利が上がると売られ、下がると買われやすい。' },
  machinery: { name: '機械・重工', short: '機械', color: '#B4C2D3', note: '海外の景気と受注の発表で動く。' },
  chemical: { name: '素材・化学', short: '素材', color: '#9BDB63', note: '原料の値段と景気に連動。動き出しは遅め。' },
};

/** 業種ごとの反応の大きさ。上の note と食い違わないこと。画面の文は engine/macro.ts が、ここから作る */
const R = (fx: number, rate: number, oil: number, us: number, mkt: number, own: number): React => ({ fx, rate, oil, us, mkt, own });
export const REACT: Record<SectorId, React> = {
  //            円安  金利高 原油高 米国株高 指数 材料
  semi:       R(0.3,  0,     0,     1,       1.3,  1.1),
  tech:       R(0,    -0.4,  0,     0.6,     1.15, 1.15),
  game:       R(0.3,  0,     0,     0.2,     0.8,  1.3),
  auto:       R(1,    0,     -0.2,  0.3,     1.05, 0.9),
  bank:       R(0,    1,     0,     0.2,     1,    0.8),
  trading:    R(0.4,  0,     0.7,   0.1,     0.95, 0.85),
  pharma:     R(0,    0,     0,     0,       0.45, 1.4),
  retail:     R(-0.4, 0,     -0.3,  0,       0.8,  1),
  food:       R(-0.4, 0,     -0.3,  0,       0.45, 0.75),
  energy:     R(0,    0,     1,     0,       0.7,  0.9),
  shipping:   R(0.4,  0,     0.7,   0.2,     1,    1),
  realestate: R(0,    -1,    0,     0,       0.85, 0.85),
  machinery:  R(0.6,  0,     0,     0.4,     1.1,  1),
  chemical:   R(0.2,  0,     -0.7,  0.2,     0.9,  0.9),
};

/** 架空の会社。code は実在しない 0 始まりの番号帯。並び順は記録に使うので、足すときは必ず末尾に。先頭の70社がプライム、そのあとの20社がグロース */
export const COMPANIES: Company[] = [
  // 半導体・電子部品
  { code: '0101', name: '北嶺セミコン', sector: 'semi', cap: 'large', desc: '半導体を作る装置で世界と競う。', quirk: '指数より先に動く。大口の売買が多く、朝の値幅が大きい。' },
  { code: '0102', name: '白樺シリコン', sector: 'semi', cap: 'large', desc: '半導体の土台になる円盤を製造。', quirk: '主役が動いた翌日に遅れてついていくことが多い。' },
  { code: '0103', name: '瀬戸波電子', sector: 'semi', cap: 'mid', desc: '米粒より小さい電子部品が得意。', quirk: '移動平均線での押し目買いが目立つ、素直な値動き。' },
  { code: '0104', name: '鳴神デバイス', sector: 'semi', cap: 'mid', desc: '電気を節約するパワー半導体。', quirk: '空売りが多く、材料が出ると買い戻しで跳ねやすい。' },
  { code: '0105', name: '雷鳥マイクロ', sector: 'semi', cap: 'small', desc: '寒さに強い極小センサーを開発。', quirk: '板が薄い。普段は静かで、急に羽ばたくことがある。' },
  // 情報通信・ソフト
  { code: '0151', name: '天つ風通信', sector: 'tech', cap: 'large', desc: '携帯電話と光回線の大手。', quirk: '配当目当ての長期株主が多く、下げるとゆっくり買われる。' },
  { code: '0152', name: '朝霧システムズ', sector: 'tech', cap: 'mid', desc: '役所や病院の業務システム。', quirk: '年度末に受注が集まる。普段の出来高は少なめ。' },
  { code: '0153', name: 'むすびネット', sector: 'tech', cap: 'mid', desc: '会社どうしの支払いをつなぐ。', quirk: '期待で高く買われていて、決算では上下どちらにも飛ぶ。' },
  { code: '0154', name: 'ことのはソフト', sector: 'tech', cap: 'small', desc: '文章の校正を手伝うソフト。', quirk: '個人に人気。SNSで話題になると出来高が何倍にもなる。' },
  { code: '0155', name: '銀河クラウド', sector: 'tech', cap: 'small', desc: '小さな店向けのデータ置き場。', quirk: '赤字だが成長中。地合いが悪い日はまっ先に売られる。' },
  // ゲーム・娯楽
  { code: '0201', name: '月兎エンタメ', sector: 'game', cap: 'large', desc: '家庭用ゲームと人気キャラクター。', quirk: '発売日が近づくと先回りで上がり、発売後に売られやすい。' },
  { code: '0202', name: 'からくり遊戯', sector: 'game', cap: 'mid', desc: 'ゲームセンターと景品の企画。', quirk: '大型連休の前に買われやすい。節目の値段で止まりがち。' },
  { code: '0203', name: '大団円ピクチャーズ', sector: 'game', cap: 'mid', desc: '映画とアニメの製作・配給。', quirk: '週末の興行成績を受けて、月曜の朝に窓を開けやすい。' },
  { code: '0204', name: '九尾ゲームス', sector: 'game', cap: 'small', desc: 'スマホ向けの和風ゲーム。', quirk: 'ランキングの順位で乱高下。上ヒゲの長さに定評がある。' },
  { code: '0205', name: '星くずスタジオ', sector: 'game', cap: 'small', desc: '少人数で作る個性派ゲーム。', quirk: '板が薄く、個人の買いが集まると塔のようなチャートに。' },
  // 自動車・部品
  { code: '0251', name: '不知火自動車', sector: 'auto', cap: 'large', desc: '世界で売れる小型車が主力。', quirk: '為替の動きに素直。1日の値幅は小さめで、大口が多い。' },
  { code: '0252', name: '韋駄天モーター', sector: 'auto', cap: 'large', desc: 'バイクと船のエンジン。', quirk: '海外の販売台数で動く。VWAPの近くでの攻防が多い。' },
  { code: '0253', name: '春駒タイヤ', sector: 'auto', cap: 'mid', desc: '雪道に強いタイヤを作る。', quirk: '初雪のたよりで買われる。冬の前に動きやすい。' },
  { code: '0254', name: 'わだちブレーキ', sector: 'auto', cap: 'mid', desc: '止まる技術ひとすじ七十年。', quirk: '名前のとおり、急騰すると利益確定ですぐブレーキがかかる。' },
  { code: '0255', name: '蛍火ランプ製作所', sector: 'auto', cap: 'small', desc: '車のヘッドライトと室内灯。', quirk: '親しい大手の決算につられて動く、連れ高の常連。' },
  // 銀行・金融
  { code: '0301', name: '千代鶴フィナンシャル', sector: 'bank', cap: 'large', desc: '全国に支店を持つ大手銀行。', quirk: '出来高がとても多く、板が厚い。金利のニュースで動く。' },
  { code: '0302', name: '唐傘損害保険', sector: 'bank', cap: 'large', desc: '車と住まいの損害保険。', quirk: '台風の季節は警戒されやすい。普段はじり高が多い。' },
  { code: '0303', name: '北前銀行', sector: 'bank', cap: 'mid', desc: '港町に根をおろす地方銀行。', quirk: '出来高が細く、配当の時期に静かに買われる。' },
  { code: '0304', name: '青海波リース', sector: 'bank', cap: 'mid', desc: '機械や車を企業に貸し出す。', quirk: '大手銀行に半日遅れてついていく。レンジが長い。' },
  { code: '0305', name: '山吹ネット証券', sector: 'bank', cap: 'small', desc: '個人向けの株取引サービス。', quirk: '相場がにぎわうほど買われる。地合いを映す鏡のような株。' },
  // 商社・卸
  { code: '0351', name: '帆影物産', sector: 'trading', cap: 'large', desc: '資源から食料まで扱う総合商社。', quirk: '長期の大口が下で待っている。押し目が浅くなりやすい。' },
  { code: '0352', name: '千石通商', sector: 'trading', cap: 'large', desc: '穀物と金属の貿易に強い。', quirk: '自社株買いの発表が多く、下げた日に買いが入りやすい。' },
  { code: '0353', name: '舶来屋商事', sector: 'trading', cap: 'mid', desc: '輸入食材と洋酒の卸売り。', quirk: '円高の日に買われる、商社の中の変わり者。', tilt: { fx: -1 } },
  { code: '0354', name: '銅鑼商会', sector: 'trading', cap: 'mid', desc: '工場向けの部品と工具の卸。', quirk: '普段は無風。決算の日だけ銅鑼が鳴ったように動く。' },
  { code: '0355', name: '渡り鳥貿易', sector: 'trading', cap: 'small', desc: '世界の雑貨を探して仕入れる。', quirk: '出来高が少なく、まとまった注文1つで窓を開ける。' },
  // 医薬・バイオ
  { code: '0401', name: '福寿草製薬', sector: 'pharma', cap: 'large', desc: '血圧と心臓の薬で知られる大手。', quirk: '荒れた日に買われやすい。上げも下げものんびり。' },
  { code: '0402', name: '枇杷葉製薬', sector: 'pharma', cap: 'mid', desc: 'のど薬と湿布のロングセラー。', quirk: '花粉と風邪の季節に注目される。値幅は小さめ。' },
  { code: '0403', name: '玄武メディカル', sector: 'pharma', cap: 'mid', desc: '手術用の細い管と検査機器。', quirk: '海外の大口に人気。高値を更新すると続伸しやすい。' },
  { code: '0404', name: 'ゆりかごバイオ', sector: 'pharma', cap: 'small', desc: '体の組織を再生する研究。', quirk: '治験の発表で一気に飛ぶ。資金集めの増資にも注意。' },
  { code: '0405', name: '螺旋ゲノム', sector: 'pharma', cap: 'small', desc: '遺伝子の検査と解析。', quirk: '夢で買われて現実で売られる。空売りも多い。' },
  // 小売・サービス
  { code: '0451', name: '福笑いマート', sector: 'retail', cap: 'large', desc: '全国に広がるコンビニチェーン。', quirk: '月初めの売上発表で動く。普段は穏やか。' },
  { code: '0452', name: '宝船百貨店', sector: 'retail', cap: 'mid', desc: '老舗の百貨店。福袋が名物。', quirk: '海外からの旅行者が増えると買われる。年末年始に注目。' },
  { code: '0453', name: '糸ぐるま', sector: 'retail', cap: 'mid', desc: '普段着の専門店を展開。', quirk: '気温に左右される。暖冬のニュースに弱い。' },
  { code: '0454', name: '竹とんぼホーム', sector: 'retail', cap: 'mid', desc: '家具と日用品の大型店。', quirk: '優待目当ての個人が多く、下がっても投げ売りが少ない。' },
  { code: '0455', name: '縁日堂', sector: 'retail', cap: 'small', desc: '駄菓子と雑貨の楽しい店。', quirk: '話題の商品が出ると人だかり。冷めるのも縁日の夜なみ。' },
  // 食品・飲料
  { code: '0501', name: 'ひだまり食品', sector: 'food', cap: 'large', desc: 'カレーとスープの家庭の味。', quirk: '値動きは小さい。地合いが悪い日に相対的に強い。' },
  { code: '0502', name: '稲穂製粉', sector: 'food', cap: 'mid', desc: 'パンと麺の小麦粉を作る。', quirk: '小麦の値段と円相場で動く。レンジが長く続きやすい。', tilt: { fx: -0.8 } },
  { code: '0503', name: '伏流酒造', sector: 'food', cap: 'mid', desc: '山の水で仕込む日本酒と飲料。', quirk: '猛暑の予報で買われる。盆を過ぎると静かになる。' },
  { code: '0504', name: '磯千鳥水産', sector: 'food', cap: 'mid', desc: '缶詰とすり身。猫にも人気。', quirk: 'クロさんが毎日見ている株。漁の良し悪しで動く。' },
  { code: '0505', name: '小春製菓', sector: 'food', cap: 'small', desc: '季節の和菓子と焼き菓子。', quirk: '優待の菓子折りが人気。権利の日を過ぎると売られやすい。' },
  // 電力・エネルギー
  { code: '0551', name: '日輪電力', sector: 'energy', cap: 'large', desc: '広い地域に電気を届ける。', quirk: '国の方針のニュースで急に動く。個人の人気も高い。', tilt: { oil: -0.7 } },
  { code: '0552', name: '黒潮石油', sector: 'energy', cap: 'large', desc: '原油の精製とガソリンスタンド。', quirk: '原油の値段につられて、朝に窓を開けやすい。' },
  { code: '0553', name: 'かがり火ガス', sector: 'energy', cap: 'mid', desc: '都市ガスと給湯器の会社。', quirk: '動きは地味。寒波の予報でほんのり温まる。' },
  { code: '0554', name: '風見鶏エナジー', sector: 'energy', cap: 'small', desc: '海沿いに風車を建てる発電会社。', quirk: '政策の期待で買われる。風向きが変わるのも早い。' },
  { code: '0555', name: '湯けむり地熱', sector: 'energy', cap: 'small', desc: '温泉町で地熱発電に挑む。', quirk: 'テーマ株として突然熱くなる。湯冷めにも注意。' },
  // 海運・物流
  { code: '0601', name: '潮路汽船', sector: 'shipping', cap: 'large', desc: 'コンテナ船で世界を結ぶ。', quirk: '運賃の指数に敏感。配当の期待と失望で大きく揺れる。' },
  { code: '0602', name: '青海原ライン', sector: 'shipping', cap: 'large', desc: '鉄鉱石や石炭を運ぶ大型船。', quirk: '短期筋の参加が多く、一方向に走ると止まりにくい。' },
  { code: '0603', name: '早馬ロジスティクス', sector: 'shipping', cap: 'mid', desc: '通販の荷物を運ぶ宅配と倉庫。', quirk: '燃料代が上がると売られやすい。年末は忙しい。', tilt: { oil: -0.8 } },
  { code: '0604', name: '灯台港運', sector: 'shipping', cap: 'mid', desc: '港での荷物の積み下ろし。', quirk: '出来高が少なく、同じ値段での往復が多い。' },
  { code: '0605', name: '千鳥航路', sector: 'shipping', cap: 'small', desc: '島々を結ぶ小さなフェリー。', quirk: '海運が人気になると、最後に買われて最初に売られる。' },
  // 不動産・住宅
  { code: '0651', name: '大手門地所', sector: 'realestate', cap: 'large', desc: '都心のオフィスビルを所有。', quirk: '金利のニュースに反応。海外の大口がまとめて売買する。' },
  { code: '0652', name: '石垣都市開発', sector: 'realestate', cap: 'mid', desc: '駅前の再開発を手がける。', quirk: '大きな計画の発表で動く。期待が先に走りやすい。' },
  { code: '0653', name: '蔵屋敷倉庫', sector: 'realestate', cap: 'mid', desc: '通販向けの大型倉庫を賃貸。', quirk: '業績が安定していて、押し目でこつこつ買われる。' },
  { code: '0654', name: '一番星ホーム', sector: 'realestate', cap: 'mid', desc: '若い家族向けの一戸建て。', quirk: '金利が上がる日に弱い。下げ始めると戻りが鈍い。' },
  { code: '0655', name: '長屋レジデンス', sector: 'realestate', cap: 'small', desc: '古い家を直して貸し出す。', quirk: '普段は閑散。町並みの特集が放送されると急に動く。' },
  // 機械・重工
  { code: '0701', name: '弁慶重工', sector: 'machinery', cap: 'large', desc: '橋から発電設備まで作る重工業。', quirk: '大型受注の報道で主役になる。踏ん張りの強さが持ち味。' },
  { code: '0702', name: '轟建機', sector: 'machinery', cap: 'large', desc: 'ショベルカーを世界で販売。', quirk: '海外の景気指標に反応。朝の値段が一日の方向を決めがち。' },
  { code: '0703', name: '歯車堂精機', sector: 'machinery', cap: 'mid', desc: '工作機械と精密な歯車。', quirk: '毎月の受注の発表で動く。5分足のトレンドがきれい。' },
  { code: '0704', name: '水ぐるま製作所', sector: 'machinery', cap: 'mid', desc: '工場や農業用のポンプ。', quirk: '値動きは穏やか。大雨のあとに思い出したように買われる。' },
  { code: '0705', name: '助っ人ロボティクス', sector: 'machinery', cap: 'small', desc: '倉庫で働く運搬ロボット。', quirk: '人手不足のニュースで買われる。高値づかみの名所でもある。' },
  // 素材・化学
  { code: '0751', name: '五色化成', sector: 'chemical', cap: 'large', desc: '樹脂とフィルムの総合化学。', quirk: '景気の先行きに反応。原料高のニュースに弱い。' },
  { code: '0752', name: '鉄瓶製鋼', sector: 'chemical', cap: 'large', desc: '車やビルに使う鋼材。', quirk: '動き出しは遅いが、温まると冷めにくい。配当も人気。' },
  { code: '0753', name: 'びいどろ硝子', sector: 'chemical', cap: 'mid', desc: '窓と画面用の薄いガラス。', quirk: '半導体の人気に半日遅れてつられることがある。' },
  { code: '0754', name: '藍染ケミカル', sector: 'chemical', cap: 'mid', desc: '塗料と特殊なインク。', quirk: '出来高は少なめ。上方修正の常連で、先回りされやすい。' },
  { code: '0755', name: '漉き紙マテリアル', sector: 'chemical', cap: 'small', desc: '木から作る軽くて強い新素材。', quirk: '新技術の記事で急騰し、続報がないと静かに戻る。' },
  // ── ここから下はグロース市場（1.7.0 で追加）。若くて小さな会社が多く、値動きが大きく、板が薄い ──
  { code: '0801', name: '鬼灯セミラボ', sector: 'semi', cap: 'small', desc: '光で動く極小チップを試作。', quirk: '量産の話が出るたびに飛ぶ。夢の大きさに、板の厚みが追いつかない。', market: 'growth' },
  { code: '0802', name: '稲光ファウンドリ', sector: 'semi', cap: 'mid', desc: '小ロットの半導体を請け負う。', quirk: '大手の設備投資の話につられる。上げも下げも、大手の倍の速さ。', market: 'growth' },
  { code: '0803', name: '手習いクラウド', sector: 'tech', cap: 'small', desc: '塾と学校向けの学習アプリ。', quirk: '会員の数が出る日だけ、急に人だかり。ふだんの板はすかすか。', market: 'growth' },
  { code: '0804', name: '口伝AIラボ', sector: 'tech', cap: 'small', desc: '会話から議事録を作る人工知能。', quirk: '人気の言葉が出ると、名前だけで買われる。冷めるのも早い。', market: 'growth' },
  { code: '0805', name: 'はやぶさ決済', sector: 'tech', cap: 'mid', desc: '屋台でも使える決済の端末。', quirk: '取扱高の伸びで買われる。伸びが鈍ると、期待ごと売られる。', market: 'growth' },
  { code: '0806', name: 'かわら版ニュース', sector: 'tech', cap: 'small', desc: '町ごとの話題を届けるアプリ。', quirk: '自分の記事で株価が動く、とうわさされる。出来高はとても少ない。', market: 'growth' },
  { code: '0807', name: '文箱セキュリティ', sector: 'tech', cap: 'mid', desc: '会社の書類を守る暗号の技術。', quirk: 'どこかで情報もれの事件があると、まっ先に買われる。', market: 'growth' },
  { code: '0808', name: '百鬼夜行ゲームズ', sector: 'game', cap: 'small', desc: '妖怪が主役の対戦ゲーム。', quirk: '配信者が遊ぶと値が飛ぶ。朝と夕方で、別の株のようになる。', market: 'growth' },
  { code: '0809', name: '影絵アニメ工房', sector: 'game', cap: 'small', desc: '手描きにこだわるアニメ制作。', quirk: '新作の発表まで静か。発表の日だけ、一年分の出来高になる。', market: 'growth' },
  { code: '0810', name: '万華鏡VRスタジオ', sector: 'game', cap: 'small', desc: 'かぶって遊ぶ仮想の遊園地。', quirk: 'のぞくたびに景色が変わる値動き。同じ形は二度と出ない。', market: 'growth' },
  { code: '0811', name: 'ひのきモビリティ', sector: 'auto', cap: 'small', desc: '木の車体の小さな電気自動車。', quirk: '試作車の写真で上がり、量産の延期で下がる。売上はまだ小さい。', market: 'growth' },
  { code: '0812', name: '木霊バイオ', sector: 'pharma', cap: 'small', desc: '森の微生物から薬の種を探す。', quirk: '治験の結果しだいで、桁が変わる。資金集めの発表にも注意。', market: 'growth' },
  { code: '0813', name: '朝露ジェネティクス', sector: 'pharma', cap: 'small', desc: '血の一滴で病気を見つける検査。', quirk: '学会の前に買われ、終わると静まる。空売りの多い常連。', market: 'growth' },
  { code: '0814', name: '薬玉メディテック', sector: 'pharma', cap: 'mid', desc: '飲みこむ極小カメラを開発。', quirk: '承認の知らせで大きく動く。ふだんは値が飛び飛びになる。', market: 'growth' },
  { code: '0815', name: '相棒ドクター', sector: 'pharma', cap: 'small', desc: 'スマホで受ける遠隔の診察。', quirk: '風邪がはやると買われる。はやりが去ると、忘れられやすい。', market: 'growth' },
  { code: '0816', name: '木枯らしコーヒー', sector: 'retail', cap: 'small', desc: '焙煎機を積んだ移動の喫茶店。', quirk: '出店の数が伸びると買われる。優待の一杯を待つ個人が多い。', market: 'growth' },
  { code: '0817', name: 'お福分けマーケット', sector: 'retail', cap: 'mid', desc: '使わない品をゆずり合う市場。', quirk: '利用者の数に一喜一憂。赤字と黒字の境目を行ったり来たり。', market: 'growth' },
  { code: '0818', name: 'こがね藻フーズ', sector: 'food', cap: 'small', desc: '藻から作る新しいたんぱく質。', quirk: '食品なのに落ち着きがない。試食会の写真だけで動く。', market: 'growth' },
  { code: '0819', name: '朝凪波力', sector: 'energy', cap: 'small', desc: '波の力で電気を起こす実験。', quirk: '国の補助金の話で飛ぶ。海のように、静かな日と荒れる日がある。', market: 'growth' },
  { code: '0820', name: '竹馬ドローン', sector: 'machinery', cap: 'small', desc: '山あいの村へ荷物を空から運ぶ。', quirk: '飛行の許可が下りるたびに買われる。高く飛ぶほど、足元が薄い。', market: 'growth' },
];
/** 銘柄がいる市場の呼び名 */
export const MARKET_NAME = (c: Company) => (c.market === 'growth' ? 'グロース' : 'プライム');
