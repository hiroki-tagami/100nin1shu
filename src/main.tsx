/// <reference types="vite/client" />
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import './style.css';
import './lane.css';

// 表示する本文と、スペースを含む入力用の読みは JSON で管理する。
import poems from './poems.json';
import ruby from './poem-ruby.json';

const rankingEndpoint = import.meta.env.VITE_RANKING_API_URL || '/api/rankings';

// 各かなの先頭の綴りをガイドに使い、同じかなに対応する別の綴りも受け付ける。
const spelling = new Map<string, string[]>();
function add(kana: string, ...keys: string[]) {
  spelling.set(kana, [...(spelling.get(kana) ?? []), ...keys]);
}
for (const line of [
  'あいうえお a i u e o', 'かきくけこ ka ki ku ke ko', 'がぎぐげご ga gi gu ge go',
  'さしすせそ sa shi su se so', 'ざじずぜぞ za ji zu ze zo', 'たちつてと ta chi tsu te to',
  'だぢづでど da di du de do', 'なにぬねの na ni nu ne no', 'はひふへほ ha hi fu he ho',
  'ばびぶべぼ ba bi bu be bo', 'ぱぴぷぺぽ pa pi pu pe po', 'まみむめも ma mi mu me mo',
  'やゆよ ya yu yo', 'らりるれろ ra ri ru re ro', 'わゐゑを wa wyi wye wo', 'ゔ vu', 'ー -',
]) {
  const [kana, ...keys] = line.split(' ');
  Array.from(kana).forEach((letter, i) => add(letter, keys[i]));
}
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
  add(kana, ...keys);
}
for (const [i, kana] of Array.from('ぁぃぅぇぉゃゅょゎゕゖ').entries()) {
  const suffix = ['a','i','u','e','o','ya','yu','yo','wa','ka','ke'][i];
  add(kana, 'x' + suffix, 'l' + suffix);
}
add('ぃ', 'xyi', 'lyi');
add('ぇ', 'xye', 'lye');
for (const line of [
  'き ky', 'ぎ gy', 'し sy', 'じ zy jy', 'ち ty cy', 'ぢ dy', 'に ny', 'ひ hy',
  'び by', 'ぴ py', 'み my', 'り ry', 'ふ fy', 'ゔ vy', 'て th', 'で dh', 'く qy',
  'く kw qw', 'ぐ gw', 'す sw', 'ず zw', 'と tw', 'ど dw', 'う wh', 'ふ hw', 'ゔ v',
]) {
  const [base, ...prefixes] = line.split(' ');
  for (const prefix of prefixes) {
    const small = prefix.endsWith('y') || ['th', 'dh'].includes(prefix) ? 'ゃぃゅぇょ' : 'ぁぃぅぇぉ';
    Array.from(small).forEach((kana, i) => {
      const key = prefix + 'aiueo'[i];
      if (!['vu', 'whu'].includes(key)) add(base + kana, key);
    });
  }
}

type GuidePart = { keys: string; kana: string };
type Edge = { keys: string; end: number };

// かな位置ごとに候補を持つ。歌全体の綴りの組み合わせを列挙する必要はない。
function compileReading(reading: string) {
  // JSON の空白は編集用の区切り。ガイドと判定は同じ連続した読みから作る。
  const kana = reading.replace(/\s+/gu, '');
  const edges: Edge[][] = Array.from({ length: kana.length + 1 }, () => []);
  // ガイドとよみがなを同じ経路から生成し、別綴りでも位置を一致させる。
  const guide: GuidePart[][] = Array.from({ length: kana.length + 1 }, () => []);
  for (let i = kana.length - 1; i >= 0; i--) {
    const choices = edges[i];
    if (kana[i] === 'っ') {
      for (const next of edges[i + 1]) {
        // 次の綴りまで結び付けることで、例として「っか」に ksa は通らない。
        if (/^[bcdfghjklmpqrstvwxyz]/.test(next.keys))
          choices.push({ keys: next.keys[0] + next.keys, end: next.end });
        if (next.keys.startsWith('ch')) choices.push({ keys: 't' + next.keys, end: next.end });
      }
    }
    // 母音・ヤ行の前は n 単独で「ん」を確定させない。語末では従来の n も受理する。
    if (kana[i] === 'ん' && !/^[あいうえおやゆよ]/.test(kana.slice(i + 1)))
      choices.push({ keys: 'n', end: i + 1 });
    for (const size of [2, 1]) {
      const end = i + size;
      if (end > kana.length) continue;
      for (const keys of spelling.get(kana.slice(i, end)) ?? []) choices.push({ keys, end });
    }
    if (!choices.length) throw new Error('未登録の読み: ' + kana[i]);
    const first = choices[0];
    guide[i] = [{ keys: first.keys, kana: kana.slice(i, first.end) }, ...guide[first.end]];
  }

  // 現在の入力に合う経路を探す。共通の接頭辞は、次の打鍵で再び選び直せる。
  return function match(input: string): GuidePart[] | null {
    const failed = new Set<string>();
    function visit(i: number, offset: number): GuidePart[] | null {
      if (offset === input.length) return guide[i];
      const state = i + ':' + offset;
      if (failed.has(state)) return null;
      const tail = input.slice(offset);
      for (const { keys, end } of edges[i]) {
        if (tail.startsWith(keys)) {
          const rest = visit(end, offset + keys.length);
          if (rest !== null) return [{ keys, kana: kana.slice(i, end) }, ...rest];
        } else if (keys.startsWith(tail)) {
          return [{ keys, kana: kana.slice(i, end) }, ...guide[end]];
        }
      }
      failed.add(state);
      return null;
    }
    return visit(0, 0);
  };
}

type PoemUnit = { text: string; start: number; end: number };
const readingsByText: Record<string, string[]> = ruby;
const longestEntry = Math.max(...Object.keys(readingsByText).map(text => text.length));

// 札の表記と JSON の読みを最後まで照合する。同じ漢字の読み分けや歴史的仮名遣いも扱う。
function alignPoem(upper: string, lower: string, reading: string) {
  const text = upper + '\n' + lower;
  const kana = reading.replace(/\s+/gu, '');
  const failed = new Set<string>();
  function visit(i: number, offset: number): PoemUnit[] | null {
    if (i === text.length) return offset === kana.length ? [] : null;
    const state = i + ':' + offset;
    if (failed.has(state)) return null;
    for (let size = Math.min(longestEntry, text.length - i); size >= 1; size--) {
      const label = text.slice(i, i + size);
      const readings = readingsByText[label] ?? [];
      const literal = /^[ぁ-ゖー]$/u.test(label) ? [label] : [];
      const options = /^\s$/u.test(label) ? [''] : [...literal, ...readings];
      for (const candidate of options) {
        if (!kana.startsWith(candidate, offset)) continue;
        const end = offset + candidate.length;
        const tail = visit(i + size, end);
        if (tail) return [{ text: label, start: offset, end }, ...tail];
      }
    }
    failed.add(state);
    return null;
  }
  const units = visit(0, 0);
  if (!units) return null;
  const split = units.findIndex(unit => unit.text === '\n');
  return [units.slice(0, split), units.slice(split + 1)];
}

// 「ち」は chi でも ti でも、最後の i が入った時点で一文字ぶん進める。
function completedKana(parts: GuidePart[], typedLength: number) {
  let count = 0;
  for (const part of parts) {
    if (typedLength < part.keys.length) break;
    typedLength -= part.keys.length;
    count += part.kana.length;
  }
  return count;
}

function PoemLine({ units, position, reading }: { units: PoemUnit[]; position: number; reading: string }) {
  return <>{units.map(({ text, start, end }, i) => {
    if (start === end) return text;
    const current = start <= position && position < end;
    const style = current ? 'verse-current' : end <= position ? 'verse-done' : undefined;
    // 本文と同じかな範囲からルビを取るので、別のローマ字綴りでも位置がずれない。
    return <ruby key={i} className={style} aria-current={current ? 'step' : undefined}>
      {text}<rt>{reading.slice(start, end)}</rt>
    </ruby>;
  })}</>;
}

type RecordRow = {
  id?: string; name: string; score: number; completed: number; time: number; date: number;
  competition?: string; mode?: string; setting?: number; mistakes?: number; correct?: number;
  // 速度を保存する前のランキングには、この2項目がない。
  peakKpm?: number; averageKpm?: number;
};
const storeKey = 'uta-typing-ranking-v1';
// 打鍵のたびに短く減衰する音を作る。音源ファイルの読み込みは不要。
function playKeySound(context: AudioContext, miss: boolean) {
  if (context.state !== 'running') return;
  const start = context.currentTime;
  const length = miss ? 0.14 : 0.027;
  const oscillator = context.createOscillator();
  const gain = context.createGain();
  oscillator.type = miss ? 'square' : 'triangle';
  oscillator.frequency.setValueAtTime(miss ? 275 : 980, start);
  // ミスは二段に下がる短いブザー。正打の軽いクリックと聞き分けられるようにする。
  if (miss) oscillator.frequency.setValueAtTime(185, start + 0.065);
  oscillator.frequency.exponentialRampToValueAtTime(miss ? 105 : 310, start + length);
  gain.gain.setValueAtTime(0, start);
  gain.gain.linearRampToValueAtTime(miss ? 0.038 : 0.055, start + 0.002);
  if (miss) gain.gain.setValueAtTime(0.032, start + 0.085);
  gain.gain.exponentialRampToValueAtTime(0.0001, start + length);
  oscillator.connect(gain);
  gain.connect(context.destination);
  oscillator.onended = () => {
    oscillator.disconnect();
    gain.disconnect();
  };
  oscillator.start(start);
  oscillator.stop(start + length);
}

