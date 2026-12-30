/**
 * 実績とデイリーミッション。
 * - 売買の回数や利益の大きさをほめる実績は、ほとんど置かない（回転売買や無謀な取引を促さないため）。
 * - tier: 1=銅 2=銀 3=金 4=白金
 */
import type { Achievement, Mission } from './types';

export const ACHIEVEMENTS: Achievement[] = [
  // 続ける
  { id: 'sessions_1', name: '初陣', desc: '相場の1日を最後まで遊ぶ', stat: 'sessions', need: 1, bones: 50, tier: 1 },
  { id: 'sessions_30', name: 'ひと月分の相場', desc: '相場の1日を30回遊ぶ', stat: 'sessions', need: 30, bones: 200, tier: 2 },
  { id: 'sessions_100', name: '百日稽古', desc: '相場の1日を100回遊ぶ', stat: 'sessions', need: 100, bones: 500, tier: 3 },
  { id: 'login_4', name: '三日坊主、卒業', desc: '通算4日、先生に会いに来る', stat: 'loginDays', need: 4, bones: 80, tier: 1 },
  { id: 'login_100', name: 'もう家族みたいな', desc: '通算100日、先生に会いに来る', stat: 'loginDays', need: 100, bones: 1000, tier: 4 },
  { id: 'streak_7', name: '毎朝のおはよう', desc: '7日続けて先生に会いに来る', stat: 'bestStreak', need: 7, bones: 200, tier: 2 },
  { id: 'daily_7', name: '朝の日課', desc: '「今日の相場」に7回挑戦する', stat: 'dailyDone', need: 7, bones: 100, tier: 1 },
  { id: 'daily_50', name: '暦をめくる人', desc: '「今日の相場」に50回挑戦する', stat: 'dailyDone', need: 50, bones: 500, tier: 3 },
  { id: 'level_30', name: '背が伸びた気がする', desc: 'レベル30になる', stat: 'level', need: 30, bones: 600, tier: 3 },

  // 判断の質
  { id: 'score_80', name: '採点の手が止まる', desc: '判断点80以上をとる', stat: 'bestScore', need: 80, bones: 150, tier: 2 },
  { id: 'score_95', name: '先生、絶句', desc: '判断点95以上をとる', stat: 'bestScore', need: 95, bones: 900, tier: 4 },
  { id: 's_rank_1', name: '先生の二度見', desc: 'Sランクを1回とる', stat: 'sRanks', need: 1, bones: 200, tier: 2 },
  { id: 's_rank_10', name: 'Sの常連さん', desc: 'Sランクを10回とる', stat: 'sRanks', need: 10, bones: 600, tier: 3 },
  { id: 'a_rank_5', name: '花まるの束', desc: 'Aランクを5回とる', stat: 'aRanks', need: 5, bones: 120, tier: 1 },
  { id: 'skill_10', name: 'まぐれじゃない', desc: '「実力の勝ち」を10回', stat: 'skillWins', need: 10, bones: 300, tier: 2 },
  { id: 'good_loss_1', name: '胸を張れる負け', desc: 'はじめての「良い負け」', stat: 'goodLosses', need: 1, bones: 100, tier: 1 },
  { id: 'good_loss_20', name: '負け方の達人', desc: '「良い負け」を20回', stat: 'goodLosses', need: 20, bones: 500, tier: 3 },
  { id: 'big_r_3', name: '骨が3本返ってきた', desc: '想定損失の3倍の利益をとる', stat: 'bigR', need: 3, bones: 250, tier: 2 },
  { id: 'wins_10', name: '白星の味', desc: '利益の出た売買を10回', stat: 'wins', need: 10, bones: 80, tier: 1 },
  { id: 'trades_10', name: 'ボタンの重み', desc: '売買を10回経験する', stat: 'trades', need: 10, bones: 50, tier: 1 },

  // 規律
  { id: 'stops_1', name: 'ちくっとしただけ', desc: '置いた損切りを、はじめて守る', stat: 'stopsHonored', need: 1, bones: 80, tier: 1 },
  { id: 'stops_10', name: '痛いけど正しい', desc: '損切りを10回守る', stat: 'stopsHonored', need: 10, bones: 200, tier: 2 },
  { id: 'stops_30', name: '規律の人', desc: '損切りを30回守る', stat: 'stopsHonored', need: 30, bones: 500, item: 'neck_medal', tier: 3 },
  { id: 'stops_100', name: '鋼の肉球', desc: '損切りを100回守る', stat: 'stopsHonored', need: 100, bones: 1000, tier: 4 },
  { id: 'planned_10', name: '理由のある買い物', desc: '計画どおりの取引を10回', stat: 'plannedTrades', need: 10, bones: 100, tier: 1 },
  { id: 'planned_100', name: '「なんとなく」卒業', desc: '計画どおりの取引を100回', stat: 'plannedTrades', need: 100, bones: 600, tier: 3 },
  { id: 'calm_5', name: '肉球ひんやり', desc: '平常心を保った日を5日', stat: 'calmDays', need: 5, bones: 100, tier: 1 },
  { id: 'calm_30', name: '凪の水面', desc: '平常心を保った日を30日', stat: 'calmDays', need: 30, bones: 500, tier: 3 },
  { id: 'watch_1', name: '見送りも実力', desc: '取引しない日を1回過ごす', stat: 'watchDays', need: 1, bones: 100, tier: 1 },
  { id: 'watch_10', name: '休むも相場', desc: '取引しない日を10回過ごす', stat: 'watchDays', need: 10, bones: 300, tier: 2 },
  { id: 'limit_10', name: '待ちぶせ名人', desc: '指値で10回、約定させる', stat: 'limitOrders', need: 10, bones: 120, tier: 1 },
  { id: 'short_5', name: '逆立ちの景色', desc: '空売りを5回経験する', stat: 'shortTrades', need: 5, bones: 150, tier: 2 },

  // 学ぶ
  { id: 'stages_15', name: '折り返しの旗', desc: 'アカデミーを15話クリア', stat: 'stagesCleared', need: 15, bones: 300, tier: 2 },
  { id: 'stages_30', name: '三十話、修了', desc: 'アカデミーを30話クリア', stat: 'stagesCleared', need: 30, bones: 1000, tier: 4 },
  { id: 'stars_30', name: '星をひろう犬', desc: 'ステージの星を30個集める', stat: 'stars', need: 30, bones: 250, tier: 2 },
  { id: 'stars_90', name: '満天の星', desc: 'ステージの星を90個集める', stat: 'stars', need: 90, bones: 1000, tier: 4 },
  { id: 'patterns_10', name: '図鑑、はじめました', desc: '相場図鑑に10種類のせる', stat: 'patternsSeen', need: 10, bones: 120, tier: 1 },
  { id: 'patterns_30', name: '図鑑の編集長', desc: '相場図鑑に30種類のせる', stat: 'patternsSeen', need: 30, bones: 600, tier: 3 },
  { id: 'both_5', name: '裏切りの味', desc: '図鑑の2つの印を5種類そろえる', stat: 'patternsBoth', need: 5, bones: 250, tier: 2 },
  { id: 'both_30', name: '表も裏も', desc: '図鑑の2つの印を30種類そろえる', stat: 'patternsBoth', need: 30, bones: 1000, tier: 4 },
  { id: 'drills_100', name: '道場の雑巾がけ', desc: '道場で100問に答える', stat: 'drills', need: 100, bones: 300, tier: 2 },
  { id: 'drill_hits_50', name: '読みが冴える', desc: '道場で50問、読みを当てる', stat: 'drillHits', need: 50, bones: 300, tier: 2 },
  { id: 'terms_20', name: '用語の食べ歩き', desc: '用語辞典を20個読む', stat: 'termsRead', need: 20, bones: 100, tier: 1 },
  { id: 'terms_50', name: '歩く用語辞典', desc: '用語辞典を50個読む', stat: 'termsRead', need: 50, bones: 400, tier: 3 },
  { id: 'parallel_5', name: '「もしも」の窓', desc: 'パラレル相場を5回のぞく', stat: 'parallels', need: 5, bones: 100, tier: 1 },
  { id: 'parallel_50', name: '並行世界の旅人', desc: 'パラレル相場を50回のぞく', stat: 'parallels', need: 50, bones: 500, tier: 3 },
  { id: 'reviews_10', name: '昨日の自分と会議', desc: '解説を最後まで10回読む', stat: 'reviews', need: 10, bones: 200, tier: 2 },
  { id: 'proverbs_10', name: '格言をひとかじり', desc: '格言カードを10枚集める', stat: 'proverbs', need: 10, bones: 150, tier: 2 },

  // ライバル
  { id: 'daisuke_10', name: '先輩、お先です', desc: 'ダイスケ先輩に判断点で10回勝つ', stat: 'beatDaisuke', need: 10, bones: 120, tier: 1 },
  { id: 'mirai_10', name: '良き同期', desc: 'ミライちゃんに判断点で10回勝つ', stat: 'beatMirai', need: 10, bones: 250, tier: 2 },
  { id: 'kuro_10', name: '黒猫の好敵手', desc: 'クロさんに判断点で10回勝つ', stat: 'beatKuro', need: 10, bones: 500, item: 'hand_loupe', tier: 3 },
  { id: 'battle_1', name: '手合わせの礼', desc: 'バトルではじめて勝つ', stat: 'battleWins', need: 1, bones: 80, tier: 1 },
  { id: 'battle_kuro', name: '三人抜き', desc: 'バトルでクロさんに勝つ', stat: 'battleRank', need: 3, bones: 200, tier: 2 },
  { id: 'battle_frank', name: '先生を越えた日', desc: 'バトルでフランク先生に勝つ', stat: 'battleRank', need: 4, bones: 400, tier: 3 },
  { id: 'battle_last', name: '玉座の主', desc: 'バトルの最後の相手に勝つ', stat: 'battleRank', need: 6, bones: 1000, tier: 4 },
  { id: 'battle_20', name: '勝負の常連', desc: 'バトルに20回勝つ', stat: 'battleWins', need: 20, bones: 400, tier: 3 },

  // 先生となかよく
  { id: 'pets_10', name: 'なでなで係', desc: '先生を10回なでる', stat: 'pets', need: 10, bones: 50, tier: 1 },
  { id: 'pets_100', name: '耳のうしろ専門家', desc: '先生を100回なでる', stat: 'pets', need: 100, bones: 250, tier: 2 },
  { id: 'bond_50', name: 'しっぽは正直', desc: 'なつき度50になる', stat: 'bond', need: 50, bones: 200, tier: 2 },
  { id: 'bond_200', name: 'ひざの上の先生', desc: 'なつき度200になる', stat: 'bond', need: 200, bones: 800, tier: 4 },
  { id: 'items_15', name: '先生、着道楽', desc: '着せ替えを15個集める', stat: 'itemsOwned', need: 15, bones: 200, tier: 2 },

  // 運用口座
  { id: 'mark_3', name: '船は進む', desc: '口座の節目に3つ届く', stat: 'marks', need: 3, bones: 200, tier: 2 },
  { id: 'mark_9', name: '口座の地図、完成', desc: '口座の節目に9つ全部届く', stat: 'marks', need: 9, bones: 2000, tier: 4 },
  { id: 'guard_1', name: '守りの人', desc: '金の守りで口座の節目に届く', stat: 'guards', need: 1, bones: 150, tier: 2 },
  { id: 'guard_5', name: '揺れない手', desc: '金の守りで口座の節目に5つ届く', stat: 'guards', need: 5, bones: 800, tier: 3 },
];

