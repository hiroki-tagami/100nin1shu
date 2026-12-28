// 競技かるたモードの進行をまとめたフックです。
//
// 1枚あたりの流れは次のとおりです。
//   1. 読手が上の句を一文字ずつ読む
//   2. 読唱が終わったら、矢印キーで札を選ぶ
//   3. Enter で決定 → その札の下の句をタイピング
//   4. 打ち切った瞬間に正誤が分かる
//   5. 正解なら札が消え、次の札へ。不正解なら時間を失って選び直し
//
// 「最後まで打たないと分からない」ことが、このモードの面白さです。

import { useEffect, useMemo, useRef, useState } from 'react';
import type React from 'react';
import { karutaAfterglowMs, karutaPointsPerCard, karutaPointsPerSecond, speedWindowMs } from './game-rules';
import type { KarutaReadSpeed } from './game-rules';
import { drawCards, poemReadSteps } from './karuta-reader';
import { alignPoem, allPoems, poemReading, upperReadingLength } from './poem-text';
import { compileReading, completedKana } from './roman-guide';
import { typingMetrics, windowKpm } from './scoring';
import { playKeySound } from './sounds';
import type { Screen } from './types';

/** useKaruta を呼ぶときに渡す値。 */
type Options = {
  /** いま表示している画面。 */
  screen: Screen;
  /** 画面を切り替える関数。 */
  setScreen: (screen: Screen) => void;
  /** 盤面に並べる枚数。 */
  cardCount: number;
  /** 制限時間（秒）。 */
  roundSeconds: number;
  /** 読唱の速さ。 */
  readSpeed: KarutaReadSpeed;
  /** 効果音を鳴らすか。 */
  soundOn: boolean;
  /** 音を出すための AudioContext。 */
  audioRef: React.MutableRefObject<AudioContext | null>;
  /** 盤面の要素（フォーカスを当てるのに使います）。 */
  boardRef: React.RefObject<HTMLDivElement | null>;
};

