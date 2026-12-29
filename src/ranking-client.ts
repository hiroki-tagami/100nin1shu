// ランキングの読み書きをまとめたファイルです。
//
// 2種類のランキングを扱います。
//  1. みんなの記録 … サーバー（ランキングAPI）に保存される、公開ランキング
//  2. この端末の記録 … ブラウザーの localStorage に保存した、自分だけの記録
//
// 通信の細かい設定（タイムアウトやヘッダー）はこのファイルだけに書きます。

import { STORAGE_KEYS, competitionMeta, rankingEndpoint, rankingTimeoutMs, rankingTopCount } from './game-rules';
import type { Competition, VerseMode } from './game-rules';
import type { RankingFilters, RecordRow, ScoreInputs, SpeedMetric } from './types';
import { scoreRound } from './scoring';

// --- みんなの記録（サーバー） ---------------------------------------------

/** ランキングAPIのURLを作ります。 */
function rankingUrl() {
  return new URL(rankingEndpoint, window.location.href);
}

/** 参加人数APIのURLを作ります（ランキングAPIと同じホストの /api/presence）。 */
function presenceUrl() {
  const url = new URL('/api/presence', rankingUrl());
  return url;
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
  return rows.map(withComputedScore);
}

/**
 * 保存された入力から、スコアを計算し直します。
 *
 * スコアそのものは保存していないので、表示のたびに計算します。
 * これにより、計算方法を変えても過去の記録が自動で新しい式になります。
 * 入力がない古い記録は、サーバーに保存されたスコアをそのまま使います。
 */
function withComputedScore(row: RecordRow): RecordRow {
  /** サーバーは JSON 文字列で返すので、ここで読み取ります。 */
  const inputs = parseInputs(row.inputs);
  if (!inputs) return row;
  try {
    const { points } = scoreRound(inputs);
    return { ...row, score: points };
  } catch {
    // 古い形式の入力で計算できないときは、保存された値を使います。
    return row;
  }
}

/** 保存された入力を読み取ります。オブジェクトで返る場合と JSON 文字列で返る場合の両方に対応します。 */
function parseInputs(value: unknown): ScoreInputs | null {
  if (!value) return null;
  if (typeof value === 'string') {
    try {
      const parsed: unknown = JSON.parse(value);
      return parsed && typeof parsed === 'object' ? parsed as ScoreInputs : null;
    } catch {
      return null;
    }
  }
  return typeof value === 'object' ? value as ScoreInputs : null;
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

/**
 * 記録をスコア順に並べ替えます。
 *
 * サーバーは保存時のスコア（キャッシュ）で並べていますが、計算式を変えると
 * 表示するスコアと順番がずれるため、表示の直前に並べ替え直します。
 */
export function sortByScore(rows: RecordRow[]) {
  return [...rows].sort((a, b) =>
    b.score - a.score || b.completed - a.completed || a.date - b.date);
}

/** 総合ランキング（みんなの記録）を取得します。 */
export function fetchGlobalRanking(filters: RankingFilters) {
  const url = rankingUrl();
  url.search = globalQuery(filters);
  return requestRanking(url).then(sortByScore);
}

/**
 * 速度ランキング（速さだけで並べた表）を取得します。
 *
 * metric は 'average'（1プレイの平均速度）か 'peak'（直近5秒の最高速度）です。
 * 競技・難易度をまたいで並ぶので、絞り込みの条件は付けません。
 */
export function fetchSpeedRanking(metric: SpeedMetric) {
  const url = rankingUrl();
  url.search = new URLSearchParams({ view: 'speed', metric }).toString();
  return requestRanking(url);
}

/** プレイ結果をランキングに登録し、その条件の上位を返します。 */
export function submitRanking(payload: Record<string, unknown>) {
  return requestRanking(rankingUrl(), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  }).then(sortByScore);
}

// --- 参加人数（サーバー） -------------------------------------------------

