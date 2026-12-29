// 画面に出す説明文を組み立てるファイルです。
//
// 文章を JSX の中に直接書くと読みにくくなるため、
// 「条件によって変わる説明文」だけをここで作ります。

import {
  cleanBonus,
  halfBonusByMode,
  levels,
  maxSpeedSeconds,
  maxStreakBonus,
  recallLowerBonus,
  referenceKpm,
  referenceSeconds,
  speedRateLinearKpm,
  speedRateMax,
  timeBonusCeiling,
} from './game-rules';
import type { VerseMode } from './game-rules';

type Level = (typeof levels)[VerseMode];

/**
 * 設定画面に出す「点数の計算方法」の説明文。
 *
 * すべての競技で同じ式を使うので、ここでも「1本の式」として説明します。
 * 戻り値は文の配列です。1つの長い文章にまとめると、折り返しの位置が
 * 読みにくくなるため、画面では1文ずつ行を分けて表示します。
 */
export function scoringHelpText(options: {
  mode: VerseMode;
  level: Level;
  extendTime: boolean;
  bothHalves: boolean;
  roundSeconds: number;
}) {
  const { mode, level, extendTime, bothHalves } = options;
  return [
    formulaExplanation(level),
    pressureExplanation(),
    `速さは${referenceKpm}正打/分で等倍、${speedRateLinearKpm}正打/分で2倍。そこから先はゆるやかに伸びて最大${speedRateMax}倍。ミスが多いほど減点。`,
    finishExplanation(),
    extendTime ? extensionExplanation(mode, level, bothHalves) : '',
  ].filter(Boolean);
}

/** 得点の土台（正打数×難易度）の説明。 */
function formulaExplanation(level: Level) {
  // 「難易度」と「1倍」の間で行が変わらないよう、幅ゼロの結合子でつなぎます。
  // 式の途中で数値だけが次の行へ落ちると、何倍なのかが読み取りにくくなるためです。
  return `得点は「正しく打ったキー数×難易度\u2060${level.multiplier}\u2060倍×時間の厳しさ×速さ×正確さ」の合計。`;
}

/** 制限時間が短いほど高いことを説明します。 */
function pressureExplanation() {
  return `時間の厳しさは制限時間${referenceSeconds}秒で等倍。短いほど高く（30秒なら2倍）、長いほど低くなります。`;
}

/** 完走の扱いの説明。 */
function finishExplanation() {
  return '完走したこと自体には加点しません（速く打ち切るほど速さの倍率が上がります）。';
}

/** 100首モードの時間延長ルール。 */
function extensionExplanation(mode: VerseMode, level: Level, bothHalves: boolean) {
  const bonus = halfBonusByMode[mode];
  const rule = mode === 'recall'
    ? `各句ノーミスで、上の句は＋${bonus}秒。下の句は暗唱で＋${recallLowerBonus.unaided}秒、ヒント使用で＋${recallLowerBonus.hinted}秒。`
    : `各句ノーミスで＋${bonus}秒。`;

  const speed = `速く打つほど延長され、${level.kpmPerBonusSecond}正打/分ごとに＋1秒（最大＋${maxSpeedSeconds}秒）。`;
  const clean = bothHalves ? `上下ともノーミスならさらに＋${cleanBonus}秒。` : '';
  const streak = `連続ノーミスは2枚目から＋1秒ずつ（最大＋${maxStreakBonus}秒）。`;
  const ceiling = `延長は残り${timeBonusCeiling}秒まで（超過分は延長されません）。`;

  return [rule, speed, clean, streak, ceiling].filter(Boolean).join(' ');
}
