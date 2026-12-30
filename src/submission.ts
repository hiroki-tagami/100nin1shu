// プレイ結果をランキングへ送る部分だけをまとめたモジュールです。
//
// 送信する内容の組み立てと、送信後の状態更新を
// 1か所に集めることで、画面のコードを短く保てます。

import { defaultName, nameMaxLength } from './game-rules';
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

/**
 * サーバーへ送る名前を整えます。
 *
 * サーバーは「前後の空白を除いて1〜nameMaxLength文字、制御文字なし」以外を受け付けません。
 * 端末に保存された名前が長すぎたり制御文字を含んでいたりすると、名前だけでなく
 * 記録そのものが拒否されて「登録できない」状態になるため、送る直前にそろえます。
 */
export function publicName(name: string) {
  const cleaned = name.replace(/[\u0000-\u001f\u007f]/gu, '').trim().slice(0, nameMaxLength).trim();
  return cleaned || defaultName;
}
