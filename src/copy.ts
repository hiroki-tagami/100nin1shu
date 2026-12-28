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
  pointsPerExcessSecond,
  recallLowerBonus,
  timeBonusCeiling,
} from './game-rules';
import type { VerseMode } from './game-rules';

type Level = (typeof levels)[VerseMode];

/** 設定画面に出す「点数の計算方法」の説明文。 */
export function scoringHelpText(options: {
  mode: VerseMode;
  level: Level;
  extendTime: boolean;
  bothHalves: boolean;
}) {
  const { mode, level, extendTime, bothHalves } = options;
  const base = baseExplanation(mode, level);
  const clean = cleanExplanation(mode);
  const speed = '入力速度でも加点。200正打/分で基本点の50%、最大100%まで。ミス率が高いほど減点。';

  if (!extendTime) return [base, clean, speed].join(' ');
  return [base, clean, speed, extensionExplanation(mode, level, bothHalves)].join(' ');
}

function baseExplanation(mode: VerseMode, level: Level) {
  if (mode !== 'recall') return '1枚クリアで' + level.points + '点。';
  return 'ヒントなしで下の句を詠めば' + level.points + '点、ヒントを見た場合は' + levels.split.points + '点。';
}

function cleanExplanation(mode: VerseMode) {
  if (mode === 'recall') return '上下の句ともにミスがなければ、それぞれ40%加点。';
  return 'ノーミスならさらに基本点の40%を加点。';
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
  const ceiling = `延長は残り${timeBonusCeiling}秒まで。超過1秒につき${pointsPerExcessSecond}点。`;

  return [rule, speed, clean, streak, ceiling].filter(Boolean).join(' ');
}
