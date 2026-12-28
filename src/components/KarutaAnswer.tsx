// 競技かるたモードで、下の句を打つ欄です。
//
// ここがこのモードの肝です。打っている間は正誤が分からず、
// 最後まで打ち切って初めて合っているかどうかが分かります。
// どの札に打っているかは盤面の色で分かるので、ここではガイドだけを出します。
//
// ローマ字のお手本（ガイド）は「打ち始めてから」出します。最初から出すと、読まれた歌の
// 下の句がそのまま分かってしまい、札を探す遊びがなくなるためです。
// さらに、下の句の先頭が同じ札が2枚以上ある間は、どちらか決まるまで伏せます。
// ガイドの配色と操作のヒントは、ほかのモードと同じ部品・同じクラスを使います。

import { ReadingLane } from './ReadingLane';
import type { GuidePart } from '../types';
import type { LowerUnit } from '../karuta-reader';

type Props = {
  /** 打った文字列。ガイドの進み具合を決めるのに使います。 */
  typed: string;
  /**
   * 打っている札が1枚に絞られたか。
   *
   * 下の句の先頭が同じ札が2枚以上ある間は、まだどの札か決まっていません。
   * その間は下の句とガイドを出さず、ローマ字の入力だけを受け付けます。
   */
  decided: boolean;
  /**
   * いま打っている札の下の句（漢字と読み）。
   * 打ち終えた音の数までを使って、ガイドの上にルビ付きで出します。
   */
  lowerUnits: LowerUnit[];
  /** 打ち終えた音の数。漢字表記の色分けに使います。 */
  doneKana: number;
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

/**
 * いま打っている下の句を、漢字とルビで並べます。
 * 打ち終えた音までを金色にし、どこまで進んだかを分かるようにします。
 */
function Phrase({ units, doneKana }: { units: LowerUnit[]; doneKana: number }) {
  /** いま何音目まで打ち終えたか。 */
  let counted = 0;
  return (
    <ruby className="karuta-answer-poem" aria-label={units.map(unit => unit.kana).join('')}>
      {units.map((unit, index) => {
        const done = counted < doneKana;
        counted += unit.kana.length;
        return (
          <span key={index} className={done ? 'is-done' : undefined}>
            <ruby>
              {unit.text}
              {unit.text !== unit.kana && <rt>{unit.kana}</rt>}
            </ruby>
          </span>
        );
      })}
    </ruby>
  );
}

/** 下の句を打つ欄。 */
export function KarutaAnswer(props: Props) {
  const { typed, decided, lowerUnits, doneKana, guideParts, guideLength, showMiss, judgement, matchCount } = props;
  /**
   * 進み具合（%）。ガイド全体のうち、打ち終えた割合です。
   * 1枚に絞れるまでは答えの長さが決まらないので、0 のままにします。
   */
  const progress = decided && guideLength > 0
    ? Math.min(100, Math.round(typed.length / guideLength * 100))
    : 0;

  return (
    <div className="karuta-answer">
      {typed ? (
        /*
         * 枠の高さを先に決めておきます。
         *
         * 下の句の先頭が同じ札が2枚以上ある間は、答えが見えないよう下の句とガイドを
         * 伏せます。ただしそのまま詰めると、1枚に絞れた瞬間に入力欄が伸びて
         * 札の位置がずれてしまうため、伏せている間も同じ高さを確保しておきます。
         */
        <div className="karuta-answer-body">
          <div className={decided ? 'karuta-answer-guide' : 'karuta-answer-guide is-hidden'}
               aria-hidden={!decided}>
            {/* 打っている下の句（漢字）。打ち終えた音までを金色にします */}
            <Phrase units={lowerUnits} doneKana={doneKana} />

            {/* 打つべき文字（ローマ字）。ほかのモードと同じガイドを使います */}
            <ReadingLane parts={guideParts} typed={typed} showMiss={showMiss && decided} />
          </div>

          {/* 1枚に絞れるまでは、どの札か伏せるため打った文字だけを出します */}
          {!decided && (
            <p className="karuta-answer-typed" aria-label="入力した文字">
              {showMiss && <strong>ミス</strong>}
              <span>{typed}</span>
              {/* 候補の枚数。1枚に絞れるまでガイドが出ない理由を伝えます */}
              <small>候補 {matchCount} 枚</small>
            </p>
          )}
        </div>
      ) : (
        /* 打ち始める前と、お手つきで入力を消したあとの案内 */
        <p className="karuta-answer-wait">下の句をローマ字で打ってください</p>
      )}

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

      {/* 操作のヒント。ほかのモードと同じ形（.keyboard-hint）で出します */}
      {judgement === null && (
        <p className="keyboard-hint">
          <kbd>Backspace</kbd> で取消　<kbd>Esc</kbd> で開始待ちに戻る
        </p>
      )}
    </div>
  );
}
