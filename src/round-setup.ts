// 設定値から「今回プレイする条件」を組み立てるファイルです。
//
// 画面には関係のない純粋な計算なので、条件の組み合わせを確かめやすくなっています。
// たとえば「100首モードで持ち時間0秒なら採点なしの練習」といった判断はここに集めています。

import { competitions, defaultDrillCards, defaultDrillOrder } from './game-rules';
import type { Competition, DrillOrder, VerseMode } from './game-rules';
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
  /**
   * 札を覚えるための練習モードか。
   *
   * 採点なし・ランキング対象外で、決まり字だけを見せて続きを打ちます。
   * 「暗唱」や「かるた」の前段として、まず札そのものを覚えるための遊び方です。
   */
  drill: boolean;
  /** 残り時間を表示するか。 */
  countdown: boolean;
  /** 時間延長のルールを使うか。 */
  extendTime: boolean;
  /** プレイの制限時間（秒）。 */
  roundSeconds: number;
  /** 1回のプレイで使う札の枚数。 */
  deckSize: number;
  /** 練習モードで出す札の並べ方（練習以外では weak-easy）。 */
  drillOrder: DrillOrder;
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
  /** 練習モードか（100首モードの難易度として選びます）。 */
  drill?: boolean;
  /** 練習で出す札の並べ方。 */
  drillOrder?: DrillOrder;
  /** 練習で出す札の枚数。 */
  drillCards?: number;
}): RoundSetup {
  const { competition, mode, seconds, cardTarget, fixedSeconds } = options;
  /** 練習モードか。100首モードでは採点なしの練習として扱います。 */
  const drill = options.drill === true && competition === 'hundred';

  const classic = competition === 'hundred';
  const timeAttack = competition === 'target';
  const fixedTime = competition === 'fixed';
  // 100首モードの「時間無制限」と、札を覚える練習は採点対象外です。
  const endless = (classic && seconds === 0) || drill;
  const countdown = fixedTime || (classic && !endless);
  const extendTime = classic && !endless;
  // 練習は時間を競わないので、時計を持たせません。
  const roundSeconds = drill ? 0 : fixedTime ? fixedSeconds : seconds;
  const deckSize = drill
    ? Math.min(options.drillCards ?? defaultDrillCards, allPoems.length)
    : timeAttack ? cardTarget : allPoems.length;

  const condition = drill
    ? (options.drillCards ?? defaultDrillCards) + '枚'
    : timeAttack ? cardTarget + '枚' : fixedTime ? fixedSeconds + '秒' : '';
  const matchLabel = (drill ? '札を覚える練習' : competitions[competition]) + (condition ? '・' + condition : '');

  return {
    competition,
    mode,
    classic,
    timeAttack,
    fixedTime,
    endless,
    drill,
    drillOrder: options.drillOrder ?? defaultDrillOrder,
    countdown,
    extendTime,
    roundSeconds,
    deckSize,
    // 開始時の持ち時間を保存先の条件に含め、延長した秒数とは区別します。
    rankingLimit: timeAttack ? cardTarget : roundSeconds,
    matchLabel,
    objective: drill
      ? '決まり字（札を見分けられる先頭の文字）だけを見せます。続きを打って、札を覚えましょう。採点はありません。'
      : objectiveFor({ timeAttack, fixedTime, cardTarget, fixedSeconds }),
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
