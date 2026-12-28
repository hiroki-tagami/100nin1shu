// 百人一首の札データを読み込み、本文と読み（かな）を対応づけるファイルです。
//
// poems.json には札の本文と読みが入っています。
// poem-ruby.json には「漢字 → 読み」の辞書が入っていて、
// それを使って本文のどの文字が読みの何文字目にあたるかを計算します。

import poems from './poems.json';
import ruby from './poem-ruby.json';
import type { PoemUnit } from './types';

/** 札1枚の形まります。 */
export type Poem = (typeof poems)[number];

/** 全100首の札。 */
export const allPoems = poems as Poem[];

/** 漢字や単語 → 読みの候補。 */
const readingsByText: Record<string, string[]> = ruby;

/** 辞書の中でいちばん長い見出しの文字数。照合の上限に使います。 */
const longestEntry = Math.max(...Object.keys(readingsByText).map(text => text.length));

/** かな1文字だけの見出しかどうか。 */
const singleKana = /^[ぁ-ゖー]$/u;

/** 空白かどうか。 */
const whitespace = /^\s$/u;

/**
 * 本文（上の句・下の句）と読みを最後まで照合し、
 * 「この文字は読みの何文字目から何文字目までか」を求めます。
 *
 * 同じ漢字でも読みが複数あるため、后戻り探索で組み合わせを探します。
 * 最後まで矛盾なく対応できなければ null を返します。
 */
export function alignPoem(upper: string, lower: string, reading: string): PoemUnit[][] | null {
  /** 照合する本文。上の句と下の句の間に改行を入れています。 */
  const text = upper + '\n' + lower;
  /** 空白を取り除いた読み。 */
  const kana = reading.replace(/\s+/gu, '');
  const units = searchAlignment(text, kana);
  if (!units) return null;

  /** 改行の位置。ここが上の句と下の句の境目です。 */
  const split = units.findIndex(unit => unit.text === '\n');
  return [units.slice(0, split), units.slice(split + 1)];
}

function searchAlignment(text: string, kana: string) {
  const failed = new Set<string>();

  function visit(i: number, offset: number): PoemUnit[] | null {
    if (i === text.length) return offset === kana.length ? [] : null;

    const state = i + ':' + offset;
    if (failed.has(state)) return null;

    // 長い見出しから順に試すと、漢字2文字の熟語が優先されます。
    const maxSize = Math.min(longestEntry, text.length - i);
    for (let size = maxSize; size >= 1; size--) {
      const candidates = candidatesAt(text, i, size);
      const unit = firstMatching(candidates, kana, offset, text, i, size, visit);
      if (unit) return unit;
    }

    failed.add(state);
    return null;
  }

  return visit(0, 0);
}

/**
 * text の i 文字目から size 文字ぶんの読み候補を返します。
 * 空白は読みなし、ひらがな1文字はその文字自身、それ以外は辞書の候補です。
 */
function candidatesAt(text: string, i: number, size: number) {
  const label = text.slice(i, i + size);
  if (whitespace.test(label)) return [''];
  const literal = singleKana.test(label) ? [label] : [];
  return [...literal, ...(readingsByText[label] ?? [])];
}

/** 候補のうち、実際に読みと一致して最後まで進めるものを1つ返します。 */
function firstMatching(
  candidates: string[],
  kana: string,
  offset: number,
  text: string,
  i: number,
  size: number,
  visit: (i: number, offset: number) => PoemUnit[] | null,
): PoemUnit[] | null {
  for (const candidate of candidates) {
    if (!kana.startsWith(candidate, offset)) continue;
    const end = offset + candidate.length;
    const tail = visit(i + size, end);
    if (tail) return [{ text: text.slice(i, i + size), start: offset, end }, ...tail];
  }
  return null;
}

/**
 * 上の句の読みが何文字目までかを返します。
 * 本文と読みの対応が取れない札では、5句構成の読みから計算します。
 */
export function upperReadingLength(poem: Poem, lines: PoemUnit[][] | null) {
  const lower = lines?.[1];
  if (lower?.length) return lower[0].start;

  const phrases = poem.reading.trim().split(/\s+/u);
  if (phrases.length !== 5) return null;
  return phrases.slice(0, 3).join('').length;
}

/** 札の読みから空白を取り除いた、入力判定用の文字列を返します。 */
export function poemReading(poem: Poem) {
  return poem.reading.replace(/\s+/gu, '');
}
