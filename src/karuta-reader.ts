// 競技かるたモードの「読み」を扱うファイルです。
//
// 実際の競技かるたでは、読手（よみて）が上の句を読み上げます。
// 取り手はその声を聞いて、下の句が書かれた札を探して取ります。
//
// このゲームでは音声の代わりに、上の句を一文字ずつ画面に表示します。
// 文字が現れる速さが、そのまま読唱の速さになります。

import { karutaReadSpeeds } from './game-rules';
import type { KarutaReadSpeed } from './game-rules';
import { alignPoem, allPoems, poemReading, upperReadingLength } from './poem-text';
import type { Poem } from './poem-text';

/**
 * 札の上の句と下の句の読みを、正しく切り分けます。
 *
 * poems.json の reading は単語単位で空白が入っているため、
 * 「空白の3つ目までが上の句」とは限りません。
 * 本文と読みを照合する alignPoem を使えば、句の境目を正確に求められます。
 */
export function splitPhraseReadings(poem: Poem) {
  const lines = alignPoem(poem.upper, poem.lower, poem.reading);
  const boundary = upperReadingLength(poem, lines);
  const whole = poemReading(poem);

  // 句の境目が分からない札は、上の句と下の句を分けずに扱います。
  if (boundary === null) return { upper: whole, lower: whole };
  return { upper: whole.slice(0, boundary), lower: whole.slice(boundary) };
}

/** 読唱の1コマ。文字を1つ出す、または句の切れ目で間を置く、を表します。 */
export type ReadStep = {
  /** ここまでに表示する文字列（1コマ進むごとに増えていきます）。 */
  text: string;
  /** このコマを表示してから次へ進むまでの時間（ミリ秒）。 */
  delayMs: number;
};

/** 読唱の速さの設定を取り出します。 */
function speedSetting(speed: KarutaReadSpeed) {
  return karutaReadSpeeds.find(item => item.key === speed) ?? karutaReadSpeeds[1];
}

/**
 * 読み（かな）を、1文字ずつ表示するためのコマ列に変換します。
 *
 * 句の切れ目（元の読みの空白）では少し長く間を置きます。
 * 実際の読唱も「五・七・五」で区切って読まれるためです。
 */
export function buildReadSteps(reading: string, speed: KarutaReadSpeed): ReadStep[] {
  const setting = speedSetting(speed);

  // 空白で句ごとに分けます（例：「あきの たの かりほの ...」）。
  // 句の中の文字は1つずつ出していきます。
  const phrases = reading.trim().split(/\s+/u);
  const steps: ReadStep[] = [];
  let shown = '';

  for (const [phraseIndex, phrase] of phrases.entries()) {
    for (const char of phrase) {
      shown += char;
      steps.push({ text: shown, delayMs: setting.charMs });
    }
    // 最後の句のあとは間を置かず、余韻として扱います。
    if (phraseIndex < phrases.length - 1) {
      steps.push({ text: shown, delayMs: setting.gapMs });
    }
  }

  return steps;
}

/** 読唱が終わるまでのおおよその時間（ミリ秒）。 */
export function readDurationMs(steps: ReadStep[]) {
  return steps.reduce((total, step) => total + step.delayMs, 0);
}

/** 札の上の句を読むためのコマ列を作ります。 */
export function poemReadSteps(no: number, speed: KarutaReadSpeed) {
  const poem = allPoems.find(item => item.no === no);
  if (!poem) return [];

  // 上の句だけを読みます。下の句は読みません（取ったら読まれないのが本来の姿です）。
  return buildReadSteps(splitPhraseReadings(poem).upper, speed);
}

/**
 * 札の下の句の読み（空白なし）を返します。
 * 下の句をタイピングするときの判定に使います。
 */
export function lowerReadingOf(no: number) {
  const poem = allPoems.find(item => item.no === no);
  if (!poem) return '';
  return splitPhraseReadings(poem).lower;
}
/** 札の並びを無作為に入れ替えます（Fisher–Yates 法）。 */
function shuffled<T>(source: readonly T[]) {
  const list = [...source];
  for (let i = list.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [list[i], list[j]] = [list[j], list[i]];
  }
  return list;
}

/**
 * 盤面に並べる札を選びます。
 * 100首から指定枚数を無作為に選び、そのうえで並び順もかき混ぜます。
 * 毎回同じ位置に同じ札が来ると、位置で覚えてしまいかるたにならないためです。
 */
export function drawCards(count: number) {
  return shuffled(shuffled(allPoems).slice(0, Math.min(count, allPoems.length)));
}

/**
 * 読み上げる順番を決めます。
 *
 * 読む順番と盤面の並び順は別物なので、盤面の並びとは関係なく混ぜ直します。
 * これで「左の端に来た札が最初に読まれる」といった偏りがなくなります。
 */
export function readingOrder<T>(cards: readonly T[]) {
  return shuffled(cards);
}
