// 設定画面（フォーム）の部品です。
//
// 競技・難易度・持ち時間・音の設定を、カード型のボタンで選べるようにしています。
// 選択肢の種類は game-rules.ts から受け取るので、この部品は「並べて表示する」だけです。

import {
  cardChoices,
  classicDurations,
  competitions,
  competitionKeys,
  levels,
  timeChoices,
  verseModes,
} from '../game-rules';
import type { Competition, VerseMode } from '../game-rules';

/** 競技を選ぶタイル。 */
function CompetitionPicker({ value, onChange }: {
  value: Competition;
  onChange: (value: Competition) => void;
}) {
  return (
    <fieldset className="competition-picker">
      <legend>競技を選ぶ</legend>
      <div className="competition-tiles">
        {competitionKeys.map(key => (
          <label key={key} className="paper-choice">
            <input type="radio" name="competition" value={key} checked={value === key}
                   onChange={() => onChange(key)} />
            <span className="course-card competition-tile">
              <span className={'contest-art art-' + key} aria-hidden="true"><i /></span>
              <strong>{competitions[key]}</strong>
            </span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}

/** 難易度を選ぶカード。「初級・上の句のみ」を2行に分けて表示します。 */
function CoursePicker({ value, onChange }: {
  value: VerseMode;
  onChange: (value: VerseMode) => void;
}) {
  return (
    <fieldset>
      <legend>出題の札を選ぶ</legend>
      <div className="course-row">
        {verseModes.map(key => {
          const [rank, title] = levels[key].label.split('・');
          return (
            <label key={key} className="paper-choice">
              <input type="radio" name="course" value={key} checked={value === key}
                     onChange={() => onChange(key)} />
              <span className="course-card">
                <span aria-hidden="true" className={'card-picture picture-' + key} />
                <small>{rank}</small>
                <strong>{title}</strong>
              </span>
            </label>
          );
        })}
      </div>
    </fieldset>
  );
}

/** 秒数や枚数を選ぶ、丸いボタン。 */
function TokenPicker({ name, options, value, unit, onChange }: {
  name: string;
  options: readonly number[];
  value: number;
  unit: string;
  onChange: (value: number) => void;
}) {
  /** 0秒は「時間無制限」と表示します。 */
  function label(option: number) {
    if (option === 0) return '時間無制限';
    return option + unit;
  }

  return (
    <div className="time-options">
      {options.map(option => (
        <label key={option} className="paper-choice">
          <input type="radio" name={name} value={option} checked={value === option}
                 onChange={() => onChange(option)} />
          <span className="time-token">{label(option)}</span>
        </label>
      ))}
    </div>
  );
}

/** 音の設定（効果音・BGM・応援音声）のオンオフ。 */
function SoundSettings({ soundOn, bgmOn, voiceOn, onToggleSound, onToggleMusic, onToggleVoice }: {
  soundOn: boolean; bgmOn: boolean; voiceOn: boolean;
  onToggleSound: () => void; onToggleMusic: () => void; onToggleVoice: () => void;
}) {
  return (
    <div className="sound-options">
      <h3>音の設定</h3>
      <div className="sound-buttons">
        <button type="button" aria-label="効果音" aria-pressed={soundOn} onClick={onToggleSound}>
          効果音 <small>{soundOn ? 'ON' : 'OFF'}</small>
        </button>
        <button type="button" aria-label="BGM" aria-pressed={bgmOn} onClick={onToggleMusic}>
          BGM <small>{bgmOn ? 'ON' : 'OFF'}</small>
        </button>
        <button type="button" aria-label="応援音声" aria-pressed={voiceOn} onClick={onToggleVoice}>
          応援音声 <small>{voiceOn ? 'ON' : 'OFF'}</small>
        </button>
      </div>
    </div>
  );
}

type Props = {
  competition: Competition;
  mode: VerseMode;
  seconds: number;
  cardTarget: number;
  fixedSeconds: number;
  playing: boolean;
  soundOpen: boolean;
  soundOn: boolean;
  bgmOn: boolean;
  voiceOn: boolean;
  onChangeCompetition: (value: Competition) => void;
  onChangeMode: (value: VerseMode) => void;
  onChangeSeconds: (value: number) => void;
  onChangeCardTarget: (value: number) => void;
  onChangeFixedSeconds: (value: number) => void;
  onToggleSoundOpen: () => void;
  onToggleSound: () => void;
  onToggleMusic: () => void;
  onToggleVoice: () => void;
};

export function SetupPanel(props: Props) {
  const { competition, mode, playing } = props;
  const isClassic = competition === 'hundred';
  const isTarget = competition === 'target';

  return (
    <form id="settings" onSubmit={event => event.preventDefault()}
          className={'karuta-menu' + (playing ? ' compact' : '')} aria-label="設定">
      {!playing && (
        <p className="menu-key-hint">
          <kbd>↑ ↓</kbd> 項目を移動　<kbd>← →</kbd> 選択　
          <kbd>Enter / Space</kbd> 開始待ちへ　<kbd>Esc</kbd> トップへ
        </p>
      )}
      {!playing && <CompetitionPicker value={competition} onChange={props.onChangeCompetition} />}
      {!playing && <CoursePicker value={mode} onChange={props.onChangeMode} />}

      <div className={playing ? undefined : 'menu-controls'}>
        {!playing && isClassic && (
          <fieldset>
            <legend>持ち時間</legend>
            <TokenPicker name="duration" unit="秒" value={props.seconds}
                         options={[...classicDurations, 0]}
                         onChange={props.onChangeSeconds} />
          </fieldset>
        )}
        {!playing && !isClassic && (
          <fieldset key={competition}>
            <legend>{isTarget ? '目標枚数' : '制限時間'}</legend>
            <TokenPicker name="limit" value={isTarget ? props.cardTarget : props.fixedSeconds}
                         options={isTarget ? cardChoices : timeChoices}
                         unit={isTarget ? '枚' : '秒'}
                         onChange={isTarget ? props.onChangeCardTarget : props.onChangeFixedSeconds} />
          </fieldset>
        )}
        {playing && (
          <button type="button" className="gear-toggle" aria-label="音の設定" title="音の設定"
                  aria-expanded={props.soundOpen} aria-controls="round-audio"
                  onClick={props.onToggleSoundOpen}>
            <span aria-hidden="true">⚙</span>
          </button>
        )}
        <div id="round-audio" hidden={playing && !props.soundOpen}>
          <SoundSettings {...props} />
        </div>
      </div>
    </form>
  );
}
