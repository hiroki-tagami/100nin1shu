// 競技かるたモードで、下の句を打つ欄です。
//
// ここがこのモードの肝です。打っている間は正誤が分からず、
// 最後まで打ち切って初めて合っているかどうかが分かります。
// どの札に打っているかは盤面の色で分かるので、ここでは文字とヒントだけを出します。
//
// ローマ字のお手本は最初から出しません。出してしまうと、読まれた歌の下の句が
// そのまま分かってしまい、札を探す遊びがなくなるためです。
// 分からないときは Enter を押すと、次の1音だけをヒントとして出します。

import type { LowerUnit } from '../karuta-reader';

type Props = {
  /** 打っている文字列。 */
  typed: string;
  /**
   * いま打っている札の下の句（漢字と読み）。
   * 打ち終えた音の数までを使って、見出しにルビ付きで出します。
   */
  lowerUnits: LowerUnit[];
  /** 打ち終えた音の数。見出しの色分けに使います。 */
  doneKana: number;
  /** 次に打つ1音のローマ字（Enter で表示します）。 */
  nextKeys: string;
  /** ヒントを表示しているか。 */
  hintOn: boolean;
  /** 進み具合（%）。 */
  progress: number;
  /** ミスの表示を出すか。 */
  showMiss: boolean;
  /** 直前の判定結果。 */
  judgement: 'correct' | 'miss' | null;
  /** いま入力に合っている札の枚数。 */
  matchCount: number;
};

/**
 * いま打っている下の句を、漢字とルビで並べます。
 * 打ち終えた音までを金色にし、どこまで進んだかを見出しでも分かるようにします。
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
  const { typed, nextKeys, hintOn, progress, showMiss, judgement, matchCount, lowerUnits, doneKana } = props;
  return (
    <div className="karuta-answer">
      <div className="karuta-answer-head">
        {/* 打っている間は、どの下の句を打っているかを漢字で出します */}
        {lowerUnits.length > 0 ? (
          <Phrase units={lowerUnits} doneKana={doneKana} />
        ) : (
          <span>
            {matchCount > 1
              ? `下の句を打つ（候補 ${matchCount} 枚）`
              : '下の句を打つ'}
          </span>
        )}
        <span>{progress}%</span>
      </div>

      {/* 打った文字。候補が絞られていく様子は盤面の色で分かります */}
      <span className={'karuta-typed' + (showMiss ? ' is-miss' : '')}>
        {typed || <span className="karuta-typed-empty">下の句をローマ字で打ってください</span>}
      </span>

      {/* ヒント。Enter を押している間だけ、次の1音を出します */}
      <p className={'karuta-hint' + (hintOn ? ' is-on' : '')}>
        {hintOn
          ? <>次の1音：<b>{nextKeys || '—'}</b></>
          : <><kbd>Enter</kbd> で次の1音のヒント</>}
      </p>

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
