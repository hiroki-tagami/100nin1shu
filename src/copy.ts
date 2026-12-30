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
    difficultyExplanation(level),
    reactionExplanation(mode),
    hintExplanation(mode),
    pressureExplanation(),
    speedExplanation(),
    finishExplanation(),
    extendTime ? extensionExplanation(mode, level, bothHalves) : '',
  ].filter(Boolean);
}

/** 難易度による点数の違い。 */
function difficultyExplanation(level: Level) {
  // 「難易度」と「2.3」の間で行が変わらないよう、幅ゼロの結合子でつなぎます。
  // 式の途中で数値だけが次の行へ落ちると、何倍なのかが読み取りにくくなるためです。
  return `この難易度は1枚あたり\u2060${level.multiplier}\u2060倍の点数になります。`;
}

/**
 * とりかかり（読まれてから打ち始めるまでの速さ）の説明。
 *
 * 本文が最初から見えている難易度では掛からないので、そのときは何も出しません。
 */
function reactionExplanation(mode: VerseMode) {
  if (mode !== 'recall') return '';
  return '下の句を思い出し始めてから最初の1打までの速さも点数になります。'
    + '札を覚えていると読み終わる前に手が動くので、大きく加点されます。';
}

/** ヒントを見たときの扱い。 */
function hintExplanation(mode: VerseMode) {
  if (mode !== 'recall') return '';
  return 'ヒントを見た札は、もう思い出す手間がないので分割と同じ点数になります。';
}

/** 制限時間が短いほど高いことを説明します。 */
function pressureExplanation() {
  return `制限時間が短いほど1枚あたりの点数が上がります（${referenceSeconds}秒が基準で、30秒なら約2倍）。`;
}

/** 速さの説明。 */
function speedExplanation() {
  return `速く打つほど点数が伸びます（1分あたり${referenceKpm}打が基準で、400打なら約4倍）。ミスが増えると下がります。`;
}

/** 完走の扱いの説明。 */
function finishExplanation() {
  return '最後まで打ち切ること自体には加点ありません。速く打ち切るほど点数が上がります。';
}

/**
 * 100首モードの時間延長ルール。
 * プレイヤーが「どうすれば延びるか」を読んで分かるように書きます。
 */
function extensionExplanation(mode: VerseMode, level: Level, bothHalves: boolean) {
  const bonus = halfBonusByMode[mode];
  const rule = mode === 'recall'
    ? `各句をノーミスで詠むと、上の句は＋${bonus}秒。下の句は暗唱できれば＋${recallLowerBonus.unaided}秒、ヒントを見た場合は＋${recallLowerBonus.hinted}秒。`
    : `各句をノーミスで詠むと＋${bonus}秒。`;

  const speed = `速く打つほどさらに延び、1分あたり${level.kpmPerBonusSecond}打ごとに＋1秒（最大＋${maxSpeedSeconds}秒）。`;
  const clean = bothHalves ? `上下ともノーミスならさらに＋${cleanBonus}秒。` : '';
  const streak = `ノーミスが続くと2枚目から＋1秒ずつ（最大＋${maxStreakBonus}秒）。`;
  const ceiling = `残り${timeBonusCeiling}秒まで延びます（それ以上は延びません）。`;

  return [rule, speed, clean, streak, ceiling].filter(Boolean).join(' ');
}
