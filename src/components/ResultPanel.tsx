// 結果画面のパネルです。
//
// 枚数・スコア・タイピング成績・名前の変更・再挑戦をまとめて表示します。

import { defaultName, nameMaxLength } from '../game-rules';
import { raceTime } from '../format';
import type { TypingMetrics } from '../scoring';

type Props = {
  done: number;
  elapsedSeconds: number;
  score: number;
  totalCards: number;
  endless: boolean;
  timeAttack: boolean;
  fixedTime: boolean;
  cardTarget: number;
  fixedSeconds: number;
  mode: string;
  hintedCompletions: number;
  measured: TypingMetrics;
  peakKpm: number;
  recordStatus: string;
  saveFailed: boolean;
  placement: number;
  name: string;
  submittedName: string;
  onChangeName: (name: string) => void;
  onSubmitName: () => void;
  onResend: () => void;
  onRestart: () => void;
};

/** 結果の要約文（モードによって変わります）。 */
function summaryText(props: Props) {
  if (props.timeAttack) return props.cardTarget + '枚完走　' + raceTime(props.elapsedSeconds);
  if (props.fixedTime) return props.fixedSeconds + '秒で' + props.done + '枚クリア';
  if (props.done === props.totalCards) return `全首クリア！ ${props.elapsedSeconds.toFixed(3)}秒で完走`;
  if (props.endless) return '';
  return props.score.toLocaleString() + ' 点';
}

/** 暗唱モードの内訳。 */
function RecallSummary({ done, hinted }: { done: number; hinted: number }) {
  return (
    <dl className="typing-stats recall-summary" aria-label="暗唱の内訳">
      <div><dt>ヒントなしで暗唱</dt><dd>{done - hinted} 首</dd></div>
      <div><dt>ヒントを見て完了</dt><dd>{hinted} 首</dd></div>
    </dl>
  );
}

/** 自分で入力できる名前欄。 */
function NameForm({ name, submittedName, onChange, onSubmit }: {
  name: string;
  submittedName: string;
  onChange: (name: string) => void;
  onSubmit: () => void;
}) {
  const resolved = name.trim() || defaultName;
  return (
    <div className="save-row">
      <label>公開する名前
        <input value={name} placeholder={defaultName} maxLength={nameMaxLength}
               onChange={event => onChange(event.target.value)} />
      </label>
      <button disabled={resolved === submittedName} onClick={onSubmit}>名前を反映</button>
    </div>
  );
}

export function ResultPanel(props: Props) {
  const { measured, endless } = props;

  return (
    <div className="result-panel">
      <div className="result-kicker">本日の詠み上げ</div>
      <strong className="result-number">{props.done}<small>枚</small></strong>
      <p>{summaryText(props)}</p>

      {props.mode === 'recall' && (
        <RecallSummary done={props.done} hinted={props.hintedCompletions} />
      )}

      <dl className="typing-stats" aria-label="タイピング成績">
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

      {!endless && (
        <>
          <p role="status">
            {props.recordStatus}
            {props.saveFailed && <button onClick={props.onResend}>再送信</button>}
          </p>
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
