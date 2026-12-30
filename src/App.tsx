// 画面全体をつなぐファイルです。
//
// このファイルの仕事は、大きく分けて3つだけです。
//   1. ゲームの設定値（難易度・競技・秒数など）を覚えておく
//   2. いまどの画面を表示するかを決める
//   3. 選ばれた部品（components/ の中身）に必要な値を渡す
//
// 「どうやって点数を計算するか」のような細かい処理は、
// それぞれ専用のファイルに任せています。

import { useEffect, useRef, useState } from 'react';
import {
  cardChoices,      // 枚数指定で選べる枚数（10/25/50/75/100）
  classicDurations, // 100首モードで選べる持ち時間（30/60/90秒）
  defaultDrillCards,
  defaultDrillOrder,
  drillCardChoices,
  drillOrders,
  competitionKeys,  // 競技キーの一覧 ['hundred', 'target', 'fixed']
  firstMode,        // 最初に選ばれている難易度
  levels,           // 難易度ごとの点数や説明文
  nameMaxLength,    // 公開名の最大文字数
  resultTopCount,   // 結果画面に出すランキング件数
  timeChoices,      // 固定時間で選べる秒数
  verseModes,       // 難易度キーの一覧
} from './game-rules';
import type { Competition, DrillOrder, VerseMode } from './game-rules';
import { oneOf, useStoredSetting } from './hooks';
import { loadPlayerName, savePlayerName } from './local-store';
import { handleMenuKey } from './keyboard';
import { usePresence } from './use-presence';
import { describeRound } from './round-setup';
import { useKaruta } from './use-karuta';
import { useAudio } from './use-audio';
import { karutaCardChoices, karutaCardSizes, karutaDefaultCardSize, karutaDefaultDisplay, karutaDefaultReadSpeed, karutaDefaultSeconds, karutaDisplayModes, karutaReadSpeeds, karutaTimeChoices } from './game-rules';
import type { KarutaCardSize, KarutaDisplayMode, KarutaReadSpeed } from './game-rules';
import { useRankingSubmission } from './use-ranking-submission';
import { useRound } from './use-round';
import { HomeScreen } from './components/HomeScreen';
import { HowToPlay } from './components/HowToPlay';
import { KarutaAnswer } from './components/KarutaAnswer';
import { KarutaBoard } from './components/KarutaBoard';
import { MatchHud } from './components/MatchHud';
import { PoetCard } from './components/PoetCard';
import { PoemLine } from './components/PoemLine';
import { RankingScreen } from './components/RankingScreen';
import { ReadingLane } from './components/ReadingLane';
import { ReadyScreen } from './components/ReadyScreen';
import { ResultPanel } from './components/ResultPanel';
import { SetupPanel, SoundSettings } from './components/SetupPanel';
import { placementOf, publicName } from './submission';
import { scoringHelpText } from './copy';
import type { Screen } from './types';

/**
 * 画面の上部に出るヘッダー（ロゴとメニュー）です。
 * プレイ中だけは「中断してトップへ」に切り替わります。
 */
function TopBar({ screen, playing, onNavigate, onQuit, online }: {
  /** いま表示している画面。メニューの強調表示に使います。 */
  screen: Screen;
  /** プレイ中かどうか。true なら中断ボタンを出します。 */
  playing: boolean;
  /** メニューが押されたときに、表示する画面を伝えます。 */
  onNavigate: (screen: Screen) => void;
  /** 「中断してトップへ」が押されたときの動き。 */
  onQuit: () => void;
  /** いま参加している人数。まだ分からなければ null です。 */
  online: number | null;
}) {
  // メニューに並べる項目。左が画面の名前、右が画面に出る文字です。
  const pages = [
    ['settings', '設定'],
    ['how', '遊び方'],
    ['ranking', 'ランキング'],
  ] as const;

  return (
    // <header> はページの見出し部分。ロゴとメニューを横に並べます。
    <header className="topbar">
      {/* ロゴ部分。押すとトップ画面に戻ります。 */}
      <button className="brand" onClick={() => onNavigate('home')} aria-label="歌麻呂タイピング トップへ">
        <span className="brand-mark">歌</span>{/* 「歌」の角印のようなマーク */}
        <span>
          歌麻呂タイピング
          {/* 英語の正式名称。ロゴの下に小さく出します。 */}
          <span className="brand-sub">UTAMARO-BOY TYPING</span>
        </span>
      </button>

      {/* 右側：参加人数とメニュー */}
      <div className="topbar-side">
        {/* いま遊んでいる人の数。読み上げソフトにも伝えます */}
        <span className="online-badge" role="status" aria-live="polite">
          <i className="online-dot" aria-hidden="true" />
          <strong>{online ?? '—'}</strong>人 参加中
        </span>

        {/* ナビゲーション。プレイ中かどうかで中身を切り替えます。 */}
        <nav aria-label="メニュー">
          {playing
            ? <button onClick={onQuit}>中断してトップへ</button>
            : pages.map(([page, label]) => (
                <button key={page} aria-current={screen === page ? 'page' : undefined}
                        onClick={() => onNavigate(page)}>{label}</button>
              ))}
        </nav>
      </div>
    </header>
  );
}

