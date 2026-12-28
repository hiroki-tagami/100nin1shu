// 競技かるたモードで、下の句を打つ欄です。
//
// ここがこのモードの肝です。打っている間は正誤が分からず、
// 最後まで打ち切って初めて合っているかどうかが分かります。
// どの札に打っているかは盤面の色で分かるので、ここではガイドだけを出します。
//
// ローマ字のお手本は「打ち始めてから」出します。最初から出すと、読まれた歌の
// 下の句がそのまま分かってしまい、札を探す遊びがなくなるためです。

import { ReadingLane } from './ReadingLane';
import type { GuidePart } from '../types';

type Props = {
  /** 打った文字列。ガイドの進み具合を決めるのに使います。 */
  typed: string;
  /** 打っている札のローマ字ガイド。打ち始めてから表示します。 */
  guideParts: GuidePart[];
  /** ガイド全体のキー数。進み具合の計算に使います。 */
  guideLength: number;
  /** ミスの表示を出すか。 */
  showMiss: boolean;
  /** 直前の判定結果。 */
  judgement: 'correct' | 'miss' | null;
  /** いま入力に合っている札の枚数。 */
  matchCount: number;
};

/** 下の句を打つ欄。 */
export function KarutaAnswer({ typed, guideParts, guideLength, showMiss, judgement, matchCount }: Props) {
  /** 進み具合（%）。ガイド全体のうち、打ち終えた割合です。 */
  const progress = guideLength > 0 ? Math.min(100, Math.round(typed.length / guideLength * 100)) : 0;

  return (
    <div className="karuta-answer">
      {/* 見出しと進み具合 */}
      <div className="karuta-answer-head">
        <span>
          {matchCount > 1
            ? `下の句を打つ（候補 ${matchCount} 枚）`
            : '下の句を打つ'}
        </span>
        <span>{progress}%</span>
      </div>

      {/* 打つべき文字（ローマ字）。打ち始めてから、続きを出します */}
      {typed
        ? <ReadingLane parts={guideParts} typed={typed} showMiss={showMiss} />
        : <p className="karuta-answer-wait">下の句をローマ字で打ってください</p>}

      {/* 進み具合を示す細いバー。他のモードと同じ形にしています */}
      <div className="typing-track">
        <span style={{ width: progress + '%' }} />
      </div>

      {/* 判定の表示 */}
      {judgement === 'correct' && <p className="karuta-judge correct">正解！ 札を取れました</p>}
      {judgement === 'miss' && (
        <p className="karuta-judge wrong">
          ミス。Backspace で入力を取り消して、別の札を打ち直せます
        </p>
      )}

      {judgement === null && (
        <p className="karuta-answer-hint">
          読み終わりを待たずに打てます。<kbd>Backspace</kbd> で取消　<kbd>Esc</kbd> で開始待ちに戻る
        </p>
      )}
    </div>
  );
}
