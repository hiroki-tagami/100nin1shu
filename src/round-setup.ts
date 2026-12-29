// 設定値から「今回プレイする条件」を組み立てるファイルです。
//
// 画面には関係のない純粋な計算なので、条件の組み合わせを確かめやすくなっています。
// たとえば「100首モードで持ち時間0秒なら採点なしの練習」といった判断はここに集めています。

import { competitions } from './game-rules';
import type { Competition, VerseMode } from './game-rules';
import { allPoems } from './poem-text';

/** 1回のプレイの条件。 */
export type RoundSetup = {
  competition: Competition;
  mode: VerseMode;
  /** 100首モードか。 */
  classic: boolean;
  /** 枚数指定タイムアタックか。 */
  timeAttack: boolean;
  /** 固定時間チャレンジか。 */
  fixedTime: boolean;
  /** 採点なしの練習か。 */
  endless: boolean;
  /** 残り時間を表示するか。 */
  countdown: boolean;
  /** 時間延長のルールを使うか。 */
  extendTime: boolean;
  /** プレイの制限時間（秒）。 */
  roundSeconds: number;
  /** 1回のプレイで使う札の枚数。 */
  deckSize: number;
  /** ランキングに保存するときの「設定」値。 */
  rankingLimit: number;
  /** 「100首モード・10枚」のような表示用ラベル。 */
  matchLabel: string;
  /** 設定画面に出す目標の説明。 */
  objective: string;
};

export function describeRound(options: {
  competition: Competition;
  mode: VerseMode;
  seconds: number;
  cardTarget: number;
  fixedSeconds: number;
}): RoundSetup {
  const { competition, mode, seconds, cardTarget, fixedSeconds } = options;

  const classic = competition === 'hundred';
  const timeAttack = competition === 'target';
  const fixedTime = competition === 'fixed';
  // 100首モードの「時間無制限」だけが採点対象外です。
  const endless = classic && seconds === 0;
  const countdown = fixedTime || (classic && !endless);
  const extendTime = classic && !endless;
  const roundSeconds = fixedTime ? fixedSeconds : seconds;
  const deckSize = timeAttack ? cardTarget : allPoems.length;

  const condition = timeAttack ? cardTarget + '枚' : fixedTime ? fixedSeconds + '秒' : '';
  const matchLabel = competitions[competition] + (condition ? '・' + condition : '');

  return {
    competition,
    mode,
    classic,
    timeAttack,
    fixedTime,
    endless,
    countdown,
    extendTime,
    roundSeconds,
    deckSize,
    // 開始時の持ち時間を保存先の条件に含め、延長した秒数とは区別します。
    rankingLimit: timeAttack ? cardTarget : roundSeconds,
    matchLabel,
    objective: objectiveFor({ timeAttack, fixedTime, cardTarget, fixedSeconds }),
  };
}

function objectiveFor(options: {
  timeAttack: boolean;
  fixedTime: boolean;
  cardTarget: number;
  fixedSeconds: number;
}) {
  if (options.timeAttack) return options.cardTarget + '枚を打ち切るまでのタイムを競います。';
  if (options.fixedTime) return options.fixedSeconds + '秒で何枚打てるかを競います。100首を使い切ったら、山札を入れ替えて続きます。';
  return '100首の完走を目指します。';
}

/** 山札をシャッフルします。前回と同じ札が先頭にならないようにします。 */
export function shufflePoems(source: typeof allPoems, previousNo?: number) {
  const deck = [...source];
  // Fisher–Yates 法。すべての並び順が同じ確率で出ます。
  for (let i = deck.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [deck[i], deck[j]] = [deck[j], deck[i]];
  }
  const sameFirst = deck.length > 1 && deck[0].no === previousNo;
  if (sameFirst) [deck[0], deck[1]] = [deck[1], deck[0]];
  return deck;
}