export function App() {
  // === 1. いまどの画面を出すか ============================================

  /** 表示中の画面。'home' ならトップ、'play' ならプレイ中です。 */
  const [screen, setScreen] = useState<Screen>('home');
  /** プレイ中かどうか。何度も書くので名前を付けています。 */
  const playing = screen === 'play';
  /** 結果画面かどうか。 */
  const finished = screen === 'result';

  /** 画面全体の要素。画面が変わったら、キーボードのフォーカスをここへ移します。 */
  const screenRoot = useRef<HTMLElement>(null);
  /** プレイ画面の盤面。プレイ開始時にフォーカスを当て、キー入力を受け取れるようにします。 */
  const boardRef = useRef<HTMLDivElement>(null);
  /** 札のカード。ミスしたときに揺らすアニメーションの対象です。 */
  const cardRef = useRef<HTMLDivElement>(null);
  /** トップ画面の「挑戦をはじめる」ボタン。トップに戻ったときのフォーカス先です。 */
  const startButton = useRef<HTMLButtonElement>(null);

  // === 2. 遊びの設定 ======================================================
  // useStoredSetting は「ブラウザーに保存される設定」を作るためのフックです。
  // 値が変わると自動で保存され、次に開いたときも同じ設定で始められます。

  /** 難易度（上の句だけ／一首まるごと／暗唱 など）。 */
  const [mode, setMode] = useStoredSetting<VerseMode>('mode', firstMode, oneOf(verseModes));
  /** 100首モードの持ち時間（秒）。0 は「時間無制限」です。 */
  const [seconds, setSeconds] = useStoredSetting<number>('seconds', 60, oneOf([0, ...classicDurations]));
  /** 競技の種類（100首モード／枚数指定／固定時間）。 */
  const [competition, setCompetition] = useStoredSetting<Competition>('competition', 'hundred', oneOf(competitionKeys));
  /** 枚数指定タイムアタックの目標枚数。 */
  const [cardTarget, setCardTarget] = useStoredSetting<number>('cardTarget', 10, oneOf(cardChoices));
  /** 固定時間チャレンジの制限時間（秒）。 */
  const [fixedSeconds, setFixedSeconds] = useStoredSetting<number>('fixedSeconds', 60, oneOf(timeChoices));
  /** 競技かるたモードで並べる札の枚数。 */
  const [karutaCards, setKarutaCards] = useStoredSetting<number>('karutaCards', 10, oneOf(karutaCardChoices));
  /** 競技かるたモードの持ち時間（秒）。 */
  const [karutaSeconds, setKarutaSeconds] = useStoredSetting<number>('karutaSeconds', karutaDefaultSeconds, oneOf(karutaTimeChoices));
  /** 競技かるたモードの読唱の速さ。 */
  const [karutaSpeed, setKarutaSpeed] = useStoredSetting<KarutaReadSpeed>(
    'karutaSpeed', karutaDefaultReadSpeed, oneOf(karutaReadSpeeds.map(item => item.key)));
  /** 競技かるたモードの盤面の描き方。 */
  const [karutaDisplay, setKarutaDisplay] = useStoredSetting<KarutaDisplayMode>(
    'karutaDisplay', karutaDefaultDisplay, oneOf(karutaDisplayModes.map(item => item.key)));
  /** 競技かるたモードの札の大きさ。 */
  const [karutaCardSize, setKarutaCardSize] = useStoredSetting<KarutaCardSize>(
    'karutaCardSize', karutaDefaultCardSize, oneOf(karutaCardSizes.map(item => item.key)));
  /** 練習で出す札の並べ方（苦手から／決まり字が短い順など）。 */
  const [drillOrder, setDrillOrder] = useStoredSetting<DrillOrder>(
    'drillOrder', defaultDrillOrder, oneOf(drillOrders.map(item => item.key)));
  /** 練習で出す札の枚数。 */
  const [drillCards, setDrillCards] = useStoredSetting<number>(
    'drillCards', defaultDrillCards, oneOf(drillCardChoices));
  /** プレイ中に開く音の設定パネルが開いているか。 */
  const [settingsOpen, setSettingsOpen] = useState(false);

  // === 3. 音・ラウンド・送信のしくみ ======================================
  // どれも「フック」と呼ばれる仕組みです。
  // フックは、その中で状態（state）と処理をひとまとめにした再利用できる部品です。

  /** 効果音・BGM・応援音声のオンオフと、音を鳴らす準備。 */
  /** いま参加している人数（サーバーへ定期的に知らせて受け取ります）。 */
  const online = usePresence();

  const audio = useAudio(playing);
  /** 設定値から決まる、今回のプレイ条件（制限時間や枚数など）。 */
  const setup = describeRound({
    competition, mode, seconds, cardTarget, fixedSeconds, drillOrder, drillCards,
  });
  /** 競技かるたモードか。画面の作りが根本的に違うので分けて扱います。 */
  const karuta = competition === 'karuta';
  /** いま選んでいる難易度の詳細（点数・説明文）。 */
  const level = levels[mode];

  /** 1回のプレイの進行（入力判定・点数・次の札へ進む処理など）。 */
  const round = useRound({
    screen, setScreen, setup, mode, enabled: competition !== 'karuta',
    soundOn: audio.soundOn, voiceOn: audio.voiceOn,
    audioRef: audio.audioRef, cardRef, boardRef,
  });

  /** 競技かるたモードの進行（読唱・札の選択・下の句の判定）。 */
  const karutaRound = useKaruta({
    screen, setScreen,
    // 競技かるたモード以外では止めます（use-round とは表裏の関係です）。
    enabled: competition === 'karuta',
    cardCount: karutaCards,
    roundSeconds: karutaSeconds,
    readSpeed: karutaSpeed,
    display: karutaDisplay,
    soundOn: audio.soundOn,
    audioRef: audio.audioRef,
    boardRef,
  });

  // === 4. 公開する名前 ====================================================
  // ランキングに載る名前です。入力した内容はブラウザーに保存します。

  /** 入力欄の中身。 */
  const [name, setName] = useState(loadPlayerName);
  /** 名前を何回変更したか。サーバーが古い名前で上書きしないために使います。 */
  const [revision, setRevision] = useState(0);

  /** 名前が入力されたときの処理。長すぎる分は切り、端末にも保存します。 */
  function changeName(next: string) {
    const trimmed = next.slice(0, nameMaxLength);
    setName(trimmed);
    savePlayerName(trimmed);
  }

  // === 5. ランキングへの送信 ==============================================
  /** 結果をサーバーへ送り、その状態（送信中・成功・失敗）を管理します。 */
  const submission = useRankingSubmission({
    // 競技かるたモードは専用の状態から送ります。
    finished, endless: karuta ? false : setup.endless, competition,
    mode,
    limit: karuta ? karutaCards : setup.rankingLimit,
    done: karuta ? karutaRound.done : round.done,
    score: karuta ? karutaRound.score : round.score,
    elapsedSeconds: karuta ? karutaRound.elapsed.current : round.elapsed.current,
    peakKpm: karuta ? karutaRound.peakKpm.current : round.peakKpm.current,
    averageKpm: karuta ? karutaRound.measured.kpm : round.measured.kpm,
    mistakes: karuta ? karutaRound.mistakes : round.mistakes,
    correct: karuta ? karutaRound.correctKeys : round.correctKeys,
    // スコアは保存せず、この入力からサーバー側でも計算し直せるようにします。
    inputs: karuta ? karutaRound.inputs : round.inputs,
    name: publicName(name), revision,
  });

  // === 6. 画面の切り替え ==================================================

  // 画面が変わったら、ページの先頭までスクロールし、
  // キーボード操作の起点（フォーカス）を新しい画面へ移します。
  useEffect(() => {
    window.scrollTo?.(0, 0);

    // 設定画面では、いま選ばれている競技にフォーカスを当てます。
    // これで開いた直後から矢印キーで選び直せます。
    if (screen === 'settings') {
      const checked = screenRoot.current?.querySelector<HTMLInputElement>('input[name="competition"]:checked');
      checked?.focus({ preventScroll: true });
      return;
    }
    // プレイ中以外は画面全体にフォーカスを当てて、Esc などを受け取れるようにします。
    if (screen !== 'play') screenRoot.current?.focus({ preventScroll: true });
  }, [screen]);

  /**
   * いまの競技の進行役を返します。
   * 競技かるたモードだけ画面の作りが違うため、共通の操作をここで振り分けます。
   */
  function activeRound() {
    return karuta ? karutaRound : round;
  }

  /** 前回の記録を消して、開始待ち画面へ進みます。 */
  function prepareRound() {
    submission.reset();
    activeRound().prepareRound();
  }

  /** プレイをやめてトップ画面へ戻ります。 */
  function returnToMenu() {
    submission.reset();
    round.resetRound();
    karutaRound.resetRound();
    setScreen('home');
    // 描画が終わってから、トップの開始ボタンへフォーカスを戻します。
    requestAnimationFrame(() => startButton.current?.focus({ preventScroll: true }));
  }

  /**
   * 設定画面の「挑戦をはじめる」が押されたとき。
   * 音の準備をしてから開始待ちへ進みます。
   */
  function startRound() {
    audio.enableAudio();
    activeRound().prepareRound();
  }

  /**
   * 開始待ち画面からプレイを始めます。
   * ここでも音の準備をします。キーボードだけで進んだ場合、
   * startRound を通らないため音が準備されないままになっていたのを防ぎます。
   */
  function beginRound() {
    audio.enableAudio();
    activeRound().begin();
  }

  // マウスを使わなくても、Enter / Space / Esc だけで画面を進められるようにします。
  // プレイ中のキー入力は use-round.ts が担当するので、ここでは対象外です。
  useEffect(() => {
    const target = screen;
    const keyboardScreens: Screen[] = ['home', 'settings', 'ready', 'result'];
    if (!keyboardScreens.includes(target)) return;

    window.addEventListener('keydown', handleShortcut);
    return () => window.removeEventListener('keydown', handleShortcut);

    /** キーが押されたときの入口。 */
    function handleShortcut(event: KeyboardEvent) {
      // 入力欄やボタンの上では、その部品の操作を優先します。
      if (isTypingTarget(event.target) || isModifier(event)) return;

      if (event.key === 'Escape') {
        handleEscape(target, event);
        return;
      }
      if (!isStartKey(event.key)) return;

      event.preventDefault();
      advance(target);
    }

    /** Esc キー：ひとつ前の画面へ戻ります。 */
    function handleEscape(current: Screen, event: KeyboardEvent) {
      if (current === 'home') return; // トップでは何もしません。
      event.preventDefault();
      if (current === 'result') {
        prepareRound();
        return;
      }
      setScreen(current === 'settings' ? 'home' : 'settings');
    }

    /** Enter / Space キー：今の画面から次の画面へ進みます。 */
    function advance(current: Screen) {
      if (current === 'home') {
        setScreen('settings');
        return;
      }
      if (current === 'ready') {
        beginRound();
        return;
      }
      prepareRound();
    }
  }, [screen, karuta]);

  /** 入力欄やボタンの上にフォーカスがあるか。 */
  function isTypingTarget(target: EventTarget | null) {
    if (!(target instanceof Element)) return false;
    return Boolean(target.closest('button, a, input, select, textarea, [contenteditable="true"]'));
  }

  /** 修飾キー（Shift など）の同時押しや、入力変換中かどうか。 */
  function isModifier(event: KeyboardEvent) {
    return event.defaultPrevented || event.isComposing || event.repeat
      || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey;
  }

  /** 画面を進めるキーか（Enter または Space）。 */
  function isStartKey(key: string) {
    return key === 'Enter' || key === ' ';
  }

  // === 7. 画面に渡す値 ====================================================
  /** 今回の記録のID。結果画面のランキングで「今回」の行を強調するのに使います。 */
  const resultId = finished ? submission.id : undefined;
  /** 今回の順位（1位なら1、圏外なら0）。 */
  const placement = placementOf(submission.rows, resultId);
  /** 開始待ち画面に出す条件の説明文。 */
  const conditionText = setup.drill
    ? drillCards + '枚を練習します（採点なし）'
    : setup.classic
      ? (setup.endless ? '時間無制限' : '持ち時間 ' + seconds + '秒')
      : (setup.timeAttack ? cardTarget + '枚の完走タイムを競います' : fixedSeconds + '秒間のクリア枚数を競います');
  /**
   * 設定画面の下部に出す説明文。
   * 点数ルールは1文ずつの配列で受け取り、1文を1行として表示します。
   * 長い文章をまとめて流し込むと、語の途中で折り返して読みにくくなるためです。
   */
  const setupNotes: string[] = karuta
    ? [
        `制限時間は${karutaSeconds}秒です。打ち切るまで、正しい札かどうかは分かりません。`,
        'ミスしたときは Backspace で入力を取り消して、打ち直せます。',
      ]
    : setup.drill
      ? [
          '決まり字（その札だと分かる先頭の文字）だけを見せます。続きを思い出して打ちましょう。',
          drillOrders.find(item => item.key === drillOrder)?.help ?? '',
          '間違えた札は端末に記録され、次回「苦手から」で先に出ます。採点とランキングはありません。',
        ].filter(Boolean)
      : setup.endless
        ? ['採点なしで100首を練習できます。途中でやめるときは Esc を押します。']
        : scoringHelpText({
          mode, level, extendTime: setup.extendTime,
          bothHalves: setup.mode !== 'upper' && setup.mode !== 'lower',
          roundSeconds: setup.roundSeconds,
        });

  // === 8. 画面の表示 ======================================================
  // ここから下は「どの画面に何を表示するか」を書いた部分です。
  // <main> はページ全体、その中に画面ごとの部品を並べています。

  return (
    // screen-xxx というクラスを付けて、画面ごとに見た目を変えられるようにしています。
    // tabIndex={-1} は「プログラムからフォーカスできる」という意味です。
    <main className={'shell screen-' + screen} ref={screenRoot} tabIndex={-1}>
      {/* ヘッダー：ロゴとメニュー */}
      <TopBar screen={screen} playing={playing} online={online}
              onNavigate={setScreen} onQuit={returnToMenu} />

      {/* 画面1：トップ。大きな歌の札と開始ボタンを表示します。 */}
      {screen === 'home' && (
        <HomeScreen startButton={startButton}
                    openSettings={() => setScreen('settings')}
                    openRanking={() => setScreen('ranking')} />
      )}

      {/* 画面2：開始待ち。条件を確認して Enter で始めます。 */}
      {screen === 'ready' && (
        <ReadyScreen matchLabel={setup.matchLabel} levelLabel={setup.drill ? '決まり字だけを見て打つ' : level.label}
                     conditionText={conditionText}
                     onBegin={beginRound} onBack={() => setScreen('settings')} />
      )}

      {/* 画面3：設定・プレイ・結果。この3つは同じ枠の中身を切り替えて表示します。 */}
      {(screen === 'settings' || playing || finished) && (
        <section className="game-wrap">
          {/*
            見出し：プレイ中は競技名、結果では「今回の成績」、設定では「設定」。
            設定画面では、右端に音の設定を置きます（画面の上部で切り替えられるように）。
          */}
          <div className="game-head">
            <div><h2>{playing ? setup.matchLabel : finished ? '今回の成績' : '設定'}</h2></div>
            {screen === 'settings' && (
              <SoundSettings soundOn={audio.soundOn} bgmOn={audio.bgmOn} voiceOn={audio.voiceOn}
                             onToggleSound={audio.toggleSound} onToggleMusic={audio.toggleMusic}
                             onToggleVoice={audio.toggleVoice} />
            )}
          </div>

          {/* 設定フォーム。結果画面では表示しません。 */}
          {!finished && (
            // onKeyDown で矢印キーによる選択移動を扱います（keyboard.ts）。
            <div onKeyDown={playing ? undefined : event => handleMenuKey(event, prepareRound)}>
              <SetupPanel
                competition={competition} mode={mode}
                seconds={seconds} cardTarget={cardTarget} fixedSeconds={fixedSeconds}
                playing={playing} soundOpen={settingsOpen}
                soundOn={audio.soundOn} bgmOn={audio.bgmOn} voiceOn={audio.voiceOn}
                // 難易度や持ち時間を変えたら、進行中の記録をリセットします。
                onChangeMode={value => { round.resetRound(); setMode(value); }}
                onChangeSeconds={value => { round.resetRound(); setSeconds(value); }}
                onChangeCompetition={value => { round.resetRound(); karutaRound.resetRound(); setCompetition(value); }}
                onChangeCardTarget={setCardTarget}
                onChangeFixedSeconds={setFixedSeconds}
                karutaCards={karutaCards} karutaSeconds={karutaSeconds}
                karutaSpeed={karutaSpeed} karutaDisplay={karutaDisplay}
                karutaCardSize={karutaCardSize}
                onChangeKarutaCards={value => { round.resetRound(); karutaRound.resetRound(); setKarutaCards(value); }}
                onChangeKarutaSeconds={value => { karutaRound.resetRound(); setKarutaSeconds(value); }}
                onChangeKarutaSpeed={setKarutaSpeed}
                onChangeKarutaDisplay={setKarutaDisplay}
                onChangeKarutaCardSize={setKarutaCardSize}
                drillOrder={drillOrder}
                drillCards={drillCards}
                onChangeDrillOrder={setDrillOrder}
                onChangeDrillCards={setDrillCards}
                onToggleSoundOpen={() => setSettingsOpen(open => !open)}
                onToggleSound={audio.toggleSound}
                onToggleMusic={audio.toggleMusic}
                onToggleVoice={audio.toggleVoice}
                onStart={startRound}
              />
            </div>
          )}

          {/* 競技状況の数値（残り時間・クリア枚数・速度・スコア）。 */}
          {(playing || finished) && (
            <MatchHud
              playing={playing} finished={finished}
              fixedTime={karuta ? true : setup.fixedTime}
              countdown={karuta ? true : setup.countdown}
              left={karuta ? karutaRound.left : round.left}
              // 残り時間のバーの長さを決める基準。時間延長がある競技では60秒を下限にします。
              timeBudget={karuta ? Math.max(1, karutaSeconds)
                : setup.extendTime ? Math.max(60, setup.roundSeconds) : Math.max(1, setup.roundSeconds)}
              done={karuta ? karutaRound.done : round.done}
              deckSize={karuta ? karutaCards : setup.deckSize}
              remainingCards={karuta ? karutaRound.remaining.length : round.remainingCards}
              speedKpm={karuta ? karutaRound.speedKpm : round.speedKpm}
              score={karuta ? karutaRound.score : round.score}
              endless={karuta ? false : setup.endless}
              elapsedSeconds={finished ? (karuta ? karutaRound.elapsed.current : round.elapsed.current)
                : karuta ? karutaRound.liveSeconds : round.liveSeconds}
            />
          )}

          {/* 盤面：プレイ中は札と入力ガイド、結果では成績を表示します。 */}
          {(playing || finished) && (
            <div ref={boardRef} tabIndex={-1}
                 className={'play-board ' + (playing ? 'is-playing' : '')}>
              {/*
                盤面の上端：状態（プレイ中／結果）と難易度・何枚目か。
                競技かるたは上の HUD に残り枚数が出ているので重複を避け、
                この行自体を出しません（縦の高さを節約します）。
              */}
              {(!karuta || !playing) && (
                <div className="board-top">
                  <span><i className="tiny-dot" /> {playing ? 'NOW PLAYING' : 'RESULT'}</span>
                  <span className="board-progress">
                    {karuta
                      ? <>競技かるた</>
                      : <>{setup.drill ? '札を覚える練習' : level.label}{playing && `　${round.done + 1}枚目`}</>}
                  </span>
                </div>
              )}

              {/* 加点のお知らせ。点数が入ったときだけ一瞬表示されます。 */}
              <div className="milestone-slot" role="status">
                {round.milestone && <MilestoneBadge milestone={round.milestone} />}
              </div>

              {playing && karuta ? (
                <>
                  {/* 競技かるたモードの盤面：読手の欄と、3段に並べた取り札 */}
                  <KarutaBoard
                    cards={karutaRound.cards}
                    display={karutaDisplay}
                    cardSize={karutaCardSize}
                    takenNos={karutaRound.taken}
                    matchedNos={karutaRound.matches.map(match => match.no)}
                    doneKanaOf={no => karutaRound.matches.find(match => match.no === no)?.doneKana ?? 0}
                    idleBoard={karutaRound.typed.length === 0}
                    readUnits={karutaRound.readUnits}
                    readFinished={karutaRound.readFinished}
                    readProgress={karutaRound.readProgress}
                    readingNo={karutaRound.readingNo}
                    mistakes={karutaRound.mistakes}
                    missRate={karutaRound.measured.missRate}
                  />

                  {/* 読まれた下の句を打つ欄。札を選ぶ操作はなく、最初から打てます */}
                  <KarutaAnswer
                    typed={karutaRound.typed}
                    decided={karutaRound.decided}
                    lowerUnits={karutaRound.activeLowerUnits}
                    doneKana={karutaRound.activeDoneKana}
                    guideParts={karutaRound.activeGuide}
                    guideLength={karutaRound.activeGuideLength}
                    showMiss={karutaRound.showMiss}
                    judgement={karutaRound.judgement}
                    matchCount={karutaRound.matches.length}
                  />
                </>
              ) : playing ? (
                <>
                  {/* 札のカード：歌人の絵・本文・ローマ字ガイドをまとめた枠 */}
                  <div ref={cardRef} className="poem-card">
                    {/* 歌人の肖像と名前。key を変えると新しい札として読み込み直します。 */}
                    <PoetCard key={round.current.no} poem={round.current} />

                    {/* 「上の句」「下の句」など、いま打つ範囲の見出し */}
                    <span className="half-label">
                      {round.drill
                        ? '決まり字だけを見て、続きを打つ'
                        : round.hiddenGuide ? '下の句を思い出して入力' : round.halfName}
                    </span>

                    {/*
                      練習モード：決まり字（その札だと分かる先頭の文字）だけを見せます。
                      続きは自分で思い出して打つので、覚える練習になります。
                    */}
                    {round.drill && (
                      <div className="poem-upper active-verse drill-kimariji">
                        <span className="drill-kimariji-text">{round.kimariji}</span>
                        <small className="drill-kimariji-note">
                          {`残り ${Math.max(0, round.guideLength - round.typed.length)} 打`}
                        </small>
                      </div>
                    )}

                    {/* 歌の本文。難易度によって1行だけ／2行まとめて表示します。 */}
                    {!round.drill && round.visibleLines.map(line => (
                      <div key={line} className="poem-upper active-verse">
                        <VerseText round={round} line={line} />
                      </div>
                    ))}

                    {/* 入力部分。暗唱モードで本文を隠しているときは、打った文字だけを表示します。 */}
                    {round.hiddenGuide
                      ? <RecallInput typed={round.typed} showMiss={round.showMiss} />
                      : <ReadingLane key={round.current.no + '-' + round.half}
                                     parts={round.guideParts} typed={round.typed} showMiss={round.showMiss} />}

                    {/* 進み具合を示す細いバー。打った文字数の割合だけ伸びます。 */}
                    <div className="typing-track">
                      <span style={{ width: `${Math.min(100, round.typed.length / round.guideLength * 100)}%` }} />
                    </div>
                  </div>

                  {/* 操作のヒント。使えるキーだけを出します。 */}
                  <div className="keyboard-hint">
                    {round.recallingLower && !round.hintShown && <><kbd>Enter</kbd> で下の句のヒント　</>}
                    <kbd>Esc</kbd> で開始待ちに戻る
                  </div>
                </>
              ) : (
                /* 結果画面：枚数・スコア・成績・名前の変更・再挑戦 */
                <ResultPanel
                  done={karuta ? karutaRound.done : round.done}
                  elapsedSeconds={karuta ? karutaRound.elapsed.current : round.elapsed.current}
                  score={karuta ? karutaRound.score : round.score}
                  totalCards={karuta ? karutaCards : setup.deckSize}
                  endless={karuta ? false : setup.endless}
                  drill={setup.drill}
                  timeAttack={karuta ? false : setup.timeAttack}
                  fixedTime={karuta ? false : setup.fixedTime}
                  cardTarget={cardTarget} fixedSeconds={fixedSeconds}
                  mode={karuta ? 'karuta' : setup.mode}
                  hintedCompletions={round.hintedCompletions}
                  measured={karuta ? karutaRound.measured : round.measured}
                  peakKpm={karuta ? karutaRound.peakKpm.current : round.peakKpm.current}
                  recordStatus={submission.status} saveFailed={submission.failed}
                  placement={placement} name={name}
                  submittedName={submission.savedName}
                  onChangeName={changeName}
                  // 名前を反映するたびに revision を増やし、サーバーへ再送します。
                  onSubmitName={() => setRevision(value => value + 1)}
                  onResend={submission.resend}
                  onRestart={prepareRound}
                  breakdown={karuta ? karutaRound.breakdown : round.breakdown}
                  roundSeconds={karuta ? karutaSeconds : setup.roundSeconds}
                  deckSize={karuta ? karutaCards : setup.deckSize}
                  rows={submission.rows}
                  globalRows={submission.globalRows}
                  globalPlacement={placementOf(submission.globalRows, resultId)}
                  resultId={resultId}
                  title={karuta ? '競技かるた・' + karutaCards + '枚ランキング' : setup.matchLabel + 'ランキング'}
                  rulesLabel={karuta ? '読まれた下の句を探して打つ' : level.label}
                  topCount={resultTopCount}
                />
              )}

              {/*
                盤面の下端。
                競技かるたではミス・ミス率を読手の欄にまとめて出しているので、
                この行は出しません（縦の高さを節約し、その分を札に回します）。
              */}
              {!(playing && karuta) && (
              <div className="board-stats">
                {!karuta && <div><span>ミス</span><b>{round.mistakes}</b></div>}
                {playing && !karuta && <div><span>ミス率</span><b>{round.measured.missRate}%</b></div>}
                {playing && !karuta && round.streak > 0 && (
                  <div><span>ノーミス連続</span><b>{round.streak}<small> 枚</small></b></div>
                )}
                <div className="board-tip">
                  {karuta
                    ? <>読まれた歌の下の句を探して打ちます。<br />打ち切るまで、正しい札かどうかは分かりません。</>
                    : setup.endless
                      ? <>100首を練習できます。<br />点数はつかず、ランキングにも登録されません。</>
                      : setup.objective}
                </div>
              </div>
              )}
            </div>
          )}

          {/* 設定画面の下部：目標・難易度の説明・点数ルール。
              開始ボタンは設定の四角（SetupPanel）の最下部に置きます */}
          {screen === 'settings' && (
            <div className="setup-start">
              <div className="setup-lead">
                <p className="setup-objective">
                  {karuta
                    ? `${karutaCards}枚の札から、読まれた上の句の下の句を探して打ちます。`
                    : setup.objective}
                </p>
                <p className="setup-help">
                  {karuta
                    ? '読手が上の句を読みます。読み終わりを待たずに打てます。下の句が同じ字で始まる札はどちらも反応し、1枚に絞れるまで下の句は表示されません。'
                    : setup.drill
                      ? '本文は見せず、決まり字（その札だと分かる先頭の文字）だけを出します。間違えた札は端末に記録され、次回「苦手から」で先に出ます。'
                      : level.help}
                </p>
                {/* 点数の決まりは採点のある競技だけ。練習では出しません（上の説明と重なるため） */}
                {!setup.drill && (
                  <div className="setup-scoring">
                    {setupNotes.map(note => <p key={note}>{note}</p>)}
                  </div>
                )}
                {!setup.endless && !karuta && <p className="setup-note">成績は「名無し」として、この条件のランキングに自動で登録されます。結果画面で名前を変えられます。</p>}
              </div>
            </div>
          )}
        </section>
      )}

      {/* 画面4：遊び方とランキング。どちらも1枚のカードとして表示します。 */}
      {(screen === 'how' || screen === 'ranking') && (
        <section className="lower-grid">
          {screen === 'how'
            ? <HowToPlay />
            : <RankingScreen />}
        </section>
      )}

      {/* フッター：トップへ戻るボタンと著作権表示 */}
      <footer>
        {screen !== 'home' && !playing && <button onClick={() => setScreen('home')}>← トップへ</button>}
        <span>© 2026 UTAMARO-BOY TYPING</span>
      </footer>
    </main>
  );
}

