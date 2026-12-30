// 競技かるたモードの進行をまとめたフックです。
//
// 1枚あたりの流れは次のとおりです。
//   1. 読手が上の句を一文字ずつ読む（読み終わりを待たずに打ち始められます）
//   2. 読まれた上の句の下の句を、盤面から探して打つ
//   3. 打ち切った瞬間に判定する。打つまで正誤は分からない
//   4. 正解なら札が消え、次の札へ。時間切れで終了
//
// 実際の競技かるたでは、札を「選ぶ」操作はありません。
// 読まれた歌の下の句が書かれた札を、その場で打ち抜くだけです。
// そのため、最初からどの札にも打ち込めるようにしています。

import { useEffect, useMemo, useRef, useState } from 'react';
import type React from 'react';
import {
  karutaDisplayScoreRate, karutaFoulPenaltySeconds, karutaJudgeHoldMs, karutaMistakeHoldMs,
  karutaMultiplier, levels, speedWindowMs,
} from './game-rules';
import type { KarutaDisplayMode, KarutaReadSpeed } from './game-rules';
import { drawCards, lowerReadingOf, lowerUnitsOf, poemReadUnits, readingOrder } from './karuta-reader';
import type { LowerUnit, ReaderUnit } from './karuta-reader';
import { allPoems } from './poem-text';
import { compileReading, completedKana } from './roman-guide';
import {
  emptyBreakdown, scoreInputsOf, scoreRound, typingMetrics, windowKpm,
} from './scoring';
import type { ScoreBreakdown } from './scoring';
import type { ScoreInputs } from './types';
import { playKeySound } from './sounds';
import type { GuidePart, Screen } from './types';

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
  /** 札の見た目。絵だけのほうが難しいため、点数に倍率を掛けます。 */
  display: KarutaDisplayMode;
  /** 効果音を鳴らすか。 */
  soundOn: boolean;
  /** 音を出すための AudioContext。 */
  audioRef: React.MutableRefObject<AudioContext | null>;
  /** 盤面の要素（フォーカスと、ミスしたときの揺れに使います）。 */
  boardRef: React.RefObject<HTMLDivElement | null>;
  /**
   * 競技かるたモードが選ばれているか。
   * 選ばれていないときは、時計もキー入力も動かしません。
   *
   * use-round と同じ考え方です。止めておかないと、ほかの競技を遊んでいるときにも
   * このフックの時計が動き、締切（未設定＝0）を過ぎたと判断して
   * すぐ結果画面へ飛んでしまいます。
   */
  enabled?: boolean;
};

/** 入力に合っている1枚の札。 */
export type KarutaMatch = {
  /** 札の番号。 */
  no: number;
  /** 先頭からのローマ字ガイド。 */
  guide: GuidePart[];
  /** ガイドのキーをつないだ文字列。打ち切ったかの判定に使います。 */
  keys: string;
  /** 打ち終えたかなの数。文字の色分けに使います。 */
  doneKana: number;
};

/** 入力と照らし合わせて、1枚の札の候補を作ります。合わなければ null です。 */
function matchCard(no: number, reading: string, input: string): KarutaMatch | null {
  const guide = compileReading(reading)(input);
  if (!guide) return null;
  return {
    no,
    guide,
    keys: guide.map(part => part.keys).join(''),
    // 打ち終えたかなの数は、ガイドの先頭から数えます（「きゃ」のような2文字のかなも1音です）。
    doneKana: completedKana(guide, input.length),
  };
}

