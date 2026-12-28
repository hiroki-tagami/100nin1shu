// 1回のプレイの状態と進行をまとめたフックです。
//
// このゲームの中心にある処理なので、いちばん長いファイルになっています。
// ただし「入力 → 判定 → 加点 → 次の札」という流れを上から順に読めるようにし、
// 判定や計算そのものは roman-guide.ts / scoring.ts に任せています。

import { useEffect, useMemo, useRef, useState } from 'react';
import type React from 'react';
import {
  cleanBonus,
  halfBonusByMode,
  levels,
  maxSpeedSeconds,
  maxStreakBonus,
  recallLowerBonus,
  speedWindowMs,
} from './game-rules';
import type { VerseMode } from './game-rules';
import { acquireCardImage, cardArtwork } from './poem-cards';
import { alignPoem, allPoems, poemReading, upperReadingLength } from './poem-text';
import { compileReading, completedKana } from './roman-guide';
import { allocateTimeBonus, cleanPointsFor, speedPointsFor, typingMetrics, windowKpm } from './scoring';
import { shufflePoems } from './round-setup';
import type { RoundSetup } from './round-setup';
import { cheer, playKeySound, playTimeBonusSound } from './sounds';
import type { Milestone, Screen } from './types';

type Options = {
  screen: Screen;
  setScreen: (screen: Screen) => void;
  setup: RoundSetup;
  mode: VerseMode;
  soundOn: boolean;
  voiceOn: boolean;
  audioRef: React.MutableRefObject<AudioContext | null>;
  cardRef: React.RefObject<HTMLDivElement | null>;
  boardRef: React.RefObject<HTMLDivElement | null>;
};

