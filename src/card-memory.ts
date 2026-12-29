// 札を覚えるための練習を助けるファイルです。
//
// 「決まり字」と「苦手な札の記録」の2つを扱います。
// どちらも採点には使いません（練習モードはランキングに載りません）。
//
// 決まり字とは、その札をほかの99枚と区別できる最短の先頭部分のことです。
// かるたでは「何字で自分の札だと分かるか」が勝負を決めるため、
// 短い決まり字の札から覚えるのが効率的です。

import { alignPoem, allPoems, poemReading, upperReadingLength } from './poem-text';
import type { Poem } from './poem-text';
import { STORAGE_KEYS } from './game-rules';
import type { DrillOrder } from './game-rules';

/**
 * 札の読みのうち、上の句のぶんだけを取り出します。
 *
 * かるたの決まり字は「上の句のどこまでで区別できるか」で決まるため、
 * 上の句より後ろは見ません。
 */
function upperReadingOf(poem: Poem) {
  const whole = poemReading(poem);
  const boundary = upperReadingLength(poem, alignPoem(poem.upper, poem.lower, poem.reading));
  return boundary === null ? whole : whole.slice(0, boundary);
}

/** 100首ぶんの上の句の読み。決まり字を求めるときに何度も使うので、一度だけ作ります。 */
const upperReadings: { no: number; reading: string }[] = allPoems.map(poem => ({
  no: poem.no,
  reading: upperReadingOf(poem),
}));

/**
 * 決まり字（ほかの札と区別できる最短の先頭部分）を求めます。
 *
 * 1文字ずつ伸ばして、その文字列で始まる札が自分だけになった時点で終わりです。
 * 同じ読みで始まる札が多い「はるす」「わたのはらや」などは長くなります。
 */
export function kimarijiOf(no: number) {
  const own = upperReadings.find(item => item.no === no)?.reading ?? '';
  for (let length = 1; length <= own.length; length++) {
    const prefix = own.slice(0, length);
    const others = upperReadings.some(item => item.no !== no && item.reading.startsWith(prefix));
    if (!others) return prefix;
  }
  // 上の句がすべて同じ読みの札はないので、ここへは来ません。
  return own;
}

/** 決まり字の長さごとに、札をまとめます（1字・2字…）。 */
export type KimarijiGroup = {
  /** 決まり字の長さ（1〜6字）。 */
  length: number;
  /** その長さの決まり字を持つ札の番号。 */
  nos: number[];
};

/**
 * 決まり字の長さで札を分けます（短い順）。
 *
 * 「1字で分かる札は8枚、2字は42枚…」という具合に、覚えやすい順から
 * 練習できるようにするための並びです。
 */
export function kimarijiGroups(): KimarijiGroup[] {
  const byLength = new Map<number, number[]>();
  for (const poem of allPoems) {
    const length = kimarijiOf(poem.no).length;
    const list = byLength.get(length) ?? [];
    list.push(poem.no);
    byLength.set(length, list);
  }
  return [...byLength.entries()]
    .sort((a, b) => a[0] - b[0])
    .map(([length, nos]) => ({ length, nos: nos.sort((a, b) => a - b) }));
}

/** 練習で出題する札を選ぶときの並べ方（game-rules の drillOrders と同じ）。 */

/**
 * 練習で出す札を決めます。
 *
 * weak 系は、ミスが多い札を先に、少ない札を後ろに並べます。
 * 一度も間違えていない札は最後に回るので、覚えていない札に時間を使えます。
 * 同じ回数の中は、決まり字の短い順（weak-easy）か札の番号順（weak）です。
 */
