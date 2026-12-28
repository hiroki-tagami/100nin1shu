// ランキングの表を表示する部品です。
//
// 列は「順位・名前・スコア・プレイモード・速度・ミス率」の6つです。
// 自分の記録があれば、その行まで自動でスクロールして目立たせます。

import { useLayoutEffect, useRef } from 'react';
import { formatMissRate, formatModeLabel, formatSpeed } from './ranking-labels';
import type { RecordRow } from '../types';

type Props = {
  rows: RecordRow[];
  /** 今回のプレイのID。この行を強調します。 */
  currentId?: string;
};

/** 1行ぶんの表示。 */
function RankingRow({ row, index, current }: { row: RecordRow; index: number; current: boolean }) {
  const rank = String(index + 1).padStart(2, '0');
  return (
    <div className={'rank-row' + (current ? ' rank-current' : '')}>
      <span className={'rank-num' + (index === 0 ? ' gold' : '')}>{rank}</span>
      <strong>
        {row.name}
        {current && <small className="rank-you">今回</small>}
      </strong>
      <b>{row.score.toLocaleString()}<small> pt</small></b>
      <span className="rank-mode">{formatModeLabel(row)}</span>
      <span className="rank-detail">{formatSpeed(row)} <small>打/分</small></span>
      <span className="rank-detail">{formatMissRate(row)}</span>
    </div>
  );
}

/** 記録がないときの表示。 */
function EmptyRanking() {
  return (
    <div className="empty-rank">
      <span>◇</span>
      <p>この条件の記録はまだありません。</p>
    </div>
  );
}

export function RankingTable({ rows, currentId }: Props) {
  const listRef = useRef<HTMLDivElement>(null);

  // 自分の行が画面の中央に来るようにスクロールします。
  useLayoutEffect(() => {
    const list = listRef.current;
    const current = list?.querySelector<HTMLElement>('.rank-current');
    if (!list || !current) return;
    list.scrollTop = Math.max(0, current.offsetTop - (list.clientHeight - current.offsetHeight) / 2);
  }, [currentId]);

  return (
    <div ref={listRef} className="rank-list rank-table" aria-live={currentId ? 'off' : 'polite'}>
      <div className="rank-thead" aria-hidden="true">
        <span>順位</span><span>名前</span><span>スコア</span>
        <span>プレイモード</span><span>速度</span><span>ミス率</span>
      </div>
      {rows.length
        ? rows.map((row, index) => (
            <RankingRow key={row.id ?? row.date + '-' + index} row={row}
                        index={index} current={Boolean(currentId) && row.id === currentId} />
          ))
        : <EmptyRanking />}
    </div>
  );
}
