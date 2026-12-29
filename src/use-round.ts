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
  recallHintedMultiplier,
  recallLowerBonus,
  speedWindowMs,
} from './game-rules';
import type { VerseMode } from './game-rules';
import { acquireCardImage, cardArtwork } from './poem-cards';
import { alignPoem, allPoems, poemReading, upperReadingLength } from './poem-text';
import { compileReading, completedKana } from './roman-guide';
import {
  allocateTimeBonus, completionBonus, emptyBreakdown, scoreCard, speedBonusSeconds,
  summarizeBreakdown, typingMetrics, windowKpm,
} from './scoring';
import type { ScoreBreakdown } from './scoring';
import { shufflePoems } from './round-setup';
import type { RoundSetup } from './round-setup';
import { cheer, playKeySound, playTimeBonusSound } from './sounds';
import type { Milestone, Screen } from './types';

/** useRound を呼ぶときに渡す値（App.tsx から受け取ります）。 */
type Options = {
  /** いま表示している画面。'play' のときだけ入力を受け付けます。 */
  screen: Screen;
  /** 画面を切り替える関数（プレイ開始・結果表示に使います）。 */
  setScreen: (screen: Screen) => void;
  /**
   * このモードを使うか。
   * 競技かるたモードでは盤面の作りが違うため、こちらは止めておきます。
   * 止めないと両方がキー入力を受け取り、ミス数が二重に数えられます。
   */
  enabled?: boolean;
  /** 今回のプレイ条件（制限時間・枚数・採点の有無など）。 */
  setup: RoundSetup;
  /** 選んでいる難易度。 */
  mode: VerseMode;
  /** 効果音を鳴らすか。 */
  soundOn: boolean;
  /** 応援の音声を読み上げるか。 */
  voiceOn: boolean;
  /** 音を出すための AudioContext。まだ準備できていなければ null。 */
  audioRef: React.MutableRefObject<AudioContext | null>;
  /** 札のカード要素（ミスしたときに揺らします）。 */
  cardRef: React.RefObject<HTMLDivElement | null>;
  /** 盤面の要素（プレイ開始時にフォーカスを当てます）。 */
  boardRef: React.RefObject<HTMLDivElement | null>;
};