// 時間延長の合図。短い立ち上がりと長めの余韻で、打鍵音と区別する。
function playTimeBonusSound(context: AudioContext) {
  if (context.state !== 'running') return;
  const start = context.currentTime;
  const tone = context.createOscillator();
  const gain = context.createGain();
  tone.type = 'sine';
  tone.frequency.setValueAtTime(880, start);
  tone.frequency.setValueAtTime(1320, start + 0.075);
  gain.gain.setValueAtTime(0.0001, start);
  gain.gain.exponentialRampToValueAtTime(0.10, start + 0.012);
  gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.48);
  tone.connect(gain);
  gain.connect(context.destination);
  tone.onended = () => { tone.disconnect(); gain.disconnect(); };
  tone.start(start);
  tone.stop(start + 0.5);
}

function formatElapsed(seconds: number) {
  const whole = Math.floor(seconds);
  return Math.floor(whole / 60) + ':' + String(whole % 60).padStart(2, '0');
}

// このゲーム用の8小節。1ステップは8分音符で、空欄は余韻を残す休符。
function startKotoLoop(context: AudioContext) {
  const phrases = [
    [69, 0, 76, 0, 0, 71, 74, 0], [0, 69, 0, 64, 66, 0, 0, 0],
    [71, 74, 0, 0, 78, 0, 76, 0], [0, 0, 69, 0, 71, 66, 0, 0],
    [74, 0, 0, 69, 0, 76, 78, 0], [0, 71, 74, 0, 0, 66, 0, 0],
    [69, 0, 76, 78, 0, 0, 74, 0], [71, 0, 0, 66, 0, 64, 0, 0],
  ];
  const bass = [50, 54, 55, 52, 50, 55, 54, 52];
  const bus = context.createGain();
  bus.gain.value = 0.19;
  bus.connect(context.destination);
  const stepTime = 60 / 88 / 2;
  let step = 0;
  let nextTime = context.currentTime + 0.05;

  function pluck(note: number, at: number, strength: number) {
    const hz = 440 * 2 ** ((note - 69) / 12);
    // 基音を長めに、上の倍音を短く減衰させて撥弦の響きを作る。
    for (const [ratio, level, decay] of [[1, 1, 1.1], [2, 0.38, 0.44], [3, 0.2, 0.23]]) {
      const tone = context.createOscillator();
      const envelope = context.createGain();
      tone.frequency.value = hz * ratio;
      envelope.gain.setValueAtTime(0.00001, at);
      envelope.gain.linearRampToValueAtTime(strength * level, at + 0.009);
      envelope.gain.exponentialRampToValueAtTime(0.00001, at + decay);
      tone.connect(envelope);
      envelope.connect(bus);
      tone.onended = () => { tone.disconnect(); envelope.disconnect(); };
      tone.start(at);
      tone.stop(at + decay + 0.01);
    }
  }
  function schedule() {
    const now = context.currentTime;
    if (context.state !== 'running') return;
    // タブ復帰時に過ぎた音をまとめて再生しない。
    if (nextTime < now) nextTime = now + 0.02;
    while (nextTime < now + 0.15) {
      const bar = Math.floor(step / 8);
      const beat = step % 8;
      if (beat === 0) pluck(bass[bar], nextTime, 0.07);
      const note = phrases[bar][beat];
      if (note) pluck(note, nextTime, 0.12);
      nextTime += stepTime;
      step = (step + 1) % 64;
    }
  }
  schedule();
  const timer = window.setInterval(schedule, 60);
  return () => {
    window.clearInterval(timer);
    bus.gain.setTargetAtTime(0, context.currentTime, 0.009);
    window.setTimeout(() => bus.disconnect(), 70);
  };
}

function ReadingLane({ parts, typed, showMiss }: { parts: GuidePart[]; typed: string; showMiss: boolean }) {
  const keys = parts.map(part => part.keys).join('');
  return <div className={showMiss ? 'reading-lane has-miss' : 'reading-lane'} role="group" aria-label={keys}>
    {showMiss && <span className="miss-badge">ミス</span>}
    <div className="lane-enter" aria-hidden="true">
      <div className="lane-strip" style={{ transform: `translateX(-${typed.length}ch)` }}>
        {Array.from(keys, (key, i) => {
          const state = i < typed.length ? 'past' : i === typed.length ? 'next' : 'ahead';
          return <span key={i} className={'glyph lane-' + state}>{key}</span>;
        })}
      </div>
    </div>
  </div>;
}

// Fisher–Yates で山札を一度だけ作り、各問では先頭から順番に消費する。
function shufflePoems(source: typeof poems, previousNo?: number) {
  const deck = [...source];
  for (let i = deck.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [deck[i], deck[j]] = [deck[j], deck[i]];
  }
  if (deck.length > 1 && deck[0].no === previousNo) [deck[0], deck[1]] = [deck[1], deck[0]];
  return deck;
}

// Commons で権利表示を確認した100枚の配信ディレクトリ（札番号順）。
// ファイル名の MD5 の先頭2桁。画像本体を直接取得し、出典リンクには Commons のページを使う。
const cardDirectories = [
  '04 95 f6 37 cd fe 46 d0 94 29 7e b4 85 94 05 8b 2c c6 85 97',
  '3b 11 e4 01 d2 b4 7b af cf 8a ce a6 ef f6 32 f7 c5 a5 7b 7b',
  '61 54 2a 2c 40 5a 0f 97 b8 85 48 08 02 a0 31 99 13 71 0f ae',
  'fb d7 be 25 51 26 93 0e d9 75 1b 2b a2 00 55 da e2 bf 1d f9',
  'da f2 be 05 06 61 9f 4c b1 82 c3 d2 f2 2f a6 83 cb 00 8c ff',
].join(' ').split(' ');

function cardArtwork(no: number) {
  const directory = cardDirectories[no - 1];
  if (!directory) return null;
  const file = 'Hyakuninisshu_' + String(no).padStart(3, '0') + '.jpg';
  const commons = 'https://commons.wikimedia.org/wiki/';
  return {
    src: `https://upload.wikimedia.org/wikipedia/commons/${directory[0]}/${directory}/${file}`,
    source: commons + 'File:' + file,
    fallback: commons + 'Special:FilePath/' + file,
  };
}

type CardArtwork = NonNullable<ReturnType<typeof cardArtwork>>;

async function decodeCard(response: Response) {
  if (!response.ok || !response.headers.get('content-type')?.startsWith('image/')) {
    throw new Error('読み札の画像を取得できませんでした');
  }
  const image = new Image();
  image.decoding = 'async';
  image.src = URL.createObjectURL(await response.blob());
  try {
    await image.decode();
    return image;
  } catch (error) {
    URL.revokeObjectURL(image.src);
    throw error;
  }
}

async function loadCardImage(artwork: CardArtwork) {
  try {
    const cache = await window.caches.open('hyakunin-typing-poet-cards-v1');
    const saved = await cache.match(artwork.src);
    if (saved) {
      try {
        return await decodeCard(saved);
      } catch {
        // 壊れた保存データは破棄して、同じ札を取り直す。
        await cache.delete(artwork.src);
      }
    }
    const response = await fetch(artwork.src, { credentials: 'omit' });
    const copy = response.clone();
    const image = await decodeCard(response);
    // 容量不足でも今回の表示はできる。保存の完了を札の表示条件にしない。
    void cache.put(artwork.src, copy).catch(() => {});
    return image;
  } catch {
    const image = new Image();
    image.decoding = 'async';
    image.src = artwork.fallback;
    image.decode?.().catch(() => {});
    return image;
  }
}

// 先読みと表示が重なったら、通信もデコード済みの画像も共有する。
const activeCardImages = new Map<string, { users: number; ready: Promise<HTMLImageElement> }>();
function acquireCardImage(artwork: CardArtwork) {
  const key = artwork.src;
  const entry = activeCardImages.get(key) ?? { users: 0, ready: loadCardImage(artwork) };
  activeCardImages.set(key, entry);
  entry.users++;
  return {
    ready: entry.ready,
    release() {
      entry.users--;
      void entry.ready.then(image => {
        // 先読みから表示へ移る同じ描画周期内の引き継ぎを待ってから解放する。
        if (entry.users || activeCardImages.get(key) !== entry) return;
        activeCardImages.delete(key);
        if (image.src.startsWith('blob:')) URL.revokeObjectURL(image.src);
      });
    },
  };
}

function PoetCard({ poem }: { poem: (typeof poems)[number] }) {
  const [failed, setFailed] = useState(false);
  const [src, setSrc] = useState<string>();
  const artwork = useMemo(() => cardArtwork(poem.no), [poem.no]);
  useEffect(() => {
    if (!artwork) return;
    const card = acquireCardImage(artwork);
    let visible = true;
    void card.ready.then(image => { if (visible) setSrc(image.src); });
    return () => { visible = false; card.release(); };
  }, [artwork]);
  const number = String(poem.no).padStart(3, '0');
  return <figure className="poet-card">
    {artwork && <a href={artwork.source} target="_blank" rel="noreferrer"
       aria-label={poem.poet + 'の読み札と権利情報を開く'}>
      {failed ? <span className="card-unavailable">読み札を見る ↗</span> :
        <img src={src} alt={poem.poet + 'の読み札'}
             width="87" height="120" decoding="async" onError={() => setFailed(true)} />}
    </a>}
    <figcaption>
      <strong>{poem.poet}</strong>
      <small>第 {number} 首</small>
      {artwork && <a className="image-credit" href={artwork.source} target="_blank" rel="noreferrer">
        Wikimedia Commons · パブリックドメイン ↗
      </a>}
    </figcaption>
  </figure>;
}

function typingMetrics(correct: number, misses: number, seconds: number) {
  const attempts = correct + misses;
  return {
    missRate: attempts ? (100 * misses / attempts).toFixed(1) : '0.0',
    kpm: seconds > 0 ? Math.round(correct * 60 / seconds) : 0,
    kps: seconds > 0 ? correct / seconds : 0,
  };
}

