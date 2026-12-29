// 結果をランキングへ送信し、その状態を管理するフックです。
//
// 画面には「送信中」「記録できた／圏外」「失敗した」の3つを伝えます。
// 送信は1回のプレイにつき1件だけ行い、名前を変えたときだけ再送します。

import { useEffect, useRef, useState } from 'react';
import type { Competition, VerseMode } from './game-rules';
import { addLocalRanking, competitionKey, fetchGlobalRanking } from './ranking-client';
import { isRanked, newRecordId, sendResult } from './submission';
import type { Submission } from './submission';
import type { RecordRow, ScoreInputs } from './types';

/** 送信に必要な値（App.tsx から受け取ります）。 */
type Options = {
  /** 結果画面になったか。false の間は送信しません。 */
  finished: boolean;
  /** 採点なしの練習か。true なら送信しません。 */
  endless: boolean;
  /** 競技の種類。 */
  competition: Competition;
  /** 難易度。 */
  mode: VerseMode;
  /** ランキングの保存先を分けるための設定値（枚数や秒数）。 */
  limit: number;
  /** クリアした枚数。 */
  done: number;
  /** スコア。 */
  score: number;
  /** プレイ時間（秒）。 */
  elapsedSeconds: number;
  /** 最高速度（正打/分）。 */
  peakKpm: number;
  /** 平均速度（正打/分）。 */
  averageKpm: number;
  /** ミスした回数。 */
  mistakes: number;
  /** 正しく打てたキー数。 */
  correct: number;
  /** スコアを計算した入力（真実の源）。 */
  inputs: ScoreInputs | null;
  /** ランキングに公開する名前。 */
  name: string;
  /** 名前を変更した回数。増えると再送します。 */
  revision: number;
};

/** 送信の状態と、送信後のランキングを返します。 */
export function useRankingSubmission(options: Options) {
  /** サーバーから返ってきた、この条件の上位一覧。まだ送信していなければ null です。 */
  const [rows, setRows] = useState<RecordRow[] | null>(null);
  /** 全条件をまとめた総合ランキングの上位一覧（結果画面に並べて出します）。 */
  const [globalRows, setGlobalRows] = useState<RecordRow[] | null>(null);
  /** 画面に出す状況のメッセージ（「記録中…」など）。 */
  const [status, setStatus] = useState('');
  /** 送信に失敗したか。true なら「再送信」ボタンを出します。 */
  const [failed, setFailed] = useState(false);
  /** 再送信の回数。この値が変わるともう一度送信します。 */
  const [attempt, setAttempt] = useState(0);
  /** このプレイの記録。同じプレイには同じIDを使い回すために保持します。 */
  const record = useRef<Submission | null>(null);
  /** いまサーバーに登録されている名前。送信が成功するたびに更新します。 */
  const [savedName, setSavedName] = useState('');

  /**
   * 結果画面を離れたら、前回の記録を忘れます。
   *
   * 記録は「1回のプレイにつき1件」です。結果画面から設定画面へ戻って
   * もう一度遊ぶと、記録を作り直さないまま前回のIDを使い回してしまい、
   * 2回目の成績が1回目の記録のまま送られて（上書きされて）いました。
   * 画面を離れた時点で記録を消し、次のプレイでは必ず新しいIDを作ります。
   */
  useEffect(() => {
    if (options.finished) return;
    if (!record.current) return;
    record.current = null;
    setSavedName('');
    setRows(null);
    setGlobalRows(null);
    setStatus('');
    setFailed(false);
  }, [options.finished]);

  // 結果画面になったら送信します。名前を変えたときは revision が増えて再送されます。
  useEffect(() => {
    if (!options.finished || options.endless) return;

    const payload = preparePayload();
    let active = true; // 画面を離れた後に状態を更新しないためのフラグ
    setFailed(false);
    setStatus('サーバーに記録中…');

    sendResult(payload)
      .then(next => {
        if (!active) return;
        // 送った名前を控えておきます。画面の「ランキングの表示」に使います。
        setSavedName(payload.name);
        setRows(next);
        // この端末の記録にも残します（「この端末の記録」が空にならないように）。
        const saved = next.find(row => row.id === payload.id);
        if (saved) {
          addLocalRanking(
            competitionKey(options.mode, options.competition, options.limit),
            saved,
          );
        }
        // 100件の中に入っていれば「記録しました」、入っていなければ「圏外」です。
        setStatus(isRanked(next, payload.id ?? '')
          ? 'この条件のランキングに記録しました'
          : '今回はランキング圏外です');
      })
      .then(() => {
        if (!active) return;
        // 総合ランキング（全条件）も取得して、結果画面に並べて出します。
        // 取得できなくても、この条件のランキング表示は妨げません。
        return fetchGlobalRanking({ competition: '', mode: '', limit: null })
          .then(global => {
            if (active) setGlobalRows(global);
          })
          .catch(() => {
            if (active) setGlobalRows(null);
          });
      })
      .catch(() => {
        if (!active) return;
        setFailed(true);
        setStatus('サーバーへの記録を確認できませんでした。');
      });

    return () => {
      active = false;
    };

    /** 送信する内容を用意します。2回目以降は前回のIDを使い回します。 */
    function preparePayload(): Submission {
      if (record.current) return withLatestName(record.current);

      const { id, token } = newRecordId();
      record.current = {
        id, token, date: 0, name: '', revision: 0,
        completed: options.done, score: options.score, time: options.elapsedSeconds,
        peakKpm: Math.round(options.peakKpm), averageKpm: Math.round(options.averageKpm),
        mistakes: options.mistakes, correct: options.correct,
        competition: options.competition, mode: options.mode, limit: options.limit,
        inputs: options.inputs,
      };
      return withLatestName(record.current);
    }

    /**
     * いまの名前と revision を記録に反映します。
     *
     * サーバーは「送られてきた revision が保存済みより大きいとき」だけ名前を書き換えます。
     * そのため、名前を反映するときは revision を必ず1つ進めます（App.tsx 側で行います）。
     * 初回の登録は revision 0 で作成し、そのあと 1 で名前を更新します。
     */
    function withLatestName(base: Submission): Submission {
      return { ...base, name: options.name, revision: options.revision, date: Date.now() };
    }
  }, [
    // name は依存に入れません。入力のたびに送ると通信が増えるうえ、
    // サーバーは revision が増えたときしか名前を更新しないためです。
    // 「名前を反映」で revision を増やしたときにだけ送ります。
    options.finished, options.endless, options.revision, attempt,
    options.limit, options.mode, options.competition,
    options.done, options.score, options.averageKpm,
    options.correct, options.mistakes, options.inputs,
  ]);

  /** 送信し直します（失敗したときの「再送信」ボタン）。 */
  function resend() {
    setAttempt(value => value + 1);
  }

  /** 次のプレイに備えて、前回の記録と表示を消します。 */
  function reset() {
    record.current = null;
    setSavedName('');
    setRows(null);
    setGlobalRows(null);
    setStatus('');
    setFailed(false);
  }

  /** 今回の記録のID。まだ送信していなければ undefined です。 */
  const id = record.current?.id;

  return {
    rows,      // 送信後の上位一覧（この条件）
    globalRows, // 全条件をまとめた上位一覧
    status,    // 画面に出すメッセージ
    failed,    // 失敗したか
    resend,    // 再送信
    reset,     // 記録を消す
    id,        // 今回の記録のID
    savedName, // サーバーに登録されている名前
  };
}