/** プレイの状態と操作をまとめて返します。 */
export function useRound(options: Options) {
  const { screen, setScreen, setup, mode, soundOn, voiceOn, audioRef, cardRef, boardRef } = options;
  /** このモードが有効か（競技かるたモードでは false）。 */
  const enabled = options.enabled !== false;
  const playing = screen === 'play' && enabled;
  const level = levels[mode];

  // --- 進行状況（画面の表示に使う値） -------------------------------------
  /** 今回の山札。シャッフル済みの札が順番に入っています。 */
  const [order, setOrder] = useState(allPoems);
  /** 山札の何枚目を解いているか（0 から始まります）。 */
  const [index, setIndex] = useState(0);
  /** いま打った文字列。間違えると増えず、正しく打つと1文字ずつ伸びます。 */
  const [typed, setTyped] = useState('');
  /** クリアした枚数。 */
  const [done, setDone] = useState(0);
  /** 暗唱モードでヒントを見て完了した枚数（結果画面の内訳に使います）。 */
  const [hintedCompletions, setHintedCompletions] = useState(0);
  /** ミスした回数の合計。ミス率の計算に使います。 */
  const [mistakes, setMistakes] = useState(0);
  /** 正しく打てたキーの合計。ミス率と速度の計算に使います。 */
  const [correctKeys, setCorrectKeys] = useState(0);
  /** ミスの表示を出すか。少し経つと自動で消えます。 */
  const [showMiss, setShowMiss] = useState(false);
  /** プレイ中の経過時間（秒）。画面上の時計に表示します。 */
  const [liveSeconds, setLiveSeconds] = useState(0);
  /** 現在のスコア（点）。 */
  const [score, setScore] = useState(0);
  /**
   * 点数の内訳。結果画面で「どうやってこの点になったか」を出すために残します。
   * 最後の1枚の倍率ではなく、プレイ全体で実際に使った倍率の平均を持ちます。
   */
  const [breakdown, setBreakdown] = useState<ScoreBreakdown>(emptyBreakdown());
  /** 残り時間（秒）。 */
  const [left, setLeft] = useState(setup.roundSeconds);
  /** 連続でノーミスした枚数。0 に戻るとボーナスも止まります。 */
  const [streak, setStreak] = useState(0);
  /** 暗唱モードでヒントを開いたか。 */
  const [hintShown, setHintShown] = useState(false);
  /** 分割モードで、いま上の句（0）か下の句（1）か。 */
  const [splitHalf, setSplitHalf] = useState<0 | 1>(0);
  /** 一瞬だけ出す加点のお知らせ。null のときは非表示です。 */
  const [milestone, setMilestone] = useState<Milestone | null>(null);

  // --- 時間や打鍵の記録（画面に出さないので再描画しなくてよいもの） --------
  // useRef は「値を覚えておく箱」です。書き換えても画面は描き直されません。
  /** プレイを始めた時刻（performance.now() のミリ秒）。 */
  const startedAt = useRef(0);
  /** 制限時間の締切時刻。時間延長のたびに後ろへずらします。 */
  const deadline = useRef(0);
  /** 終了時の経過時間（秒）。結果画面で使います。 */
  const elapsed = useRef(0);
  /** 直近の打鍵時刻の一覧。入力速度を計算するために5秒ぶんだけ残します。 */
  const recentKeys = useRef<number[]>([]);
  /** これまでの最高速度（正打/分）。 */
  const peakKpm = useRef(0);
  /** いまの札を表示し始めた時刻（速度加点の計算に使います）。 */
  const cardStartedAt = useRef(0);
  /** いまの句を打ち始めた時刻（時間延長の計算に使います）。 */
  const halfStartedAt = useRef(0);
  /** いまの札で正しく打てたキー数。 */
  const cardCorrectKeys = useRef(0);
  /** この札でミスしたか。ノーミス加点の判定に使います。 */
  const missedThisPoem = useRef(false);
  /** この句でミスしたか。時間延長の判定に使います。 */
  const missedThisHalf = useRef(false);
  /** 固定時間チャレンジで、百首を使い切ったあとに使う次の山札。 */
  const followingDeck = useRef<typeof allPoems | null>(null);
  /** 加点のお知らせを1件ずつ区別するための番号。 */
  const bonusId = useRef(0);
  /** 札ごとの得点の記録。結果画面の内訳（正打数・倍率）に使います。 */
  const cards = useRef<ScoreBreakdown['cards']>([]);
  /** 完走ボーナス。結果画面に出すため、確定した値を残します。 */
  const finishBonus = useRef(0);
  /** ミスしたときの揺れアニメーション。連続ミスで重ならないように保持します。 */
  const missShake = useRef<Animation | null>(null);

  // --- 句の組み立て（いま打つ範囲の文字とローマ字ガイド） ------------------
  /** いま解いている札。山札の末尾を超えないようにしています。 */
  const current = order[Math.min(index, order.length - 1)];
  /** 1枚の札を上→下の2回に分けて打つ難易度か（分割・一首・暗唱）。 */
  const bothHalves = mode === 'split' || mode === 'full' || mode === 'recall';
  /** いま上の句（0）か下の句（1）か。 */
  const half = bothHalves ? splitHalf : mode === 'lower' ? 1 : 0;

  /** 本文の各文字が読みの何文字目にあたるか。ルビの表示に使います。 */
  const poemLines = useMemo(
    () => alignPoem(current.upper, current.lower, current.reading),
    [current],
  );
  /** 上の句の読みが何文字目までか。null なら句の区切りが分からない札です。 */
  const boundary = upperReadingLength(current, poemLines);
  /** 札全体の読み（空白を除いたもの）。 */
  const reading = poemReading(current);
  /** いま打つ範囲が読みの何文字目から始まるか。 */
  const offset = half === 1 && boundary !== null ? boundary : 0;
  /** いま打つ範囲の読み。上の句だけを打つときは上の句のぶんだけにします。 */
  const activeReading = half === 0 && boundary !== null ? reading.slice(0, boundary) : reading.slice(offset);

  /** 入力が正しいかを調べる関数。compileReading が作って返します。 */
  const match = useMemo(() => compileReading(activeReading), [activeReading]);
  /** いま表示すべきローマ字ガイド。入力が途中でも、そこまでのガイドを返します。 */
  const guideParts = match(typed) ?? match('')!;
  /** 本文のどこまで打ち終えたか（読みの文字数）。ルビの色分けに使います。 */
  const kanaPosition = offset + completedKana(guideParts, typed.length);
  /** ガイド全体のキー数。進み具合のバーを計算するのに使います。 */
  const guideLength = guideParts.reduce((total, part) => total + part.keys.length, 0);

  /** 「上の句」「下の句」「一首」の表示名。 */
  const halfName = boundary === null ? '一首' : half === 0 ? '上の句' : '下の句';
  /** 画面に出す本文。 */
  const verse = boundary === null
    ? current.upper + ' ' + current.lower
    : half === 0 ? current.upper : current.lower;
  /** 暗唱モードで、下の句を入力している最中か。 */
  const recallingLower = isRecallingLower(mode, half);
  /** ローマ字ガイドを隠すか（暗唱モードで本文を思い出してもらう場面）。 */
  const hiddenGuide = shouldHideGuide(mode, boundary, recallingLower, hintShown);
  /** 本文を何行表示するか（0=上の句、1=下の句）。 */
  const visibleLines = linesToShow(mode, half, recallingLower, hintShown);

  // --- 画面外の準備 -------------------------------------------------------

  // 次の札の画像を先に読み込んでおきます。
  // 実際の札が来たときに待たずに表示できるようになります。
  useEffect(() => {
    const upcoming = upcomingPoem();
    if (!upcoming) return;

    const artwork = cardArtwork(upcoming.no);
    if (!artwork || typeof Image === 'undefined') return;

    const card = acquireCardImage(artwork);
    return card.release;

    /** 先読みすべき次の札を返します。先読みが不要な場面では undefined。 */
    function upcomingPoem() {
      if (screen === 'ready') return order[0];       // 開始待ちでは最初の札
      if (!playing) return undefined;                // プレイ中以外は先読みしない
      if (order[index + 1]) return order[index + 1]; // 山札に次の札があればそれ
      if (!setup.fixedTime) return undefined;        // 使い切ったら何もしない

      // 最後の札を詠む間に次の山札を確定し、一巡した後も同じ先読み画像を使います。
      followingDeck.current ??= shufflePoems(allPoems, current.no);
      return followingDeck.current[0];
    }
  }, [screen, playing, setup.fixedTime, order, index, current.no]);

  // ミスの表示（赤い枠）は0.42秒だけ出して、自動で消します。
  useEffect(() => {
    if (!playing || !showMiss) return;
    const timer = window.setTimeout(() => setShowMiss(false), 420);
    return () => window.clearTimeout(timer);
  }, [playing, showMiss, mistakes]);

  // 次の札へ移ったら、前の札の揺れアニメーションを止めます。
  useEffect(() => () => {
    missShake.current?.cancel();
    missShake.current = null;
  }, [current.no, playing]);

  // 加点のお知らせは1.6秒で消します。
  useEffect(() => {
    if (!milestone) return;
    const timer = window.setTimeout(() => setMilestone(null), 1600);
    return () => window.clearTimeout(timer);
  }, [milestone]);

  // 0.2秒ごとに時計を更新します。
  // 制限時間のある競技では、0になった時点でプレイを終えます。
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

  /**
   * 記録をすべて消して初期状態に戻します。
   * 設定を変えたとき、やり直すとき、トップへ戻るときに呼びます。
   */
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
    cards.current = [];
    finishBonus.current = 0;
    setBreakdown(emptyBreakdown(setup.roundSeconds));
  }

  /**
   * 山札を作り直して、開始待ちの画面へ移ります。
   * 設定画面の「挑戦をはじめる」から呼ばれます。
   */
  function prepareRound() {
    resetRound();
    followingDeck.current = null;
    setOrder(shufflePoems(allPoems).slice(0, setup.deckSize));
    setScreen('ready');
  }

  /**
   * 実際にプレイを始めます。
   * 開始待ち画面で Enter / Space が押されたときに呼ばれます。
   */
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
    cards.current = [];
    finishBonus.current = 0;
    setBreakdown(emptyBreakdown(setup.roundSeconds));
    setScreen('play');
  }

  /**
   * プレイを終えて結果画面に移ります。
   *
   * completedCards は「最後まで打ち切った枚数」です。時間切れで終わったときは
   * その時点の枚数を渡してもらい、完走していなければ完走ボーナスは0になります。
   */
  function finishAt(now: number, completedCards = done, completedAll = false) {
    elapsed.current = (now - startedAt.current) / 1000;
    // 完走ボーナスは、最後まで打ち切ったときだけ加点します。
    const bonus = completedAll ? finishBonusPoints(completedCards) : 0;
    if (bonus > 0) setScore(previous => previous + bonus);
    setBreakdown(summarizeBreakdown([...cards.current], setup.roundSeconds, bonus));
    setScreen('result');
  }

  /** ミスしたときに札を左右に小さく揺らします。 */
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

  /**
   * 加点や延長を画面に出し、点数と残り時間に反映します。
   * 「何点入ったか」「何秒延びたか」をまとめて扱うための共通処理です。
   */
  function markMilestone(title: string, bonus: number, call: string, now: number,
    extra: { points?: number; speedSeconds?: number } = {}) {
    // extra に何も入っていなければ 0 として扱います。
    const { points = 0, speedSeconds = 0 } = extra;
    const time = applyTimeBonus(now, bonus);
    const addedSeconds = time.addedSeconds;

    if (points > 0) setScore(previous => previous + points);

    // 通常の延長を先に配分し、速度由来の秒数は実際に増えた分だけ表示します。
    const addedSpeedSeconds = Math.max(0, addedSeconds - (bonus - speedSeconds));
    setMilestone({
      title, seconds: addedSeconds, points,
      speedSeconds: addedSpeedSeconds, id: ++bonusId.current,
    });
    if (voiceOn) cheer(call);
  }

  /**
   * 時間延長を適用します。延長できるのは100首モードだけです。
   * 画面表示と同じ秒単位で配分し、開始時に60秒を超えていても締切は短縮しません。
   */
  function applyTimeBonus(now: number, bonus: number) {
    if (bonus <= 0) return { addedSeconds: 0, remaining: 0 };
    if (!setup.extendTime) return { addedSeconds: 0, remaining: 0 };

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

  /**
   * 打つ速さに応じた延長秒数を求めます。
   * ミスした句と、時間延長のない競技では0秒です。
   */
  function calculateSpeedSeconds(now: number, halfKeys: number) {
    if (!setup.extendTime || missedThisHalf.current) return 0;
    const seconds = (now - halfStartedAt.current) / 1000;
    const { kpm } = typingMetrics(halfKeys, 0, seconds);
    return speedBonusSeconds(kpm, level.kpmPerBonusSecond, maxSpeedSeconds);
  }

  /** 上の句を打ち終えたときの処理（分割モードなど）。下の句の入力へ切り替えます。 */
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

  /**
   * 1枚の札を打ち終えたときの処理。
   * 点数・延長を計算し、次の札へ進むか、プレイを終えるかを決めます。
   */
  function completeCard(now: number, speedSeconds: number) {
    /** この札をミスせずに打ち切ったか。 */
    const clean = !missedThisPoem.current;
    const nextStreak = clean ? streak + 1 : 0;
    const extra = Math.min(maxStreakBonus, Math.max(0, nextStreak - 1));

    setStreak(nextStreak);
    // 下の句の途中でヒントを開いた場合も、その札はヒント使用として扱います。
    if (mode === 'recall' && hintShown) setHintedCompletions(value => value + 1);

    const bonus = completionSeconds({ clean, extra, speedSeconds });
    const scored = cardScore(now);

    // 結果画面の内訳に出せるよう、札ごとの得点と倍率を残します。
    cards.current.push({
      keys: scored.keys, points: scored.points, difficulty: scored.difficulty,
      pressure: scored.pressure, speed: scored.speed, accuracy: scored.accuracy,
    });
    setBreakdown(summarizeBreakdown([...cards.current], setup.roundSeconds, finishBonus.current));

    markMilestone(completionTitle(clean, nextStreak, extra),
      bonus, praiseFor(extra, clean), now, { points: scored.points, speedSeconds });

    missedThisPoem.current = false;
    missedThisHalf.current = false;
    setSplitHalf(0);
    setHintShown(false);
    setDone(value => value + 1);
    setTyped('');

    if (index + 1 === order.length && !setup.fixedTime) {
      // 最後の札を打ち切ったので、枚数は「いまの1枚」を足した数で確定します。
      finishAt(now, done + 1, true);
      return;
    }

    cardStartedAt.current = now;
    cardCorrectKeys.current = 0;
    advanceCard();
  }

  /**
   * 1枚クリアしたときの延長秒数を合計します。
   * 「句のノーミス」「上下ともノーミス」「連続ノーミス」の3種類を足します。
   */
  function completionSeconds({ clean, extra, speedSeconds }: {
    /** この札をミスせずに打ち切ったか。 */
    clean: boolean;
    /** 連続ノーミスによる加算。 */
    extra: number;
    /** 打つ速さによる加算。 */
    speedSeconds: number;
  }) {
    const bonusForHalf = mode === 'recall' && half === 1
      ? (hintShown ? recallLowerBonus.hinted : recallLowerBonus.unaided)
      : halfBonusByMode[mode];
    const halfPart = missedThisHalf.current ? 0 : bonusForHalf + speedSeconds;
    const cleanPart = bothHalves && clean ? cleanBonus : 0;
    return halfPart + cleanPart + extra;
  }

  /** お知らせに出す見出しを決めます（「ノーミス3枚連続！」など）。 */
  function completionTitle(clean: boolean, nextStreak: number, extra: number) {
    if (extra > 0) return `ノーミス${nextStreak}枚連続！`;
    if (bothHalves) return clean ? 'ノーミスで一首！' : '一首クリア';
    return halfName + 'クリア';
  }

  /** 読み上げる掛け声を決めます。 */
  function praiseFor(extra: number, clean: boolean) {
    if (extra > 0) return 'すごい！';
    return clean ? 'お見事！' : 'いいね！';
  }

  /**
   * 1枚クリアしたときの点数を計算します（無制限練習では0点）。
   *
   * 正打数・難易度・制限時間・速さ・正確さを1本の式で掛け合わせます。
   * 計算は scoring.ts に任せ、ここでは「どの札を、何秒で、何打で打ったか」を渡すだけです。
   */
  function cardScore(now: number) {
    const secondsOnCard = Math.max(0.001, (now - cardStartedAt.current) / 1000);
    /** この札で使う難易度の倍率。暗唱でヒントを見た下の句は分割と同じ扱いです。 */
    const difficulty = mode === 'recall' && hintShown && half === 1
      ? recallHintedMultiplier
      : level.multiplier;
    const result = scoreCard({
      difficulty,
      roundSeconds: setup.roundSeconds,
      keys: cardCorrectKeys.current,
      seconds: secondsOnCard,
      missed: missedThisPoem.current,
    });
    if (setup.endless) return { ...result, points: 0 };
    return result;
  }

  /**
   * 完走ボーナス。最後まで打ち切ったときだけ加点します（無制限練習では0点）。
   *
   * 100首モードで全首クリアした場合と、枚数指定タイムアタックで目標枚数を
   * 打ち切った場合が対象です。固定時間チャレンジは時間切れで終わるため対象外です。
   */
  function finishBonusPoints(completedCards: number) {
    if (setup.endless || completedCards <= 0) return 0;
    const { kpm, missRate } = typingMetrics(correctKeys, mistakes, elapsed.current);
    const bonus = completionBonus({
      difficulty: level.multiplier,
      roundSeconds: setup.roundSeconds,
      cards: completedCards,
      averageKpm: kpm,
      missRate: Number(missRate),
    });
    finishBonus.current = bonus;
    return bonus;
  }

  /** 次の札へ進みます。山札を使い切ったら作り直します。 */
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

  // キー入力の受付を始めます。プレイ中だけ有効にし、画面を離れたら解除します。
  // 依存配列を省略しているのは、毎回の描画後に最新の状態で登録し直すためです。
  useEffect(() => {
    if (!playing) return;
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  });

  /** キーが押されたときの入口。役割ごとに早めに return して、入れ子を浅く保ちます。 */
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

  /** ゲームの入力として扱わないキーかどうかを調べます。 */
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

  /** ミスしたときの記録。連続ノーミスの記録もここで途切れます。 */
  function registerMiss() {
    missedThisPoem.current = true;
    missedThisHalf.current = true;
    setStreak(0);
    setMistakes(value => value + 1);
    setShowMiss(true);
    shakeCard();
  }

  /** 正しく打てたときの記録。速度の計算と、句を打ち切ったかの判定をします。 */
  function registerHit(now: number, next: string, guide: NonNullable<ReturnType<typeof match>>) {
    setShowMiss(false);
    recentKeys.current = recentKeys.current.filter(time => time > now - speedWindowMs);
    recentKeys.current.push(now);
    // 画面更新の合間のピークや、完走を決めた最後の打鍵も記録します。
    peakKpm.current = Math.max(peakKpm.current,
      windowKpm(recentKeys.current.length, now - startedAt.current));
    cardCorrectKeys.current += 1;
    setCorrectKeys(value => value + 1);

    // 入力がガイド全体と一致したら、その句は打ち終わりです。
    const complete = next === guide.map(part => part.keys).join('');
    if (complete) completeHalf(now, next.length);
    else setTyped(next);
  }

  // --- 画面に渡す値 -------------------------------------------------------

  /** ミス率・平均速度。結果画面では確定した経過時間を使います。 */
  const measured = typingMetrics(correctKeys, mistakes, screen === 'result' ? elapsed.current : liveSeconds);
  /** 速度を測る基準の時刻。プレイ中以外は0にしておきます。 */
  const speedNow = playing ? performance.now() : 0;
  /** 直近5秒間に打ったキー数。 */
  const recentCount = playing
    ? recentKeys.current.filter(time => time > speedNow - speedWindowMs).length
    : 0;
  /** いまの入力速度（正打/分）。 */
  const speedKpm = Math.round(windowKpm(recentCount, speedNow - startedAt.current));
  /** 残りの枚数。固定時間チャレンジでは山札を周回するので余りで計算します。 */
  const remainingCards = setup.deckSize - (setup.fixedTime ? done % setup.deckSize : done);

  return {
    // 状態
    mode, order, index, current, typed, done, hintedCompletions, mistakes, correctKeys,
    showMiss, liveSeconds, score, left, streak, hintShown, milestone,
    // 句の組み立て
    poemLines, boundary, reading, kanaPosition, guideParts, guideLength, verse,
    half, halfName, recallingLower, hiddenGuide, visibleLines,
    // 計測値
    measured, peakKpm, speedKpm, remainingCards, elapsed, breakdown,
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
