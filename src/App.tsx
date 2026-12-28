// 画面全体をつなぐファイルです。
//
// ゲームのルールや計算は各モジュールに任せ、ここでは
// 「どの画面を表示するか」と「各画面に何を渡すか」だけを扱います。

import { useEffect, useRef, useState } from 'react';
import {
  cardChoices,
  classicDurations,
  competitionKeys,
  firstMode,
  levels,
  nameMaxLength,
  resultTopCount,
  timeChoices,
  verseModes,
} from './game-rules';
import type { Competition, VerseMode } from './game-rules';
import { oneOf, useStoredSetting } from './hooks';
import { loadPlayerName, savePlayerName } from './local-store';
import { describeRound } from './round-setup';
import { useAudio } from './use-audio';
import { useRankingSubmission } from './use-ranking-submission';
import { useRound } from './use-round';
import { HomeScreen } from './components/HomeScreen';
import { HowToPlay } from './components/HowToPlay';
import { MatchHud } from './components/MatchHud';
import { PoetCard } from './components/PoetCard';
import { PoemLine } from './components/PoemLine';
import { RankingScreen } from './components/RankingScreen';
import { RankingTable } from './components/RankingTable';
import { ReadingLane } from './components/ReadingLane';
import { ReadyScreen } from './components/ReadyScreen';
import { ResultPanel } from './components/ResultPanel';
import { SetupPanel } from './components/SetupPanel';
import { placementOf, publicName } from './submission';
import { scoringHelpText } from './copy';
import type { Screen } from './types';

/** ヘッダーのナビゲーション。 */
function TopBar({ screen, playing, onNavigate, onQuit }: {
  screen: Screen;
  playing: boolean;
  onNavigate: (screen: Screen) => void;
  onQuit: () => void;
}) {
  const pages = [
    ['settings', '設定'],
    ['how', '遊び方'],
    ['ranking', 'ランキング'],
  ] as const;

  return (
    <header className="topbar">
      <button className="brand" onClick={() => onNavigate('home')} aria-label="歌麿タイピング トップへ">
        <span className="brand-mark">歌</span>
        <span>歌麿タイピング<span className="brand-sub">UTAMARO-BOY TYPING</span></span>
      </button>
      <nav aria-label="メニュー">
        {playing
          ? <button onClick={onQuit}>中断してトップへ</button>
          : pages.map(([page, label]) => (
              <button key={page} aria-current={screen === page ? 'page' : undefined}
                      onClick={() => onNavigate(page)}>{label}</button>
            ))}
      </nav>
    </header>
  );
}

/** 設定フォームのキーボード操作（矢印で移動、Enterで開始）。 */
function handleMenuKey(event: React.KeyboardEvent<HTMLDivElement>, startAction: () => void) {
  const radio = event.target;
  if (!isRadioInput(radio)) return;
  if (isModifierPressed(event)) return;

  if (event.key === 'Enter' || event.key === ' ') {
    event.preventDefault();
    if (!event.repeat) startAction();
    return;
  }
  if (!isArrowKey(event.key)) return;

  event.preventDefault();
  moveFocus(event, radio);
}

function isRadioInput(target: EventTarget | null): target is HTMLInputElement {
  return target instanceof HTMLInputElement && target.type === 'radio';
}

function isModifierPressed(event: React.KeyboardEvent) {
  return event.nativeEvent.isComposing || event.shiftKey || event.altKey
    || event.ctrlKey || event.metaKey;
}

function isArrowKey(key: string) {
  return key === 'ArrowLeft' || key === 'ArrowRight'
    || key === 'ArrowUp' || key === 'ArrowDown';
}

/**
 * 左右キーは同じ項目の候補を選び、上下キーは別の項目へ移動します。
 * 競技によって最後の項目が変わるため、表示中のラジオボタンから候補を求めます。
 */
function moveFocus(event: React.KeyboardEvent<HTMLDivElement>, radio: HTMLInputElement) {
  const horizontal = event.key === 'ArrowLeft' || event.key === 'ArrowRight';
  const forward = event.key === 'ArrowRight' || event.key === 'ArrowDown';
  const selector = horizontal
    ? 'input[type="radio"][name="' + radio.name + '"]'
    : 'input[type="radio"]:checked';

  const choices = Array.from(event.currentTarget.querySelectorAll<HTMLInputElement>(selector));
  const index = choices.indexOf(radio);
  if (index < 0) return;

  const nextIndex = (index + (forward ? 1 : -1) + choices.length) % choices.length;
  const next = choices[nextIndex];
  next.focus();
  if (horizontal) next.click();
}

