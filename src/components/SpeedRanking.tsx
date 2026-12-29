// 速度ランキング（速さだけで並べた表）を取得して表示する部品です。
//
// スコアは難易度や制限時間で重みが変わりますが、速さは「1分に何打できたか」なので、
// 競技・難易度をまたいで比べられます。
// 「平均速度」と「最高速度」は意味が違うため、切り替えボタンで選べるようにしています。
//
// みんなの記録（サーバー）と、この端末の記録の両方で使います。

import { useEffect, useState } from 'react';
import { fetchSpeedRanking, readAllLocalRankings } from '../ranking-client';
import { RankingTable } from './RankingTable';
import type { RecordRow, SpeedMetric } from '../types';

/** 速度ランキングに載せる最低枚数。1〜2枚だけの記録は、たまたま速い瞬間が出やすいため外します。 */
export const speedRankingMinCards = 5;

/** 並べ方の選択肢。ボタンの文言と説明文をまとめています。 */
export const speedMetricChoices = [
  { key: 'average', label: '平均速度', note: '1回のプレイ全体で、1分あたり何打できたか' },
  { key: 'peak', label: '最高速度', note: 'プレイ中でいちばん速かった瞬間（直近5秒）' },
] as const satisfies readonly { key: SpeedMetric; label: string; note: string }[];

/**
 * 記録を速さで並べます。
 * 並べ替えに使う値が同じなら、完走枚数の多いほうを上にします。
 */
export function sortBySpeed(rows: RecordRow[], metric: SpeedMetric) {
  /** 並べ替えに使う値。古い記録は片方しかないことがあるので、あるほうで代用します。 */
  const value = (row: RecordRow) => (metric === 'peak'
    ? row.peakKpm ?? row.averageKpm
    : row.averageKpm ?? row.peakKpm) ?? 0;
  return [...rows].sort((a, b) =>
    value(b) - value(a) || b.completed - a.completed || a.date - b.date);
}

/** 並べ方の切り替えボタン。どちらで並んでいるか分かるよう、押されている側を強調します。 */
function MetricSwitch({ metric, onMetric }: {
  /** いま選ばれている並べ方。 */
  metric: SpeedMetric;
  /** 並べ方が切り替えられたとき。 */
  onMetric: (metric: SpeedMetric) => void;
}) {
  return (
    <div className="speed-switch" role="group" aria-label="速度ランキングの並べ方">
      {speedMetricChoices.map(choice => (
        <button key={choice.key} type="button" title={choice.note}
                aria-pressed={metric === choice.key}
                onClick={() => onMetric(choice.key)}>
          {choice.label}
        </button>
      ))}
    </div>
  );
}

/** みんなの記録から、速度ランキングを取得して表示します。 */
export function SpeedRanking({ metric, onMetric, currentId }: {
  /** いま選ばれている並べ方。 */
  metric: SpeedMetric;
  /** 並べ方が切り替えられたとき。 */
  onMetric: (metric: SpeedMetric) => void;
  /** 今回のプレイのID（結果画面で「今回」の行を強調します）。 */
  currentId?: string;
}) {
  /** 取得した記録。読み込み中は null です。 */
  const [rows, setRows] = useState<RecordRow[] | null>(null);
  /** 取得に失敗したか。 */
  const [failed, setFailed] = useState(false);
  /** 「再読み込み」を押した回数。増えると取得し直します。 */
  const [attempt, setAttempt] = useState(0);

  // 並べ方が変わったら取得し直します。並べ替えはサーバーが行います。
  useEffect(() => {
    let active = true; // 画面を離れた後に状態を更新しないためのフラグ
    setRows(null);
    setFailed(false);

    fetchSpeedRanking(metric)
      .then(next => {
        if (active) setRows(next);
      })
      .catch(() => {
        if (active) setFailed(true);
      });

    return () => {
      active = false;
    };
  }, [metric, attempt]);

  return (
    <>
      <MetricSwitch metric={metric} onMetric={onMetric} />
      {failed
        ? (
          <p role="status">
            速度ランキングを取得できませんでした。
            <button onClick={() => setAttempt(n => n + 1)}>再読み込み</button>
          </p>
        )
        : rows
          ? <RankingTable rows={rows} currentId={currentId} speedMetric={metric} />
          : <p role="status">速度ランキングを読み込み中…</p>}
    </>
  );
}

/** この端末の記録から、速度ランキングを作って表示します（通信しません）。 */
export function LocalSpeedRanking({ metric, onMetric }: {
  /** いま選ばれている並べ方。 */
  metric: SpeedMetric;
  /** 並べ方が切り替えられたとき。 */
  onMetric: (metric: SpeedMetric) => void;
}) {
  // 保存先のキーは条件ごとに分かれているので、すべて読み出してから並べ替えます。
  const ranked = sortBySpeed(readAllLocalRankings(), metric)
    .filter(row => row.completed >= speedRankingMinCards);

  return (
    <>
      <MetricSwitch metric={metric} onMetric={onMetric} />
      <RankingTable rows={ranked} speedMetric={metric} />
    </>
  );
}
