// 結果画面のパネルです。
//
// スコアを主役にし、その下に「どうやってこの点になったか」を並べます。
// 枚数や速度は、点数の根拠として読める順番にしています。

import { defaultName, nameMaxLength } from '../game-rules';
import { raceTime } from '../format';
import type { TypingMetrics, ScoreBreakdown } from '../scoring';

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
  /** 「名前を反映」が押されたとき。 */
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
};

/** 結果の要約文（モードによって変わります）。 */
function summaryText(props: Props) {
  // 競技かるたモード：何枚取れたかを主役にします。
  if (props.mode === 'karuta') {
    if (props.done === props.totalCards) return `全${props.totalCards}枚を獲得！ ${props.elapsedSeconds.toFixed(1)}秒`;
    return `${props.totalCards}枚中 ${props.done}枚を獲得　${props.elapsedSeconds.toFixed(1)}秒`;
  }
  if (props.timeAttack) return props.cardTarget + '枚完走　' + raceTime(props.elapsedSeconds);
  if (props.fixedTime) return props.fixedSeconds + '秒で' + props.done + '枚クリア';
  if (props.done === props.totalCards) return `全首クリア！ ${props.elapsedSeconds.toFixed(3)}秒で完走`;
  if (props.endless) return '採点なしの練習';
  return '';
}

/** 倍率を「×1.36」の形にします。 */
function rate(value: number) {
  return '×' + value.toFixed(2);
}

/**
 * 点数の根拠。
 *
 * 「正打数 × 難易度 × 時間の厳しさ × 速さ × 正確さ ＋ 完走ボーナス」の
 * どの倍率がいくつだったかを、そのまま並べます。
 */