export function orderForDrill(order: DrillOrder, marks: CardMarks) {
  const byKimariji = (a: number, b: number) => kimarijiOf(a).length - kimarijiOf(b).length;
  const nos = allPoems.map(poem => poem.no);

  switch (order) {
    case 'easy': return nos.sort(byKimariji);
    case 'hard': return nos.sort((a, b) => byKimariji(b, a));
    /*
     * 「苦手だけ」は間違えた回数の多い順だけを見ます。
     * 同じ回数の中は札の番号順にして、決まり字の長さでは並べ替えません。
     */
    case 'weak': return nos.sort((a, b) => misCount(b, marks) - misCount(a, marks) || a - b);
    case 'weak-easy': return nos.sort((a, b) => misCount(b, marks) - misCount(a, marks) || byKimariji(a, b));
  }
}

// --- 苦手な札の記録 -------------------------------------------------------

/**
 * 札ごとの「間違えた回数」と「覚えた回数」。
 *
 * 端末（localStorage）に保存し、練習モードの出題順だけに使います。
 * ランキングには送りません（練習は採点対象外のため）。
 */
export type CardMarks = {
  /** 札の番号ごとの、間違えた回数。 */
  misses: Record<string, number>;
  /** 札の番号ごとの、ノーミスで打ち切った回数。 */
  clears: Record<string, number>;
};

/** 記録がない状態。 */
export const emptyMarks: CardMarks = { misses: {}, clears: {} };

/** 間違えた回数を取り出します（記録がなければ0）。 */
function misCount(no: number, marks: CardMarks) {
  return marks.misses[String(no)] ?? 0;
}

/**
 * 1枚ぶんの結果を記録に足します。
 *
 * 間違えたときは misses、ノーミスで打ち切れたときは clears を増やします。
 * 元の記録は書き換えず、新しい記録を返します（React の状態として扱うため）。
 */
export function markCard(marks: CardMarks, no: number, missed: boolean): CardMarks {
  const key = String(no);
  const misses = { ...marks.misses };
  const clears = { ...marks.clears };
  if (missed) misses[key] = (misses[key] ?? 0) + 1;
  else clears[key] = (clears[key] ?? 0) + 1;
  return { misses, clears };
}

/** まだ覚えていない（一度もノーミスで打ち切れていない）札の枚数。 */
export function unlearnedCount(marks: CardMarks) {
  return allPoems.filter(poem => !((marks.clears[String(poem.no)] ?? 0) > 0)).length;
}

/** 苦手な札（間違えたことがある札）の枚数。 */
export function weakCount(marks: CardMarks) {
  return allPoems.filter(poem => (marks.misses[String(poem.no)] ?? 0) > 0).length;
}

// --- 端末への保存 ---------------------------------------------------------

/**
 * 苦手な札の記録を読み出します。
 *
 * 端末に保存されている値は形が壊れていることもあるため、
 * 数字のキーと整数の値だけを取り出して作り直します。
 */
export function loadMarks(): CardMarks {
  try {
    const stored: unknown = JSON.parse(localStorage.getItem(STORAGE_KEYS.cardMarks) ?? 'null');
    if (!stored || typeof stored !== 'object') return emptyMarks;
    return {
      misses: readCounts((stored as CardMarks).misses),
      clears: readCounts((stored as CardMarks).clears),
    };
  } catch {
    return emptyMarks;
  }
}

/** 「札の番号 → 回数」の形だけを取り出します。 */
function readCounts(value: unknown) {
  const counts: Record<string, number> = {};
  if (!value || typeof value !== 'object') return counts;
  for (const [key, count] of Object.entries(value as Record<string, unknown>)) {
    const no = Number(key);
    if (Number.isInteger(no) && no >= 1 && no <= 100 && Number.isInteger(count) && (count as number) >= 0) {
      counts[String(no)] = count as number;
    }
  }
  return counts;
}

/** 苦手な札の記録を端末に保存します。保存できなくても練習は続けられます。 */
export function saveMarks(marks: CardMarks) {
  try {
    localStorage.setItem(STORAGE_KEYS.cardMarks, JSON.stringify(marks));
  } catch {
    // 保存が制限されている環境では、その回のプレイだけ記録を使います。
  }
}
