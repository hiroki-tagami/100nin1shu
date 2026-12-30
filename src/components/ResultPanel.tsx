// 結果画面のパネルです。
//
// 上から順に、今回の順位 → スコア → クリア枚数やミス率などの成績 →
// 点数の内訳とランキング、という並びで読みます。

import { useState } from 'react';
import { defaultName, nameMaxLength } from '../game-rules';
import { formatScore, raceTime } from '../format';
import type { TypingMetrics, ScoreBreakdown } from '../scoring';
import type { RecordRow, SpeedMetric } from '../types';
import { RankingTable } from './RankingTable';
import { SpeedRanking, speedRankingMinCards } from './SpeedRanking';

/** 画面に出す値（App.tsx から受け取ります）。 */
type Props = {
  /** クリアした枚数。 */
  done: number;
  /** プレイ時間（秒）。 */
  elapsedSeconds: number;
  /** スコア。 */
  score: number;
  /** この競技の総枚数。全首クリアの判定に使います。 */
  totalCards: number;
  /** 採点なしの練習か。true ならランキング関連を隠します。 */
  endless: boolean;
  /** 札を覚える練習モードか（採点なし）。 */
  drill?: boolean;
  /** 枚数指定タイムアタックか。 */
  timeAttack: boolean;
  /** 固定時間チャレンジか。 */
  fixedTime: boolean;
  /** 目標枚数。 */
  cardTarget: number;
  /** 制限時間（秒）。 */
  fixedSeconds: number;
  /** 難易度（暗唱モードのときだけ内訳を出します）。 */
  mode: string;
  /** ヒントを見て完了した枚数。 */
  hintedCompletions: number;
  /** ミス率・平均速度の計算結果。 */
  measured: TypingMetrics;
  /** 最高速度（正打/分）。 */
  peakKpm: number;
  /** 送信の状況メッセージ。 */
  recordStatus: string;
  /** 送信に失敗したか。 */
  saveFailed: boolean;
  /** 今回の順位（1位なら1、圏外なら0）。 */
  placement: number;
  /** 名前の入力欄の中身。 */
  name: string;
  /** いまサーバーに登録されている名前（ランキングに表示されている名前）。 */
  submittedName: string;
  /** 名前が入力されたとき。 */
  onChangeName: (name: string) => void;
  /** 名前の入力が確定したとき（入力欄からフォーカスが外れたとき）。 */
  onSubmitName: () => void;
  /** 「再送信」が押されたとき。 */
  onResend: () => void;
  /** 「再挑戦」が押されたとき。 */
  onRestart: () => void;
  /** 点数の内訳（どうやってこの点になったか）。 */
  breakdown: ScoreBreakdown;
  /** 使った制限時間（秒）。 */
  roundSeconds: number;
  /** 山札の枚数。時間の厳しさの説明に使います。 */
  deckSize: number;
  /** 送信後の上位一覧（この条件）。まだ送信していなければ null です。 */
  rows: RecordRow[] | null;
  /** 全条件をまとめた総合ランキング。取得できていなければ null です。 */
  globalRows: RecordRow[] | null;
  /** 総合ランキングでの今回の順位（1位なら1、圏外なら0）。 */
  globalPlacement: number;
  /** 今回の記録のID（ランキングの「今回」の行を強調します）。 */
  resultId?: string;
  /** ランキングの見出し（「枚数指定タイムアタック・10枚」など、どの条件の順位か）。 */
  title: string;
  /** ランキングの見出しの下に出す補足（「初級・上の句のみ」など）。 */
  rulesLabel: string;
  /** ランキングの表示件数。 */
  topCount: number;
};

/** 結果の要約文（モードによって変わります）。 */
function summaryText(props: Props) {
  // 競技かるたモード：何枚取れたかを主役にします。
  if (props.mode === 'karuta') {
    if (props.done === props.totalCards) return `全${props.totalCards}枚を獲得！　${props.elapsedSeconds.toFixed(1)}秒`;
    return `${props.totalCards}枚中 ${props.done}枚を獲得　${props.elapsedSeconds.toFixed(1)}秒`;
  }
  if (props.drill) {
    return props.done === props.totalCards
      ? `${props.totalCards}枚を練習しました。おつかれさまでした`
      : `${props.totalCards}枚のうち ${props.done}枚を練習しました`;
  }
  if (props.timeAttack) return `${props.cardTarget}枚を打ち切りました　${raceTime(props.elapsedSeconds)}`;
  if (props.fixedTime) return `${props.fixedSeconds}秒で${props.done}枚クリア`;
  if (props.done === props.totalCards) return `100首を完走！　${props.elapsedSeconds.toFixed(3)}秒`;
  if (props.endless) return '採点なしの練習';
  return '';
}

