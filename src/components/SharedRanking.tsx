// サーバー（みんなの記録）から取得したランキングを表示する部品です。

import { useEffect, useState } from 'react';
import { fetchGlobalRanking } from '../ranking-client';
import { RankingTable } from './RankingTable';
import type { RankingFilters, RecordRow } from '../types';

/** 読み込み中・失敗・成功の3つの状態を出し分けます。 */
export function SharedRanking({ filters }: { filters: RankingFilters }) {
  const [rows, setRows] = useState<RecordRow[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let active = true;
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

  if (failed) {
    return (
      <p role="status">
        ランキングを取得できませんでした。
        <button onClick={() => setAttempt(n => n + 1)}>再読み込み</button>
      </p>
    );
  }
  if (!rows) return <p role="status">ランキングを読み込み中…</p>;
  return <RankingTable rows={rows} />;
}