/** 競技かるたモードの状態と操作を返します。 */
export function useKaruta(options: Options) {
  const { screen, setScreen, cardCount, roundSeconds, readSpeed, display, soundOn, audioRef, boardRef } = options;
  /** このモードが有効か（ほかの競技を選んでいるときは false）。 */
  const enabled = options.enabled !== false;
  const playing = screen === 'play' && enabled;

  // --- 盤面 ---------------------------------------------------------------
  /** 盤面の札。最初に選んだ枚数ぶんだけ、無作為な順番で並びます。 */
  const [cards, setCards] = useState(allPoems);
  /** まだ取られていない札の番号。 */
  const [remaining, setRemaining] = useState<number[]>([]);
  /** すでに取った札の番号。 */
  const [taken, setTaken] = useState<number[]>([]);

  // --- 読唱 ---------------------------------------------------------------
  /**
   * 読手が読み終えた区切り（漢字＋読み）。
   * ひらがなだけでなく漢字も出したいので、文字列ではなく組で持ちます。
   */
  const [readUnits, setReadUnits] = useState<LowerUnit[]>([]);
  /** 読唱が終わったか。 */
  const [readFinished, setReadFinished] = useState(false);
  /** 読唱の進み具合（0〜1）。 */
  const [readProgress, setReadProgress] = useState(0);
  /** いま読んでいる札の番号。 */
  const [readingNo, setReadingNo] = useState<number | null>(null);
  /** 読唱のコマ（文字と読みを、時間を空けて出すための予定表）。 */
  const steps = useRef<ReaderUnit[]>([]);
  /** 読唱のタイマー。片づけに使います。 */
  const readTimer = useRef<number | null>(null);
  /** 次の札へ進む予約。正解した直後に待つ時間を、片づけられるように保持します。 */
  const advanceTimer = useRef<number | null>(null);

  // --- 入力 ---------------------------------------------------------------
  /** ここまで打った文字列。 */
  const [typed, setTyped] = useState('');
  /**
   * 打った文字列の最新値。
   *
   * state は再描画されてからでないと新しい値を読めません。
   * 速く打つと再描画が追いつかず、1文字前の値で判定してしまうため、
   * 入力のたびに即座に更新される箱（ref）にも同じ値を持たせます。
   */
  const typedRef = useRef('');
  /** 直前の判定結果。正解・ミスの表示に使います。 */
  const [judgement, setJudgement] = useState<'correct' | 'miss' | null>(null);
  /** ミスした回数の合計。 */
  const [mistakes, setMistakes] = useState(0);
  /** 正しく打てたキーの合計。 */
  const [correctKeys, setCorrectKeys] = useState(0);
  /** ミスの表示を出すか。 */
  const [showMiss, setShowMiss] = useState(false);
  /** 点数の内訳。結果画面に「どうやってこの点になったか」を出すために残します。 */
  const [breakdown, setBreakdown] = useState<ScoreBreakdown>(emptyBreakdown());
  /** スコアを計算したときの入力。スコアの代わりにこれを保存します。 */
  const [inputs, setInputs] = useState<ScoreInputs | null>(null);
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
  /** ミスの揺れ。続けてミスしたときに前の揺れを止めるために保持します。 */
  const missShake = useRef<Animation | null>(null);
  /** ミスの表示を消すタイマー。打ち直しのたびに延ばし直します。 */
  const missTimer = useRef<number | null>(null);
  /** いま探している札を表示し始めた時刻（1枚あたりの速さに使います）。 */
  const cardStartedAt = useRef(0);
  /** いまの札で正しく打てたキー数。 */
  const cardKeys = useRef(0);
  /** いまの札でミスしたか。正確さの計算に使います。 */
  const missedOnCard = useRef(false);
  /**
   * お手つき（読まれた札ではない札を打ち切った）の回数の合計。
   *
   * ただの打ち間違い（ミス）とは分けて数えます。お手つきは、ほかの札を
   * 最後まで打ち切ってしまったという、より大きな取り違えだからです。
   * スコアの減点と、残り時間の減少に使います。
   */
  const fouls = useRef(0);
  /**
   * 「とりかかり」の合計秒数。
   *
   * 読手が読み始めてから、その札を打ち終えるまでの時間です。
   * 札を覚えている人ほど、読みが終わる前に取り終えるので短くなります。
   */
  const reactionSeconds = useRef(0);
  /** いまの札の読唱を始めた時刻（「とりかかり」の計測に使います）。 */
  const readingStartedAt = useRef(0);
  /*
   * 成績の最新値（画面に出す値と同じもの）。
   *
   * 時計のタイマーは、始めた時点の値（state）を覚えたまま動き続けます。
   * 終了の判定をその中から呼ぶと、古い値（0枚・0打）で採点してしまうため、
   * 最新の値をここにも持っておき、採点ではこちらを使います。
   */
  const takenRef = useRef<number[]>([]);
  const correctKeysRef = useRef(0);
  const mistakesRef = useRef(0);

  // --- 読み ---------------------------------------------------------------
  /** 札の番号ごとの下の句の読み。毎回計算し直さないよう、一度だけ作ります。 */
  const lowerReadings = useMemo(() => {
    const table = new Map<number, string>();
    for (const poem of allPoems) table.set(poem.no, lowerReadingOf(poem.no));
    return table;
  }, []);

  /**
   * いまの入力に合っている札の一覧。
   *
   * 下の句が同じ字で始まる札は複数あります（「あきの」「あきかぜ」など）。
   * 打ち進めている間は、そのすべてを候補として同時に扱います。
   * 最後まで打ち切ったときに初めて、どれが正解だったかが確定します。
   */
  const matches = useMemo<KarutaMatch[]>(() => {
    const found: KarutaMatch[] = [];
    for (const no of remaining) {
      const reading = lowerReadings.get(no);
      if (!reading) continue;
      const match = matchCard(no, reading, typed);
      if (match) found.push(match);
    }
    return found;
  }, [remaining, typed, lowerReadings]);

  /**
   * お手本にする1枚。
   * 打ち手が打ちたいのは「読まれた札」の下の句なので、それを優先します。
   * 打った文字が読まれた札から外れたときだけ、残った候補の先頭に切り替えます。
   */
  const active = matches.find(match => match.no === readingNo) ?? matches[0] ?? null;

  /**
   * 打っている札が1枚に絞られたか。
   *
   * 下の句の先頭が同じ札が2枚以上ある間は（「あきの」「あきかぜ」など）、
   * どれを打っているのかまだ確定しません。その状態でガイドを出すと、
   * 読まれた歌ではないほうの下の句を見せてしまうことになるため、
   * 候補が1枚になるまで下の句は出しません。
   */
  const decided = matches.length === 1;

  /**
   * いま打っている札の下の句（漢字と読み）。
   * ローマ字ガイドの上に、漢字表記で出すために使います。
   */
  const activeLowerUnits = useMemo(
    () => (active ? lowerUnitsOf(active.no) : []),
    [active?.no],
  );
  /** いま打っている札で、打ち終えた音の数。漢字表記の色分けに使います。 */
  const activeDoneKana = active ? active.doneKana : 0;
  /**
   * いま打っている札のローマ字ガイド。
   * 打ち始めてから出すので、まだ何も打っていないときは使いません。
   */
  const activeGuide = active ? active.guide : [];
  /** ガイド全体のキー数。進み具合の計算に使います。 */
  const activeGuideLength = active ? active.keys.length : 0;

  // --- 読唱の実行 ---------------------------------------------------------
  // 読唱が終わったら、タイマーを止めて「読み終わった」状態にします。
  function finishReading() {
    if (readTimer.current !== null) window.clearTimeout(readTimer.current);
    readTimer.current = null;
    setReadUnits(steps.current);
    setReadProgress(1);
    setReadFinished(true);
  }

  /** 読唱を最初から再生します。 */
  function startReading(no: number) {
    // 前の読唱が残っていたら止めます。
    if (readTimer.current !== null) {
      window.clearTimeout(readTimer.current);
      readTimer.current = null;
    }

    const built = poemReadUnits(no, readSpeed);
    steps.current = built;
    // 「とりかかり」は読み始めからの時間で測ります。
    readingStartedAt.current = performance.now();
    setReadingNo(no);
    setReadUnits([]);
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
      // i 文字目までは読み終えた、という形で少しずつ増やします。
      setReadUnits(built.slice(0, index + 1));
      elapsedMs += step.delayMs;
      setReadProgress(total > 0 ? elapsedMs / total : 1);
      index += 1;
      readTimer.current = window.setTimeout(tick, step.delayMs);
    }

    tick();
  }

  /** 読唱と、次の札へ進む予約を止めます（画面を離れるとき）。 */
  function stopReading() {
    if (readTimer.current !== null) {
      window.clearTimeout(readTimer.current);
      readTimer.current = null;
    }
    if (advanceTimer.current !== null) {
      window.clearTimeout(advanceTimer.current);
      advanceTimer.current = null;
    }
  }

  useEffect(() => stopReading, []);

  // --- 操作 ---------------------------------------------------------------

  /** 打っている文字を消します。判定の表示は残します（正解の余韻を消さないため）。 */
  function clearTyping() {
    typedRef.current = '';
    setTyped('');
    setShowMiss(false);
  }

  /** 記録をすべて消して初期状態に戻します。 */
  function resetRound() {
    stopReading();
    if (missTimer.current !== null) window.clearTimeout(missTimer.current);
    missTimer.current = null;
    missShake.current?.cancel();
    missShake.current = null;
    setCards(allPoems);
    setRemaining([]);
    setTaken([]);
    setReadingNo(null);
    clearTyping();
    setJudgement(null);
    setMistakes(0);
    mistakesRef.current = 0;
    setCorrectKeys(0);
    correctKeysRef.current = 0;
    takenRef.current = [];
    setLiveSeconds(0);
    setLeft(roundSeconds);
    setScore(0);
    elapsed.current = 0;
    cardKeys.current = 0;
    missedOnCard.current = false;
    setBreakdown(emptyBreakdown(roundSeconds));
    setInputs(null);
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
    cardStartedAt.current = now;
    cardKeys.current = 0;
    missedOnCard.current = false;
    fouls.current = 0;
    reactionSeconds.current = 0;
    takenRef.current = [];
    correctKeysRef.current = 0;
    mistakesRef.current = 0;
    setBreakdown(emptyBreakdown(roundSeconds));
    setInputs(null);
    setScreen('play');
  }

  /**
   * プレイを終えて結果画面へ移ります。
   * 完走したかどうかで点数は変わりません（完走の価値は速さの倍率で反映されます）。
   */
  function finishAt(now: number) {
    elapsed.current = (now - startedAt.current) / 1000;
    stopReading();
    /*
     * 点数はプレイ全体で1回だけ計算します。
     *
     * 競技かるたは「読まれた上の句から下の句を思い出し、盤面から探して打つ」遊びです。
     * 一首をまるごと覚えていないと取れないので、ほかの難易度より高い倍率にします。
     * 「札のみ」は絵だけを頼りに探すぶん、さらに高い倍率です。
     */
    const takenCount = takenRef.current.length;
    /** 計算に使った入力。あとから式を変えても再計算できるよう、そのまま保存します。 */
    const scoreOptions = {
      cards: takenCount,
      keys: correctKeysRef.current,
      misses: mistakesRef.current,
      seconds: Math.max(0.001, elapsed.current),
      multiplier: karutaMultiplier * karutaDisplayScoreRate(display),
      cardsPerMinute: cardCount,
      /*
       * 1枚あたりの打数は理論値を使います（ミスで打ち直したぶんを除くため）。
       * かるたは下の句だけを打つので、下の句の長さ（約32打）と同じ扱いです。
       */
      keysPerCard: levels.lower.keysPerCard,
      roundSeconds,
      // 取った枚数に比例して伸びます（5枚で1.0）。
      boardCards: cardCount,
      // 読み始めから取り終えるまでの平均時間。「覚えているか」を点数に映します。
      reactionSeconds: reactionSeconds.current,
      reactionCards: takenCount,
      // お手つき（読まれた札ではない札を取った）の回数。
      fouls: fouls.current,
    };
    const result = scoreRound(scoreOptions);
    setInputs(scoreInputsOf(scoreOptions));
    setScore(result.points);
    setBreakdown(result.breakdown);
    setScreen('result');
  }

  /**
   * 次に読む札を選びます。
   * 同じ札を続けて読まないようにするだけなので、順番はその都度混ぜ直します。
   * 残り札を引数で受け取れるのは、判定直後の古い state を避けるためです。
   */
  function nextReading(from: number[]) {
    const candidates = from.filter(no => no !== readingNo);
    const nextNo = readingOrder(candidates.length ? candidates : from)[0];
    if (nextNo === undefined) {
      finishAt(performance.now());
      return;
    }
    // 次の札を探し始める時刻を記録します（1枚あたりの速さに使います）。
    cardStartedAt.current = performance.now();
    cardKeys.current = 0;
    startReading(nextNo);
  }

  /** ミスしたときに盤面を左右に小さく揺らします。 */
  function shakeBoard() {
    missShake.current?.cancel();
    const board = boardRef.current;
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (!board?.animate || reduced) return;

    // 同じ要素のまま再生し直すので、連続ミスでも入力を妨げません。
    missShake.current = board.animate(
      [0, -4, 4, -3, 3, -1, 0].map(x => ({ transform: `translateX(${x}px)` })),
      { duration: 200, easing: 'linear' },
    );
  }

  /** ミスを記録し、盤面を揺らして「ミス」と表示します。 */
  function registerMiss() {
    missedOnCard.current = true;
    mistakesRef.current += 1;
    setMistakes(mistakesRef.current);
    setShowMiss(true);
    setJudgement('miss');
    shakeBoard();

    if (missTimer.current !== null) window.clearTimeout(missTimer.current);
    missTimer.current = window.setTimeout(() => {
      setShowMiss(false);
      setJudgement(current => (current === 'miss' ? null : current));
    }, karutaMistakeHoldMs);
  }

  /**
   * 下の句を打ち切ったときに呼ばれます。
   *
   * 「どの札を打ち切ったか」は引数で受け取ります。打ち切った直後の state はまだ古いためです。
   * 読まれた札を打ち切っていれば正解で、札が盤面から消えます。
   * 読まれた札ではない札を打ち切ったときは「お手つき」です。札は取らず、
   * 打った文字をすべて取り消して「何も打っていない状態」に戻します。
   */
  function finishCard(cardNos: number[], now: number) {
    // 本来の競技かるたと同じく、読まれた歌ではない札を取ったら「お手つき」です。
    // 下の句の先頭が同じ札を打ち進め、短いほうを先に打ち切ったときに起きます。
    const isCorrect = readingNo === null || cardNos.includes(readingNo);

    if (!isCorrect) {
      // 失敗しても盤面は変えません。入力だけを消し、最初の状態から打ち直せます。
      fouls.current += 1;
      clearTyping();
      registerMiss();
      // お手つきは時間も失います。残りが短いときは0にせず、最低1秒は残します。
      takeAwayTime(karutaFoulPenaltySeconds);
      return;
    }

    const nextRemaining = remaining.filter(no => !cardNos.includes(no));
    setRemaining(nextRemaining);
    takenRef.current = [...takenRef.current, ...cardNos];
    setTaken(takenRef.current);

    /*
     * 「とりかかり」。読み始めから、この札を打ち終えるまでの時間です。
     * 札を覚えている人ほど、読み終わる前に取り終えるので短くなります。
     */
    if (readingStartedAt.current > 0) {
      reactionSeconds.current += Math.max(0, (now - readingStartedAt.current) / 1000);
      readingStartedAt.current = 0;
    }

    // 点数はプレイ全体で1回だけ計算します（結果画面で確定）。
    missedOnCard.current = false;
    setJudgement('correct');
    clearTyping();

    // 正解の余韻を少し置いてから次の札へ進みます。
    if (advanceTimer.current !== null) window.clearTimeout(advanceTimer.current);
    advanceTimer.current = window.setTimeout(() => {
      advanceTimer.current = null;
      setJudgement(null);
      nextReading(nextRemaining);
    }, karutaJudgeHoldMs);

    if (nextRemaining.length === 0) finishAt(now);
  }

  /**
   * 残り時間を減らします（お手つきの罰）。
   * 残り1秒を切らないようにして、取り返す余地を残します。
   */
  function takeAwayTime(seconds: number) {
    if (!(seconds > 0) || !(deadline.current > 0)) return;
    const now = performance.now();
    const shortened = Math.max(now + 1000, deadline.current - seconds * 1000);
    deadline.current = Math.min(deadline.current, shortened);
    setLeft(Math.max(0, Math.ceil((deadline.current - now) / 1000)));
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
    const first = readingOrder(remaining)[0];
    if (first !== undefined) startReading(first);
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
    // Backspace は「いまの入力をまるごと取り消す」操作です。
    // 1文字ずつ消すのではなく、ほかの札に打ち直せる状態へ戻します。
    if (event.key === 'Backspace') {
      event.preventDefault();
      clearTyping();
      setJudgement(null);
      return;
    }
    // Space は採点やスクロールの原因になるので受け付けません。
    if (event.key === ' ' || event.key === '　') {
      event.preventDefault();
      return;
    }
    if (event.key.length !== 1 || event.repeat) return;
    event.preventDefault();
    typeKey(event.key.toLowerCase());
  }

  /** 1文字ぶんの入力を判定します。 */
  function typeKey(key: string) {
    const now = performance.now();

    // タイマー更新の直前に打たれた分も、制限時間を越えていれば採点しません。
    if (now >= deadline.current) {
      setLeft(0);
      finishAt(deadline.current);
      return;
    }

    // 直前の描画を待たずに、いま打った文字をそのまま使います。
    const next = typedRef.current + key;
    // 入力のたびに作り直します。古い state を参照しないためです。
    const candidates = matchingCards(next);

    if (soundOn && audioRef.current) playKeySound(audioRef.current, candidates.length === 0);

    if (!candidates.length) {
      // どの札の下の句にも続かない文字です。
      registerMiss();
      return;
    }

    setShowMiss(false);
    recentKeys.current = recentKeys.current.filter(time => time > now - speedWindowMs);
    recentKeys.current.push(now);
    peakKpm.current = Math.max(peakKpm.current,
      windowKpm(recentKeys.current.length, now - startedAt.current));
    cardKeys.current += 1;
    correctKeysRef.current += 1;
    setCorrectKeys(correctKeysRef.current);

    // 打った文字がガイド全体と一致した札があれば、その札を取ります。
    // 下の句が同じ字で始まる札が複数あっても、打ち切った時点で決まります。
    const finished = candidates.filter(item => item.keys === next);
    if (finished.length) {
      typedRef.current = '';
      setTyped('');
      finishCard(finished.map(item => item.no), now);
      return;
    }

    typedRef.current = next;
    setTyped(next);
  }

  /** いまの入力に合っている札を返します（判定用に、state ではなく引数から作ります）。 */
  function matchingCards(input: string) {
    const found: KarutaMatch[] = [];
    for (const no of remaining) {
      const reading = lowerReadings.get(no);
      if (!reading) continue;
      const match = matchCard(no, reading, input);
      if (match) found.push(match);
    }
    return found;
  }

  // --- 画面に渡す値 -------------------------------------------------------
  /** ミス率・平均速度。 */
  const measured = typingMetrics(correctKeys, mistakes, playing ? liveSeconds : elapsed.current);
  /** いまの入力速度。 */
  const speedNow = playing ? performance.now() : 0;
  const recentCount = playing
    ? recentKeys.current.filter(time => time > speedNow - speedWindowMs).length
    : 0;
  const speedKpm = Math.round(windowKpm(recentCount, speedNow - startedAt.current));
  return {
    // 盤面
    cards, remaining, taken,
    // 読唱
    readUnits, readFinished, readProgress, readingNo,
    // 入力
    typed, judgement, showMiss,
    matches, decided, activeGuide, activeGuideLength, activeLowerUnits, activeDoneKana,
    // 成績
    done: taken.length, mistakes, correctKeys, measured, peakKpm, speedKpm,
    liveSeconds, left, elapsed, score, breakdown, inputs,
    // 操作
    resetRound, prepareRound, begin, finishAt,
  };
}