// === 小さな表示部品 =======================================================

/**
 * 加点のお知らせ（「ノーミスで一首！ ＋506点」など）。
 * 点数・秒数・内訳のうち、0より大きいものだけを表示します。
 */
function MilestoneBadge({ milestone }: {
  /** 表示する内容。null なら何も出しません。 */
  milestone: ReturnType<typeof useRound>['milestone'];
}) {
  if (!milestone) return null;
  return (
    <span className="milestone">
      {milestone.title}
      {milestone.points > 0 && <b>＋{milestone.points}点</b>}
      {milestone.seconds > 0 && <b>＋{milestone.seconds}秒</b>}
      {/* 内訳は小さめの文字で添えます */}
      {milestone.speedSeconds > 0 && <small>うち速度 ＋{milestone.speedSeconds}秒</small>}
    </span>
  );
}

/**
 * 札の本文を表示します。
 * 漢字にルビを振れたら PoemLine を使い、振れない札は素の文章にします。
 */
function VerseText({ round, line }: {
  /** プレイの状態。本文や読みの位置が入っています。 */
  round: ReturnType<typeof useRound>;
  /** 0 なら上の句、1 なら下の句。 */
  line: 0 | 1;
}) {
  if (!round.poemLines) return <PlainVerse round={round} line={line} />;

  return (
    <PoemLine units={round.poemLines[line]} position={round.kanaPosition} reading={round.reading} />
  );
}