export function App() {
  const [screen, setScreen] = useState<Screen>('home');
  const playing = screen === 'play';
  const finished = screen === 'result';
  const screenRoot = useRef<HTMLElement>(null);
  const boardRef = useRef<HTMLDivElement>(null);
  const cardRef = useRef<HTMLDivElement>(null);
  const startButton = useRef<HTMLButtonElement>(null);

  // --- 設定 ---------------------------------------------------------------
  const [mode, setMode] = useStoredSetting<VerseMode>('mode', firstMode, oneOf(verseModes));
  const [seconds, setSeconds] = useStoredSetting<number>('seconds', 60, oneOf([0, ...classicDurations]));
  const [competition, setCompetition] = useStoredSetting<Competition>('competition', 'hundred', oneOf(competitionKeys));
  const [cardTarget, setCardTarget] = useStoredSetting<number>('cardTarget', 10, oneOf(cardChoices));
  const [fixedSeconds, setFixedSeconds] = useStoredSetting<number>('fixedSeconds', 60, oneOf(timeChoices));
  const [settingsOpen, setSettingsOpen] = useState(false);

  const audio = useAudio(playing);
  const setup = describeRound({ competition, mode, seconds, cardTarget, fixedSeconds });
  const level = levels[mode];

  const round = useRound({
    screen, setScreen, setup, mode,
    soundOn: audio.soundOn, voiceOn: audio.voiceOn,
    audioRef: audio.audioRef, cardRef, boardRef,
  });

  // --- 名前と送信 ---------------------------------------------------------
  const [name, setName] = useState(loadPlayerName);
  const [revision, setRevision] = useState(0);

  function changeName(next: string) {
    const trimmed = next.slice(0, nameMaxLength);
    setName(trimmed);
    savePlayerName(trimmed);
  }

  const submission = useRankingSubmission({
    finished, endless: setup.endless, competition, mode, limit: setup.rankingLimit,
    done: round.done, score: round.score, elapsedSeconds: round.elapsed.current,
    peakKpm: round.peakKpm.current, averageKpm: round.measured.kpm,
    mistakes: round.mistakes, correct: round.correctKeys,
    name: publicName(name), revision,
  });

  // --- 画面の切り替え -----------------------------------------------------

  // 画面が変わったら先頭までスクロールし、キーボード操作の起点を移します。
  useEffect(() => {
    window.scrollTo?.(0, 0);
    if (screen === 'settings') {
      const checked = screenRoot.current?.querySelector<HTMLInputElement>('input[name="competition"]:checked');
      checked?.focus({ preventScroll: true });
      return;
    }
    if (screen !== 'play') screenRoot.current?.focus({ preventScroll: true });
  }, [screen]);

  function prepareRound() {
    submission.reset();
    round.prepareRound();
  }

  function returnToMenu() {
    submission.reset();
    round.resetRound();
    setScreen('home');
    requestAnimationFrame(() => startButton.current?.focus({ preventScroll: true }));
  }

  function startRound() {
    audio.enableAudio();
    round.prepareRound();
  }

  /** 結果 → 開始待ち → プレイ をキーだけで進められるようにします。 */
  useEffect(() => {
    const target = screen;
    const keyboardScreens: Screen[] = ['home', 'settings', 'ready', 'result'];
    if (!keyboardScreens.includes(target)) return;

    window.addEventListener('keydown', handleShortcut);
    return () => window.removeEventListener('keydown', handleShortcut);

    function handleShortcut(event: KeyboardEvent) {
      if (isTypingTarget(event.target) || isModifier(event)) return;

      if (event.key === 'Escape') {
        handleEscape(target, event);
        return;
      }
      if (!isStartKey(event.key)) return;

      event.preventDefault();
      advance(target);
    }

    function handleEscape(current: Screen, event: KeyboardEvent) {
      if (current === 'home') return;
      event.preventDefault();
      if (current === 'result') {
        round.prepareRound();
        return;
      }
      setScreen(current === 'settings' ? 'home' : 'settings');
    }

    /** Enter / Space で、今の画面から次の画面へ進みます。 */
    function advance(current: Screen) {
      if (current === 'home') {
        setScreen('settings');
        return;
      }
      if (current === 'ready') {
        round.begin();
        return;
      }
      round.prepareRound();
    }
  }, [screen]);

  function isTypingTarget(target: EventTarget | null) {
    if (!(target instanceof Element)) return false;
    return Boolean(target.closest('button, a, input, select, textarea, [contenteditable="true"]'));
  }

  function isModifier(event: KeyboardEvent) {
    return event.defaultPrevented || event.isComposing || event.repeat
      || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey;
  }

  /** 画面を進めるキーか。 */
  function isStartKey(key: string) {
    return key === 'Enter' || key === ' ';
  }

  const resultId = finished ? submission.id : undefined;
  const placement = placementOf(submission.rows, resultId);
  const conditionText = setup.classic
    ? (setup.endless ? '時間無制限' : '持ち時間 ' + seconds + '秒')
    : (setup.timeAttack ? cardTarget + '枚の完走タイムを競います' : fixedSeconds + '秒間のクリア枚数を競います');

  return (
    <main className={'shell screen-' + screen} ref={screenRoot} tabIndex={-1}>
      <TopBar screen={screen} playing={playing}
              onNavigate={setScreen} onQuit={returnToMenu} />

      {screen === 'home' && (
        <HomeScreen startButton={startButton}
                    openSettings={() => setScreen('settings')}
                    openRanking={() => setScreen('ranking')} />
      )}

      {screen === 'ready' && (
        <ReadyScreen matchLabel={setup.matchLabel} levelLabel={level.label}
                     conditionText={conditionText}
                     onBegin={round.begin} onBack={() => setScreen('settings')} />
      )}

      {(screen === 'settings' || playing || finished) && (
        <section className="game-wrap">
          <div className="game-head">
            <div><h2>{playing ? setup.matchLabel : finished ? '今回の成績' : '設定'}</h2></div>
          </div>

          {!finished && (
            <div onKeyDown={playing ? undefined : event => handleMenuKey(event, prepareRound)}>
              <SetupPanel
                competition={competition} mode={mode}
                seconds={seconds} cardTarget={cardTarget} fixedSeconds={fixedSeconds}
                playing={playing} soundOpen={settingsOpen}
                soundOn={audio.soundOn} bgmOn={audio.bgmOn} voiceOn={audio.voiceOn}
                onChangeCompetition={setCompetition}
                onChangeMode={value => { round.resetRound(); setMode(value); }}
                onChangeSeconds={value => { round.resetRound(); setSeconds(value); }}
                onChangeCardTarget={setCardTarget}
                onChangeFixedSeconds={setFixedSeconds}
                onToggleSoundOpen={() => setSettingsOpen(open => !open)}
                onToggleSound={audio.toggleSound}
                onToggleMusic={audio.toggleMusic}
                onToggleVoice={audio.toggleVoice}
              />
            </div>
          )}

          {(playing || finished) && (
            <MatchHud
              playing={playing} finished={finished} fixedTime={setup.fixedTime} countdown={setup.countdown}
              left={round.left}
              timeBudget={setup.extendTime ? Math.max(60, setup.roundSeconds) : Math.max(1, setup.roundSeconds)}
              done={round.done} deckSize={setup.deckSize} remainingCards={round.remainingCards}
              speedKpm={round.speedKpm} score={round.score} endless={setup.endless} elapsedSeconds={finished ? round.elapsed.current : round.liveSeconds}
            />
          )}

          {(playing || finished) && (
            <div ref={boardRef} tabIndex={-1}
                 className={'play-board ' + (playing ? 'is-playing' : setup.endless ? '' : 'ranked-result')}>
              <div className="board-top">
                <span><i className="tiny-dot" /> {playing ? 'NOW PLAYING' : 'RESULT'}</span>
                <span className="board-progress">
                  {level.label}{playing && `　${round.done + 1}枚目`}
                </span>
              </div>

              <div className="milestone-slot" role="status">
                {round.milestone && <MilestoneBadge milestone={round.milestone} />}
              </div>

              {playing ? (
                <>
                  <div ref={cardRef} className="poem-card">
                    <PoetCard key={round.current.no} poem={round.current} />
                    <span className="half-label">
                      {round.hiddenGuide ? '下の句を思い出して入力' : round.halfName}
                    </span>
                    {round.visibleLines.map(line => (
                      <div key={line} className="poem-upper active-verse">
                        <VerseText round={round} line={line} />
                      </div>
                    ))}
                    {round.hiddenGuide
                      ? <RecallInput typed={round.typed} showMiss={round.showMiss} />
                      : <ReadingLane key={round.current.no + '-' + round.half}
                                     parts={round.guideParts} typed={round.typed} showMiss={round.showMiss} />}
                    <div className="typing-track">
                      <span style={{ width: `${Math.min(100, round.typed.length / round.guideLength * 100)}%` }} />
                    </div>
                  </div>
                  <div className="keyboard-hint">
                    {round.recallingLower && !round.hintShown && <><kbd>Enter</kbd> で下の句のヒント　</>}
                    <kbd>Esc</kbd> で開始待ちに戻る
                  </div>
                </>
              ) : (
                <ResultPanel
                  done={round.done} elapsedSeconds={round.elapsed.current} score={round.score}
                  totalCards={setup.deckSize} endless={setup.endless}
                  timeAttack={setup.timeAttack} fixedTime={setup.fixedTime}
                  cardTarget={cardTarget} fixedSeconds={fixedSeconds} mode={setup.mode}
                  hintedCompletions={round.hintedCompletions} measured={round.measured}
                  peakKpm={round.peakKpm.current}
                  recordStatus={submission.status} saveFailed={submission.failed}
                  placement={placement} name={name} submittedName={publicName(name)}
                  onChangeName={changeName}
                  onSubmitName={() => setRevision(value => value + 1)}
                  onResend={submission.resend}
                  onRestart={prepareRound}
                />
              )}

              {finished && !setup.endless && resultId && submission.rows && (
                <section className="result-ranking" aria-labelledby="result-rank-title">
                  <h3 id="result-rank-title">総合ランキング <small>TOP {resultTopCount}</small></h3>
                  <p className="result-rules">
                    {setup.matchLabel}{setup.classic && '・開始' + seconds + '秒'} ／ {level.label}
                  </p>
                  <p className="result-place">
                    <span>今回の順位</span>
                    {placement > 0
                      ? <strong>{placement}<small>位</small></strong>
                      : <strong className="outside-top">圏外</strong>}
                  </p>
                  <RankingTable rows={submission.rows} currentId={resultId} />
                </section>
              )}

              <div className="board-stats">
                <div><span>ミス</span><b>{round.mistakes}</b></div>
                {playing && <div><span>ミス率</span><b>{round.measured.missRate}%</b></div>}
                {playing && round.streak > 0 && (
                  <div><span>ノーミス連続</span><b>{round.streak}<small> 枚</small></b></div>
                )}
                <div className="board-tip">
                  {setup.endless
                    ? <>100首で練習終了。<br />ランキング対象外の練習モード。</>
                    : setup.objective}
                </div>
              </div>
            </div>
          )}

          {screen === 'settings' && (
            <div className="setup-start">
              <p className="setup-objective">{setup.objective}</p>
              <p className="setup-help">{level.help}</p>
              <p className="setup-scoring">
                {setup.endless
                  ? '採点なしで100首を練習できます。途中でやめるときはEsc。'
                  : scoringHelpText({ mode, level, extendTime: setup.extendTime, bothHalves: setup.mode !== 'upper' && setup.mode !== 'lower' })}
              </p>
              {!setup.endless && <p className="setup-note">成績は「名無し」で総合ランキングに自動登録されます。</p>}
              <button className="start-inline" onClick={startRound} aria-keyshortcuts="Enter Space">
                挑戦をはじめる <span>→</span>
              </button>
            </div>
          )}
        </section>
      )}

      {(screen === 'how' || screen === 'ranking') && (
        <section className="lower-grid">
          {screen === 'how'
            ? <HowToPlay />
            : <RankingScreen initialCompetition={competition} initialMode={mode} initialCards={cardTarget} />}
        </section>
      )}

      <footer>
        {screen !== 'home' && !playing && <button onClick={() => setScreen('home')}>← トップへ</button>}
        <span>© 2026 UTAMARO-BOY TYPING</span>
      </footer>
    </main>
  );
}

