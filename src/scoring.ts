// 点数・速度・時間延長の計算をまとめたファイルです。
//
// 画面から切り離した「純粋な計算」だけを置いています。
// 同じ入力なら必ず同じ結果になるので、動作を確かめやすくなります。

import {
  cleanBonusRate,
  levels,
  pointsPerExcessSecond,
  speedBonusCapKpm,
  speedWindowMs,
  timeBonusCeiling,
} from './game-rules';
import type { VerseMode } from './game-rules';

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
  const windowMs = Math.min(speedWindowMs, elapsedMs);
  return windowMs > 0 ? count * 60000 / windowMs : 0;
}

/** 1枚クリアしたときの基本点。暗唱でヒントを見た場合は分割モードの点数です。 */
export function basePointsFor(mode: VerseMode, hintShown: boolean) {
  const usedHint = mode === 'recall' && hintShown;
  return usedHint ? levels.split.points : levels[mode].points;
}

/**
 * 速度加点を計算します。
 * 100正打/分で基本点の10%、250正打/分で上限の25%です。
 */
export function speedPointsFor(basePoints: number, kpm: number) {
  const capped = Math.min(kpm, speedBonusCapKpm);
  return Math.round(basePoints * capped / 1000);
}

/** ノーミスでクリアしたときの加点を計算します（基本点の20%）。 */
export function cleanPointsFor(basePoints: number) {
  return basePoints * cleanBonusRate;
}

/** 1枚クリアしたときの合計点を計算します。 */
export function cardPointsFor(options: {
  basePoints: number;
  clean: boolean;
  kpm: number;
}) {
  const clean = options.clean ? cleanPointsFor(options.basePoints) : 0;
  const speed = speedPointsFor(options.basePoints, options.kpm);
  return options.basePoints + clean + speed;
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
  const room = Math.max(0, timeBonusCeiling - remainingBefore);
  const addedSeconds = Math.min(bonusSeconds, room);
  const convertedPoints = (bonusSeconds - addedSeconds) * pointsPerExcessSecond;
  return { addedSeconds, convertedPoints, remaining: remainingBefore + addedSeconds };
}
