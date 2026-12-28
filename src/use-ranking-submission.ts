// 結果をランキングへ送信し、その状態を管理するフックです。
//
// 「まだ送っていない」「送信中」「記録できた／圏外」「失敗した」という
// 4つの状態を画面に伝えます。

import { useEffect, useRef, useState } from 'react';
import type { Competition, VerseMode } from './game-rules';
import { isRanked, newRecordId, sendResult } from './submission';
import type { Submission } from './submission';
import type { RecordRow } from './types';

type Options = {
  /** 結果画面になったか。 */
  finished: boolean;
  /** 採点なしの練習か（送信しません）。 */
  endless: boolean;
  competition: Competition;
  mode: VerseMode;
  limit: number;
  done: number;
  score: number;
  elapsedSeconds: number;
  peakKpm: number;
  averageKpm: number;
  mistakes: number;
  correct: number;
  /** 公開する名前。 */
  name: string;
  /** 名前を変更した回数。 */
  revision: number;
};

/** 送信の状態と、送信後のランキングを返します。 */
export function useRankingSubmission(options: Options) {
  const [rows, setRows] = useState<RecordRow[] | null>(null);
  const [status, setStatus] = useState('');
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const record = useRef<Submission | null>(null);

  // 同じプレイには同じIDを使い、画面を離れても送信中のリクエストは完了させます。
  useEffect(() => {
    if (!options.finished || options.endless) return;

    const payload = preparePayload();
    let active = true;
    setFailed(false);
    setStatus('サーバーに記録中…');

    sendResult(payload)
      .then(next => {
        if (!active) return;
        setRows(next);
        const id = payload.id ?? '';
        setStatus(isRanked(next, id) ? '総合ランキングに記録しました' : '今回はランキング圏外です');
      })
      .catch(() => {
        if (!active) return;
        setFailed(true);
        setStatus('サーバーへの記録を確認できませんでした。');
      });

    return () => {
      active = false;
    };

    function preparePayload(): Submission {
      if (record.current) return withLatestName(record.current);

      const { id, token } = newRecordId();
      record.current = {
        id, token, date: 0, name: '', revision: 0,
        completed: options.done, score: options.score, time: options.elapsedSeconds,
        peakKpm: Math.round(options.peakKpm), averageKpm: Math.round(options.averageKpm),
        mistakes: options.mistakes, correct: options.correct,
        competition: options.competition, mode: options.mode, limit: options.limit,
      };
      return withLatestName(record.current);
    }

    function withLatestName(base: Submission): Submission {
      return { ...base, name: options.name, revision: options.revision, date: Date.now() };
    }
  }, [
    options.finished, options.endless, options.name, options.revision, attempt,
    options.limit, options.mode, options.competition,
    options.done, options.score, options.averageKpm,
    options.correct, options.mistakes,
  ]);

  /** もう一度送信します。 */
  function resend() {
    setAttempt(value => value + 1);
  }

  /** 次のプレイに備えて、前回の記録と表示を消します。 */
  function reset() {
    record.current = null;
    setRows(null);
    setStatus('');
    setFailed(false);
  }

  /** 今回の記録のID（送信前は undefined）。 */
  const id = record.current?.id;

  return { rows, status, failed, resend, reset, id };
}
