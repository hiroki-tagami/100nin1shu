// 点数・速度・時間延長の計算をまとめたファイルです。
//
// 画面から切り離した「純粋な計算」だけを置いています。
// 同じ入力なら必ず同じ結果になるので、動作を確かめやすくなります。
//
// 得点の式（すべての競技・難易度で共通）:
//
//   得点 = Σ 1枚ごとの得点 ＋ 完走ボーナス
//
// 1枚ごとの得点 = 正打数
//              × 1打の基本点
//              × 難易度の倍率
//              × 時間の厳しさ
//              × 速さの倍率
//              × 正確さ
//
// 難易度・制限時間・枚数のどれを変えても、この1本の式で説明できます。

import {
  averageKeysPerCard,
  completionBonusRate,
  missPenaltyRate,
  pointsPerKey,
  referenceKpm,
  referenceSeconds,
  speedRateMax,
  speedRateMin,
  speedWindowMs,
  timeBonusCeiling,
  timePressureMax,
  timePressureMin,
} from './game-rules';

/** 1回のプレイで測ったタイピング成績。 */
export type TypingMetrics = {
  /** ミス率（例：'12.3'）。表示用に小数1桁の文字列です。 */
  missRate: string;
  /** 1分あたりの正打数。 */
  kpm: number;
  /** 1秒あたりの正打数。 */
  kps: number;
};

/**
 * 正打数・ミス数・秒数からタイピング成績を計算します。
 * ミス率 = ミス ÷ (正打 + ミス) です。
 */
export function typingMetrics(correct: number, misses: number, seconds: number): TypingMetrics {
  /** 打った回数の合計（正打＋ミス）。ミス率の分母になります。 */
  const attempts = correct + misses;
  return {
    missRate: attempts ? (100 * misses / attempts).toFixed(1) : '0.0',
    kpm: seconds > 0 ? Math.round(correct * 60 / seconds) : 0,
    kps: seconds > 0 ? correct / seconds : 0,
  };
}

/**
 * 直近の打鍵から「1分あたりの正打数」を求めます。
 * 開始から5秒未満のときは、実際にプレイした時間で割ります。
 */
export function windowKpm(count: number, elapsedMs: number) {
  /** 割る時間。開始直後は5秒より短い実際の時間を使います。 */
  const windowMs = Math.min(speedWindowMs, elapsedMs);
  return windowMs > 0 ? count * 60000 / windowMs : 0;
}

// --- 倍率の計算 -----------------------------------------------------------

/**
 * 制限時間の厳しさを倍率にします。
 *
 * 制限時間が短いほど、1打にかけられる時間が少なく難しくなります。
 * 基準（60秒）で1.0、30秒で2.0、120秒で0.5です。
 * 長すぎる競技で0に近づきすぎないよう、下限・上限で抑えています。
 */
export function timePressure(seconds: number) {
  if (!(seconds > 0)) return 1;
  return Math.min(timePressureMax, Math.max(timePressureMin, referenceSeconds / seconds));
}

/**
 * 速さを倍率にします。
 * 基準（150正打/分）で1.0、75で0.5、300以上で上限の2.0です。
 */
export function speedRate(kpm: number) {
  if (!(kpm > 0)) return speedRateMin;
  const rate = kpm / referenceKpm;
  return Math.min(speedRateMax, Math.max(speedRateMin, rate));
}

/**
 * 正確さを倍率にします（missPenaltyRate〜1）。
 * ミス率 0% で1倍、50%で0.6倍、100%で0.4倍です。
 */
export function accuracyRate(missRatePercent: number) {
  /** 0〜1に直したミス率。 */
  const rate = Math.min(1, Math.max(0, missRatePercent / 100));
  return 1 - rate * (1 - missPenaltyRate);
}

/** 点数の内訳（結果画面に出す「根拠」）。 */
export type ScoreBreakdown = {
  /** 札ごとの得点と、そこで使った倍率。 */
  cards: {
    /** 正しく打ったキー数。 */
    keys: number;
    /** この札で入った点。 */
    points: number;
    /** 難易度の倍率。 */
    difficulty: number;
    /** 時間の厳しさ（制限時間から決まる倍率）。 */
    pressure: number;
    /** 速さの倍率。 */
    speed: number;
    /** 正確さの倍率。 */
    accuracy: number;
  }[];
  /** 完走ボーナス。 */
  completionBonus: number;
  /** 使った制限時間（秒）。時間の厳しさの根拠です。 */
  roundSeconds: number;
  /** プレイ全体の平均倍率（札ごとの平均）。 */
  difficulty: number;
  pressure: number;
  speed: number;
  accuracy: number;
};

