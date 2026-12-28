// かなをローマ字に変換し、入力が正しいかを判定するファイルです。
//
// このゲームの入力判定でいちばん難しいのがここです。
// 「し」は shi でも si でもよく、「っか」は kka と打ちます。
// そこで「かな位置ごとの候補」を先に作り、入力された文字列が
// その候補の道筋に沿っているかどうかを調べる方式にしています。

import type { Edge, GuidePart } from './types';

/**
 * かな → ローマ字の候補表。
 * 先頭に書いた綴りが画面のガイド（お手本）に使われます。
 */
const spelling = new Map<string, string[]>();

function addSpelling(kana: string, ...keys: string[]) {
  spelling.set(kana, [...(spelling.get(kana) ?? []), ...keys]);
}

// 「あ行」などの基本の50音。かなとローマ字を同じ順番で並べています。
for (const line of [
  'あいうえお a i u e o', 'かきくけこ ka ki ku ke ko', 'がぎぐげご ga gi gu ge go',
  'さしすせそ sa shi su se so', 'ざじずぜぞ za ji zu ze zo', 'たちつてと ta chi tsu te to',
  'だぢづでど da di du de do', 'なにぬねの na ni nu ne no', 'はひふへほ ha hi fu he ho',
  'ばびぶべぼ ba bi bu be bo', 'ぱぴぷぺぽ pa pi pu pe po', 'まみむめも ma mi mu me mo',
  'やゆよ ya yu yo', 'らりるれろ ra ri ru re ro', 'わゐゑを wa wyi wye wo', 'ゔ vu', 'ー -',
]) {
  const [kana, ...keys] = line.split(' ');
  Array.from(kana).forEach((letter, i) => addSpelling(letter, keys[i]));
}

// 同じかなを別の綴りでも打てるようにする組み合わせ。
for (const line of [
  'ち ti', 'し si ci', 'つ tu', 'じ zi', 'ふ hu', 'か ca', 'く cu qu', 'こ co', 'せ ce',
  'い yi', 'う wu whu', 'いぇ ye', 'うぃ wi', 'うぇ we', 'ふゅ hwyu',
  "てぃ t'i", "でぃ d'i", "てゅ t'yu", "でゅ d'yu", "とぅ t'u", "どぅ d'u",
  'しゃ sha', 'しゅ shu', 'しぇ she', 'しょ sho', 'ちゃ cha', 'ちゅ chu', 'ちぇ che', 'ちょ cho',
  'じゃ ja', 'じゅ ju', 'じぇ je', 'じょ jo', 'ふぁ fa', 'ふぃ fi', 'ふぇ fe', 'ふぉ fo',
  'つぁ tsa', 'つぃ tsi', 'つぇ tse', 'つぉ tso', 'くぁ qa', 'くぃ qi', 'くぇ qe', 'くぉ qo',
  'っ xtu ltu xtsu ltsu', 'ん nn n\' xn',
]) {
  const [kana, ...keys] = line.split(' ');
  addSpelling(kana, ...keys);
}

// 小さい文字（ぁ ゃ っ など）は、前に x か l を付けて単独で打てます。
const smallKanaSuffixes = ['a', 'i', 'u', 'e', 'o', 'ya', 'yu', 'yo', 'wa', 'ka', 'ke'];
for (const [i, kana] of Array.from('ぁぃぅぇぉゃゅょゎゕゖ').entries()) {
  addSpelling(kana, 'x' + smallKanaSuffixes[i], 'l' + smallKanaSuffixes[i]);
}
addSpelling('ぃ', 'xyi', 'lyi');
addSpelling('ぇ', 'xye', 'lye');

// 「きゃ」などの拗音（小さいヤ行が付く音）を、接頭辞 + 母音の組み合わせで作ります。
for (const line of [
  'き ky', 'ぎ gy', 'し sy', 'じ zy jy', 'ち ty cy', 'ぢ dy', 'に ny', 'ひ hy',
  'び by', 'ぴ py', 'み my', 'り ry', 'ふ fy', 'ゔ vy', 'て th', 'で dh', 'く qy',
  'く kw qw', 'ぐ gw', 'す sw', 'ず zw', 'と tw', 'ど dw', 'う wh', 'ふ hw', 'ゔ v',
]) {
  const [base, ...prefixes] = line.split(' ');
  for (const prefix of prefixes) {
    const isSmallYa = prefix.endsWith('y') || ['th', 'dh'].includes(prefix);
    const small = isSmallYa ? 'ゃぃゅぇょ' : 'ぁぃぅぇぉ';
    Array.from(small).forEach((kana, i) => {
      const keys = prefix + 'aiueo'[i];
      if (!['vu', 'whu'].includes(keys)) addSpelling(base + kana, keys);
    });
  }
}

