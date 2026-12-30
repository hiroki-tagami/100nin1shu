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
import type { PoemUnit } from './types';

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

/** 読唱の速さの設定を取り出します。 */
function speedSetting(speed: KarutaReadSpeed) {
  return karutaReadSpeeds.find(item => item.key === speed) ?? karutaReadSpeeds[1];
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

/** 札の1文字（漢字1文字、またはかな1文字）と、その読み。 */
export type LowerUnit = {
  /** 札に書かれている文字。 */
  text: string;
  /** その文字の読み（ひらがな）。 */
  kana: string;
};

/** 読手が読む1区切り。文字・読みと、次へ進むまでの時間を持ちます。 */
export type ReaderUnit = LowerUnit & {
  /** この区切りを表示してから次へ進むまでの時間（ミリ秒）。 */
  delayMs: number;
};

/**
 * 句の切れ目（元の読みの空白）にあたるかな位置を集めます。
 * alignPoem が返す位置は空白を取り除いた読みでの位置なので、それに合わせます。
 */
function phraseGapPositions(reading: string) {
  const gaps = new Set<number>();
  let kanaIndex = 0;
  /** 空白の直後か。連続する空白で二重に数えないために使います。 */
  let afterSpace = false;
  for (const char of reading) {
    if (/\s/u.test(char)) {
      if (!afterSpace) gaps.add(kanaIndex);
      afterSpace = true;
      continue;
    }
    afterSpace = false;
    kanaIndex += 1;
  }
  return gaps;
}

/**
 * 本文と読みの対応（PoemUnit）を、文字と読みの組に変換します。
 * PoemUnit は読みの位置（何文字目から何文字目か）を持つので、
 * 空白を除いた読みからその範囲を切り出します。
 */
function toUnits(poem: Poem, units: PoemUnit[] | undefined): LowerUnit[] {
  if (!units?.length) return [];
  const kana = poemReading(poem);
  return units
    // 空白は札に書かれず読まれもしないので除きます。
    .filter(unit => unit.text.trim())
    .map(unit => ({ text: unit.text, kana: kana.slice(unit.start, unit.end) }))
    .filter(unit => unit.kana);
}

/**
 * 上の句を「札に書かれた文字」と「読み」の組に分けます。
 * 読手の欄に、ひらがなだけでなく漢字も出すために使います。
 */
export function upperUnitsOf(no: number): LowerUnit[] {
  const poem = allPoems.find(item => item.no === no);
  if (!poem) return [];

  const lines = alignPoem(poem.upper, poem.lower, poem.reading);
  if (!lines) {
    // 対応が取れない札は、読みを1文字ずつ並べるだけにします。
    return Array.from(splitPhraseReadings(poem).upper.replace(/\s+/gu, '')).map(text => ({ text, kana: text }));
  }
  return toUnits(poem, lines[0]);
}

/**
 * 読手の読唱を、漢字つきの1区切りずつに分けます。
 * 読みの長さに応じて時間を割り当て、句の切れ目では少し間を置きます。
 */
export function poemReadUnits(no: number, speed: KarutaReadSpeed): ReaderUnit[] {
  const poem = allPoems.find(item => item.no === no);
  if (!poem) return [];

  const setting = speedSetting(speed);
  const gaps = phraseGapPositions(poem.reading);
  const units = upperUnitsOf(no);

  const steps: ReaderUnit[] = [];
  let position = 0;
  for (const unit of units) {
    position += unit.kana.length;
    // 句の切れ目のときだけ、読唱の間を長く取ります。
    const delayMs = unit.kana.length * setting.charMs + (gaps.has(position) ? setting.gapMs : 0);
    steps.push({ ...unit, delayMs });
  }
  return steps;
}

/**
 * 札の下の句を「本文の文字」と「かなの読み」の組に分けます。
 *
 * 取り札に漢字を出し、その下にルビ（読み）を添えるために使います。
 * alignPoem が本文と読みの対応を返すので、それを下の句のぶんだけ取り出します。
 * 対応が取れない札では、漢字を出さずに読みだけを返します。
 */
export function lowerUnitsOf(no: number): LowerUnit[] {
  const poem = allPoems.find(item => item.no === no);
  if (!poem) return [];

  const lines = alignPoem(poem.upper, poem.lower, poem.reading);
  if (!lines) {
    // 対応が取れないときは、読みを1文字ずつ並べるだけにします。
    return Array.from(splitPhraseReadings(poem).lower.replace(/\s+/gu, '')).map(text => ({ text, kana: text }));
  }
  return toUnits(poem, lines[1]);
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
