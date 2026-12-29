// ランキング表示のために、記録の中身を文字列へ変換する関数をまとめたファイルです。

import { competitionMeta, modeMeta } from '../game-rules';
import type { Competition, VerseMode } from '../game-rules';
import type { RecordRow, SpeedMetric } from '../types';

/** 競技と難易度の情報を取り出します。知らない値なら null です。 */
function lookUp(row: RecordRow) {
  const competition = row.competition ? competitionMeta[row.competition as Competition] : undefined;
  const mode = row.mode ? modeMeta[row.mode as VerseMode] : undefined;
  if (!competition || !mode) return null;
  return { competition, mode };
}

/**
 * 「100首・上の句・60秒」のようなプレイモードの表示を作ります。
 * 古い記録などで情報が欠けている場合は「—」を返します。
 */
export function formatModeLabel(row: RecordRow) {
  const found = lookUp(row);
  if (!found) return '—';

  // 競技かるたモードは難易度の代わりに枚数を出すので、表記を変えます。
  if (row.competition === 'karuta') {
    if (row.setting == null) return '競技かるた';
    return '競技かるた・' + row.setting + '枚';
  }

  const base = found.competition.short + '・' + found.mode.short;
  if (row.setting == null) return base;
  return base + '・' + row.setting + found.competition.unit;
}

/**
 * ミス率を「12.3%」の形にします。
 * 正打もミスも記録されていない古い記録では「—」にします。
 */
export function formatMissRate(row: RecordRow) {
  const correct = row.correct ?? 0;
  const mistakes = row.mistakes ?? 0;
  const attempts = correct + mistakes;
  if (!attempts) return '—';
  return (mistakes * 100 / attempts).toFixed(1) + '%';
}

/**
 * 記録の速度表示。
 *
 * metric は 'average'（1プレイの平均）か 'peak'（直近5秒の最高）です。
 * 速度ランキングでは並べ替えに使ったほうの値を出さないと、
 * 「なぜこの順位なのか」が分からなくなるため、切り替えられるようにしています。
 * 古い記録には平均がないことがあるので、そのときは最高で代用します。
 */
export function formatSpeed(row: RecordRow, metric: SpeedMetric = 'average') {
  const speed = metric === 'peak'
    ? row.peakKpm ?? row.averageKpm
    : row.averageKpm ?? row.peakKpm;
  if (speed == null) return '—';
  return String(speed);
}