/** 競技かるたモードの状態と操作を返します。 */
export function useKaruta(options: Options) {
  const { screen, setScreen, cardCount, roundSeconds, readSpeed, soundOn, audioRef, boardRef } = options;
  const playing = screen === 'play';

  // --- 盤面 ---------------------------------------------------------------
  /** 盤面の札。最初に選んだ枚数ぶんだけ並びます。 */
  const [cards, setCards] = useState(allPoems);
  /** まだ取られていない札の番号。 */
  const [remaining, setRemaining] = useState<number[]>([]);
  /** すでに取った札の番号。 */
  const [taken, setTaken] = useState<number[]>([]);
  /** いま選んでいる札の位置（盤面の並び順）。 */
  const [selected, setSelected] = useState(0);

  // --- 読唱 ---------------------------------------------------------------
  /** 読手が表示している文字列。 */
  const [readText, setReadText] = useState('');
  /** 読唱が終わったか。true なら下の句を打てます。 */
  const [readFinished, setReadFinished] = useState(false);
  /** 読唱の進み具合（0〜1）。 */
  const [readProgress, setReadProgress] = useState(0);
  /** いま読んでいる札の番号。 */
  const [readingNo, setReadingNo] = useState<number | null>(null);
  /** 読唱のコマ（1文字ずつ出すための予定表）。 */
  const steps = useRef<{ text: string; delayMs: number }[]>([]);
  /** 読唱のタイマー。片づけに使います。 */
  const readTimer = useRef<number | null>(null);

  // --- 入力 ---------------------------------------------------------------
  /** 決定した札の番号。null ならまだ選んでいません。 */
  const [chosenNo, setChosenNo] = useState<number | null>(null);
  /** いま打った文字列。 */
  const [typed, setTyped] = useState('');
  /**
   * 打った文字列の最新値。
   *
   * state は再描画されてからでないと新しい値を読めません。
   * 速く打つと再描画が追いつかず、1文字前の値で判定してしまうため、
   * 入力のたびに即座に更新される箱（ref）にも同じ値を持たせます。
   */
  const typedRef = useRef('');
  /**
   * 決定した札の番号の最新値。
   * typed と同じ理由で、state の反映を待たずに判定へ渡せるようにしています。
   */
  const chosenRef = useRef<number | null>(null);
  /** 直前の判定結果。正解・不正解の表示に使います。 */
  const [judgement, setJudgement] = useState<'correct' | 'wrong' | null>(null);
  /** ミスした回数の合計。 */
  const [mistakes, setMistakes] = useState(0);
  /** 正しく打てたキーの合計。 */
  const [correctKeys, setCorrectKeys] = useState(0);
  /** ミスの表示を出すか。 */
  const [showMiss, setShowMiss] = useState(false);
  /** プレイ中の経過時間（秒）。 */
  const [liveSeconds, setLiveSeconds] = useState(0);
  /** 残り時間（秒）。 */
  const [left, setLeft] = useState(roundSeconds);
  /** 現在のスコア。取った枚数と残り時間から計算します。 */
  const [score, setScore] = useState(0);

  // --- 記録用（再描画しなくてよいもの） ------------------------------------
  /** プレイ開始時刻。 */
  const startedAt = useRef(0);
  /** 制限時間の締切時刻。 */
  const deadline = useRef(0);
  /** 終了時の経過時間。 */
  const elapsed = useRef(0);
  /** 直近の打鍵時刻。速度の計算に使います。 */
  const recentKeys = useRef<number[]>([]);
  /** これまでの最高速度。 */
  const peakKpm = useRef(0);

  // --- 決定した札の読み ------------------------------------------------
  /** 決定した札のデータ。 */
  const chosen = useMemo(
    () => (chosenNo === null ? null : allPoems.find(poem => poem.no === chosenNo) ?? null),
    [chosenNo],
  );

  /** 決定した札の下の句の読み（空白なし）。 */
  const lowerReading = useMemo(() => {
    if (!chosen) return '';
    const lines = alignPoem(chosen.upper, chosen.lower, chosen.reading);
    const boundary = upperReadingLength(chosen, lines);
    const whole = poemReading(chosen);
    return boundary === null ? whole : whole.slice(boundary);
  }, [chosen]);

  /**
   * 入力が正しいかを調べる関数。
   * 判定の瞬間は「いま打った文字」で調べたいので、typeKey では
   * この match ではなく lowerReading から作り直して使います。
   */
  const match = useMemo(
    () => (lowerReading ? compileReading(lowerReading) : null),
    [lowerReading],
  );

  /** いま表示すべきローマ字ガイド。 */
  const guideParts = match ? match(typed) ?? match('') ?? [] : [];
  /** ガイド全体のキー数。 */
  const guideLength = guideParts.reduce((total, part) => total + part.keys.length, 0);
  /** 本文のどこまで打ち終えたか。 */
  const kanaPosition = match ? completedKana(guideParts, typed.length) : 0;

  // --- 読唱の実行 ---------------------------------------------------------
  // 読唱が終わったら、タイマーを止めて「打てる状態」にします。
  const finishReading = () => {
    readTimer.current = null;
    setReadText(steps.current.map(step => step.text).pop() ?? '');
    setReadProgress(1);
    setReadFinished(true);
    // 余韻を置いてから、入力を受け付けたまま次の操作へ移ります。
    window.setTimeout(() => setReadFinished(true), karutaAfterglowMs);
  };

  /** 読唱を最初から再生します。 */
  function startReading(no: number) {
    // 前の読唱が残っていたら止めます。
    if (readTimer.current !== null) {
      window.clearTimeout(readTimer.current);
      readTimer.current = null;
    }

    const built = poemReadSteps(no, readSpeed);
    steps.current = built;
    setReadingNo(no);
    setReadText('');
    setReadFinished(false);
    setReadProgress(0);

    if (!built.length) {
      finishReading();
      return;
    }

    const total = built.reduce((sum, step) => sum + step.delayMs, 0);
    let elapsedMs = 0;
    let index = 0;

    // 1コマずつ時間を空けて表示します。
    function tick() {
      if (index >= built.length) {
        finishReading();
        return;
      }
      const step = built[index];
      setReadText(step.text);
      elapsedMs += step.delayMs;
      setReadProgress(total > 0 ? elapsedMs / total : 1);
      index += 1;
      readTimer.current = window.setTimeout(tick, step.delayMs);
    }

    tick();
  }

  /** 読唱を止めます（画面を離れるとき）。 */
  function stopReading() {
    if (readTimer.current !== null) {
      window.clearTimeout(readTimer.current);
      readTimer.current = null;
    }
  }

  useEffect(() => stopReading, []);

  // --- 操作 ---------------------------------------------------------------

  /** 記録をすべて消して初期状態に戻します。 */
  function resetRound() {
    stopReading();
    setCards(allPoems);
    setRemaining([]);
    setTaken([]);
    setSelected(0);
    setReadText('');
    setReadFinished(false);
    setReadProgress(0);
    setReadingNo(null);
    chosenRef.current = null;
    setChosenNo(null);
    setTyped('');
    typedRef.current = '';
    setJudgement(null);
    setMistakes(0);
    setCorrectKeys(0);
    setShowMiss(false);
    setLiveSeconds(0);
    setLeft(roundSeconds);
    setScore(0);
    elapsed.current = 0;
  }

  /** 盤面を作り、開始待ちへ移ります。 */
  function prepareRound() {
    resetRound();
    const drawn = drawCards(cardCount);
    setCards(drawn);
    setRemaining(drawn.map(poem => poem.no));
    setScreen('ready');
  }

  /** プレイを始めます。 */
  function begin() {
    if (screen !== 'ready') return;
    const now = performance.now();
    recentKeys.current = [];
    peakKpm.current = 0;
    startedAt.current = now;
    deadline.current = now + roundSeconds * 1000;
    setScreen('play');
  }

  /** プレイを終えて結果画面へ移ります。 */
  function finishAt(now: number) {
    elapsed.current = (now - startedAt.current) / 1000;
    stopReading();
    setScreen('result');
  }

  /**
   * 残っている札から、次の読み札を選びます。
   * 残り札を引数で受け取れるのは、判定直後の古い state を避けるためです。
   */
  function nextReading(from: number[] = remaining) {
    const nextNo = from.find(no => no !== readingNo) ?? from[0];
    if (nextNo === undefined) {
      finishAt(performance.now());
      return;
    }
    setSelected(cards.findIndex(poem => poem.no === nextNo));
    startReading(nextNo);
  }

  /** 札を決定し、その下の句を打つ段階へ進みます。 */
  function chooseCard() {
    if (!readFinished) return;
    const poem = cards[selected];
    if (!poem) return;
    // すでに取った札は選べません。
    if (!remaining.includes(poem.no)) return;

    chosenRef.current = poem.no;
    setChosenNo(poem.no);
    setTyped('');
    typedRef.current = '';
    setJudgement(null);
  }

  /**
   * 判定を行い、正解なら札を取ります。
   *
   * 「どの札を打ったか」は引数で受け取ります。state の chosenNo を見ると、
   * 打ち終えた直後の1回だけ古い値（null）を参照してしまうためです。
   */
  function judge(cardNo: number, now: number) {
    setJudgement('correct');
    // 取った札を盤面から消します。
    const nextRemaining = remaining.filter(no => no !== cardNo);
    setRemaining(nextRemaining);
    setTaken([...taken, cardNo]);

    // 1枚取るごとに基本点が入り、早く取り切るほど残り時間ボーナスが増えます。
    const remainingSeconds = Math.max(0, Math.ceil((deadline.current - now) / 1000));
    const cardPoints = karutaPointsPerCard;
    const timeBonus = nextRemaining.length === 0 ? remainingSeconds * karutaPointsPerSecond : 0;
    setScore(previous => previous + cardPoints + timeBonus);

    if (nextRemaining.length === 0) {
      finishAt(now);
      return;
    }

    chosenRef.current = null;
    setChosenNo(null);
    setTyped('');
    typedRef.current = '';
    window.setTimeout(() => {
      setJudgement(null);
      nextReading(nextRemaining);
    }, 500);
  }

  // --- 時計 ---------------------------------------------------------------
  useEffect(() => {
    if (!playing) return;
    boardRef.current?.focus({ preventScroll: true });

    const timer = window.setInterval(() => {
      const now = performance.now();
      setLiveSeconds((now - startedAt.current) / 1000);
      const remainingTime = Math.ceil((deadline.current - now) / 1000);
      setLeft(Math.max(0, remainingTime));
      if (remainingTime > 0) return;

      window.clearInterval(timer);
      finishAt(deadline.current);
    }, 200);

    return () => window.clearInterval(timer);
  }, [playing]);

  // プレイ開始時に最初の札を読みます。
  const startedReading = useRef(false);
  useEffect(() => {
    if (!playing) {
      startedReading.current = false;
      return;
    }
    if (startedReading.current || !remaining.length) return;
    startedReading.current = true;
    startReading(remaining[0]);
  }, [playing, remaining.length]);

  // --- キー入力 -----------------------------------------------------------
  useEffect(() => {
    if (!playing) return;
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  });

  /** キーが押されたときの入口。 */
  function handleKey(event: KeyboardEvent) {
    if (event.ctrlKey || event.metaKey || event.altKey || event.isComposing) return;

    if (event.key === 'Escape') {
      event.preventDefault();
      prepareRound();
      return;
    }
    if (event.key === 'Backspace') {
      event.preventDefault();
      return;
    }
    // 札を選ぶ段階（まだ決定していない）
    if (chosenNo === null) {
      if (handleSelection(event)) return;
      return;
    }
    // 下の句を打つ段階
    if (event.key === ' ' || event.key === '　') {
      event.preventDefault();
      return;
    }
    if (event.key.length !== 1 || event.repeat) return;
    event.preventDefault();
    typeKey(event.key.toLowerCase());
  }

  /** 札の選択（矢印キーと Enter）。処理したら true を返します。 */
  function handleSelection(event: KeyboardEvent) {
    const move = selectionMove(event.key);
    if (move !== 0) {
      event.preventDefault();
      moveSelection(move);
      return true;
    }
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      chooseCard();
      return true;
    }
    return false;
  }

  /** 矢印キーに対応する移動量。-1 は前、1 は次、0 は移動なし。 */
  function selectionMove(key: string) {
    if (key === 'ArrowRight') return 1;
    if (key === 'ArrowLeft') return -1;
    return 0;
  }

  /** 選択位置を、まだ取られていない札の間で動かします。 */
  function moveSelection(direction: number) {
    const available = cards
      .map((poem, position) => ({ poem, position }))
      .filter(item => remaining.includes(item.poem.no));
    if (!available.length) return;

    const currentAt = available.findIndex(item => item.position === selected);
    const nextAt = (currentAt + direction + available.length) % available.length;
    setSelected(available[nextAt].position);
  }

  /** 1文字ぶんの入力を判定します。 */
  function typeKey(key: string) {
    const now = performance.now();
    // 直前の描画を待たずに、いま打った文字をそのまま使います。
    const next = typedRef.current + key;

    // 連続して打ったときに古い state を参照しないよう、判定関数を作り直します。
    // compileReading は札1枚ぶんの読みしか扱わないため、この場での呼び出しでも十分速いです。
    const judgeFn = lowerReading ? compileReading(lowerReading) : null;
    const guide = judgeFn ? judgeFn(next) : null;
    if (!judgeFn) return;
    if (soundOn && audioRef.current) playKeySound(audioRef.current, guide === null);

    if (guide === null) {
      setMistakes(value => value + 1);
      setShowMiss(true);
      window.setTimeout(() => setShowMiss(false), 420);
      return;
    }

    recentKeys.current = recentKeys.current.filter(time => time > now - speedWindowMs);
    recentKeys.current.push(now);
    peakKpm.current = Math.max(peakKpm.current,
      windowKpm(recentKeys.current.length, now - startedAt.current));
    setCorrectKeys(value => value + 1);

    typedRef.current = next;
    const complete = next === guide.map(part => part.keys).join('');
    if (complete) {
      // 最後まで打ち切って、初めて正解が分かります。
      // 打ち切れた時点で「その札を正しく読めていた」と判定します。
      setTyped(next);
      const cardNo = chosenRef.current;
      if (cardNo !== null) judge(cardNo, now);
      return;
    }
    setTyped(next);
  }

  // --- 画面に渡す値 -------------------------------------------------------
  /** ミス率・平均速度。 */
  const measured = typingMetrics(correctKeys, mistakes, screen === 'result' ? elapsed.current : liveSeconds);
  /** いまの入力速度。 */
  const speedNow = playing ? performance.now() : 0;
  const recentCount = playing
    ? recentKeys.current.filter(time => time > speedNow - speedWindowMs).length
    : 0;
  const speedKpm = Math.round(windowKpm(recentCount, speedNow - startedAt.current));

  return {
    // 盤面
    cards, remaining, taken, selected,
    // 読唱
    readText, readFinished, readProgress, readingNo,
    // 入力
    chosenNo, chosen, typed, judgement, showMiss,
    lowerReading, guideParts, guideLength, kanaPosition,
    // 成績
    done: taken.length, mistakes, correctKeys, measured, peakKpm, speedKpm,
    liveSeconds, left, elapsed, score,
    // 操作
    resetRound, prepareRound, begin, finishAt, chooseCard,
  };
}
