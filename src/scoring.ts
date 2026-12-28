// 点数・速度・時間延長の計算をまとめたファイルです。
//
// 画面から切り離した「純粋な計算」だけを置いています。
// 同じ入力なら必ず同じ結果になるので、動作を確かめやすくなります。

import {
  cleanBonusRate,
  missPenaltyRate,
  pointsPerExcessSecond,
  speedBonusBaseKpm,
  speedBonusCapKpm,
  speedBonusMaxRate,
  speedWindowMs,
  timeBonusCeiling,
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

/**
 * 速度加点を計算します。
 *
 * 200正打/分で基本点の50%、400正打/分以上で上限の100%です。
 * 速く打つほど大きく伸びるよう、基準の速さに対して直線的に増やしています。
 */
export function speedPointsFor(basePoints: number, kpm: number) {
  /** 加点の上限を超えないようにした速度。 */
  const capped = Math.min(kpm, speedBonusCapKpm);
  /** 速度の割合（0〜1）。基準の速さで 0.5、上限で 1 になります。 */
  const ratio = Math.min(speedBonusMaxRate, capped / speedBonusBaseKpm * 0.5);
  return Math.round(basePoints * ratio);
}

/** ノーミスでクリアしたときの加点を計算します（基本点の40%）。 */
export function cleanPointsFor(basePoints: number) {
  return basePoints * cleanBonusRate;
}

/**
 * ミス率による減点の倍率を返します（missPenaltyRate〜1）。
 *
 * ミス率 0% で 1倍、50% で 0.3倍です。
 * 速度が同じなら、ミスが少ないほうが高得点になるようにするための係数です。
 */
export function accuracyRate(missRatePercent: number) {
  /** 0〜1に直したミス率。 */
  const rate = Math.min(1, Math.max(0, missRatePercent / 100));
  return 1 - rate * (1 - missPenaltyRate);
}

/** 時間延長を配分した結果。 */
export type TimeBonusResult = {
  /** 実際に増えた秒数。 */
  addedSeconds: number;
  /** 秒数が上限に達したため、点に変換された分。 */
  convertedPoints: number;
  /** 新しい残り秒数。 */
  remaining: number;
};

/**
 * 「＋n秒」のボーナスを、残り時間と上限を見ながら配分します。
 * 上限を超えた秒数は 1秒 = 10点 として点数に変わります。
 */
export function allocateTimeBonus(remainingBefore: number, bonusSeconds: number): TimeBonusResult {
  /** あと何秒まで延長できるか。上限に達していれば0です。 */
  const room = Math.max(0, timeBonusCeiling - remainingBefore);
  const addedSeconds = Math.min(bonusSeconds, room);
  const convertedPoints = (bonusSeconds - addedSeconds) * pointsPerExcessSecond;
  return { addedSeconds, convertedPoints, remaining: remainingBefore + addedSeconds };
}