/** 点数の内訳（どの項目で何点とったか）。 */
function ScoreDetail({ breakdown, deckSize }: {
  breakdown: ScoreBreakdown;
  deckSize: number;
}) {
  const { contribution, cards_done: cardsDone } = breakdown;
  /** 表示する項目。寄与が0でも並べ、どこが効いたかを比べられるようにします。 */
  const items = [
    { key: 'base', label: '基本点', value: contribution.base, note: 'すべての条件が等倍のときの点' },
    { key: 'difficulty', label: '難易度', value: contribution.difficulty, note: `×${breakdown.difficulty.toFixed(2)}（この難易度の価値）` },
    {
      key: 'pressure', label: '制限時間', value: contribution.pressure,
      // 60秒は「そのプレイ全体の制限時間」です（1枚あたりではありません）。
      // 倍率と括弧の中を別のまとまりにして、括弧の途中で折り返さないようにします。
      note: breakdown.roundSeconds > 0
        ? <>×{breakdown.pressure.toFixed(2)}<span className="score-item-sub">{`（制限時間 ${Math.round(breakdown.roundSeconds)} 秒）`}</span></>
        : <>×1.00<span className="score-item-sub">（時間の制限なし）</span></>,
    },
    { key: 'speed', label: '速さ', value: contribution.speed, note: `×${breakdown.speed.toFixed(2)}（1分あたり ${breakdown.kpm.toLocaleString()} 打）` },
    { key: 'accuracy', label: 'ミスの少なさ', value: contribution.accuracy, note: `×${breakdown.accuracy.toFixed(2)}（ミス率 ${breakdown.missRate.toFixed(1)}%）` },
    { key: 'achievement', label: 'やりとげた量', value: contribution.achievement, note: `×${breakdown.achievement.toFixed(2)}（${cardsDone}枚）` },
    {
      key: 'reaction', label: 'とりかかりの速さ', value: contribution.reaction,
      /*
       * かるたと暗唱（ヒントなし）だけが対象です。
       * 倍率が1.0のときは、対象外の難易度か、ヒントを見て測らなかったかのどちらかです。
       */
      note: breakdown.reaction === 1
        ? '×1.00（このプレイでは測っていません）'
        : `×${breakdown.reaction.toFixed(2)}（読まれてから打ち始めるまで）`,
    },
    {
      key: 'foul', label: 'お手つき', value: contribution.foul,
      note: breakdown.fouls > 0
        ? `×${breakdown.foul.toFixed(2)}（お手つき ${breakdown.fouls} 回）`
        : '×1.00（お手つきなし）',
    },
  ];
  /** 全体の得点（棒の長さの基準）。0のときは1にして0除算を防ぎます。 */
  const scale = Math.max(1, ...items.map(item => Math.abs(item.value)));

  return (
    <section className="score-detail" aria-labelledby="score-detail-title">
      <h3 id="score-detail-title">点数の内訳</h3>
      <ul className="score-items">
        {items.map(item => (
          <li key={item.key} className={item.value < 0 ? 'is-minus' : undefined}>
            <span className="score-item-label">{item.label}</span>
            <span className="score-item-bar" aria-hidden="true">
              {/* マイナスの寄与（ミスによる減点）は左向きの幅で示します */}
              <i style={{ width: Math.abs(item.value) / scale * 100 + '%' }} />
            </span>
            <b className="score-item-value">
              {item.value > 0 ? '＋' : ''}{formatScore(item.value)}<small>点</small>
            </b>
            <small className="score-item-note">{item.note}</small>
          </li>
        ))}
      </ul>
      {/*
        平均点と、点数設計の考え方。
        1文を1組にして、文の途中ではなく文の切れ目で改行されるようにします。
        括弧の中（何枚のうち何枚か）は途切れないよう、まとめて1つの要素にします。
      */}
      <p className="score-note">
        <span>{`1枚あたりの平均は ${cardsDone > 0 ? Math.round(
          items.reduce((sum, item) => sum + item.value, 0) / cardsDone) : 0} 点`}
          <span className="score-item-sub">{`（${deckSize}枚のうち${cardsDone}枚）。`}</span></span>
        <span>枚数が少なくても、速く正確に打てば多い枚数を上回ることがあります。</span>
      </p>
    </section>
  );
}