const speedWindowMs = 5000;
function windowKpm(count: number, runMs: number) {
  // 開始から5秒に満たない間は実際にプレイした時間を使う。
  const windowMs = Math.min(speedWindowMs, runMs);
  // 結果画面では分と秒をそれぞれの精度で表示するため、ここでは丸めない。
  return windowMs > 0 ? count * 60000 / windowMs : 0;
}

// 上下の境界は本文と読みの対応から求める。JSON の空白が単語単位でも扱える。
function upperLength(poem: (typeof poems)[number], lines: PoemUnit[][] | null) {
  if (lines?.[1]?.length) return lines[1][0].start;
  const phrases = poem.reading.trim().split(/\s+/u);
  if (phrases.length === 5) return phrases.slice(0, 3).join('').length;
  return null;
}

// 速度や打鍵数によらず、札を最後まで詠めば基本点。速度加点とノーミス加点は、この基本点を基準にする。
const levels = {
  upper: { label: '初級・上の句のみ', points: 100, kpmPerBonusSecond: 60, help: '上の句をガイドに沿って打とう。' },
  lower: { label: '初級・下の句のみ', points: 100, kpmPerBonusSecond: 60, help: '下の句をガイドに沿って打とう。' },
  full: { label: '中級・一首表示', points: 220, kpmPerBonusSecond: 80, help: '上下の句を一緒に見ながら、上の句から続けて打とう。' },
  split: { label: '上級・分割（上→下）', points: 280, kpmPerBonusSecond: 100, help: '上の句を打つと、札が下の句に切り替わります。' },
  recall: { label: '超級・下の句を暗唱', points: 360, kpmPerBonusSecond: 120, help: '上の句を打つと札の本文が消えます。下の句を思い出せないときはEnterで読みとローマ字を確認できます。' },
};
type VerseMode = keyof typeof levels;
const firstMode: VerseMode = 'upper';
const cardChoices: readonly number[] = [10, 25, 50, 75, 100];
const timeChoices: readonly number[] = [30, 60, 150, 300, 600];
const classicDurations = [30, 60, 90] as const;
const competitions = { hundred: '100首モード', target: '枚数指定タイムアタック', fixed: '固定時間チャレンジ' };
type Competition = keyof typeof competitions;
function wholeNumberUpTo(max: number) {
  return (value: unknown): value is number =>
    typeof value === 'number' && Number.isInteger(value) && value >= 1 && value <= max;
}

function raceTime(seconds: number) {
  const ms = Math.round(seconds * 1000);
  return formatElapsed(ms / 1000) + '.' + String(ms % 1000).padStart(3, '0');
}

// 項目ごとに保存し、別タブで変更したほかの設定まで上書きしない。
function useStoredSetting<T extends string | number | boolean>(
  field: string, initial: T, allowed: readonly T[] | ((value: unknown) => value is T),
): [T, (next: T) => void] {
  const key = 'uta-typing-settings-v1-' + field;
  const [value, setValue] = useState<T>(() => {
    try {
      const stored: unknown = JSON.parse(localStorage.getItem(key) ?? 'null');
      if (typeof allowed === 'function') return allowed(stored) ? stored : initial;
      return allowed.find(item => item === stored) ?? initial;
    } catch {
      return initial;
    }
  });
  function update(next: T) {
    setValue(next);
    try {
      localStorage.setItem(key, JSON.stringify(next));
    } catch {
      // 保存が制限されている環境でも、この画面には変更を反映する。
    }
  }
  return [value, update];
}

// これまでの上下を順に打つモードの記録は、従来の保存先から読み込む。
function rankingKey(mode: VerseMode) {
  return mode === 'split' ? storeKey : storeKey + '-' + mode;
}
function competitionKey(mode: VerseMode, competition: Competition, limit: number) {
  const unit = competition === 'target' ? '枚' : '秒';
  return rankingKey(mode) + '-' + competition + '-' + limit + unit;
}
function readRankings(key: string): RecordRow[] {
  try {
    const rows = JSON.parse(localStorage.getItem(key) || '[]');
    return Array.isArray(rows) ? rows : [];
  } catch {
    return [];
  }
}

async function rankingRequest(url: URL, init: RequestInit = {}): Promise<RecordRow[]> {
  const response = await fetch(url, { ...init, credentials: 'omit', cache: 'no-store', signal: AbortSignal.timeout(15000) });
  if (!response.ok) throw new Error('ランキングAPIに接続できません');
  const rows: unknown = await response.json();
  if (!Array.isArray(rows) || rows.some(row => !row || typeof row.name !== 'string' || typeof row.score !== 'number')) {
    throw new Error('ランキングの応答が不正です');
  }
  return rows;
}

function randomHex(bytes: number) {
  return Array.from(crypto.getRandomValues(new Uint8Array(bytes)), n => n.toString(16).padStart(2, '0')).join('');
}

const competitionMeta = {
  hundred: { short: '100首', unit: '秒', values: [30, 60, 90], icon: 'art-hundred' },
  target: { short: '枚数', unit: '枚', values: [10, 25, 50, 75, 100], icon: 'art-target' },
  fixed: { short: '固定時間', unit: '秒', values: [30, 60, 150, 300, 600], icon: 'art-fixed' },
} as const;
const modeMeta: Record<VerseMode, { short: string; icon: string }> = {
  upper: { short: '上の句', icon: 'picture-upper' },
  lower: { short: '下の句', icon: 'picture-lower' },
  full: { short: '一首', icon: 'picture-full' },
  split: { short: '分割', icon: 'picture-split' },
  recall: { short: '暗唱', icon: 'picture-recall' },
};

function formatModeLabel(row: RecordRow) {
  const comp = row.competition && competitionMeta[row.competition as Competition];
  const md = row.mode && modeMeta[row.mode as VerseMode];
  const setting = row.setting;
  if (!comp || !md) return '—';
  return `${comp.short}・${md.short}${setting != null ? '・' + setting + comp.unit : ''}`;
}
function formatMissRate(row: RecordRow) {
  const attempts = (row.correct ?? 0) + (row.mistakes ?? 0);
  if (!attempts) return '—';
  return ((row.mistakes ?? 0) * 100 / attempts).toFixed(1) + '%';
}

