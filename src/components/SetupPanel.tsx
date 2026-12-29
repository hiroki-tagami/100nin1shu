// 設定画面（フォーム）の部品です。
//
// 競技・難易度・持ち時間・音の設定を、カード型のボタンで選べるようにしています。
// 選択肢の種類は game-rules.ts から受け取るので、この部品は「並べて表示する」だけです。

import {
  cardChoices,
  classicDurations,
  drillCardChoices,
  drillOrders,
  competitions,
  competitionKeys,
  levels,
  timeChoices,
  verseModes,
} from '../game-rules';
import { karutaCardChoices, karutaCardSizes, karutaDisplayModes, karutaReadSpeeds, karutaTimeChoices } from '../game-rules';
import type { Competition, DrillOrder, KarutaCardSize, KarutaDisplayMode, KarutaReadSpeed, VerseMode } from '../game-rules';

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
function CoursePicker({ value, onChange, drill, onToggleDrill }: {
  /** いま選ばれている難易度。 */
  value: VerseMode;
  /** 難易度が選ばれたときに知らせる関数。 */
  onChange: (value: VerseMode) => void;
  /** 札を覚える練習モードが選ばれているか。 */
  drill: boolean;
  /** 練習モードのオン・オフを切り替える関数。 */
  onToggleDrill: (drill: boolean) => void;
}) {
  return (
    <fieldset className="course-picker">
      <legend>出題の札を選ぶ</legend>
      <div className="course-row">
        {verseModes.map(key => {
          // 「初級・上の句のみ」を「初級」と「上の句のみ」に分けて表示します。
          const [rank, title] = levels[key].label.split('・');
          return (
            <label key={key} className="paper-choice">
              <input type="radio" name="course" value={key} checked={!drill && value === key}
                     onChange={() => { onToggleDrill(false); onChange(key); }} />
              <span className="course-card">
                {/* 難易度ごとの挿絵（CSSの背景で描いています） */}
                <span aria-hidden="true" className={'card-picture picture-' + key} />
                <small>{rank}</small>
                <strong>{title}</strong>
              </span>
            </label>
          );
        })}

        {/*
          札を覚える練習。ほかの難易度が「札を覚えている前提」なのに対し、
          ここは覚えるための入口です。決まり字だけを見せて続きを打ちます。
          採点はなく、ランキングにも載りません。
        */}
        <label className="paper-choice">
          <input type="radio" name="course" value="drill" checked={drill}
                 onChange={() => onToggleDrill(true)} />
          <span className="course-card is-drill">
            <span aria-hidden="true" className="card-picture picture-drill" />
            <small>練習</small>
            <strong>札を覚える</strong>
          </span>
        </label>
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

/** 文字の選択肢を丸いボタンで選ぶ部品（読唱の速さ・札の見た目など）。 */
function ChoicePicker<T extends string>({ name, options, value, onChange }: {
  /** ラジオボタンのグループ名。 */
  name: string;
  /** 選べる選択肢。 */
  options: readonly { value: T; label: string }[];
  /** いま選ばれている値。 */
  value: T;
  /** 選択が変わったときに知らせる関数。 */
  onChange: (value: T) => void;
}) {
  return (
    <div className="time-options">
      {options.map(option => (
        <label key={option.value} className="paper-choice">
          <input type="radio" name={name} value={option.value} checked={value === option.value}
                 onChange={() => onChange(option.value)} />
          <span className="time-token">{option.label}</span>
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
  /** 札を覚える練習モードか。 */
  drill: boolean;
  /** 練習モードのオン・オフを切り替える関数。 */
  onToggleDrill: (drill: boolean) => void;
  /** 練習で出す札の並べ方。 */
  drillOrder: DrillOrder;
  /** 練習で出す札の枚数。 */
  drillCards: number;
  onChangeDrillOrder: (value: DrillOrder) => void;
  onChangeDrillCards: (value: number) => void;
  onChangeSeconds: (value: number) => void;
  onChangeCardTarget: (value: number) => void;
  onChangeFixedSeconds: (value: number) => void;
  /** 競技かるたモード：並べる札の枚数。 */
  karutaCards: number;
  /** 競技かるたモード：持ち時間（秒）。 */
  karutaSeconds: number;
  /** 競技かるたモード：読唱の速さ。 */
  karutaSpeed: KarutaReadSpeed;
  /** 競技かるたモード：盤面の描き方。 */
  karutaDisplay: KarutaDisplayMode;
  /** 競技かるたモード：札の大きさ。 */
  karutaCardSize: KarutaCardSize;
  onChangeKarutaCards: (value: number) => void;
  onChangeKarutaSeconds: (value: number) => void;
  onChangeKarutaSpeed: (value: KarutaReadSpeed) => void;
  onChangeKarutaDisplay: (value: KarutaDisplayMode) => void;
  onChangeKarutaCardSize: (value: KarutaCardSize) => void;
  onToggleSoundOpen: () => void;
  onToggleSound: () => void;
  onToggleMusic: () => void;
  onToggleVoice: () => void;
  /** 設定画面の「挑戦をはじめる」が押されたとき（開始待ちへ進みます）。 */
  onStart: () => void;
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
  /** 競技かるたモードか（専用の設定を出します）。 */
  const isKaruta = competition === 'karuta';

  return (
    // form は入力欄をまとめる部品です。ここでは画面遷移を防ぐため送信は無効化します。
    <form id="settings" onSubmit={event => event.preventDefault()}
          className={'karuta-menu' + (playing ? ' compact' : '')} aria-label="設定">
      {/* 競技を選んだら、すぐ下でその競技の条件（持ち時間・枚数）を決められるようにしています */}
      {!playing && <CompetitionPicker value={competition} onChange={props.onChangeCompetition} />}

      {/* 設定項目は縦一列に並べず、左右2列に分けて配置します。
          画面が狭いときは CSS 側で1列に戻します。

          どちらも、競技を選ぶタイルのすぐ下に条件（持ち時間・枚数）を置きます。
          ・100首モードなど  : 条件と出題の札を左右に、音はその下に横幅いっぱい
          ・競技かるたモード: 枚数と持ち時間 → 読唱の速さと札の見た目 → 音（横幅いっぱい） */}
      {!playing && !isKaruta && (
        <div className="menu-grid">
          {/* 選んだ競技によって、聞くことが変わります。
              競技を選んだすぐ下に置き、右側には出題の札を並べます。 */}
          <fieldset className="competition-detail">
            <legend>{props.drill ? '練習のしかた' : isClassic ? '持ち時間' : isTarget ? '目標枚数' : '制限時間'}</legend>
            {/*
              練習モードは時間を競わないので、持ち時間の代わりに
              「どの順に出題するか」と「何枚練習するか」を選びます。
            */}
            {props.drill ? (
              <>
                <ChoicePicker name="drillOrder" options={drillOrders.map(item => ({ value: item.key, label: item.label }))}
                              value={props.drillOrder} onChange={props.onChangeDrillOrder} />
                <TokenPicker name="drillCards" unit="枚" value={props.drillCards}
                             options={drillCardChoices}
                             onChange={props.onChangeDrillCards} />
                <p className="drill-note">
                  {drillOrders.find(item => item.key === props.drillOrder)?.help}
                </p>
              </>
            ) : isClassic
              ? <TokenPicker name="duration" unit="秒" value={props.seconds}
                             options={[...classicDurations, 0]}
                             onChange={props.onChangeSeconds} />
              : <TokenPicker name="limit" value={isTarget ? props.cardTarget : props.fixedSeconds}
                             options={isTarget ? cardChoices : timeChoices}
                             unit={isTarget ? '枚' : '秒'}
                             onChange={isTarget ? props.onChangeCardTarget : props.onChangeFixedSeconds} />}
          </fieldset>

          {/* 難易度（出題する句の範囲） */}
          <CoursePicker value={mode} onChange={props.onChangeMode}
                        drill={props.drill} onToggleDrill={props.onToggleDrill} />

          <SoundSettings {...props} />
        </div>
      )}

      {/* 競技かるたモードの設定：枚数・持ち時間・読唱の速さ・盤面の見た目 */}
      {!playing && isKaruta && (
        <div className="menu-grid is-karuta">
          <fieldset className="competition-detail">
            <legend>枚数</legend>
            <TokenPicker name="karutaCards" unit="枚" value={props.karutaCards}
                         options={karutaCardChoices} onChange={props.onChangeKarutaCards} />
          </fieldset>

          <fieldset>
            <legend>持ち時間</legend>
            <TokenPicker name="karutaSeconds" unit="秒" value={props.karutaSeconds}
                         options={karutaTimeChoices} onChange={props.onChangeKarutaSeconds} />
          </fieldset>

          <fieldset>
            <legend>読唱の速さ</legend>
            <ChoicePicker name="karutaSpeed" options={karutaReadSpeeds.map(item => ({ value: item.key, label: item.label }))}
                          value={props.karutaSpeed} onChange={props.onChangeKarutaSpeed} />
          </fieldset>

          <fieldset>
            <legend>札の見た目</legend>
            <ChoicePicker name="karutaDisplay" options={karutaDisplayModes.map(item => ({ value: item.key, label: item.label }))}
                          value={props.karutaDisplay} onChange={props.onChangeKarutaDisplay} />
          </fieldset>

          <fieldset>
            <legend>札の大きさ</legend>
            <ChoicePicker name="karutaCardSize" options={karutaCardSizes.map(item => ({ value: item.key, label: item.label }))}
                          value={props.karutaCardSize} onChange={props.onChangeKarutaCardSize} />
          </fieldset>

          {/* 音の設定。かるた以外は条件の隣、かるたは最後に横幅いっぱいで置きます */}
          <SoundSettings {...props} />
        </div>
      )}

      {/* 開始ボタン。四角の最下部で横幅いっぱいに広げます */}
      {!playing && (
        <button type="button" className="start-inline menu-start" onClick={props.onStart}
                aria-keyshortcuts="Enter Space">
          挑戦をはじめる <span>→</span>
        </button>
      )}

      {/* キーボードで操作するときの案内。四角のいちばん下、中央に置きます */}
      {!playing && (
        // キーと説明を1組ずつ span にまとめます。組の途中で折り返さず、組と組の間で折り返します。
        <p className="menu-key-hint">
          <span><kbd>↑ ↓</kbd> 項目を移動</span>
          <span><kbd>← →</kbd> 選択</span>
          <span><kbd>Enter / Space</kbd> 開始待ちへ</span>
          <span><kbd>Esc</kbd> トップへ</span>
        </p>
      )}

      {/* プレイ中は歯車ボタンで音の設定を開閉します */}
      {playing && (
        <div className="menu-controls">
          <button type="button" className="gear-toggle" aria-label="音の設定" title="音の設定"
                  aria-expanded={props.soundOpen} aria-controls="round-audio"
                  onClick={props.onToggleSoundOpen}>
            <span aria-hidden="true">⚙</span>
          </button>

          {/* 音の設定。歯車を押したときだけ開きます */}
          <div id="round-audio" hidden={!props.soundOpen}>
            <SoundSettings {...props} />
          </div>
        </div>
      )}
    </form>
  );
}