/** 暗唱モードの内訳（ヒントなし／ヒントあり）。 */
function RecallSummary({ done, hinted }: {
  /** クリアした枚数。 */
  done: number;
  /** ヒントを見て完了した枚数。 */
  hinted: number;
}) {
  return (
    <dl className="typing-stats recall-summary" aria-label="暗唱の内訳">
      {/* 全体からヒントありを引くと、ヒントなしで暗唱できた枚数になります */}
      <div><dt>ヒントなしで暗唱</dt><dd>{done - hinted} 首</dd></div>
      <div><dt>ヒントを見て完了</dt><dd>{hinted} 首</dd></div>
    </dl>
  );
}

/**
 * 送信への応答で返る「この条件のランキング」。
 * 見出しは条件が分かる名前にし、順位は上部のまとめに出します。
 */
function ConditionRanking({ props }: { props: Props }) {
  return (
    <section className="result-ranking" aria-labelledby="result-rank-title">
      {/*
        見出しは「条件名」と「TOP 10」を別々のまとまりにして、
        条件名の途中（「固定時間チャレン／ジ」など）で折り返さないようにします。
      */}
      <h3 id="result-rank-title">
        <span className="result-ranking-name">{props.title}</span>
        <small>TOP {props.topCount}</small>
      </h3>
      {/* どの条件のランキングか */}
      <p className="result-rules">{props.rulesLabel}</p>

      {/* 取得できていれば表、まだなら「読み込み中」を出します */}
      {props.rows
        ? <RankingTable rows={props.rows} currentId={props.resultId} />
        : <p role="status">ランキングを読み込み中…</p>}
    </section>
  );
}

/**
 * 速さだけで並べた速度ランキング。
 *
 * スコアは難易度や制限時間で重みが変わりますが、速さは「1分に何打できたか」なので、
 * 競技・難易度をまたいで比べられます。今回の記録も、5枚以上打っていれば載ります。
 */
function SpeedSection({ props }: { props: Props }) {
  /** 並べ方（平均 or 最高）。 */
  const [metric, setMetric] = useState<SpeedMetric>('average');
  return (
    <section className="result-ranking result-speed" aria-labelledby="result-speed-title">
      <h3 id="result-speed-title">
        <span className="result-ranking-name">速度ランキング</span>
        <small>TOP {props.topCount}</small>
      </h3>
      <p className="result-rules">
        すべての競技・難易度をまとめた、1分あたりの正打数（{speedRankingMinCards}枚以上の記録）
      </p>
      <SpeedRanking metric={metric} onMetric={setMetric} currentId={props.resultId} />
    </section>
  );
}

/** 全条件をまとめた総合ランキング。 */
function GlobalRanking({ props }: { props: Props }) {
  /** 今回の記録が全体の一覧に載っているか（圏外なら強調する行がありません）。 */
  const currentId = props.globalPlacement > 0 ? props.resultId : undefined;
  return (
    <section className="result-ranking" aria-labelledby="result-global-title">
      <h3 id="result-global-title">総合ランキング <small>TOP {props.topCount}</small></h3>
      <p className="result-rules">すべての競技・難易度をまとめた順位</p>
      {props.globalRows
        ? <RankingTable rows={props.globalRows} currentId={currentId} />
        : <p role="status">ランキングを読み込み中…</p>}
    </section>
  );
}

/**
 * 公開する名前の入力欄。
 * ランキングの上に1か所だけ置き、入力欄から離れた時点で反映します。
 */
function NameField({ props }: { props: Props }) {
  /** 実際に公開される名前（空なら「名無し」）。 */
  const resolved = props.name.trim() || defaultName;
  /** 入力中の名前が、登録済みの名前と違うか。 */
  const changed = resolved !== props.submittedName;

  /** 入力された名前を反映します（変わっていなければ何もしません）。 */
  function apply() {
    if (changed) props.onSubmitName();
  }

  return (
    <div className="rank-name-row">
      <label className="rank-name-field">
        <span>公開する名前</span>
        <input value={props.name} placeholder={defaultName} maxLength={nameMaxLength}
               onChange={event => props.onChangeName(event.target.value)}
               onBlur={apply}
               onKeyDown={event => {
                 if (event.key !== 'Enter') return;
                 // Enter でも反映して、入力欄から離れます。
                 event.preventDefault();
                 apply();
                 event.currentTarget.blur();
               }} />
      </label>
      {/* ランキングに載っている名前をそのまま見せて、反映されたかを確かめられます */}
      <small className="save-current">
        {props.submittedName ? `ランキングの表示：${props.submittedName}` : 'まだ名前が反映されていません'}
      </small>
    </div>
  );
}

