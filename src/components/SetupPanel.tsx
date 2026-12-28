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

/** 競技を選ぶタイル（100首モード／枚数指定／固定時間）。 */
function CompetitionPicker({ value, onChange }: {
  /** いま選ばれている競技。 */
  value: Competition;
  /** 競技が選ばれたときに知らせる関数。 */
  onChange: (value: Competition) => void;
}) {
  return (
    // fieldset は「同じ目的の選択肢をまとめた枠」です。legend が見出しになります。
    <fieldset className="competition-picker">
      <legend>競技を選ぶ</legend>
      <div className="competition-tiles">
        {competitionKeys.map(key => (
          // label で囲むと、カードのどこを押してもラジオボタンが選ばれます。
          <label key={key} className="paper-choice">
            {/* 実際のラジオボタンは見た目を消して、カード全体を押せるようにしています */}
            <input type="radio" name="competition" value={key} checked={value === key}
                   onChange={() => onChange(key)} />
            <span className="course-card competition-tile">
              {/* 競技ごとのイラスト（CSSで描いています）。読み上げ対象外です */}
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
  /** いま選ばれている難易度。 */
  value: VerseMode;
  /** 難易度が選ばれたときに知らせる関数。 */
  onChange: (value: VerseMode) => void;
}) {
  return (
    <fieldset>
      <legend>出題の札を選ぶ</legend>
      <div className="course-row">
        {verseModes.map(key => {
          // 「初級・上の句のみ」を「初級」と「上の句のみ」に分けて表示します。
          const [rank, title] = levels[key].label.split('・');
          return (
            <label key={key} className="paper-choice">
              <input type="radio" name="course" value={key} checked={value === key}
                     onChange={() => onChange(key)} />
              <span className="course-card">
                {/* 難易度ごとの挿絵（CSSの背景で描いています） */}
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
  /** ラジオボタンのグループ名（複数あっても混ざらないようにします）。 */
  name: string;
  /** 選べる数値の一覧。 */
  options: readonly number[];
  /** いま選ばれている数値。 */
  value: number;
  /** 数値のあとに付ける単位（秒 または 枚）。 */
  unit: string;
  /** 選択が変わったときに知らせる関数。 */
  onChange: (value: number) => void;
}) {
  /** 0秒は「時間無制限」と表示します。 */
  function label(option: number) {
    if (option === 0) return '時間無制限';
    return option + unit;
  }

  return (
    // 丸いボタンを横に並べた部分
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

/**
 * 音の設定（効果音・BGM・応援音声）のオンオフ。
 * aria-pressed で「押された状態か」を読み上げソフトにも伝えます。
 */
function SoundSettings({ soundOn, bgmOn, voiceOn, onToggleSound, onToggleMusic, onToggleVoice }: {
  /** 効果音がオンか。 */
  soundOn: boolean;
  /** BGM がオンか。 */
  bgmOn: boolean;
  /** 応援音声がオンか。 */
  voiceOn: boolean;
  onToggleSound: () => void;
  onToggleMusic: () => void;
  onToggleVoice: () => void;
}) {
  return (
    <div className="sound-options">
      <h3>音の設定</h3>
      <div className="sound-buttons">
        {/* 押すたびに ON / OFF が切り替わります */}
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

/**
 * 設定フォーム全体。
 * playing が true のときは、プレイ中に開く「音の設定」だけを小さく表示します。
 */
export function SetupPanel(props: Props) {
  const { competition, mode, playing } = props;
  /** 100首モードか（持ち時間を選ぶ画面を出すか）。 */
  const isClassic = competition === 'hundred';
  /** 枚数指定タイムアタックか（枚数を選ぶか、秒数を選ぶか）。 */
  const isTarget = competition === 'target';

  return (
    // form は入力欄をまとめる部品です。ここでは画面遷移を防ぐため送信は無効化します。
    <form id="settings" onSubmit={event => event.preventDefault()}
          className={'karuta-menu' + (playing ? ' compact' : '')} aria-label="設定">
      {/* キーボードで操作するときの案内。設定画面でのみ表示します */}
      {!playing && (
        <p className="menu-key-hint">
          <kbd>↑ ↓</kbd> 項目を移動　<kbd>← →</kbd> 選択　
          <kbd>Enter / Space</kbd> 開始待ちへ　<kbd>Esc</kbd> トップへ
        </p>
      )}

      {/* 競技と難易度は、設定画面でだけ選べます */}
      {!playing && <CompetitionPicker value={competition} onChange={props.onChangeCompetition} />}
      {!playing && <CoursePicker value={mode} onChange={props.onChangeMode} />}

      {/* 持ち時間・枚数・音の設定をまとめた行 */}
      <div className={playing ? undefined : 'menu-controls'}>
        {/* 100首モードでは「持ち時間」を選びます */}
        {!playing && isClassic && (
          <fieldset>
            <legend>持ち時間</legend>
            <TokenPicker name="duration" unit="秒" value={props.seconds}
                         options={[...classicDurations, 0]}
                         onChange={props.onChangeSeconds} />
          </fieldset>
        )}

        {/* それ以外の競技では「目標枚数」か「制限時間」を選びます */}
        {!playing && !isClassic && (
          <fieldset key={competition}>
            <legend>{isTarget ? '目標枚数' : '制限時間'}</legend>
            <TokenPicker name="limit" value={isTarget ? props.cardTarget : props.fixedSeconds}
                         options={isTarget ? cardChoices : timeChoices}
                         unit={isTarget ? '枚' : '秒'}
                         onChange={isTarget ? props.onChangeCardTarget : props.onChangeFixedSeconds} />
          </fieldset>
        )}

        {/* プレイ中は歯車ボタンで音の設定を開閉します */}
        {playing && (
          <button type="button" className="gear-toggle" aria-label="音の設定" title="音の設定"
                  aria-expanded={props.soundOpen} aria-controls="round-audio"
                  onClick={props.onToggleSoundOpen}>
            <span aria-hidden="true">⚙</span>
          </button>
        )}

        {/* 音の設定。プレイ中は歯車を押したときだけ開きます */}
        <div id="round-audio" hidden={playing && !props.soundOpen}>
          <SoundSettings {...props} />
        </div>
      </div>
    </form>
  );
}