function ScoreFormula({ breakdown, deckSize }: {
  breakdown: ScoreBreakdown;
  deckSize: number;
}) {
  /** 札ごとの正打数の合計。式の先頭に出す「打った量」です。 */
  const totalKeys = breakdown.cards.reduce((sum, card) => sum + card.keys, 0);
  /** 1枚あたりに使える秒数（競技かるたはここで厳しさを測ります）。 */
  const perCardSeconds = breakdown.roundSeconds;

  return (
    <section className="score-formula" aria-labelledby="score-formula-title">
      <h3 id="score-formula-title">この点数の根拠</h3>

      {/* 1本の式として見せる部分。掛け算の記号は <i> で挟み、値だけを並べます */}
      <p className="score-equation" aria-label="点数の計算式">
        <span>{totalKeys.toLocaleString()}<small>打</small></span>
        <i>×</i>
        <span>{breakdown.difficulty.toFixed(2)}<small>難易度</small></span>
        <i>×</i>
        <span>{breakdown.pressure.toFixed(2)}<small>時間</small></span>
        <i>×</i>
        <span>{breakdown.speed.toFixed(2)}<small>速さ</small></span>
        <i>×</i>
        <span>{breakdown.accuracy.toFixed(2)}<small>正確さ</small></span>
        {breakdown.completionBonus > 0 && (
          <>
            <i>＋</i>
            <span>{breakdown.completionBonus.toLocaleString()}<small>完走</small></span>
          </>
        )}
      </p>

      {/* 各倍率の理由 */}
      <dl className="score-reasons">
        <div>
          <dt>難易度</dt>
          <dd>{rate(breakdown.difficulty)}<small>句の見え方の難しさ</small></dd>
        </div>
        <div>
          <dt>時間の厳しさ</dt>
          <dd>{rate(breakdown.pressure)}
            <small>1枚あたり {perCardSeconds.toFixed(1)} 秒（短いほど高い）</small></dd>
        </div>
        <div>
          <dt>速さ</dt>
          <dd>{rate(breakdown.speed)}<small>打つ速さ（速いほど高い）</small></dd>
        </div>
        <div>
          <dt>正確さ</dt>
          <dd>{rate(breakdown.accuracy)}<small>ミスが少ないほど高い</small></dd>
        </div>
        <div>
          <dt>完走ボーナス</dt>
          <dd>{breakdown.completionBonus.toLocaleString()} 点
            <small>{breakdown.completionBonus > 0 ? '最後まで打ち切った加点' : '完走していないため0'}</small></dd>
        </div>
      </dl>

      {/* 枚数との関係。同じ点でも、枚数と速さの組み合わせは変わります */}
      <p className="score-note">
        1枚あたりの平均は {breakdown.cards.length
          ? Math.round(breakdown.cards.reduce((sum, card) => sum + card.points, 0) / breakdown.cards.length)
          : 0} 点（{deckSize}枚のうち{breakdown.cards.length}枚）。
        少ない枚数でも速く正確なら、多い枚数の点数を上回ります。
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

/** ランキングに載せる名前を入力する欄。 */
function NameForm({ name, submittedName, onChange, onSubmit }: {
  /** 入力欄の中身。 */
  name: string;
  /** いまサーバーに登録されている名前（ランキングに表示されている名前）。 */
  submittedName: string;
  onChange: (name: string) => void;
  onSubmit: () => void;
}) {
  /** 実際に公開される名前（空なら「名無し」）。 */
  const resolved = name.trim() || defaultName;
  return (
    <div className="save-row">
      <label>公開する名前
        <input value={name} placeholder={defaultName} maxLength={nameMaxLength}
               onChange={event => onChange(event.target.value)} />
      </label>
      {/* 入力中の名前が、いま登録されている名前と同じときは押せないようにします */}
      <button disabled={resolved === submittedName} onClick={onSubmit}>名前を反映</button>
      {/* ランキングに載っている名前をそのまま見せて、反映されたかを確かめられます */}
      <small className="save-current">
        {submittedName ? `ランキングの表示：${submittedName}` : 'まだ名前が反映されていません'}
      </small>
    </div>
  );
}

/** 結果画面の中身。 */
export function ResultPanel(props: Props) {
  const { measured, endless } = props;

  return (
    <div className="result-panel">
      {/* 主役はスコア。大きな数字で出します */}
      <div className="result-kicker">SCORE</div>
      <strong className="result-score">
        {props.endless ? '—' : props.score.toLocaleString()}
        <small>点</small>
      </strong>
      <p className="result-summary">{summaryText(props)}</p>

      {/* 練習（採点なし）では、根拠の代わりにその旨を出します */}
      {props.endless
        ? <p className="score-note">採点なしの練習のため、点数はつきません。</p>
        : <ScoreFormula breakdown={props.breakdown} deckSize={props.deckSize} />}

      {/* 暗唱モードだけ、ヒントの使用状況を出します */}
      {props.mode === 'recall' && (
        <RecallSummary done={props.done} hinted={props.hintedCompletions} />
      )}

      {/* タイピング成績。点数の根拠になる数字をまとめます */}
      <dl className="typing-stats" aria-label="タイピング成績">
        <div>
          <dt>クリア枚数</dt>
          <dd>{props.done}<small> 枚</small></dd>
        </div>
        <div>
          <dt>最高タイプ速度</dt>
          <dd>{Math.round(props.peakKpm)} 正打/分
            {/* 分だけでなく秒あたりも添えると、速さがイメージしやすくなります */}
            <small className="per-second">{(props.peakKpm / 60).toFixed(2)} 正打/秒</small></dd>
        </div>
        <div>
          <dt>平均タイプ速度</dt>
          <dd>{measured.kpm} 正打/分
            <small className="per-second">{measured.kps.toFixed(2)} 正打/秒</small></dd>
        </div>
        <div><dt>ミス率</dt><dd>{measured.missRate}%</dd></div>
      </dl>

      {/* ランキングへの送信状況。練習モードでは表示しません */}
      {!endless && (
        <>
          {/* role="status" を付けると、読み上げソフトが状況の変化を伝えてくれます */}
          <p role="status">
            {props.recordStatus}
            {props.saveFailed && <button onClick={props.onResend}>再送信</button>}
          </p>
          {/* ランキングに入ったときだけ、名前を変えられるようにします */}
          {props.placement > 0 && (
            <NameForm name={props.name} submittedName={props.submittedName}
                      onChange={props.onChangeName} onSubmit={props.onSubmitName} />
          )}
        </>
      )}

      <button className="restart" onClick={props.onRestart} aria-keyshortcuts="Enter Escape Space">
        再挑戦の開始待ちへ（Enter / Esc / Space）
      </button>
    </div>
  );
}