/** ルビが作れないときの表示。本文の下に読みを小さく添えます。 */
function PlainVerse({ round, line }: { round: ReturnType<typeof useRound>; line: 0 | 1 }) {
  const text = round.verse;
  /** 上の句と下の句の区切り位置が分かっているか。 */
  const hasBoundary = round.boundary !== null;
  /** 読みを表示するか。区切りがあれば常に、なければ暗唱以外で下の句のとき。 */
  const showReading = hasBoundary || (round.mode !== 'recall' && line === 1);

  return (
    <>
      {text}
      {showReading && (
        <small className="verse-reading">
          {hasBoundary
            ? (line === 0 ? round.reading.slice(0, round.boundary!) : round.reading.slice(round.boundary!))
            : round.reading}
        </small>
      )}
    </>
  );
}

/**
 * 暗唱モードで本文を隠しているときの入力欄。
 * 打った文字だけを大きく表示し、ミスのときは枠を赤くします。
 */
function RecallInput({ typed, showMiss }: {
  /** ここまで打った文字列。 */
  typed: string;
  /** ミスした直後かどうか。 */
  showMiss: boolean;
}) {
  return (
    <div className={'recall-input' + (showMiss ? ' recall-miss' : '')}>
      {/* まだ何も打っていないときは「…」を出します */}
      <span>{typed || '…'}</span>
      {showMiss && <strong>ミス</strong>}
    </div>
  );
}