/** 順位を1つぶん表示します。 */
function PlaceBlock({ label, place, muted }: {
  /** 何の順位か（「このモード」「総合」など）。 */
  label: string;
  /** 順位（1位なら1、圏外なら0）。 */
  place: number;
  /** 順位を出さない（採点なしの練習など）とき true。 */
  muted?: boolean;
}) {
  if (muted) {
    return (
      <div className="result-place-block">
        <span className="result-kicker">{label}</span>
        <strong className="result-place-big none">—</strong>
      </div>
    );
  }
  return (
    <div className="result-place-block">
      <span className="result-kicker">{label}</span>
      {place > 0
        ? <strong className="result-place-big">{place}<small>位</small></strong>
        : <strong className="result-place-big outside-top">圏外</strong>}
    </div>
  );
}

/** 結果画面の中身。 */
export function ResultPanel(props: Props) {
  const { measured, endless } = props;
  /** ランキングを出すか（採点なしの練習では出しません）。 */
  const showRanking = !endless;

  return (
    <div className="result-panel result-layout">
      {/*
        1段目：今回の順位を中央に大きく。
        このモードの順位と総合ランキングの順位を、左右に並べて出します。
      */}
      <div className="result-hero">
        <div className="result-places">
          <PlaceBlock label="このモード" place={props.placement} muted={!showRanking} />
          <PlaceBlock label="総合" place={props.globalPlacement} muted={!showRanking} />
        </div>
        <p className="result-summary">{summaryText(props)}</p>
      </div>

      {/* 2段目：獲得したスコア */}
      <div className="result-score-block">
        <span className="result-kicker">SCORE</span>
        <strong className="result-score">
          {endless ? '—' : formatScore(props.score)}
          <small>点</small>
        </strong>
      </div>

      {/* 3段目：クリア枚数やミス率などの成績。スコアのすぐ下で根拠として読みます */}
      <div className="result-stats">
        {/* 練習モードは暗唱ではないので、ヒントの内訳は出しません */}
        {props.mode === 'recall' && !props.drill && (
          <RecallSummary done={props.done} hinted={props.hintedCompletions} />
        )}
        <dl className="typing-stats" aria-label="タイピング成績">
          <div>
            <dt>クリア枚数</dt>
            <dd>{props.done}<small> 枚</small></dd>
          </div>
          <div>
            <dt>最高タイプ速度</dt>
            <dd>{Math.round(props.peakKpm)} 正打/分
              <small className="per-second">{(props.peakKpm / 60).toFixed(2)} 正打/秒</small></dd>
          </div>
          <div>
            <dt>平均タイプ速度</dt>
            <dd>{measured.kpm} 正打/分
              <small className="per-second">{measured.kps.toFixed(2)} 正打/秒</small></dd>
          </div>
          <div><dt>ミス率</dt><dd>{measured.missRate}%</dd></div>
        </dl>
      </div>

      {/* 4段目：点数の内訳（横幅いっぱいに出します） */}
      {endless
        ? <p className="score-note">採点なしの練習のため、点数はつきません。</p>
        : <ScoreDetail breakdown={props.breakdown} deckSize={props.deckSize} />}

      {/* 名前はランキングの上に1か所だけ置きます */}
      {showRanking && <NameField props={props} />}

      {/* 5段目：左右に分けて、このモードのランキングと総合ランキングを並べます */}
      {showRanking && (
        <div className="result-rankings">
          <ConditionRanking props={props} />
          <GlobalRanking props={props} />
        </div>
      )}

      {/* 6段目：速さだけを見る速度ランキング。スコアとは別の物差しで並びます */}
      {showRanking && <SpeedSection props={props} />}

      {/* 7段目：送信の状態と再挑戦。いちばん下に小さくまとめます */}
      <div className="result-actions">
        {!endless && (
          <p role="status" className="record-status">
            {props.recordStatus}
            {props.saveFailed && <button onClick={props.onResend}>再送信</button>}
          </p>
        )}

        <button className="restart" onClick={props.onRestart} aria-keyshortcuts="Enter Escape Space">
          再挑戦の開始待ちへ（Enter / Esc / Space）
        </button>
      </div>
    </div>
  );
}
