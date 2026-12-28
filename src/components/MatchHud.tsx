// プレイ中の数値表示（残り時間・枚数・速度・スコア）の部品です。
//
// <dl>（定義リスト）を使っています。dt が見出し、dd が値です。
// 読み上げソフトでも「残り時間 0:45」のように正しく伝わります。

import { formatElapsed } from '../format';

/** 画面に出す値（App.tsx から受け取ります）。 */
type Props = {
  /** プレイ中か。入力速度はプレイ中だけ表示します。 */
  playing: boolean;
  /** 結果画面か。 */
  finished: boolean;
  /** 固定時間チャレンジかどうか。残り枚数の見出しが変わります。 */
  fixedTime: boolean;
  /** 残り時間を表示する競技か。 */
  countdown: boolean;
  /** 残り時間（秒）。 */
  left: number;
  /** 残り時間バーの基準になる秒数。 */
  timeBudget: number;
  /** クリアした枚数。 */
  done: number;
  /** 山札の枚数。 */
  deckSize: number;
  /** 残りの枚数。 */
  remainingCards: number;
  /** いまの入力速度（正打/分）。 */
  speedKpm: number;
  /** 現在のスコア。 */
  score: number;
  /** 採点なしの練習か。true ならスコアを隠します。 */
  endless: boolean;
  /** 経過時間（秒）。 */
  elapsedSeconds: number;
};

/**
 * 数値と進捗バーを1つ表示します。
 * ratio を渡すと、数値の下に細いバーが出て進み具合が分かります。
 */
function HudItem({ label, value, unit, ratio, tone }: {
  /** 項目名（「残り時間」など）。 */
  label: string;
  /** 表示する値。 */
  value: string;
  /** 値のあとに小さく付ける単位。 */
  unit?: string;
  /** バーの長さ（0〜100）。省略するとバーを出しません。 */
  ratio?: number;
  /** 見た目を変えるためのクラス名。 */
  tone?: string;
}) {
  return (
    <div className={tone}>
      <dt>{label}</dt>
      <dd>{value}{unit && <small>{unit}</small>}</dd>
      {ratio != null && (
        // aria-hidden を付けて、バーは読み上げの対象から外します
        <span className="hud-track" aria-hidden="true">
          <i style={{ width: Math.min(100, ratio) + '%' }} />
        </span>
      )}
    </div>
  );
}

/** 競技状況の数値を一列に並べた部品。 */
export function MatchHud(props: Props) {
  const {
    playing, fixedTime, countdown, left, timeBudget, done,
    deckSize, remainingCards, speedKpm, score, endless, elapsedSeconds,
  } = props;

  /** 残り時間バーの長さ（%）。 */
  const timeRatio = 100 * left / timeBudget;
  /** クリア枚数バーの長さ（%）。 */
  const completeRatio = (deckSize - remainingCards) / deckSize * 100;

  return (
    <dl className="match-hud" aria-label="競技状況">
      {/* 残り時間。10秒を切ると色が変わります */}
      {countdown && (
        <HudItem label="残り時間" value={formatElapsed(left)} ratio={timeRatio}
                 tone={'hud-time' + (left <= 10 ? ' near-end' : '')} />
      )}

      <HudItem label="クリア枚数" value={String(done)} unit="枚" ratio={completeRatio} tone="hud-complete" />
      <HudItem label={fixedTime ? '山札の残り' : '残り枚数'} value={String(remainingCards)} unit="枚" />

      {/* 入力速度はプレイ中だけ意味があるので、結果画面では出しません */}
      {playing && <HudItem label="入力速度" value={String(speedKpm)} unit="正打/分" ratio={speedKpm / 3} tone="hud-speed" />}

      {/* 練習モード（採点なし）ではスコアを隠します */}
      {!endless && <HudItem label="スコア" value={score.toLocaleString()} unit="点" tone="hud-score" />}

      <HudItem label="経過時間" value={formatElapsed(elapsedSeconds)} />
    </dl>
  );
}