/** プレイの状態と操作をまとめて返します。 */
export function useRound(options: Options) {
  const { screen, setScreen, setup, mode, soundOn, voiceOn, audioRef, cardRef, boardRef } = options;
  const playing = screen === 'play';
  const level = levels[mode];

  // --- 進行状況 -----------------------------------------------------------
  const [order, setOrder] = useState(allPoems);
  const [index, setIndex] = useState(0);
  const [typed, setTyped] = useState('');
  const [done, setDone] = useState(0);
  const [hintedCompletions, setHintedCompletions] = useState(0);
  const [mistakes, setMistakes] = useState(0);
  const [correctKeys, setCorrectKeys] = useState(0);
  const [showMiss, setShowMiss] = useState(false);
  const [liveSeconds, setLiveSeconds] = useState(0);
  const [score, setScore] = useState(0);
  const [left, setLeft] = useState(setup.roundSeconds);
  const [streak, setStreak] = useState(0);
  const [hintShown, setHintShown] = useState(false);
  const [splitHalf, setSplitHalf] = useState<0 | 1>(0);
  const [milestone, setMilestone] = useState<Milestone | null>(null);

  // --- 時間や打鍵の記録（再描画しなくてよいもの） --------------------------
  const startedAt = useRef(0);
  const deadline = useRef(0);
  const elapsed = useRef(0);
  const recentKeys = useRef<number[]>([]);
  const peakKpm = useRef(0);
  const cardStartedAt = useRef(0);
  const halfStartedAt = useRef(0);
  const cardCorrectKeys = useRef(0);
  const missedThisPoem = useRef(false);
  const missedThisHalf = useRef(false);
  const followingDeck = useRef<typeof allPoems | null>(null);
  const bonusId = useRef(0);
  const missShake = useRef<Animation | null>(null);

  // --- 句の組み立て -------------------------------------------------------
  const current = order[Math.min(index, order.length - 1)];
  const bothHalves = mode === 'split' || mode === 'full' || mode === 'recall';
  const half = bothHalves ? splitHalf : mode === 'lower' ? 1 : 0;

  const poemLines = useMemo(
    () => alignPoem(current.upper, current.lower, current.reading),
    [current],
  );
  const boundary = upperReadingLength(current, poemLines);
  const reading = poemReading(current);
  const offset = half === 1 && boundary !== null ? boundary : 0;
  // 上の句だけを打つときは、読みも上の句のぶんだけにします。
  const activeReading = half === 0 && boundary !== null ? reading.slice(0, boundary) : reading.slice(offset);
  const match = useMemo(() => compileReading(activeReading), [activeReading]);
  const guideParts = match(typed) ?? match('')!;
  const kanaPosition = offset + completedKana(guideParts, typed.length);
  const guideLength = guideParts.reduce((total, part) => total + part.keys.length, 0);

  const halfName = boundary === null ? '一首' : half === 0 ? '上の句' : '下の句';
  const verse = boundary === null
    ? current.upper + ' ' + current.lower
    : half === 0 ? current.upper : current.lower;
  const recallingLower = isRecallingLower(mode, half);
  const hiddenGuide = shouldHideGuide(mode, boundary, recallingLower, hintShown);

  const visibleLines = linesToShow(mode, half, recallingLower, hintShown);

  // --- 画面外の準備 -------------------------------------------------------
  // 次の札の画像を先に読み込んでおきます。
  useEffect(() => {
    const upcoming = upcomingPoem();
    if (!upcoming) return;

    const artwork = cardArtwork(upcoming.no);
    if (!artwork || typeof Image === 'undefined') return;

    const card = acquireCardImage(artwork);
    return card.release;

    function upcomingPoem() {
      if (screen === 'ready') return order[0];
      if (!playing) return undefined;
      if (order[index + 1]) return order[index + 1];
      if (!setup.fixedTime) return undefined;

      // 最後の札を詠む間に次の山札を確定し、一巡した後も同じ先読み画像を使います。
      followingDeck.current ??= shufflePoems(allPoems, current.no);
      return followingDeck.current[0];
    }
  }, [screen, playing, setup.fixedTime, order, index, current.no]);

  // ミスの表示は少しの間だけ。
  useEffect(() => {
    if (!playing || !showMiss) return;
    const timer = window.setTimeout(() => setShowMiss(false), 420);
    return () => window.clearTimeout(timer);
  }, [playing, showMiss, mistakes]);

  // 次の札やメニューに揺れを持ち越さない。
  useEffect(() => () => {
    missShake.current?.cancel();
    missShake.current = null;
  }, [current.no, playing]);

  useEffect(() => {
    if (!milestone) return;
    const timer = window.setTimeout(() => setMilestone(null), 1600);
    return () => window.clearTimeout(timer);
  }, [milestone]);

  // 残り時間と経過時間の更新。
  useEffect(() => {
    if (!playing) return;
    boardRef.current?.focus({ preventScroll: true });

    const timer = window.setInterval(() => {
      const now = performance.now();
      setLiveSeconds((now - startedAt.current) / 1000);
      if (!setup.countdown) return;

      const remaining = Math.ceil((deadline.current - now) / 1000);
      setLeft(Math.max(0, remaining));
      if (remaining > 0) return;

      window.clearInterval(timer);
      finishAt(deadline.current);
    }, 200);

    return () => window.clearInterval(timer);
  }, [playing, setup.countdown]);

  // --- 操作 ---------------------------------------------------------------

  /** 記録をすべて消して初期状態に戻します。 */
  function resetRound() {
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
    setLeft(setup.roundSeconds);
  }

  /** 山札を作り直し、開始待ちの画面へ移ります。 */
  function prepareRound() {
    resetRound();
    followingDeck.current = null;
    setOrder(shufflePoems(allPoems).slice(0, setup.deckSize));
    setScreen('ready');
  }

  /** 実際にプレイを始めます。 */
  function begin() {
    if (screen !== 'ready') return;
    const now = performance.now();
    recentKeys.current = [];
    peakKpm.current = 0;
    startedAt.current = now;
    cardStartedAt.current = now;
    halfStartedAt.current = now;
    cardCorrectKeys.current = 0;
    deadline.current = now + setup.roundSeconds * 1000;
    setScreen('play');
  }

  /** プレイを終えて結果画面に移ります。 */
  function finishAt(now: number) {
    elapsed.current = (now - startedAt.current) / 1000;
    setScreen('result');
  }

  function shakeCard() {
    missShake.current?.cancel();
    const card = cardRef.current;
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (!card?.animate || reduced) return;

    // 同じ札のまま再生し直すので、連続ミスでも入力を妨げません。
    missShake.current = card.animate(
      [0, -3, 3, -2, 2, -1, 0].map(x => ({ transform: `translateX(${x}px)` })),
      { duration: 180, easing: 'linear' },
    );
  }

  /** 加点や延長を画面に出し、点数と残り時間に反映します。 */
  function markMilestone(title: string, bonus: number, call: string, now: number,
    extra: { points?: number; speedPoints?: number; speedSeconds?: number } = {}) {
    const { points = 0, speedPoints = 0, speedSeconds = 0 } = extra;
    const time = applyTimeBonus(now, bonus);
    const addedSeconds = time.addedSeconds;
    const convertedPoints = time.convertedPoints;

    const totalPoints = points + convertedPoints;
    if (totalPoints > 0) setScore(previous => previous + totalPoints);

    // 通常の延長を先に配分し、速度由来の秒数は実際に増えた分だけ表示します。
    const addedSpeedSeconds = Math.max(0, addedSeconds - (bonus - speedSeconds));
    setMilestone({
      title, seconds: addedSeconds, points: totalPoints, speedPoints,
      speedSeconds: addedSpeedSeconds, convertedPoints, id: ++bonusId.current,
    });
    if (voiceOn) cheer(call);
  }

  /**
   * 時間延長を適用します。延長できるのは100首モードだけです。
   * 画面表示と同じ秒単位で配分し、開始時に60秒を超えていても締切は短縮しません。
   */
  function applyTimeBonus(now: number, bonus: number) {
    if (bonus <= 0) return { addedSeconds: 0, convertedPoints: 0 };
    if (!setup.extendTime) return { addedSeconds: 0, convertedPoints: 0 };

    const remainingBefore = Math.ceil((deadline.current - now) / 1000);
    const result = allocateTimeBonus(remainingBefore, bonus);
    setLeft(result.remaining);
    extendClock(result.addedSeconds);
    return result;
  }

  /** 時計の締切を後ろへずらし、延長の効果音を鳴らします。 */
  function extendClock(seconds: number) {
    if (seconds <= 0) return;
    deadline.current += seconds * 1000;
    if (soundOn && audioRef.current) playTimeBonusSound(audioRef.current);
  }

  /** 句を打ち切ったときの処理。上の句なら下の句へ、最後なら次の札へ進みます。 */
  function completeHalf(now: number, halfKeys: number) {
    const speedSeconds = calculateSpeedSeconds(now, halfKeys);
    halfStartedAt.current = now;

    // 上→下モードで上の句を打ち終えたら、下の句に切り替えます。
    if (isUpperHalfOfTwoPartPoem(bothHalves, half, boundary)) {
      completeUpperHalf(now, speedSeconds);
      return;
    }

    completeCard(now, speedSeconds);
  }

  function calculateSpeedSeconds(now: number, halfKeys: number) {
    if (!setup.extendTime || missedThisHalf.current) return 0;
    const seconds = (now - halfStartedAt.current) / 1000;
    const { kpm } = typingMetrics(halfKeys, 0, seconds);
    return Math.min(maxSpeedSeconds, Math.floor(kpm / level.kpmPerBonusSecond));
  }

  function completeUpperHalf(now: number, speedSeconds: number) {
    const cleanHalf = !missedThisHalf.current;
    const call = missedThisPoem.current
      ? '後半も頑張れ！'
      : done % 2 === 0 ? 'ナイス！' : 'その調子！';

    markMilestone('上の句クリア', cleanHalf ? halfBonusByMode[mode] + speedSeconds : 0,
      call, now, { speedSeconds });
    missedThisHalf.current = false;
    // 下の句は空の入力から始めます。
    setTyped('');
    setSplitHalf(1);
  }

  function completeCard(now: number, speedSeconds: number) {
    const clean = !missedThisPoem.current;
    const nextStreak = clean ? streak + 1 : 0;
    const extra = Math.min(maxStreakBonus, Math.max(0, nextStreak - 1));

    setStreak(nextStreak);
    // 下の句の途中でヒントを開いた場合も、その札はヒント使用として扱います。
    if (mode === 'recall' && hintShown) setHintedCompletions(value => value + 1);

    const bonus = completionSeconds({ clean, extra, speedSeconds });
    const { points, speedPoints } = cardScore(now, clean);

    markMilestone(completionTitle(clean, nextStreak, extra),
      bonus, praiseFor(extra, clean), now, { points, speedPoints, speedSeconds });

    missedThisPoem.current = false;
    missedThisHalf.current = false;
    setSplitHalf(0);
    setHintShown(false);
    setDone(value => value + 1);
    setTyped('');

    if (index + 1 === order.length && !setup.fixedTime) {
      finishAt(now);
      return;
    }

    cardStartedAt.current = now;
    cardCorrectKeys.current = 0;
    advanceCard();
  }

  function completionSeconds({ clean, extra, speedSeconds }: {
    clean: boolean; extra: number; speedSeconds: number;
  }) {
    const bonusForHalf = mode === 'recall' && half === 1
      ? (hintShown ? recallLowerBonus.hinted : recallLowerBonus.unaided)
      : halfBonusByMode[mode];
    const halfPart = missedThisHalf.current ? 0 : bonusForHalf + speedSeconds;
    const cleanPart = bothHalves && clean ? cleanBonus : 0;
    return halfPart + cleanPart + extra;
  }

  function completionTitle(clean: boolean, nextStreak: number, extra: number) {
    if (extra > 0) return `ノーミス${nextStreak}枚連続！`;
    if (bothHalves) return clean ? 'ノーミスで一首！' : '一首クリア';
    return halfName + 'クリア';
  }

  function praiseFor(extra: number, clean: boolean) {
    if (extra > 0) return 'すごい！';
    return clean ? 'お見事！' : 'いいね！';
  }

  /** 1枚クリアしたときの点数を計算します（無制限練習では0点）。 */
  function cardScore(now: number, clean: boolean) {
    if (setup.endless) return { points: 0, speedPoints: 0 };

    const basePoints = mode === 'recall' && hintShown ? levels.split.points : level.points;
    const secondsOnCard = (now - cardStartedAt.current) / 1000;
    const { kpm } = typingMetrics(cardCorrectKeys.current, 0, secondsOnCard);

    // 100正打/分なら基本点の10％、250正打/分で上限の25％。点数は整数に丸めます。
    const speedPoints = speedPointsFor(basePoints, kpm);
    const cleanPoints = clean ? cleanPointsFor(basePoints) : 0;
    return { points: basePoints + cleanPoints + speedPoints, speedPoints };
  }

  /** 次の札へ。山札を使い切ったら作り直します。 */
  function advanceCard() {
    if (index + 1 < order.length) {
      setIndex(index + 1);
      return;
    }
    // 固定時間では百首を打ち切っても時計が優先。山札を一巡するごとに再抽選します。
    setOrder(followingDeck.current ?? shufflePoems(allPoems, current.no));
    followingDeck.current = null;
    setIndex(0);
  }

  /** ヒント（暗唱モードの下の句）を開きます。 */
  function showHint() {
    setHintShown(true);
  }

  // --- 入力の受け付け -----------------------------------------------------
  // プレイ中だけ購読し、各レンダー直後に最新の状態と同期します。
  useEffect(() => {
    if (!playing) return;
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  });

  function handleKey(event: KeyboardEvent) {
    if (shouldIgnoreKey(event)) return;

    if (event.key === 'Escape') {
      event.preventDefault();
      prepareRound();
      return;
    }
    if (event.key === 'Enter' && recallingLower) {
      event.preventDefault();
      if (!event.repeat) showHint();
      return;
    }
    // 任意の Space で採点・効果音・スクロールが起きないようにします。
    if (event.key === ' ' || event.key === '　') {
      event.preventDefault();
      return;
    }
    if (!isTypingKey(event)) return;

    event.preventDefault();
    typeKey(event.key.toLowerCase());
  }

  function shouldIgnoreKey(event: KeyboardEvent) {
    // 設定ボタンにフォーカスしている間は、Enter/Space でそのボタンを操作できます。
    const onSettingsButton = event.target instanceof Element
      && event.target.closest('#settings button');
    if (onSettingsButton) return true;

    if (event.key === 'Backspace') {
      event.preventDefault();
      return true;
    }
    if (event.ctrlKey || event.metaKey || event.altKey || event.isComposing) return true;
    return !isTypingKey(event) && !isControlKey(event.key);
  }

  /** 1文字ぶんの入力を判定します。 */
  function typeKey(key: string) {
    const now = performance.now();

    // タイマー更新の直前に打たれた分も、制限時間を越えていれば採点しません。
    if (setup.countdown && now >= deadline.current) {
      setLeft(0);
      finishAt(deadline.current);
      return;
    }

    const next = typed + key;
    const guide = match(next);
    if (soundOn && audioRef.current) playKeySound(audioRef.current, guide === null);

    if (guide === null) {
      registerMiss();
      return;
    }
    registerHit(now, next, guide);
  }

  function registerMiss() {
    missedThisPoem.current = true;
    missedThisHalf.current = true;
    setStreak(0);
    setMistakes(value => value + 1);
    setShowMiss(true);
    shakeCard();
  }

  function registerHit(now: number, next: string, guide: NonNullable<ReturnType<typeof match>>) {
    setShowMiss(false);
    recentKeys.current = recentKeys.current.filter(time => time > now - speedWindowMs);
    recentKeys.current.push(now);
    // 画面更新の合間のピークや、完走を決めた最後の打鍵も記録します。
    peakKpm.current = Math.max(peakKpm.current,
      windowKpm(recentKeys.current.length, now - startedAt.current));
    cardCorrectKeys.current += 1;
    setCorrectKeys(value => value + 1);

    const complete = next === guide.map(part => part.keys).join('');
    if (complete) completeHalf(now, next.length);
    else setTyped(next);
  }

  // --- 画面に渡す値 -------------------------------------------------------
  const measured = typingMetrics(correctKeys, mistakes, screen === 'result' ? elapsed.current : liveSeconds);
  const speedNow = playing ? performance.now() : 0;
  const recentCount = playing
    ? recentKeys.current.filter(time => time > speedNow - speedWindowMs).length
    : 0;
  const speedKpm = Math.round(windowKpm(recentCount, speedNow - startedAt.current));
  const remainingCards = setup.deckSize - (setup.fixedTime ? done % setup.deckSize : done);

  return {
    // 状態
    mode, order, index, current, typed, done, hintedCompletions, mistakes, correctKeys,
    showMiss, liveSeconds, score, left, streak, hintShown, milestone,
    // 句の組み立て
    poemLines, boundary, reading, kanaPosition, guideParts, guideLength, verse,
    half, halfName, recallingLower, hiddenGuide, visibleLines,
    // 計測値
    measured, peakKpm, speedKpm, remainingCards, elapsed,
    // 操作
    resetRound, prepareRound, begin, finishAt, showHint, markMilestone,
  };
}