/** 「ん」の直後に来ると、n 1文字では確定できないかな。 */
const kanaAfterN = /^[あいうえおやゆよ]/;

/** 促音（っ）のあとに続けられる子音。 */
const consonant = /^[bcdfghjklmpqrstvwxyz]/;

/**
 * 読み（かな）を、入力判定できる形に変換します。
 *
 * 戻り値の `match` は「今の入力が正しいか」を調べる関数です。
 * 正しければ残りのガイドを返し、間違っていれば null を返します。
 */
export function compileReading(reading: string) {
  // JSON の空白は編集用の区切りなので、判定の前に取り除きます。
  /** 空白を取り除いた読み。判定はこの文字列で行います。 */
  const kana = reading.replace(/\s+/gu, '');
  /** かなの各位置から打てる綴りの一覧。 */
  const edges: Edge[][] = Array.from({ length: kana.length + 1 }, () => []);
  /** かなの各位置からのお手本（ガイド）。 */
  const guide: GuidePart[][] = Array.from({ length: kana.length + 1 }, () => []);

  // 後ろから順に「この位置から打てる綴り」を積み上げていきます。
  for (let i = kana.length - 1; i >= 0; i--) {
    addEdgesAt(kana, i, edges);
    const choices = edges[i];
    if (!choices.length) throw new Error('未登録の読み: ' + kana[i]);
    // 最初の候補をガイド（お手本）として使います。
    const first = choices[0];
    guide[i] = [{ keys: first.keys, kana: kana.slice(i, first.end) }, ...guide[first.end]];
  }

  return function match(input: string): GuidePart[] | null {
    return searchPath(kana, edges, guide, input);
  };
}

/** かなの i 文字目から打てる綴りを edges に追加します。 */
function addEdgesAt(kana: string, i: number, edges: Edge[][]) {
  const choices = edges[i];

  if (kana[i] === 'っ') {
    for (const next of edges[i + 1]) {
      // 次の綴りまで結び付けることで、「っか」に ksa は通らないようにします。
      if (consonant.test(next.keys)) choices.push({ keys: next.keys[0] + next.keys, end: next.end });
      if (next.keys.startsWith('ch')) choices.push({ keys: 't' + next.keys, end: next.end });
    }
  }

  // 母音・ヤ行の前は n 単独で「ん」を確定させません。語末では n も受け付けます。
  const afterN = kana.slice(i + 1);
  if (kana[i] === 'ん' && !kanaAfterN.test(afterN)) choices.push({ keys: 'n', end: i + 1 });

  for (const size of [2, 1]) {
    const end = i + size;
    if (end > kana.length) continue;
    for (const keys of spelling.get(kana.slice(i, end)) ?? []) choices.push({ keys, end });
  }
}

/**
 * 入力に合う道筋を探します。
 * 途中まで合っている入力（例：「s」だけ）でも、ガイドを返して続きを表示します。
 */
function searchPath(kana: string, edges: Edge[][], guide: GuidePart[][], input: string) {
  // 同じ場所を何度も調べないように、失敗した位置を覚えておきます。
  const failed = new Set<string>();

  function visit(i: number, offset: number): GuidePart[] | null {
    if (offset === input.length) return guide[i];

    const state = i + ':' + offset;
    if (failed.has(state)) return null;

    const found = findStep(i, offset);
    if (found) return found;

    failed.add(state);
    return null;
  }

  /** i 文字目から先の候補を順に試し、入力と合うものを1つ返します。 */
  function findStep(i: number, offset: number): GuidePart[] | null {
    const rest = input.slice(offset);

    for (const { keys, end } of edges[i]) {
      // 入力が候補より先まで進んでいる：この候補で確定して先へ進みます。
      if (rest.startsWith(keys)) {
        const tail = visit(end, offset + keys.length);
        if (tail) return [{ keys, kana: kana.slice(i, end) }, ...tail];
        continue;
      }
      // 入力途中：ここまでのガイドを返して、次の打鍵を待ちます。
      if (keys.startsWith(rest)) return [{ keys, kana: kana.slice(i, end) }, ...guide[end]];
    }
    return null;
  }

  return visit(0, 0);
}

/**
 * 打ち終わったかなの数を数えます。
 * 「ち」を chi でも ti でも打てるため、文字数ではなくキー数から計算します。
 */
export function completedKana(parts: GuidePart[], typedLength: number) {
  /** 打ち終わったかなの数。 */
  let count = 0;
  /** まだ数えていないキー数。 */
  let remaining = typedLength;
  for (const part of parts) {
    if (remaining < part.keys.length) break;
    remaining -= part.keys.length;
    count += part.kana.length;
  }
  return count;
}
