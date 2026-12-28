// サーバー（みんなの記録）から取得したランキングを表示する部品です。
//
// 「読み込み中」「取得できなかった」「取得できた」の3つの状態を切り替えます。

import { useEffect, useState } from 'react';
import { fetchGlobalRanking } from '../ranking-client';
import { RankingTable } from './RankingTable';
import type { RankingFilters, RecordRow } from '../types';

/** サーバーのランキングを取得して表示します。 */
export function SharedRanking({ filters }: {
  /** 絞り込み条件（競技・難易度・枚数/秒数）。 */
  filters: RankingFilters;
}) {
  /** 取得できた記録。読み込み中は null です。 */
  const [rows, setRows] = useState<RecordRow[] | null>(null);
  /** 取得に失敗したか。 */
  const [failed, setFailed] = useState(false);
  /** 「再読み込み」を押した回数。増えると取得し直します。 */
  const [attempt, setAttempt] = useState(0);

  // 条件が変わったら取得し直します。
  useEffect(() => {
    let active = true; // 画面を離れた後に状態を更新しないためのフラグ
    setRows(null);
    setFailed(false);

    fetchGlobalRanking(filters)
      .then(next => {
        if (active) setRows(next);
      })
      .catch(() => {
        if (active) setFailed(true);
      });

    return () => {
      active = false;
    };
  }, [filters, attempt]);

  // 失敗したときは、やり直すボタンを出します。
  if (failed) {
    return (
      <p role="status">
        ランキングを取得できませんでした。
        <button onClick={() => setAttempt(n => n + 1)}>再読み込み</button>
      </p>
    );
  }
  // まだ取得できていないときは「読み込み中」を出します。
  if (!rows) return <p role="status">ランキングを読み込み中…</p>;
  // 取得できたら表として表示します。
  return <RankingTable rows={rows} />;
}