// --- 条件を読みやすくする小さな関数 ---------------------------------------
// if や && を重ねる代わりに、意味のある名前を付けて呼び出します。

/** 暗唱モードで下の句を入力している途中か。 */
function isRecallingLower(mode: VerseMode, half: number) {
  return mode === 'recall' && half === 1;
}

/** ガイド（ローマ字のお手本）を隠すか。 */
function shouldHideGuide(mode: VerseMode, boundary: number | null, recallingLower: boolean, hintShown: boolean) {
  if (mode !== 'recall') return false;
  if (boundary === null) return true; // 上の句と下の句の区切りが分からない札
  return recallingLower && !hintShown;
}

/** 本文を何行表示するか。暗唱モードでは下の句を隠します。 */
function linesToShow(mode: VerseMode, half: 0 | 1, recallingLower: boolean, hintShown: boolean): (0 | 1)[] {
  if (mode === 'full') return [0, 1];
  if (recallingLower && !hintShown) return [];
  return [half];
}

/** 上→下モードの、まだ上の句を打っている段階か。 */
function isUpperHalfOfTwoPartPoem(bothHalves: boolean, half: number, boundary: number | null) {
  if (!bothHalves) return false;
  if (boundary === null) return false;
  return half === 0;
}

/** 文字入力として扱うキーか（修飾キーや特殊キーは除く）。 */
function isTypingKey(event: KeyboardEvent) {
  if (event.repeat) return false;
  return event.key.length === 1;
}

/** ゲーム操作に使う特殊キーか。 */
function isControlKey(key: string) {
  return key === 'Escape' || key === 'Enter' || key === 'Backspace';
}
