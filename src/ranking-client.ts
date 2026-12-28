// ランキングの読み書きをまとめたファイルです。
//
// 2種類のランキングを扱います。
//  1. みんなの記録 … サーバー（ランキングAPI）に保存される、公開ランキング
//  2. この端末の記録 … 以前のバージョンで localStorage に保存した記録
//
// 通信の細かい設定（タイムアウトやヘッダー）はこのファイルだけに書きます。

import { STORAGE_KEYS, rankingEndpoint, rankingTimeoutMs } from './game-rules';
import type { Competition, VerseMode } from './game-rules';
import type { RankingFilters, RecordRow } from './types';

// --- みんなの記録（サーバー） ---------------------------------------------

/** ランキングAPIのURLを作ります。 */
function rankingUrl() {
  return new URL(rankingEndpoint, window.location.href);
}

/** サーバーへの通信をまとめて行います。 */
async function requestRanking(url: URL, init: RequestInit = {}): Promise<RecordRow[]> {
  const response = await fetch(url, {
    ...init,
    credentials: 'omit',
    cache: 'no-store',
    signal: AbortSignal.timeout(rankingTimeoutMs),
  });
  if (!response.ok) throw new Error('ランキングAPIに接続できません');

  const rows: unknown = await response.json();
  if (!isRecordRowList(rows)) throw new Error('ランキングの応答が不正です');
  return rows;
}

/** 受け取ったデータが記録の配列として正しいかを調べます。 */
function isRecordRowList(rows: unknown): rows is RecordRow[] {
  if (!Array.isArray(rows)) return false;
  return rows.every(isRecordRow);
}

function isRecordRow(row: unknown): row is RecordRow {
  if (!row || typeof row !== 'object') return false;
  const record = row as Record<string, unknown>;
  return typeof record.name === 'string' && typeof record.score === 'number';
}

/** 絞り込み条件からクエリ文字列を作ります。 */
function globalQuery(filters: RankingFilters) {
  const params = new URLSearchParams({ view: 'global' });
  if (filters.competition) params.set('competition', filters.competition);
  if (filters.mode) params.set('mode', filters.mode);
  if (filters.limit != null) params.set('limit', String(filters.limit));
  return params.toString();
}

/** 総合ランキング（みんなの記録）を取得します。 */
export function fetchGlobalRanking(filters: RankingFilters) {
  const url = rankingUrl();
  url.search = globalQuery(filters);
  return requestRanking(url);
}

/** ラウンドの結果をランキングに登録し、その条件の上位を返します。 */
export function submitRanking(payload: Record<string, unknown>) {
  return requestRanking(rankingUrl(), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
}

// --- この端末の記録（localStorage） ---------------------------------------

/** 難易度ごとの保存先キーを返します（旧バージョンとの互換のため）。 */
export function rankingKey(mode: VerseMode) {
  return mode === 'split' ? STORAGE_KEYS.legacyRanking : STORAGE_KEYS.legacyRanking + '-' + mode;
}

/** 競技・難易度・設定ごとの保存先キーを返します。 */
export function competitionKey(mode: VerseMode, competition: Competition, limit: number) {
  const unit = competition === 'target' ? '枚' : '秒';
  return rankingKey(mode) + '-' + competition + '-' + limit + unit;
}

/** この端末に保存されている記録を読み込みます。 */
export function readLocalRankings(key: string): RecordRow[] {
  try {
    const rows: unknown = JSON.parse(localStorage.getItem(key) ?? '[]');
    return Array.isArray(rows) ? (rows as RecordRow[]) : [];
  } catch {
    return [];
  }
}