/** 加点のお知らせ。 */
function MilestoneBadge({ milestone }: { milestone: ReturnType<typeof useRound>['milestone'] }) {
  if (!milestone) return null;
  return (
    <span className="milestone">
      {milestone.title}
      {milestone.points > 0 && <b>＋{milestone.points}点</b>}
      {milestone.seconds > 0 && <b>＋{milestone.seconds}秒</b>}
      {milestone.speedSeconds > 0 && <small>うち速度 ＋{milestone.speedSeconds}秒</small>}
      {milestone.convertedPoints > 0 && <small>うち時間超過分 ＋{milestone.convertedPoints}点</small>}
      {milestone.speedPoints > 0 && <small>うち速度 ＋{milestone.speedPoints}点</small>}
    </span>
  );
}

/** 札の本文。ルビが作れないときは素の文章を出します。 */
function VerseText({ round, line }: { round: ReturnType<typeof useRound>; line: 0 | 1 }) {
  if (!round.poemLines) return <PlainVerse round={round} line={line} />;

  return (
    <PoemLine units={round.poemLines[line]} position={round.kanaPosition} reading={round.reading} />
  );
}

function PlainVerse({ round, line }: { round: ReturnType<typeof useRound>; line: 0 | 1 }) {
  const text = round.verse;
  const hasBoundary = round.boundary !== null;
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

/** 暗唱モードで本文を隠したときの入力欄。 */
function RecallInput({ typed, showMiss }: { typed: string; showMiss: boolean }) {
  return (
    <div className={'recall-input' + (showMiss ? ' recall-miss' : '')}>
      <span>{typed || '…'}</span>
      {showMiss && <strong>ミス</strong>}
    </div>
  );
}
