// プレイ結果をランキングへ送る部分だけをまとめたモジュールです。
//
// 送信する内容（ペイロード）の組み立てと、送信後の状態更新を
// 1か所に集めることで、画面のコードを短く保てます。

import { defaultName, rankingEndpoint } from './game-rules';
import type { Competition, VerseMode } from './game-rules';
import { randomHex } from './format';
import { submitRanking } from './ranking-client';
import type { RecordRow } from './types';

/** 送信する1件の記録。 */
export type Submission = RecordRow & {
  /** この記録を所有していることを示す、推測できない文字列。 */
  token: string;
  /** 名前を変更した回数。古いリクエストで上書きされないようにします。 */
  revision?: number;
  /** 競技と難易度。 */
  competition?: string;
  mode?: string;
  limit?: number;
};

/** 新しい記録のIDとトークンを作ります。 */
export function newRecordId() {
  return { id: randomHex(16), token: randomHex(32) };
}

/**
 * 結果をランキングへ送り、送信後の上位一覧を返します。
 * 失敗した場合は例外になります（呼び出し側で表示を切り替えます）。
 */
export function sendResult(payload: Submission) {
  const url = new URL(rankingEndpoint, window.location.href);
  // 接続先は submitRanking が組み立てるため、ここではパスだけ使います。
  void url;
  return submitRanking(payload);
}

/** 送信結果から、今回の記録がランキングに入ったかを調べます。 */
export function isRanked(rows: RecordRow[], id: string) {
  return rows.some(row => row.id === id);
}

/** 今回の記録の順位を返します（1位なら1、圏外なら0）。 */
export function placementOf(rows: RecordRow[] | null, id?: string) {
  if (!rows || !id) return 0;
  return rows.findIndex(row => row.id === id) + 1;
}

/** 名前が空でも公開できるように整えます。 */
export function publicName(name: string) {
  return name.trim() || defaultName;
}

/** 送信する内容をまとめて作ります。 */
export function buildPayload(options: {
  id: string;
  token: string;
  name: string;
  revision: number;
  done: number;
  score: number;
  elapsedSeconds: number;
  peakKpm: number;
  averageKpm: number;
  mistakes: number;
  correct: number;
  competition: Competition;
  mode: VerseMode;
  limit: number;
}): Submission {
  return {
    id: options.id,
    token: options.token,
    date: Date.now(),
    name: options.name,
    revision: options.revision,
    completed: options.done,
    score: options.score,
    time: options.elapsedSeconds,
    peakKpm: Math.round(options.peakKpm),
    averageKpm: options.averageKpm,
    mistakes: options.mistakes,
    correct: options.correct,
    competition: options.competition,
    mode: options.mode,
    limit: options.limit,
  };
}
