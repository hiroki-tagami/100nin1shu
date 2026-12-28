// 結果画面のパネルです。
//
// 枚数・スコア・タイピング成績・名前の変更・再挑戦をまとめて表示します。

import { defaultName, nameMaxLength } from '../game-rules';
import { raceTime } from '../format';
import type { TypingMetrics } from '../scoring';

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
  if (props.endless) return '';
  return props.score.toLocaleString() + ' 点';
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
      {/* ランキングに載っている名前をそのまま見せて、反映されたかを確かめられるようにします */}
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
      {/* 大きな枚数と、競技に応じた一言 */}
      <div className="result-kicker">{props.mode === 'karuta' ? '獲得した札' : '本日の詠み上げ'}</div>
      <strong className="result-number">{props.done}<small>枚</small></strong>
      <p>{summaryText(props)}</p>

      {/* 暗唱モードだけ、ヒントの使用状況を出します */}
      {props.mode === 'recall' && (
        <RecallSummary done={props.done} hinted={props.hintedCompletions} />
      )}

      {/* タイピング成績。dt が見出し、dd が値です */}
      <dl className="typing-stats" aria-label="タイピング成績">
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