/**
 * いま遊んでいる人数を取得します。
 * client を渡すと「自分も参加中」として記録し、そのうえで人数を返します。
 */
export async function fetchPresence(client?: string): Promise<number> {
  const response = await fetch(presenceUrl(), {
    method: client ? 'POST' : 'GET',
    headers: client ? { 'Content-Type': 'application/json' } : undefined,
    body: client ? JSON.stringify({ client }) : undefined,
    credentials: 'omit',
    cache: 'no-store',
    signal: AbortSignal.timeout(rankingTimeoutMs),
  });
  if (!response.ok) throw new Error('参加人数を取得できません');

  const data: unknown = await response.json();
  if (!data || typeof data !== 'object') throw new Error('参加人数の応答が不正です');
  const online = (data as { online?: unknown }).online;
  if (typeof online !== 'number' || !Number.isFinite(online)) {
    throw new Error('参加人数の応答が不正です');
  }
  return online;
}

// --- この端末の記録（localStorage） ---------------------------------------

/** 難易度ごとの保存先キーを返します。 */
export function rankingKey(mode: VerseMode) {
  return mode === 'split' ? STORAGE_KEYS.legacyRanking : STORAGE_KEYS.legacyRanking + '-' + mode;
}

/**
 * 競技と難易度ごとの保存先キーの前半分を返します。
 *
 * 競技かるたは難易度を持たないため、難易度をキーに含めません。
 * 含めてしまうと、遊ぶ前に選んでいた難易度によって保存先が分かれてしまいます。
 */
export function competitionPrefix(mode: VerseMode, competition: Competition) {
  const head = competition === 'karuta' ? STORAGE_KEYS.legacyRanking : rankingKey(mode);
  return head + '-' + competition + '-';
}

/**
 * 競技・難易度・設定ごとの保存先キーを返します。
 * 単位は競技ごとに違う（枚数／秒数）ので、competitionMeta から取ります。
 */
export function competitionKey(mode: VerseMode, competition: Competition, limit: number) {
  return competitionPrefix(mode, competition) + limit + competitionMeta[competition].unit;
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

/**
 * この端末の記録に1件足します。
 *
 * サーバーへの送信に成功した記録を、同じ条件のキーへ残します。
 * 「この端末の記録」を見たときに空にならないようにするためです。
 * 同じ ID の記録は上書きし、上位から rankingTopCount 件だけを残します。
 */
export function addLocalRanking(key: string, row: RecordRow) {
  const kept = readLocalRankings(key).filter(item => !row.id || item.id !== row.id);
  const next = [row, ...kept]
    // サーバーと同じ並び（スコア順、同点は完走枚数、そのあと達成日時）にします。
    .sort((a, b) => b.score - a.score || b.completed - a.completed || a.date - b.date)
    .slice(0, rankingTopCount);
  try {
    localStorage.setItem(key, JSON.stringify(next));
  } catch {
    // 保存が制限されている環境では何もしません（サーバーの記録は残ります）。
  }
}

/**
 * この端末の記録を、条件をまたいで1つの一覧にまとめます。
 *
 * 速度ランキングは「1分に何打できたか」を競技・難易度をまたいで比べる表なので、
 * 条件ごとに分かれた保存先をすべて読みます。同じ記録が複数のキーに入っている
 * ことはありませんが、ID が同じものは1件にまとめます。
 */
export function readAllLocalRankings(): RecordRow[] {
  /** 集めた記録。 */
  const found = new Map<string, RecordRow>();
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (!key?.startsWith(STORAGE_KEYS.legacyRanking)) continue;
      for (const row of readLocalRankings(key)) {
        // ID がなければ日時と名前で代用します（同じ記録を二重に数えないため）。
        const id = row.id ?? `${row.date}-${row.name}-${row.completed}`;
        if (!found.has(id)) found.set(id, row);
      }
    }
  } catch {
    // 保存が制限されている環境では空の一覧を返します。
  }
  return [...found.values()];
}