/** 記録がないときの内訳。 */
export function emptyBreakdown(roundSeconds = 0): ScoreBreakdown {
  return {
    cards: [], completionBonus: 0, roundSeconds,
    difficulty: 1, pressure: 1, speed: 1, accuracy: 1,
  };
}

/**
 * 札ごとの記録から、プレイ全体の内訳をまとめます。
 * 倍率は「点数への効き方が同じ」なので、単純な平均ではなく正打数で重み付けします。
 */
export function summarizeBreakdown(
  cards: ScoreBreakdown['cards'],
  roundSeconds: number,
  completionBonusPoints: number,
): ScoreBreakdown {
  if (!cards.length) return emptyBreakdown(roundSeconds);
  /** 重み（正打数）の合計。 */
  const weight = cards.reduce((sum, card) => sum + card.keys, 0) || 1;
  /** 正打数で重み付けした平均。 */
  const average = (pick: (card: ScoreBreakdown['cards'][number]) => number) =>
    cards.reduce((sum, card) => sum + pick(card) * card.keys, 0) / weight;
  return {
    cards,
    completionBonus: completionBonusPoints,
    roundSeconds,
    difficulty: average(card => card.difficulty),
    pressure: average(card => card.pressure),
    speed: average(card => card.speed),
    accuracy: average(card => card.accuracy),
  };
}

/** 1枚の札を打ったときの得点と、その内訳。 */
export type CardScore = {
  /** この札で入った点。 */
  points: number;
  /** 正しく打ったキー数。 */
  keys: number;
  /** 使った倍率（画面に根拠を出すため）。 */
  difficulty: number;
  pressure: number;
  speed: number;
  accuracy: number;
  /** この札を打つのにかかった速さ（正打/分）。 */
  kpm: number;
};

/** 1枚の札を打ったときの得点を計算します。 */
export function scoreCard(options: {
  /** 難易度の倍率。 */
  difficulty: number;
  /** 制限時間（秒）。 */
  roundSeconds: number;
  /** 正しく打ったキー数。 */
  keys: number;
  /** この札にかかった秒数。 */
  seconds: number;
  /** この札でミスしたか。 */
  missed: boolean;
}): CardScore {
  const { difficulty, roundSeconds, keys, seconds } = options;
  const { kpm, missRate } = typingMetrics(keys, options.missed ? 1 : 0, seconds);
  const pressure = timePressure(roundSeconds);
  const speed = speedRate(kpm);
  const accuracy = accuracyRate(Number(missRate));
  const points = Math.round(keys * pointsPerKey * difficulty * pressure * speed * accuracy);
  return { points, keys, difficulty, pressure, speed, accuracy, kpm };
}

/**
 * 完走ボーナスを計算します。
 *
 * 「最後まで打ち切った」ことへの加点で、1枚ぶんの得点に見積もりを掛けた値です。
 * 平均的な札（averageKeysPerCard 打）を基準の速さで打ったときの得点を、
 * そのとき使っていた倍率で見積もります。
 */
export function completionBonus(options: {
  /** 難易度の倍率。 */
  difficulty: number;
  /** 制限時間（秒）。 */
  roundSeconds: number;
  /** 完走した枚数。少ないほど1枚あたりの価値が高いので、0のときは0です。 */
  cards: number;
  /** 平均の速さ（正打/分）。 */
  averageKpm: number;
  /** 平均のミス率（%）。 */
  missRate: number;
}) {
  if (options.cards <= 0) return 0;
  const perCard = averageKeysPerCard * pointsPerKey * options.difficulty
    * timePressure(options.roundSeconds) * speedRate(options.averageKpm)
    * accuracyRate(options.missRate);
  return Math.round(perCard * completionBonusRate);
}

/**
 * 速く打つほど延長される秒数を求めます（100首モード）。
 * kpmPerSecond 正打/分ごとに＋1秒で、上限は max 秒です。
 */
export function speedBonusSeconds(kpm: number, kpmPerSecond: number, max: number) {
  if (!(kpmPerSecond > 0)) return 0;
  return Math.min(max, Math.floor(kpm / kpmPerSecond));
}

/** 時間延長を配分した結果。 */
export type TimeBonusResult = {
  /** 実際に増えた秒数。 */
  addedSeconds: number;
  /** 新しい残り秒数。 */
  remaining: number;
};

/**
 * 「＋n秒」のボーナスを、残り時間と上限を見ながら配分します。
 * 上限（timeBonusCeiling）を超えたぶんは延長されません。
 */
export function allocateTimeBonus(remainingBefore: number, bonusSeconds: number): TimeBonusResult {
  /** あと何秒まで延長できるか。上限に達していれば0です。 */
  const room = Math.max(0, timeBonusCeiling - remainingBefore);
  const addedSeconds = Math.min(bonusSeconds, room);
  return { addedSeconds, remaining: remainingBefore + addedSeconds };
}
