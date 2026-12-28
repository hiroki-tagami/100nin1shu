// 競技かるたモードで、決定した札の下の句を打つ欄です。
//
// ここがこのモードの肝です。打っている間は正誤が分からず、
// 最後まで打ち切って初めて合っているかどうかが分かります。

import { ReadingLane } from './ReadingLane';
import type { GuidePart } from '../types';

type Props = {
  /** 決定した札の下の句（本文）。 */
  lowerText: string;
  /** 打っている文字列。 */
  typed: string;
  /** ローマ字ガイド。 */
  guideParts: GuidePart[];
  /** ガイド全体のキー数。 */
  guideLength: number;
  /** ミスの表示を出すか。 */
  showMiss: boolean;
  /** 直前の判定結果。 */
  judgement: 'correct' | 'wrong' | null;
};

/** 下の句を打つ欄。 */
export function KarutaAnswer({ lowerText, typed, guideParts, guideLength, showMiss, judgement }: Props) {
  /** 進み具合（%）。 */
  const progress = guideLength > 0 ? Math.min(100, typed.length / guideLength * 100) : 0;

  return (
    <div className="karuta-answer">
      <div className="karuta-answer-head">
        <span>この札の下の句を打つ</span>
        <span>{Math.round(progress)}%</span>
      </div>

      {/* 下の句の本文。打つ対象が分かるように出します */}
      <p className="karuta-answer-poem">{lowerText}</p>

      {/* 打った文字。ここを見ても合っているかは分かりません */}
      <span className={'karuta-typed' + (showMiss ? ' is-miss' : '')}>
        {typed || <span style={{ color: '#5d6f64' }}>※ ローマ字ガイドに沿って打ってください</span>}
      </span>

      {/* ローマ字ガイド。最後まで打つと判定されます */}
      <ReadingLane parts={guideParts} typed={typed} showMiss={showMiss} />

      {/* 判定の表示 */}
      {judgement === 'correct' && <p className="karuta-judge correct">正解！ 札を取れました</p>}
      {judgement === 'wrong' && <p className="karuta-judge wrong">残念、もう一度選び直してください</p>}

      {judgement === null && <p className="karuta-answer-hint">打ち切ると判定されます。Esc で開始待ちに戻る</p>}
    </div>
  );
}
