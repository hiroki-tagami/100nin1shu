// ランキングの表を表示する部品です。
//
// 列は「順位・名前・スコア・完走枚数・プレイモード・速度・ミス率・達成日時」の8つです。
// 自分の記録があれば、その行まで自動でスクロールして目立たせます。

import { useLayoutEffect, useRef } from 'react';
import { formatAchievedAt } from '../format';
import { formatMissRate, formatModeLabel, formatSpeed } from './ranking-labels';
import type { RecordRow } from '../types';

/** 画面に渡す値。 */
type Props = {
  /** 表示する記録の一覧（上位から順）。 */
  rows: RecordRow[];
  /** 今回のプレイのID。この行を強調します。 */
  currentId?: string;
};

/**
 * 表の1行ぶんの表示。
 * 順位・名前・スコア・完走枚数・プレイモード・速度・ミス率・達成日時の順に並びます。
 */
function RankingRow({ row, index, current }: {
  /** この行の記録。 */
  row: RecordRow;
  /** 0から始まる行番号。順位は+1して表示します。 */
  index: number;
  /** 今回のプレイの行か。 */
  current: boolean;
}) {
  // 1桁の順位でも「01」のように2桁でそろえます。
  const rank = String(index + 1).padStart(2, '0');
  return (
    <div className={'rank-row' + (current ? ' rank-current' : '')}>
      {/* 順位。1位だけ金色にします */}
      <span className={'rank-num' + (index === 0 ? ' gold' : '')}>{rank}</span>

      {/* 名前。今回の記録には「今回」の札を添えます */}
      <strong>
        {row.name}
        {current && <small className="rank-you">今回</small>}
      </strong>

      <b>{row.score.toLocaleString()}<small> pt</small></b>

      {/* 完走した枚数。固定時間チャレンジでは「何枚打てたか」が成績そのものです */}
      <span className="rank-detail rank-cards">{row.completed}<small> 枚</small></span>

      <span className="rank-mode">{formatModeLabel(row)}</span>
      <span className="rank-detail rank-speed" data-label="速度">
        {formatSpeed(row)} <small>打/分</small>
      </span>
      {/* ミス率は「正打＋ミス」から計算します（古い記録は「—」） */}
      <span className="rank-detail rank-miss" data-label="ミス率">{formatMissRate(row)}</span>
      {/* 達成日時。並び順がスコア順なので、いつ達成したものかを確かめられます */}
      <span className="rank-detail rank-date" data-label="達成日時">{formatAchievedAt(row.date)}</span>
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

/** ランキングの表全体。 */
export function RankingTable({ rows, currentId }: Props) {
  /** 表全体の要素。自分の行までスクロールするのに使います。 */
  const listRef = useRef<HTMLDivElement>(null);

  // 自分の行が画面の中央に来るようにスクロールします。
  useLayoutEffect(() => {
    const list = listRef.current;
    const current = list?.querySelector<HTMLElement>('.rank-current');
    if (!list || !current) return;
    list.scrollTop = Math.max(0, current.offsetTop - (list.clientHeight - current.offsetHeight) / 2);
  }, [currentId]);

  return (
    // aria-live は「中身が変わったら読み上げる」指定です。
    // 自分の記録を探しているとき（currentId あり）は読み上げを止めます。
    <div ref={listRef} className="rank-list rank-table" aria-live={currentId ? 'off' : 'polite'}>
      {/* 表の見出し行。画面の読み上げでは各列の意味を伝えるので、ここは装飾扱いです */}
      <div className="rank-thead" aria-hidden="true">
        <span>順位</span><span>名前</span><span>スコア</span><span>完走枚数</span>
        <span>プレイモード</span><span>速度</span><span>ミス率</span><span>達成日時</span>
      </div>
      {/* 記録があれば1行ずつ並べ、なければ「まだありません」を出します */}
      {rows.length
        ? rows.map((row, index) => (
            <RankingRow key={row.id ?? row.date + '-' + index} row={row}
                        index={index} current={Boolean(currentId) && row.id === currentId} />
          ))
        : <EmptyRanking />}
    </div>
  );
}
