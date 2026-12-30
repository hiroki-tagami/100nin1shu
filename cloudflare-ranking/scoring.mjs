// ランキングAPI側の点数計算です。
//
// 点数はブラウザ（src/scoring.ts）で計算し、保存するのは計算の入力（inputs）だけです。
// ここにも同じ式を持っているのは、保存済みの点数キャッシュ（score 列）を作り直すためです。
// サーバーは並べ替えと保持件数の判定に score を使うので、ここが古いままだと、
// 結果画面やランキングに出る顔ぶれが、ブラウザが計算した点数とずれてしまいます。
//
// 式を変えるときは src/scoring.ts と両方をそろえてください。
// ズレがないことは `npm run check:scoring` で確かめられます。

/** 難易度ごとの倍率。src/game-rules.ts の levels と揃えています。 */
const levels = {
  upper: 0.6,
  lower: 0.7,
  full: 1.2,
  split: 3.0,
  recall: 6.0,
};
/** 競技かるたの基本倍率。 */
export const karutaMultiplier = 8.0;
/** 競技かるたの1枚あたりの打数（下の句と同じ長さ）。 */
export const karutaKeysPerCard = 32.0;
/** 競技かるたの達成の割合の基準枚数。10枚で1.0になります。 */
const karutaAchievementBase = 10;
/** お手つき1回あたりの減点の強さ。 */
const karutaFoulPenaltyRate = 2.8;

const scoreBase = 1000;
const scoreMax = 2_000_000;
const referenceKpm = 200;
const speedRateExponent = 2;
const speedRateMaxKpm = 1530;
const referenceCardKeys = 63;
const referenceSeconds = 60;
const pressureMin = 0.25;
const pressureMax = 3;
const hundredReferenceSeconds = 600;
const missPenaltyRate = 0.8;
const reactionReferenceSeconds = 1.2;
const reactionRateMax = 4;
const reactionRateMin = 0.4;
const reactionSecondsFloor = 0.4;

const speedRateMax = (speedRateMaxKpm / referenceKpm) ** speedRateExponent;

const clamp = (value, low, high) => Math.min(high, Math.max(low, value));

function speedRate(kpm) {
  if (!(kpm > 0)) return 0.1;
  return clamp((kpm / referenceKpm) ** speedRateExponent, 0.1, speedRateMax);
}

function timePressure(seconds) {
  if (!(seconds > 0)) return 1;
  return clamp(referenceSeconds / seconds, pressureMin, pressureMax);
}

function hundredPressure(seconds) {
  if (!(seconds > 0)) return 1;
  return clamp(hundredReferenceSeconds / seconds, pressureMin, pressureMax);
}

function accuracyRate(missPercent, kpm) {
  const rate = clamp(missPercent / 100, 0, 1);
  const weight = Math.sqrt(Math.max(0.01, kpm / referenceKpm));
  return Math.max(missPenaltyRate, 1 - rate * (1 - missPenaltyRate) * weight);
}

function reactionRate(seconds) {
  if (!Number.isFinite(seconds) || seconds < 0) return 1;
  const measured = Math.max(reactionSecondsFloor, seconds);
  return clamp(reactionReferenceSeconds / measured, reactionRateMin, reactionRateMax);
}

function difficultyRate(multiplier, keysPerCard) {
  if (!(keysPerCard > 0)) return multiplier;
  return multiplier * Math.sqrt(referenceCardKeys / keysPerCard);
}

function achievementOf(inputs, cards, cardsPerMinute, seconds) {
  if (inputs.boardCards != null) return Math.max(0, cards) / karutaAchievementBase;
  if (inputs.finishRequired) return cards > 0 ? 1 : 0;
  if (inputs.hundredMode) return Math.max(0, cards) / 100;
  if (inputs.deckCards != null) return cards > 0 ? 1 : 0;
  if (!(cardsPerMinute > 0) || !(seconds > 0)) return 0;
  const expected = cardsPerMinute * seconds / 60;
  return expected > 0 ? cards / expected : 0;
}

function reactionOf(inputs) {
  const total = Number(inputs.reactionSeconds) || 0;
  const cards = Number(inputs.reactionCards) || 0;
  if (!(total > 0) || !(cards > 0)) return 1;
  return reactionRate(total / cards);
}

function foulRate(inputs) {
  const fouls = Number(inputs.fouls) || 0;
  const cards = Number(inputs.cards) || 0;
  if (!(fouls > 0) || !(cards > 0)) return 1;
  return 1 / (1 + fouls / cards * karutaFoulPenaltyRate);
}

/**
 * 保存された入力（inputs）から点数を求めます。
 * 形の足りない入力では null を返します（古い記録を壊さないため）。
 */
export function scoreOf(inputs) {
  if (!inputs || typeof inputs !== 'object') return null;
  const cards = Number(inputs.cards);
  const keys = Number(inputs.keys);
  const misses = Number(inputs.misses);
  const seconds = Number(inputs.seconds);
  const multiplier = Number(inputs.multiplier);
  const keysPerCard = Number(inputs.keysPerCard);
  const cardsPerMinute = Number(inputs.cardsPerMinute);
  if (![cards, keys, misses, seconds, multiplier, keysPerCard, cardsPerMinute].every(Number.isFinite)) return null;

  const kpm = seconds > 0 ? keys * 60 / seconds : 0;
  const attempts = keys + misses;
  const missPercent = attempts > 0 ? 100 * misses / attempts : 0;
  const pressure = inputs.hundredMode
    ? hundredPressure(Number(inputs.hundredSeconds ?? inputs.roundSeconds))
    : timePressure(Number(inputs.roundSeconds));

  const speed = speedRate(kpm);
  const accuracy = accuracyRate(missPercent, kpm);
  const achievement = achievementOf(inputs, cards, cardsPerMinute, seconds);
  const reaction = reactionOf(inputs);
  const foul = foulRate(inputs);
  const difficulty = difficultyRate(multiplier, keysPerCard);

  // タイピング力：速さ × 正確さ。どの競技でも共通。
  const typingFactor = speed * accuracy;
  // かるた力：難易度 × 達成 × 取りかかり × お手つき。暗唱・かるたで強く効く。
  const karutaFactor = difficulty * achievement * reaction * foul;

  const points = scoreBase * pressure * (typingFactor + karutaFactor);
  return Math.round(clamp(points, 0, scoreMax));
}

/**
 * 難易度の倍率を、いまの定数から引き直します。
 *
 * 倍率は計算方法を変えるたびに数値が変わります。保存済みの入力をそのまま使うと、
 * 昔の倍率（例：一首 1.55）で計算してしまい、いまの画面に出る点数と食い違います。
 * 倍率・1枚あたりの打数は競技と難易度から決まるので、保存された値ではありません。
 *
 * とりかかりとお手つきは記録に残っていないため、そのまま（無ければ掛けない）です。
 */
export function refreshInputs(competition, mode, inputs) {
  if (!inputs || typeof inputs !== 'object') return null;
  const copy = { ...inputs };
  if (competition === 'karuta') {
    copy.multiplier = karutaMultiplier;
    copy.keysPerCard = karutaKeysPerCard;
    return copy;
  }
  if (levels[mode] == null) return null;
  copy.multiplier = levels[mode];
  return copy;
}

export { levels };
