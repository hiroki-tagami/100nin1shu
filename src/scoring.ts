// 点数・速度・時間延長の計算をまとめたファイルです。
//
// 画面から切り離した「純粋な計算」だけを置いています。
// 同じ入力なら必ず同じ結果になるので、動作を確かめやすくなります。
//
// 得点の式（すべての競技・難易度で共通）:
//
//   得点 = Σ 1枚ごとの得点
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
  missPenaltyRate,
  pointsPerKey,
  referenceKpm,
  referenceSeconds,
  speedRateLinearKpm,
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
 *
 *   ・150正打/分まで … 基準に比例（75で0.5、150で1.0、300で2.0）
 *   ・300を超えた分  … 2 + log₂(kpm ÷ 300) でゆるやかに増加
 *   ・600以上        … 上限の3.0
 *
 * 300までを比例のまま残しているのは、ふつうの速さの記録どうしの比較を
 * 変えないためです。300を超えると倍率を対数にしているのは、速度の差が
 * そのまま倍率の差になると、速い人どうしの差だけが極端に開くからです。
 * 上限を置いているのは、1枚あたりの速さが数千正打/分になる競技
 * （枚数指定タイムアタックなど）で倍率が壊れないようにするためです。
 */
export function speedRate(kpm: number) {
  if (!(kpm > 0)) return speedRateMin;
  if (kpm <= speedRateLinearKpm) {
    const rate = kpm / referenceKpm;
    return Math.min(speedRateMax, Math.max(speedRateMin, rate));
  }
  const curved = 2 + Math.log2(kpm / speedRateLinearKpm);
  return Math.min(speedRateMax, curved);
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
  /** 使った制限時間（秒）。時間の厳しさの根拠です。 */
  roundSeconds: number;
  /**
   * プレイ全体の平均倍率（札ごとの平均）。
   * 倍率は「基準の得点にいくつ掛かったか」を表します。
   * 下の contribution と合わせて、どの項目で何点ぶん稼いだかを出せます。
   */
  difficulty: number;
  pressure: number;
  speed: number;
  accuracy: number;
  /**
   * 項目ごとの「稼いだ点数」。
   *
   * 得点は倍率の掛け算なので、単純に分け合うことはできません。
   * そこで「その倍率だけを 1.0 に戻したときの得点の差」を、その項目の寄与とします。
   * base ＋ difficulty ＋ pressure ＋ speed ＋ accuracy が、
   * ほぼ実際の得点に一致します（丸めのぶんだけずれます）。
   */
  contribution: {
    /** 倍率をすべて 1.0 としたときの「打った量」ぶんの点。 */
    base: number;
    difficulty: number;
    pressure: number;
    speed: number;
    accuracy: number;
  };
};

/** 記録がないときの内訳。 */
export function emptyBreakdown(roundSeconds = 0): ScoreBreakdown {
  return {
    cards: [], roundSeconds,
    difficulty: 1, pressure: 1, speed: 1, accuracy: 1,
    contribution: { base: 0, difficulty: 0, pressure: 0, speed: 0, accuracy: 0 },
  };
}

/**
 * 札ごとの記録から、プレイ全体の内訳をまとめます。
 * 倍率は「点数への効き方が同じ」なので、単純な平均ではなく正打数で重み付けします。
 */
export function summarizeBreakdown(
  cards: ScoreBreakdown['cards'],
  roundSeconds: number,
): ScoreBreakdown {
  if (!cards.length) return emptyBreakdown(roundSeconds);
  /** 重み（正打数）の合計。 */
  const weight = cards.reduce((sum, card) => sum + card.keys, 0) || 1;
  /** 正打数で重み付けした平均。 */
  const average = (pick: (card: ScoreBreakdown['cards'][number]) => number) =>
    cards.reduce((sum, card) => sum + pick(card) * card.keys, 0) / weight;
  return {
    cards,
    roundSeconds,
    difficulty: average(card => card.difficulty),
    pressure: average(card => card.pressure),
    speed: average(card => card.speed),
    accuracy: average(card => card.accuracy),
    contribution: contributionOf(cards),
  };
}

/**
 * 項目ごとの寄与点を求めます。
 *
 * 倍率は掛け算なので、素の点数を単純に分け合うことはできません。
 * そこで「打った量 → 難易度 → 時間 → 速さ → 正確さ」の順に1つずつ掛けていき、
 * 掛ける前と後の差を、その項目が増やした点とします。
 * 差をすべて足すと、実際の得点に一致します（丸めのぶんだけずれます）。
 */
function contributionOf(cards: ScoreBreakdown['cards']) {
  /** 項目ごとの合計。 */
  const total = { base: 0, difficulty: 0, pressure: 0, speed: 0, accuracy: 0 };
  for (const card of cards) {
    /** 打った量だけの点。ここから倍率を1つずつ掛けていきます。 */
    let running = card.keys * pointsPerKey;
    total.base += running;
    const steps: [keyof typeof total, number][] = [
      ['difficulty', card.difficulty],
      ['pressure', card.pressure],
      ['speed', card.speed],
      ['accuracy', card.accuracy],
    ];
    for (const [key, rate] of steps) {
      const next = running * rate;
      total[key] += next - running;
      running = next;
    }
  }
  return {
    base: Math.round(total.base),
    difficulty: Math.round(total.difficulty),
    pressure: Math.round(total.pressure),
    speed: Math.round(total.speed),
    accuracy: Math.round(total.accuracy),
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