/** 日替わり候補。1日3つ抽選する。どれも数分〜15分で終わる内容にする。 */
export const MISSIONS: Mission[] = [
  { id: 'm_play_1', kind: 'play', text: '相場を1日、最後まで遊ぶ', need: 1, bones: 40 },
  { id: 'm_play_2', kind: 'play', text: '相場を2日分、最後まで遊ぶ', need: 2, bones: 80 },
  { id: 'm_score_60', kind: 'score', text: '判断点60以上を1回とる', need: 1, param: 60, bones: 50 },
  { id: 'm_score_70', kind: 'score', text: '判断点70以上を1回とる', need: 1, param: 70, bones: 80 },
  { id: 'm_score_80', kind: 'score', text: '判断点80以上を1回とる', need: 1, param: 80, bones: 130 },
  { id: 'm_score_65_2', kind: 'score', text: '判断点65以上を2回とる', need: 2, param: 65, bones: 110 },
  { id: 'm_stop_1', kind: 'use_stop', text: '全部の注文に損切りを付けて1日終える', need: 1, bones: 60 },
  { id: 'm_stop_2', kind: 'use_stop', text: '損切りつきで過ごした日を2回つくる', need: 2, bones: 110 },
  { id: 'm_risk_1', kind: 'low_risk', text: '想定損失を毎回1%以内にして1日終える', need: 1, param: 1, bones: 70 },
  { id: 'm_risk_05', kind: 'low_risk', text: '想定損失を毎回0.5%以内にして1日終える', need: 1, param: 0.5, bones: 90 },
  { id: 'm_tag_1', kind: 'tag_all', text: '全部の注文に理由を付けて1日終える', need: 1, bones: 50 },
  { id: 'm_chase_1', kind: 'no_chase', text: '飛び乗りゼロで1日終える', need: 1, bones: 60 },
  { id: 'm_chase_2', kind: 'no_chase', text: '飛び乗りゼロの日を2回つくる', need: 2, bones: 110 },
  { id: 'm_drill_5', kind: 'drill', text: '道場で5問に答える', need: 5, bones: 50 },
  { id: 'm_drill_10', kind: 'drill', text: '道場で10問に答える', need: 10, bones: 90 },
  { id: 'm_daily', kind: 'daily', text: '「今日の相場」に挑戦する', need: 1, bones: 60 },
  { id: 'm_stage', kind: 'stage', text: 'アカデミーの授業を1つ受ける', need: 1, bones: 60 },
  { id: 'm_review_1', kind: 'review', text: '取引の解説を最後まで読む', need: 1, bones: 50 },
  { id: 'm_review_2', kind: 'review', text: '取引の解説を最後まで2回読む', need: 2, bones: 90 },
  { id: 'm_terms_2', kind: 'read_terms', text: '用語辞典を2つ読む', need: 2, bones: 40 },
  { id: 'm_terms_5', kind: 'read_terms', text: '用語辞典を5つ読む', need: 5, bones: 70 },
  { id: 'm_pet_3', kind: 'pet', text: '先生を3回なでる', need: 3, bones: 40 },
  { id: 'm_win_r_15', kind: 'win_r', text: '想定損失の1.5倍以上の利益を1回とる', need: 1, param: 1.5, bones: 100 },
  { id: 'm_win_r_2', kind: 'win_r', text: '想定損失の2倍以上の利益を1回とる', need: 1, param: 2, bones: 100 },
  { id: 'm_few_3', kind: 'few_trades', text: '売買3回以内で1日終える（0回でもOK）', need: 1, param: 3, bones: 60 },
  { id: 'm_parallel', kind: 'parallel', text: 'パラレル相場を1回のぞく', need: 1, bones: 40 },
];
