// プレイ中の数値表示（残り時間・枚数・速度・スコア）の部品です。

import { formatElapsed } from '../format';

type Props = {
  playing: boolean;
  finished: boolean;
  /** 固定時間チャレンジかどうか。残り枚数の見出しが変わります。 */
  fixedTime: boolean;
  countdown: boolean;
  left: number;
  timeBudget: number;
  done: number;
  deckSize: number;
  remainingCards: number;
  speedKpm: number;
  score: number;
  endless: boolean;
  elapsedSeconds: number;
};

/** 数値と進捗バーを1つ表示します。 */
function HudItem({ label, value, unit, ratio, tone }: {
  label: string;
  value: string;
  unit?: string;
  ratio?: number;
  tone?: string;
}) {
  return (
    <div className={tone}>
      <dt>{label}</dt>
      <dd>{value}{unit && <small>{unit}</small>}</dd>
      {ratio != null && (
        <span className="hud-track" aria-hidden="true">
          <i style={{ width: Math.min(100, ratio) + '%' }} />
        </span>
      )}
    </div>
  );
}

export function MatchHud(props: Props) {
  const {
    playing, fixedTime, countdown, left, timeBudget, done,
    deckSize, remainingCards, speedKpm, score, endless, elapsedSeconds,
  } = props;

  const timeRatio = 100 * left / timeBudget;
  const completeRatio = (deckSize - remainingCards) / deckSize * 100;

  return (
    <dl className="match-hud" aria-label="競技状況">
      {countdown && (
        <HudItem label="残り時間" value={formatElapsed(left)} ratio={timeRatio}
                 tone={'hud-time' + (left <= 10 ? ' near-end' : '')} />
      )}
      <HudItem label="クリア枚数" value={String(done)} unit="枚" ratio={completeRatio} tone="hud-complete" />
      <HudItem label={fixedTime ? '山札の残り' : '残り枚数'} value={String(remainingCards)} unit="枚" />
      {playing && <HudItem label="入力速度" value={String(speedKpm)} unit="正打/分" ratio={speedKpm / 3} tone="hud-speed" />}
      {!endless && <HudItem label="スコア" value={score.toLocaleString()} unit="点" tone="hud-score" />}
      <HudItem label="経過時間" value={formatElapsed(elapsedSeconds)} />
    </dl>
  );
}