function SharedRanking({ filters }: { filters: RankingFilters }) {
  const [rows, setRows] = useState<RecordRow[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const { competition, mode, limit } = filters;
  useEffect(() => {
    let active = true;
    const url = new URL(rankingEndpoint, window.location.href);
    const params = new URLSearchParams({ view: 'global' });
    if (competition) params.set('competition', competition);
    if (mode) params.set('mode', mode);
    if (limit != null) params.set('limit', String(limit));
    url.search = params.toString();
    setRows(null);
    setFailed(false);
    rankingRequest(url).then(next => { if (active) setRows(next); })
      .catch(() => { if (active) setFailed(true); });
    return () => { active = false; };
  }, [competition, mode, limit, attempt]);
  if (failed) return <p role="status">ランキングを取得できませんでした。 <button onClick={() => setAttempt(n => n + 1)}>再読み込み</button></p>;
  return rows ? <RankingTable rows={rows} currentId={undefined} /> : <p role="status">ランキングを読み込み中…</p>;
}

// 時間制モードで、対象の句をノーミスで打ち切ったときの基本加算（秒）。
// 片句コースには「上下ともノーミス」の加算がない。上の句（平均34打）と下の句（平均29打）で、初級の完走目安をそろえる。
const halfBonusByMode = { upper: 16, lower: 12, split: 5, full: 5, recall: 3 } satisfies Record<VerseMode, number>;
const recallLowerBonus = { unaided: 10, hinted: 2 };
const timeBonusCeiling = 60;
const pointsPerExcessSecond = 10;
const cleanBonus = 3;
const maxSpeedSeconds = 3;
const maxStreakBonus = 3;
const speedBonusCapKpm = 250;
type Milestone = { title: string; seconds: number; points: number; speedPoints: number; speedSeconds: number; convertedPoints: number; id: number };

function cheer(text: string) {
  if (!window.speechSynthesis || !window.SpeechSynthesisUtterance) return;
  const speech = new SpeechSynthesisUtterance(text);
  speech.lang = 'ja-JP';
  speech.rate = 1.12;
  speech.volume = 0.8;
  // 新しい節目を優先し、前の掛け声をキューにためない。
  window.speechSynthesis.cancel();
  window.speechSynthesis.speak(speech);
}

function scoringHelp(mode: VerseMode, level: { points: number; kpmPerBonusSecond: number; help: string }, extendTime: boolean, timeRule: string, bothHalves: boolean) {
  const base = mode === 'recall'
    ? <>ヒントなしで下の句を詠めば <strong>{level.points}点</strong>、ヒントを見た場合は <strong>{levels.split.points}点</strong>。</>
    : <>1枚クリアで <strong>{level.points}点</strong>。</>;
  const clean = mode === 'recall'
    ? '上下の句ともにミスがなければ、それぞれ20%加点。'
    : `ノーミスならさらに${level.points / 5}点加点。`;
  const speed = <>入力速度でも加点。100正打/分で基本点の10%、最大25%まで。</>;
  return <>{base} {clean} {speed} {extendTime && <>{timeRule} 各句ノーミスなら{level.kpmPerBonusSecond}正打/分ごとに＋1秒（最大＋{maxSpeedSeconds}秒）。{bothHalves && `上下ともノーミスならさらに＋${cleanBonus}秒。`}連続ノーミスは2枚目から＋1秒ずつ（最大＋{maxStreakBonus}秒）。延長は残り{timeBonusCeiling}秒まで。超過1秒につき{pointsPerExcessSecond}点。</>}</>;
}

type Screen = 'home' | 'settings' | 'ready' | 'play' | 'result' | 'how' | 'ranking';

function HomeScreen({ startButton, openSettings, openRanking }: {
  startButton: React.Ref<HTMLButtonElement>;
  openSettings: () => void;
  openRanking: () => void;
}) {
  // 前回の札だけ候補から外す。トップ画面を開いたときに一度だけ抽選する。
  const [featured] = useState(() => {
    let previous = 0;
    try { previous = Number(sessionStorage.getItem('uta-featured-poem')); } catch { /* 保存不可でも抽選できる。 */ }
    const choices = poems.length > 1 ? poems.filter(poem => poem.no !== previous) : poems;
    return choices[Math.floor(Math.random() * choices.length)];
  });
  useEffect(() => {
    try { sessionStorage.setItem('uta-featured-poem', String(featured.no)); } catch { /* 表示はそのまま続ける。 */ }
  }, [featured]);
  const artwork = useMemo(() => cardArtwork(featured.no), [featured.no]);
  const [cardSrc, setCardSrc] = useState<string>();
  useEffect(() => {
    if (!artwork) return;
    const card = acquireCardImage(artwork);
    let visible = true;
    void card.ready.then(image => { if (visible) setCardSrc(image.src); });
    return () => { visible = false; card.release(); };
  }, [artwork]);
  return <section className="hero" id="top"><div className="hero-copy"><div className="eyebrow"><span className="eyebrow-line"/> 百人一首 × タイピング</div><h1>歌を詠み、<br/><em>指で競え。</em></h1><p>流れる札を追いかけて、上の句から下の句まで。<br/>一番多く詠めた人が、今日の歌麿。</p><div className="hero-buttons"><button className="primary" ref={startButton} onClick={openSettings} aria-keyshortcuts="Enter Space">挑戦をはじめる <span>↗</span></button><button className="text-link" onClick={openRanking}>ランキングを見る <span>→</span></button></div><div className="hero-note"><kbd>Enter</kbd> または <kbd>Space</kbd> で遊びの設定へ</div></div><div className="hero-art">{artwork && <img className="hero-card-bg" src={cardSrc} alt="" aria-hidden="true" />}<div className="sun"/><div className="vertical-poem">{[featured.upper, featured.lower].join(' ').split(/\s+/).map((phrase, i) => <React.Fragment key={i}>{i > 0 && <br/>}{phrase}</React.Fragment>)}</div><div className="card-annotation">No. {String(featured.no).padStart(3, '0')} <span>{featured.poet}</span></div><div className="hero-counter"><strong>{poems.length}</strong><small>首の名歌に挑む</small></div><div className="art-grain"/></div></section>;
}

type RankingFilters = { competition: Competition | ''; mode: VerseMode | ''; limit: number | null };

function RankingTable({ rows, currentId }: { rows: RecordRow[]; currentId?: string }) {
  const listRef = useRef<HTMLDivElement>(null);
  React.useLayoutEffect(() => {
    const list = listRef.current;
    const current = list?.querySelector<HTMLElement>('.rank-current');
    if (list && current) list.scrollTop = Math.max(0, current.offsetTop - (list.clientHeight - current.offsetHeight) / 2);
  }, [currentId]);
  return <div ref={listRef} className="rank-list rank-table" aria-live={currentId ? 'off' : 'polite'}>
    <div className="rank-thead" aria-hidden="true">
      <span>順位</span><span>名前</span><span>スコア</span><span>プレイモード</span><span>速度</span><span>ミス率</span>
    </div>
    {rows.length ? rows.slice(0, 100).map((row, i) =>
      <div className={'rank-row' + (currentId && row.id === currentId ? ' rank-current' : '')} key={row.id ?? row.date + '-' + i}>
        <span className={'rank-num' + (i === 0 ? ' gold' : '')}>{String(i + 1).padStart(2, '0')}</span>
        <strong>{row.name}{currentId && row.id === currentId && <small className="rank-you">今回</small>}</strong>
        <b>{row.score.toLocaleString()}<small> pt</small></b>
        <span className="rank-mode">{formatModeLabel(row)}</span>
        <span className="rank-detail">{row.averageKpm ?? row.peakKpm ?? '—'} <small>打/分</small></span>
        <span className="rank-detail">{formatMissRate(row)}</span>
      </div>) : <div className="empty-rank"><span>◇</span><p>この条件の記録はまだありません。</p></div>}
  </div>;
}

function RankingList({ rows, currentId }: {
  rows: RecordRow[]; currentId?: string;
}) {
  return <RankingTable rows={rows} currentId={currentId} />;
}

function FilterChips<T extends string>({ label, options, value, onChange }: {
  label: string; options: { value: T; label: string; icon: string }[]; value: T | ''; onChange: (value: T | '') => void;
}) {
  return <fieldset className="filter-chips"><legend>{label}</legend><div className="chip-row">{options.map(opt =>
    <label key={opt.value || 'all'} className="filter-chip">
      <input type="radio" name={label} value={opt.value} checked={value === opt.value} onChange={() => onChange(opt.value)} />
      <span className={opt.icon ? 'chip-body ' + opt.icon : 'chip-body'}>{opt.label}</span>
    </label>)}
  </div></fieldset>;
}

function SettingFilter({ competition, value, onChange }: { competition: Competition | ''; value: number | null; onChange: (value: number | null) => void }) {
  if (!competition) return null;
  const meta = competitionMeta[competition];
  return <fieldset className="filter-chips filter-setting"><legend>{meta.short}の設定</legend><div className="chip-row">{[
    { value: null, label: 'すべて', icon: '' },
    ...meta.values.map(v => ({ value: v, label: String(v) + meta.unit, icon: meta.icon })),
  ].map(opt =>
    <label key={String(opt.value)} className="filter-chip setting-chip">
      <input type="radio" name="limit" value={opt.value ?? 'all'} checked={value === opt.value} onChange={() => onChange(opt.value)} />
      <span className={opt.icon ? 'chip-body ' + opt.icon : 'chip-body'}>
        {opt.icon && <span className="chip-icon" aria-hidden="true"><i /></span>}
        <span className="chip-label">{opt.label}</span>
      </span>
    </label>)}
  </div></fieldset>;
}

// ランキングの閲覧条件はこの画面だけで持つ。プレイ設定や過去の記録は書き換えない。
function RankingScreen({ initialCompetition, initialMode, initialCards, initialSeconds }: {
  initialCompetition: Competition; initialMode: VerseMode; initialCards: number; initialSeconds: number;
}) {
  const [archive, setArchive] = useState(false);
  const [filters, setFilters] = useState<RankingFilters>({
    competition: '',
    mode: '',
    limit: null,
  });
  const [localFilters, setLocalFilters] = useState<{ competition: Competition; mode: VerseMode; limit: number }>({ competition: initialCompetition, mode: initialMode, limit: initialCards });
  void initialSeconds;

  const competitionOptions: { value: Competition | ''; label: string; icon: string }[] = [
    { value: '', label: 'すべて', icon: '' },
    ...(['hundred','target','fixed'] as Competition[]).map(c => ({ value: c, label: competitionMeta[c].short, icon: competitionMeta[c].icon })),
  ];
  const modeOptions: { value: VerseMode | ''; label: string; icon: string }[] = [
    { value: '', label: 'すべて', icon: '' },
    ...(['upper','lower','full','split','recall'] as VerseMode[]).map(m => ({ value: m, label: modeMeta[m].short, icon: modeMeta[m].icon })),
  ];

  if (archive) {
    const { competition, mode, limit } = localFilters;
    const classic = competition === 'hundred';
    const target = competition === 'target';
    const unit = target ? '枚' : '秒';
    const max = target ? poems.length : 3600;
    const recordedLimits = useMemo(() => {
      if (classic) return [];
      const values: number[] = [];
      const prefix = rankingKey(mode) + '-' + competition + '-';
      try {
        for (let i = 0; i < localStorage.length; i++) {
          const key = localStorage.key(i);
          if (!key?.startsWith(prefix) || !key.endsWith(unit)) continue;
          const value = Number(key.slice(prefix.length, -unit.length));
          if (wholeNumberUpTo(max)(value) && readRankings(key).length) values.push(value);
        }
      } catch { /* 保存が制限されている環境でもプリセットを選べる。 */ }
      return values.sort((a, b) => a - b);
    }, [classic, mode, competition, unit, max]);
    const presets = target ? cardChoices : timeChoices;
    const pastLimits = recordedLimits.filter(value => !presets.includes(value));
    const selected = presets.includes(limit) || pastLimits.includes(limit) ? limit : presets[0];
    const rows = readRankings(competitionKey(mode, competition, selected));
    return <article id="ranking" className="ranking-card">
      <div className="ranking-heading"><div><span className="section-label">TOP PLAYERS</span><h2>ランキング</h2></div><span className="ranking-icon" aria-hidden="true">♛</span></div>
      <div className="rank-filters">
        <label className="archive-toggle">保存先<select value="old" onChange={e => setArchive(e.target.value === 'old')}>
          <option value="shared">みんなの記録</option><option value="old">この端末の以前の記録</option>
        </select></label>
        <FilterChips label="競技" options={competitionOptions} value={competition} onChange={v => setLocalFilters(f => ({ ...f, competition: v || initialCompetition, limit: v === 'hundred' ? 60 : f.limit }))} />
        <FilterChips label="難易度" options={modeOptions} value={mode} onChange={v => setLocalFilters(f => ({ ...f, mode: v || initialMode }))} />
        {competition !== 'hundred' && <label>設定<select value={selected} onChange={e => setLocalFilters(f => ({ ...f, limit: Number(e.target.value) }))}>
          {presets.map(value => <option key={value} value={value}>{value}{unit}</option>)}
          {pastLimits.map(value => <option key={value} value={value}>{value}{unit}（記録あり）</option>)}
        </select></label>}
      </div>
      <RankingList rows={rows} />
      <div className="ranking-foot"><span>この端末の以前の記録</span><span>TOP 10</span></div>
    </article>;
  }

  return <article id="ranking" className="ranking-card">
    <div className="ranking-heading"><div><span className="section-label">TOP PLAYERS</span><h2>総合ランキング</h2></div><span className="ranking-icon" aria-hidden="true">♛</span></div>
    <div className="rank-filters global-filters">
      <label className="archive-toggle">保存先<select value="shared" onChange={e => setArchive(e.target.value === 'old')}>
        <option value="shared">みんなの記録</option><option value="old">この端末の以前の記録</option>
      </select></label>
      <FilterChips label="競技" options={competitionOptions} value={filters.competition} onChange={v => setFilters(f => ({ ...f, competition: v as Competition, limit: v ? f.limit : null }))} />
      <FilterChips label="難易度" options={modeOptions} value={filters.mode} onChange={v => setFilters(f => ({ ...f, mode: v as VerseMode }))} />
      <SettingFilter competition={filters.competition} value={filters.limit} onChange={v => setFilters(f => ({ ...f, limit: v }))} />
    </div>
    <SharedRanking filters={filters} />
    <div className="ranking-foot"><span>みんなの記録</span><span>TOP 100</span></div>
  </article>;
}

function App() {
  const audioRef = useRef<AudioContext | null>(null);
  const [soundOn, setSoundOn] = useStoredSetting('soundOn', true, [true, false]);
  function enableAudio() {
    // ブラウザーが音声を許可するユーザー操作（開始または音ボタン）で準備する。
    if (typeof AudioContext === 'undefined') return;
    try {
      const context = audioRef.current ?? new AudioContext();
      audioRef.current = context;
      if (context.state !== 'running') void context.resume().catch(() => {});
    } catch {
      // 音声デバイスを利用できない場合も入力を続けられる。
    }
  }
  useEffect(() => () => { void audioRef.current?.close().catch(() => {}); }, []);
  function toggleSound() {
    if (!soundOn) enableAudio();
    setSoundOn(!soundOn);
  }
  // 表示画面をゲーム状態の基準にする。プレイ画面を離れるとタイマーとキー入力も解除される。
  const [screen, setScreen] = useState<Screen>('home');
  const playing = screen === 'play';
  const finished = screen === 'result';
  const screenRoot = useRef<HTMLElement>(null);
  React.useLayoutEffect(() => {
    window.scrollTo?.(0, 0);
    if (screen === 'settings') {
      // 前回の競技札にフォーカスして、入った直後から矢印で選べるようにする。
      screenRoot.current?.querySelector<HTMLInputElement>('input[name="competition"]:checked')?.focus({ preventScroll: true });
    } else if (screen !== 'play') screenRoot.current?.focus({ preventScroll: true });
  }, [screen]);
  const [bgmOn, setBgmOn] = useStoredSetting('bgmOn', true, [true, false]);
  function toggleMusic() {
    if (!bgmOn) enableAudio();
    setBgmOn(!bgmOn);
  }
  useEffect(() => {
    const context = audioRef.current;
    if (playing && bgmOn && context) return startKotoLoop(context);
  }, [playing, bgmOn]);
  const [voiceOn, setVoiceOn] = useStoredSetting('voiceOn', true, [true, false]);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [streak, setStreak] = useState(0);
  const [mode, setMode] = useStoredSetting<VerseMode>('mode', firstMode, Object.keys(levels) as VerseMode[]);
  const [hintShown, setHintShown] = useState(false);
  const [splitHalf, setSplitHalf] = useState<0 | 1>(0);
  const split = mode === 'split';
  const bothHalves = split || mode === 'full' || mode === 'recall';
  const half = bothHalves ? splitHalf : mode === 'lower' ? 1 : 0;
  const level = levels[mode];
  const halfBonus = halfBonusByMode[mode];
  const timeRule = mode === 'recall'
    ? `各句ノーミスで、上の句は＋${halfBonus}秒。下の句は暗唱で＋${recallLowerBonus.unaided}秒、ヒント使用で＋${recallLowerBonus.hinted}秒。`
    : `各句ノーミスで＋${halfBonus}秒。`;
  const [milestone, setMilestone] = useState<Milestone | null>(null);
  const bonusId = useRef(0);
  const deadline = useRef(0);
  const missedThisPoem = useRef(false);
  const missedThisHalf = useRef(false);
  useEffect(() => () => window.speechSynthesis?.cancel(), []);
  useEffect(() => {
    if (!milestone) return;
    const timer = window.setTimeout(() => setMilestone(null), 1600);
    return () => window.clearTimeout(timer);
  }, [milestone]);
  const [seconds, setSeconds] = useStoredSetting<number>('seconds', 60, [0, ...classicDurations]);
  const [competition, setCompetition] = useStoredSetting<Competition>('competition', 'hundred', Object.keys(competitions) as Competition[]);
  const [cardTarget, setCardTarget] = useStoredSetting<number>('cardTarget', 10, cardChoices);
  const [fixedSeconds, setFixedSeconds] = useStoredSetting<number>('fixedSeconds', 60, timeChoices);
  const classic = competition === 'hundred';
  const timeAttack = competition === 'target';
  const fixedTime = competition === 'fixed';
  const endless = classic && seconds === 0; // 従来の100首練習だけが採点対象外。
  const countdown = fixedTime || (classic && !endless);
  const extendTime = classic && !endless;
  const roundSeconds = fixedTime ? fixedSeconds : seconds;
  const deckSize = timeAttack ? cardTarget : poems.length;
  const condition = timeAttack ? cardTarget + '枚' : fixedTime ? fixedSeconds + '秒' : '';
  const matchLabel = competitions[competition] + (condition ? '・' + condition : '');
  // 開始時の持ち時間も保存先の条件に含め、ボーナスで延長した秒数とは区別する。
  const rankingLimit = timeAttack ? cardTarget : roundSeconds;
  const [left, setLeft] = useState(seconds);
  const [index, setIndex] = useState(0);
  const [typed, setTyped] = useState('');
  const [done, setDone] = useState(0);
  const [hintedCompletions, setHintedCompletions] = useState(0);
  const [mistakes, setMistakes] = useState(0);
  const [correctKeys, setCorrectKeys] = useState(0);
  const [showMiss, setShowMiss] = useState(false);
  const [liveSeconds, setLiveSeconds] = useState(0);
  const [score, setScore] = useState(0);
  const [name, setName] = useState(() => {
    try { return localStorage.getItem('uta-typing-name') ?? ''; } catch { return ''; }
  });
  const [submission, setSubmission] = useState(() => ({
    name: (() => { try { return localStorage.getItem('uta-typing-name')?.trim() || '名無し'; } catch { return '名無し'; } })(),
    revision: 0,
  }));
  const [rankings, setRankings] = useState<RecordRow[] | null>(null);
  const resultRow = useRef<(RecordRow & { token: string }) | null>(null);
  const [recordStatus, setRecordStatus] = useState('');
  const [saveFailed, setSaveFailed] = useState(false);
  const cardRef = useRef<HTMLDivElement>(null);
  const missShake = useRef<Animation | null>(null);
  const boardRef = useRef<HTMLDivElement>(null);
  const startButton = useRef<HTMLButtonElement>(null);
  const startedAt = useRef(0);
  const recentKeys = useRef<number[]>([]);
  const peakKpm = useRef(0);
  // 一首の計測は上→下の切り替えをまたぐ。札の読み取り、ミス、ヒントを見る時間も含める。
  const cardStartedAt = useRef(0);
  const halfStartedAt = useRef(0);
  const cardCorrectKeys = useRef(0);
  const elapsed = useRef(0);
  const [order, setOrder] = useState(poems);
  const followingDeck = useRef<typeof poems | null>(null);
  const current = order[Math.min(index, order.length - 1)];
  useEffect(() => {
    let upcoming = screen === 'ready' ? order[0] : playing ? order[index + 1] : undefined;
    if (playing && fixedTime && !upcoming) {
      // 最後の札を詠む間に次の山札を確定し、一巡した後も同じ先読み画像を使う。
      followingDeck.current ??= shufflePoems(poems, current.no);
      upcoming = followingDeck.current[0];
    }
    const artwork = upcoming && cardArtwork(upcoming.no);
    if (!artwork || typeof Image === 'undefined') return;
    const card = acquireCardImage(artwork);
    return card.release;
  }, [screen, playing, fixedTime, order, index, current.no]);
  const poemLines = useMemo(() => alignPoem(current.upper, current.lower, current.reading), [current]);
  const boundary = upperLength(current, poemLines);
  const reading = current.reading.replace(/\s+/gu, '');
  const offset = half === 1 && boundary !== null ? boundary : 0;
  const activeReading = half === 0 && boundary !== null ? reading.slice(0, boundary) : reading.slice(offset);
  const match = useMemo(() => compileReading(activeReading), [activeReading]);
  const guideParts = match(typed) ?? match('')!;
  const kanaPosition = offset + completedKana(guideParts, typed.length);
  const halfName = boundary === null ? '一首' : half === 0 ? '上の句' : '下の句';
  const verse = boundary === null ? current.upper + ' ' + current.lower : half === 0 ? current.upper : current.lower;
  const recallingLower = mode === 'recall' && half === 1;
  const hiddenGuide = mode === 'recall' && (boundary === null || (recallingLower && !hintShown));
  const visibleLines: (0 | 1)[] = mode === 'full' ? [0, 1] : recallingLower && !hintShown ? [] : [half];
  const guideLength = guideParts.reduce((total, part) => total + part.keys.length, 0);
  // 連続ミスのたびに表示時間を延ばし、次の正打ではすぐ通常表示に戻す。
  useEffect(() => {
    if (!playing || !showMiss) return;
    const timer = window.setTimeout(() => setShowMiss(false), 420);
    return () => window.clearTimeout(timer);
  }, [playing, showMiss, mistakes]);

  // 次の札やメニューに揺れを持ち越さない。
  React.useLayoutEffect(() => () => {
    missShake.current?.cancel();
    missShake.current = null;
  }, [current.no, playing]);

  function shakeCard() {
    missShake.current?.cancel();
    const card = cardRef.current;
    if (!card?.animate || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    // 同じ札のまま再生し直すので、連続ミスでも入力や横スクロールを妨げない。
    missShake.current = card.animate(
      [0, -3, 3, -2, 2, -1, 0].map(x => ({ transform: `translateX(${x}px)` })),
      { duration: 180, easing: 'linear' },
    );
  }

  function markMilestone(title: string, bonus: number, call: string, now: number,
    { points = 0, speedPoints = 0, speedSeconds = 0 } = {}) {
    let addedSeconds = 0;
    let convertedPoints = 0;
    if (extendTime && bonus > 0) {
      // HUDと同じ秒単位で配分する。開始時に60秒を超えていても締切を短縮しない。
      const remaining = Math.ceil((deadline.current - now) / 1000);
      addedSeconds = Math.min(bonus, Math.max(0, timeBonusCeiling - remaining));
      convertedPoints = (bonus - addedSeconds) * pointsPerExcessSecond;
      if (addedSeconds > 0) {
        deadline.current += addedSeconds * 1000;
        if (soundOn && audioRef.current) playTimeBonusSound(audioRef.current);
      }
      setLeft(remaining + addedSeconds);
    }
    const totalPoints = points + convertedPoints;
    if (totalPoints > 0) setScore(previous => previous + totalPoints);
    // 通常の延長を先に配分し、速度由来の秒数は実際に時計へ入った分だけ表示する。
    const addedSpeedSeconds = Math.max(0, addedSeconds - (bonus - speedSeconds));
    setMilestone({ title, seconds: addedSeconds, points: totalPoints, speedPoints,
      speedSeconds: addedSpeedSeconds, convertedPoints, id: ++bonusId.current });
    if (voiceOn) cheer(call);
  }

  function finishAt(now: number) {
    elapsed.current = (now - startedAt.current) / 1000;
    setScreen('result');
  }

  function completeHalf(now: number, halfKeys: number) {
    // 得点は札全体、時間は今打ち切った句ごと。下の句の暗唱・ヒントに費やした時間も含む。
    let speedSeconds = 0;
    if (extendTime && !missedThisHalf.current) {
      const { kpm } = typingMetrics(halfKeys, 0, (now - halfStartedAt.current) / 1000);
      speedSeconds = Math.min(maxSpeedSeconds, Math.floor(kpm / level.kpmPerBonusSecond));
    }
    halfStartedAt.current = now;
    if (bothHalves && half === 0 && boundary !== null) {
      const call = missedThisPoem.current ? '後半も頑張れ！' : done % 2 === 0 ? 'ナイス！' : 'その調子！';
      markMilestone('上の句クリア', missedThisHalf.current ? 0 : halfBonus + speedSeconds, call, now, { speedSeconds });
      missedThisHalf.current = false;
      // 上の句を確定し、下の句を空の入力から始める。
      setTyped('');
      setSplitHalf(1);
      return;
    }
    const clean = !missedThisPoem.current;
    const nextStreak = clean ? streak + 1 : 0;
    const extra = Math.min(maxStreakBonus, Math.max(0, nextStreak - 1));
    const title = extra > 0 ? `ノーミス${nextStreak}枚連続！`
      : bothHalves ? (clean ? 'ノーミスで一首！' : '一首クリア') : halfName + 'クリア';
    setStreak(nextStreak);
    // 下の句の途中でヒントを開いた場合も、その札はヒント使用として扱う。
    const completionBonus = mode === 'recall' && half === 1
      ? (hintShown ? recallLowerBonus.hinted : recallLowerBonus.unaided)
      : halfBonus;
    const bonus = (missedThisHalf.current ? 0 : completionBonus + speedSeconds) + (bothHalves && clean ? cleanBonus : 0) + extra;
    // ヒントを開いた回数ではなく、その札を最後まで打ち切った時点で1首と数える。
    if (mode === 'recall' && hintShown) setHintedCompletions(value => value + 1);
    // 無制限練習でも完了枚数・暗唱の内訳・入力統計は数える。得点は競技中だけ計算する。
    let points = 0;
    let speedPoints = 0;
    if (!endless) {
      const basePoints = mode === 'recall' && hintShown ? levels.split.points : level.points;
      const secondsOnCard = (now - cardStartedAt.current) / 1000;
      const { kpm } = typingMetrics(cardCorrectKeys.current, 0, secondsOnCard);
      // 100正打/分なら基本点の10％、250正打/分で上限の25％。点数は整数に丸める。
      speedPoints = Math.round(basePoints * Math.min(kpm, speedBonusCapKpm) / 1000);
      points = basePoints + (clean ? basePoints / 5 : 0) + speedPoints;
    }
    markMilestone(title, bonus,
      extra > 0 ? 'すごい！' : clean ? 'お見事！' : 'いいね！', now, { points, speedPoints, speedSeconds });
    missedThisPoem.current = false;
    missedThisHalf.current = false;
    setSplitHalf(0);
    setHintShown(false);
    setDone(v => v + 1); setTyped('');
    if (index + 1 === order.length && !fixedTime) {
      finishAt(now);
      return;
    }
    cardStartedAt.current = now;
    cardCorrectKeys.current = 0;
    if (index + 1 < order.length) {
      setIndex(index + 1);
    } else {
      // 固定時間では百首を打ち切っても時計が優先。山札を一巡するごとに再抽選する。
      setOrder(followingDeck.current ?? shufflePoems(poems, current.no));
      followingDeck.current = null;
      setIndex(0);
    }
  }
  useEffect(() => {
    if (!playing) return;
    boardRef.current?.focus({ preventScroll: true });
    const timer = window.setInterval(() => {
      const now = performance.now();
      // 延長されるのは締切だけ。経過時間の起点はラウンド中ずっと同じ。
      setLiveSeconds((now - startedAt.current) / 1000);
      if (!countdown) return;
      const remaining = Math.ceil((deadline.current - now) / 1000);
      setLeft(Math.max(0, remaining));
      if (remaining <= 0) {
        window.clearInterval(timer);
        finishAt(deadline.current);
      }
    }, 200);
    return () => window.clearInterval(timer);
  }, [playing, countdown]);

  function resetRound() {
    setSettingsOpen(false);
    window.speechSynthesis?.cancel();
    setMilestone(null);
    setStreak(0);
    setSplitHalf(0);
    setHintShown(false);
    missedThisPoem.current = false;
    missedThisHalf.current = false;
    setCorrectKeys(0);
    setLiveSeconds(0);
    setShowMiss(false);
    elapsed.current = 0;
    setIndex(0);
    setDone(0);
    setHintedCompletions(0);
    setScore(0);
    setMistakes(0);
    setTyped('');
    setLeft(roundSeconds);
    resultRow.current = null;
    setRankings(null);
    setSaveFailed(false);
    setRecordStatus('');
  }

  function handleMenuKey(event: React.KeyboardEvent<HTMLFormElement>) {
    const radio = event.target;
    if (!(radio instanceof HTMLInputElement) || radio.type !== 'radio'
        || event.nativeEvent.isComposing || event.shiftKey || event.altKey || event.ctrlKey || event.metaKey) return;
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      if (!event.repeat) event.currentTarget.requestSubmit();
      return;
    }
    if (!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(event.key)) return;
    event.preventDefault();
    const forward = event.key === 'ArrowRight' || event.key === 'ArrowDown';
    const horizontal = event.key === 'ArrowLeft' || event.key === 'ArrowRight';
    // 横は同じ項目の候補を選択。縦は別の項目の選択済みの札に移動する。
    // 競技によって最後の項目が変わるので、現在表示されているラジオボタンから求める。
    const selector = horizontal ? 'input[type="radio"][name="' + radio.name + '"]' : 'input[type="radio"]:checked';
    const choices = Array.from(event.currentTarget.querySelectorAll<HTMLInputElement>(selector));
    const index = choices.indexOf(radio);
    if (index < 0) return;
    const next = choices[(index + (forward ? 1 : -1) + choices.length) % choices.length];
    next.focus();
    if (horizontal) next.click();
  }

  function prepareRound() {
    resetRound();
    followingDeck.current = null;
    setOrder(shufflePoems(poems).slice(0, deckSize));
    setScreen('ready');
  }

  function begin() {
    if (screen !== 'ready') return;
    if (soundOn || bgmOn) enableAudio();
    recentKeys.current = [];
    peakKpm.current = 0;
    startedAt.current = performance.now();
    cardStartedAt.current = startedAt.current;
    halfStartedAt.current = startedAt.current;
    cardCorrectKeys.current = 0;
    deadline.current = startedAt.current + roundSeconds * 1000;
    setScreen('play');
  }

  function returnToMenu() {
    resetRound();
    setScreen('home');
    requestAnimationFrame(() => startButton.current?.focus({ preventScroll: true }));
  }

  // 結果 → 開始待ち → プレイは別々の打鍵で進める。キーリピートでは進めない。
  React.useLayoutEffect(() => {
    if (screen !== 'home' && screen !== 'settings' && screen !== 'ready' && screen !== 'result') return;
    function handleRoundShortcut(event: KeyboardEvent) {
      if (event.defaultPrevented || event.isComposing || event.repeat || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
      if (event.key === 'Escape' && screen !== 'home') {
        event.preventDefault();
        if (screen === 'result') prepareRound();
        else setScreen(screen === 'settings' ? 'home' : 'settings');
        return;
      }
      if (event.key !== 'Enter' && event.key !== ' ') return;
      // 記録名の入力・変換や、フォーカス中のボタンの操作を優先する。
      if (event.target instanceof Element && event.target.closest('button, a, input, select, textarea, [contenteditable="true"]')) return;
      event.preventDefault();
      if (screen === 'home') setScreen('settings');
      else if (screen === 'settings' || screen === 'result') prepareRound();
      else begin();
    }
    window.addEventListener('keydown', handleRoundShortcut);
    return () => window.removeEventListener('keydown', handleRoundShortcut);
  });

  // プレイ中だけ購読する。各レンダー直後にゲーム状態と同期し、Esc で解除する。
  React.useLayoutEffect(() => {
    if (!playing) return;
    function handleKey(event: KeyboardEvent) {
      if (event.key === 'Backspace') {
        event.preventDefault();
        return;
      }
      if (event.ctrlKey || event.metaKey || event.altKey || event.isComposing) return;
      if (event.key === 'Escape') {
        event.preventDefault();
        prepareRound();
        return;
      }
      // 設定ボタンにフォーカスしている間は、Enter/Spaceでそのボタンを操作できる。
      if ((event.key === 'Enter' || event.key === ' ') && event.target instanceof Element
          && event.target.closest('#settings button')) return;
      // ヒントを出しても、それまでの正打・ミス・入力位置を維持する。
      if (event.key === 'Enter' && recallingLower) {
        event.preventDefault();
        if (!event.repeat) setHintShown(true);
        return;
      }
      // 任意に Space を押しても採点・効果音・ページスクロールは発生させない。
      if (event.key === ' ' || event.key === '　') {
        event.preventDefault();
        return;
      }
      if (event.key.length !== 1) return;
      event.preventDefault();
      if (event.repeat) return;
      // タイマー更新直前の打鍵でも、制限時間を越えた分は採点しない。
      const now = performance.now();
      if (countdown && now >= deadline.current) {
        setLeft(0);
        finishAt(deadline.current);
        return;
      }
      const next = typed + event.key.toLowerCase();
      const guide = match(next);
      if (soundOn && audioRef.current) playKeySound(audioRef.current, guide === null);
      if (guide === null) {
        missedThisPoem.current = true;
        missedThisHalf.current = true;
        setStreak(0);
        setMistakes(value => value + 1);
        setShowMiss(true);
        shakeCard();
        return;
      }
      setShowMiss(false);
      recentKeys.current = recentKeys.current.filter(time => time > now - speedWindowMs);
      recentKeys.current.push(now);
      // 画面更新の合間のピークや、完走を決めた最後の打鍵も記録する。
      peakKpm.current = Math.max(peakKpm.current, windowKpm(recentKeys.current.length, now - startedAt.current));
      cardCorrectKeys.current += 1;
      setCorrectKeys(value => value + 1);
      if (next === guide.map(part => part.keys).join('')) completeHalf(now, next.length);
      else setTyped(next);
    }
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  });
  const measured = typingMetrics(correctKeys, mistakes, finished ? elapsed.current : liveSeconds);
  // 結果画面の確定値を使い、最後の札の速度点も含める。名前の編集は同じ行に反映する。
  useEffect(() => {
    if (!finished || endless) return;
    if (!resultRow.current) {
      resultRow.current = {
        id: randomHex(16), token: randomHex(32), date: Date.now(), name: '名無し',
        completed: done, score, time: elapsed.current,
        peakKpm: Math.round(peakKpm.current), averageKpm: measured.kpm,
        mistakes, correct: correctKeys,
      };
    }
    const record = resultRow.current;
    let active = true;
    setSaveFailed(false);
    setRecordStatus('サーバーに記録中…');
    // 同じプレイには同じIDを使い、画面を離れても送信済みのリクエストは完了させる。
    rankingRequest(new URL(rankingEndpoint, window.location.href), {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...record, ...submission, competition, mode, limit: rankingLimit, correct: record.correct }),
    }).then(rows => {
      if (!active) return;
      setRankings(rows);
      setRecordStatus(rows.some(row => row.id === record.id) ? '総合ランキングに記録しました' : '今回はランキング圏外です');
    }).catch(() => {
      if (!active) return;
      setSaveFailed(true);
      setRecordStatus('サーバーへの記録を確認できませんでした。');
    });
    return () => { active = false; };
  }, [finished, endless, rankingLimit, mode, competition, done, score, measured.kpm, submission, correctKeys, mistakes]);
  const speedNow = playing ? performance.now() : 0;
  const recentCount = playing ? recentKeys.current.filter(time => time > speedNow - speedWindowMs).length : 0;
  const speedKpm = Math.round(windowKpm(recentCount, speedNow - startedAt.current));
  const timeBudget = extendTime ? Math.max(timeBonusCeiling, roundSeconds) : Math.max(1, roundSeconds);
  const resultId = finished ? resultRow.current?.id : undefined;
  const placement = resultId && rankings ? rankings.findIndex(row => row.id === resultId) + 1 : 0;
  const remainingCards = deckSize - (fixedTime ? done % deckSize : done);
  const objective = timeAttack ? cardTarget + '枚を打ち切るまでのタイムで競います。'
    : fixedTime ? fixedSeconds + '秒で打ち切った枚数を競います。百首で山札を入れ替えます。'
    : '百首完走を目指します。';
  return <main className={"shell screen-" + screen} ref={screenRoot} tabIndex={-1}>
    <header className="topbar">
      <button className="brand" onClick={playing ? returnToMenu : () => setScreen('home')} aria-label="歌麿タイピング トップへ">
        <span className="brand-mark">歌</span><span>歌麿タイピング<span className="brand-sub">UTAMARO-BOY TYPING</span></span>
      </button>
      <nav aria-label="メニュー">{playing
        ? <button onClick={returnToMenu}>中断してトップへ</button>
        : ([['settings', '設定'], ['how', '遊び方'], ['ranking', 'ランキング']] as const).map(([page, label]) =>
          <button key={page} aria-current={screen === page ? 'page' : undefined} onClick={() => setScreen(page)}>{label}</button>)}
      </nav>
    </header>
    {screen === 'home' && <HomeScreen startButton={startButton}
      openSettings={() => setScreen('settings')} openRanking={() => setScreen('ranking')} />}
    {screen === 'ready' && <section className="ready-stage" aria-labelledby="ready-title">
      <div className="ready-slip">
        <div className="ready-landscape" aria-hidden="true"><span>歌</span></div>
        <div className="ready-message"><p>{matchLabel}　{level.label}</p>
          <h1 id="ready-title">いざ、第一首。</h1>
          <p>{classic ? (endless ? '時間無制限' : '持ち時間 ' + seconds + '秒') : (timeAttack ? cardTarget + '枚の完走タイムを競います' : fixedSeconds + '秒間のクリア枚数を競います')}</p>
          <button type="button" className="ready-launch" onClick={begin}><kbd>Enter</kbd> または <kbd>Space</kbd> で開始</button>
          <button type="button" className="ready-back" onClick={() => setScreen('settings')}>Esc で設定に戻る</button>
        </div>
      </div>
    </section>}
    {(screen === 'settings' || playing || finished) && <section className="game-wrap"><div className="game-head"><div><h2>{playing ? matchLabel : finished ? '今回の成績' : '設定'}</h2></div></div>
      {!finished && <form id="settings" onKeyDown={playing ? undefined : handleMenuKey} onSubmit={event => { event.preventDefault(); if (!playing) prepareRound(); }} className={'karuta-menu' + (playing ? ' compact' : '')} aria-label="設定">
        {!playing && <p className="menu-key-hint"><kbd>↑ ↓</kbd> 項目を移動　<kbd>← →</kbd> 選択　<kbd>Enter / Space</kbd> 開始待ちへ　<kbd>Esc</kbd> トップへ</p>}
        {!playing && <fieldset className="competition-picker"><legend>競技を選ぶ</legend><div className="competition-tiles">
          {(Object.keys(competitions) as Competition[]).map(value => <label key={value} className="paper-choice">
            <input type="radio" name="competition" value={value} checked={competition === value} onChange={() => setCompetition(value)}/>
            <span className="course-card competition-tile">
              <span className={'contest-art art-' + value} aria-hidden="true"><i/></span>
              <strong>{competitions[value]}</strong>
            </span></label>)}
        </div></fieldset>}
        {!playing && <fieldset><legend>出題の札を選ぶ</legend><div className="course-row">
          {(Object.keys(levels) as VerseMode[]).map(value => {
            const [rank, title] = levels[value].label.split('・');
            return <label key={value} className="paper-choice">
              <input type="radio" name="course" value={value} checked={mode === value} onChange={() => {
                resetRound(); setMode(value);
              }} />
              <span className="course-card"><span aria-hidden="true" className={'card-picture picture-' + value} />
                <small>{rank}</small><strong>{title}</strong></span>
            </label>;
          })}
        </div></fieldset>}
        <div className={playing ? undefined : 'menu-controls'}>
          {!playing && classic && <fieldset><legend>持ち時間</legend><div className="time-options">
            {[...classicDurations, 0].map(value => <label key={value} className="paper-choice">
              <input type="radio" name="duration" value={value} checked={seconds === value} onChange={() => {
                resetRound(); setSeconds(value); setLeft(value);
              }} /><span className="time-token">{value ? value + '秒' : '時間無制限'}</span>
            </label>)}
          </div></fieldset>}
          {!playing && !classic && <fieldset key={competition}><legend>{timeAttack ? '目標枚数' : '制限時間'}</legend>
            <div className="time-options">{(timeAttack ? cardChoices : timeChoices).map(value =>
              <label key={value} className="paper-choice">
                <input type="radio" name="limit" value={value} checked={value === (timeAttack ? cardTarget : fixedSeconds)}
                  onChange={() => (timeAttack ? setCardTarget : setFixedSeconds)(value)}/>
                <span className="time-token">{value}{timeAttack ? '枚' : '秒'}</span>
              </label>)}</div>
          </fieldset>}
          {playing && <button type="button" className="gear-toggle" aria-label="音の設定" title="音の設定"
            aria-expanded={settingsOpen} aria-controls="round-audio" onClick={() => setSettingsOpen(open => !open)}>
            <span aria-hidden="true">⚙</span></button>}
          <div id="round-audio" hidden={playing && !settingsOpen}>
          <div className="sound-options"><h3>音の設定</h3><div className="sound-buttons">
            <button type="button" aria-label="効果音" aria-pressed={soundOn} onClick={toggleSound}>効果音 <small>{soundOn ? 'ON' : 'OFF'}</small></button>
            <button type="button" aria-label="BGM" aria-pressed={bgmOn} onClick={toggleMusic}>BGM <small>{bgmOn ? 'ON' : 'OFF'}</small></button>
            <button type="button" aria-label="応援音声" aria-pressed={voiceOn} onClick={() => {
              if (voiceOn) window.speechSynthesis?.cancel();
              setVoiceOn(!voiceOn);
            }}>応援音声 <small>{voiceOn ? 'ON' : 'OFF'}</small></button>
          </div></div></div>
        </div>
      </form>}
      {(playing || finished) && <dl className="match-hud" aria-label="競技状況">
        {countdown && <div className={'hud-time' + (left <= 10 ? ' near-end' : '')}><dt>残り時間</dt><dd>{formatElapsed(left)}</dd>
          <span className="hud-track" aria-hidden="true"><i style={{width: Math.min(100, 100 * left / timeBudget) + '%'}}/></span></div>}
        <div className="hud-complete"><dt>クリア枚数</dt><dd>{done}<small>枚</small></dd>
          <span className="hud-track" aria-hidden="true"><i style={{width: (deckSize - remainingCards) / deckSize * 100 + '%'}}/></span></div>
        <div><dt>{fixedTime ? '山札の残り' : '残り枚数'}</dt><dd>{remainingCards}<small>枚</small></dd></div>
        {playing && <div className="hud-speed"><dt>入力速度</dt><dd>{speedKpm}<small>正打/分</small></dd>
          <span className="hud-track" aria-hidden="true"><i style={{width: Math.min(100, speedKpm / 3) + '%'}}/></span></div>}
        {!endless && <div className="hud-score"><dt>スコア</dt><dd>{score.toLocaleString()}<small>点</small></dd></div>}
        <div><dt>経過時間</dt><dd>{formatElapsed(finished ? elapsed.current : liveSeconds)}</dd></div>
      </dl>}
      {(playing || finished) && <div ref={boardRef} tabIndex={-1} className={`play-board ${playing ? 'is-playing' : endless ? '' : 'ranked-result'}`}><div className="board-top"><span><i className="tiny-dot"/> {playing ? 'NOW PLAYING' : finished ? 'RESULT' : 'READY'}</span><span className="board-progress">{level.label}{playing && `　${done + 1}枚目`}</span></div>
        <div className="milestone-slot" role="status">{milestone && <span key={milestone.id} className="milestone">
          {milestone.title}{milestone.points > 0 && <b>＋{milestone.points}点</b>}{milestone.seconds > 0 && <b>＋{milestone.seconds}秒</b>}{milestone.speedSeconds > 0 && <small>うち速度 ＋{milestone.speedSeconds}秒</small>}{milestone.convertedPoints > 0 && <small>うち時間超過分 ＋{milestone.convertedPoints}点</small>}{milestone.speedPoints > 0 && <small>うち速度 ＋{milestone.speedPoints}点</small>}
        </span>}</div>
        {playing ? <><div ref={cardRef} className="poem-card">
          <PoetCard key={current.no} poem={current} />
          <span className="half-label">{hiddenGuide ? '下の句を思い出して入力' : halfName}</span>
          {visibleLines.map(line => <div key={line} className="poem-upper active-verse">
            {poemLines ? <PoemLine units={poemLines[line]} position={kanaPosition} reading={reading} />
              : <>{mode === 'full' || mode === 'recall' ? (line === 0 ? current.upper : current.lower) : verse}
                {boundary !== null
                  ? <small className="verse-reading">{line === 0 ? reading.slice(0, boundary) : reading.slice(boundary)}</small>
                  : mode !== 'recall' && (mode !== 'full' || line === 1) && <small className="verse-reading">{reading}</small>}
              </>}
          </div>)}
          {hiddenGuide ? <div className={'recall-input' + (showMiss ? ' recall-miss' : '')}>
            <span>{typed || '…'}</span>{showMiss && <strong>ミス</strong>}
          </div> : <ReadingLane key={current.no + '-' + half} parts={guideParts} typed={typed} showMiss={showMiss} />}<div className="typing-track"><span style={{width:`${Math.min(100, typed.length / guideLength * 100)}%`}}/></div></div>
          <div className="keyboard-hint">{recallingLower && !hintShown && <><kbd>Enter</kbd> で下の句のヒント　</>}<kbd>Esc</kbd> で開始待ちに戻る</div></> : <div className="result-panel"><div className="result-kicker">本日の詠み上げ</div><strong className="result-number">{done}<small>枚</small></strong><p>{timeAttack ? cardTarget + '枚完走　' + raceTime(elapsed.current) : fixedTime ? fixedSeconds + '秒で' + done + '枚クリア' : done === poems.length ? `全首クリア！ ${elapsed.current.toFixed(3)}秒で完走` : !endless && `${score.toLocaleString()} 点`}</p>
          {mode === 'recall' && <dl className="typing-stats recall-summary" aria-label="暗唱の内訳">
            <div><dt>ヒントなしで暗唱</dt><dd>{done - hintedCompletions} 首</dd></div>
            <div><dt>ヒントを見て完了</dt><dd>{hintedCompletions} 首</dd></div>
          </dl>}
          <dl className="typing-stats" aria-label="タイピング成績">
            <div><dt>最高タイプ速度</dt><dd>{Math.round(peakKpm.current)} 正打/分<small className="per-second">{(peakKpm.current / 60).toFixed(2)} 正打/秒</small></dd></div>
            <div><dt>平均タイプ速度</dt><dd>{measured.kpm} 正打/分<small className="per-second">{measured.kps.toFixed(2)} 正打/秒</small></dd></div>
            <div><dt>ミス率</dt><dd>{measured.missRate}%</dd></div>
          </dl>{!endless && <>
            <p role="status">{recordStatus} {saveFailed && <button onClick={() => setSubmission(previous => ({ ...previous }))}>再送信</button>}</p>
            {placement > 0 && <div className="save-row">
              <label>公開する名前 <input value={name} onChange={e => { const next = e.target.value.slice(0, 12); setName(next); try { localStorage.setItem('uta-typing-name', next); } catch {} }} placeholder="名無し" maxLength={12}/></label>
              <button disabled={(name.trim() || '名無し') === submission.name} onClick={() =>
                setSubmission(previous => ({ name: name.trim() || '名無し', revision: previous.revision + 1 }))}>名前を反映</button>
            </div>}
          </>}<button className="restart" onClick={prepareRound} aria-keyshortcuts="Enter Escape Space">再挑戦の開始待ちへ（Enter / Esc / Space）</button></div>}
        {finished && !endless && resultId && rankings && <section className="result-ranking" aria-labelledby="result-rank-title">
          <h3 id="result-rank-title">総合ランキング <small>TOP 10</small></h3>
          <p className="result-rules">{matchLabel}{classic && '・開始' + seconds + '秒'} ／ {level.label}</p>
          <p className="result-place"><span>今回の順位</span>
            {placement > 0 ? <strong>{placement}<small>位</small></strong> : <strong className="outside-top">圏外</strong>}
          </p>
          <RankingList rows={rankings} currentId={resultId} />
        </section>}
        <div className="board-stats"><div><span>ミス</span><b>{mistakes}</b></div>{playing && <div><span>ミス率</span><b>{measured.missRate}%</b></div>}{playing && streak > 0 && <div><span>ノーミス連続</span><b>{streak}<small> 枚</small></b></div>}<div className="board-tip">{endless ? <>100首で練習終了。<br/>ランキング対象外の練習モード。</> : objective}</div></div></div>}
      {screen === 'settings' && <div className="setup-start"><p className="setup-objective">{objective}</p><p className="setup-help">{level.help}</p><p className="setup-scoring">{endless ? '採点なしで100首を練習できます。途中でやめるときはEsc。' : scoringHelp(mode, level, extendTime, timeRule, bothHalves)}</p>{!endless && <p className="setup-note">成績は「名無し」で総合ランキングに自動登録されます。</p>}<button className="start-inline" type="submit" form="settings">挑戦をはじめる <span>→</span></button></div>}
    </section>}
    {(screen === 'how' || screen === 'ranking') && <section className="lower-grid">{screen === 'how' ? <article id="how" className="how-card"><span className="section-label">HOW TO PLAY</span><h2>遊び方は、かんたん。</h2><div className="steps"><div><b>01</b><strong>競技を選ぶ</strong><p>100首モード・枚数指定・固定時間から、好きな競技を選ぼう。</p></div><div><b>02</b><strong>難易度を選ぶ</strong><p>上の句だけ、下の句だけ、一首まるごと、分割、暗唱から選べる。</p></div><div><b>03</b><strong>ローマ字入力</strong><p>表示された歌を、ガイドに沿って打ち込もう。</p></div></div><div className="scoring-guide"><h3>点数の計算方法</h3><dl><dt>基本点</dt><dd>1枚クリアで難易度に応じた点数。暗唱モードはヒントなしで更高点。</dd><dt>ノーミス加点</dt><dd>ミスなしでクリアすると、基本点の20%を追加。</dd><dt>速度加点</dt><dd>入力速度に応じて加点。100正打/分で基本点の10%、最大25%まで。</dd><dt>時間延長（100首モードのみ）</dt><dd>各句をノーミスで詠むと制限時間が延長される。速ければ速いほど長く延びる。</dd></dl></div></article> : <RankingScreen initialCompetition={competition} initialMode={mode} initialCards={cardTarget} initialSeconds={fixedSeconds}
        />}</section>}
    <footer>{screen !== 'home' && !playing && <button onClick={() => setScreen('home')}>← トップへ</button>}<span>© 2026 UTAMARO-BOY TYPING</span></footer>
  </main>;
}

createRoot(document.getElementById('root')!).render(<React.StrictMode>{poems.length ? <App /> : <p>poems.json に歌を追加してください。</p>}</React.StrictMode>);
