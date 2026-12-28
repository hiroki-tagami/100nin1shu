// 競技かるたモードの盤面です。
//
// 実際の競技かるたでは、自分の札25枚を3段（上・中・下）に並べます。
// ここでも同じように3段に並べ、選んでいる札を金色の枠で示します。
//
// 盤面の上には「読手」の欄を置き、上の句を一文字ずつ表示します。

import { KarutaFuda } from './KarutaFuda';
import type { KarutaDisplayMode } from '../game-rules';
import type { Poem } from '../poem-text';

type Props = {
  /** 盤面に並べる札（最大25枚）。 */
  cards: Poem[];
  /** 盤面の描き方。 */
  display: KarutaDisplayMode;
  /** いま選んでいる札の位置（0から）。 */
  selectedIndex: number;
  /** すでに取った札の番号。 */
  takenNos: number[];
  /** 読手がいま表示している文字列。 */
  readText: string;
  /** 読唱が終わったか（下の句を打つ段階か）。 */
  readFinished: boolean;
  /** 読唱の進み具合（0〜1）。 */
  readProgress: number;
  /** いま読んでいる札の番号（読手の欄に出す「第n首」）。 */
  readingNo: number | null;
};

/**
 * 札を3段に分けます。
 * 25枚なら 9・8・8 のように、上段から順に多くなるよう配分します。
 */
export function splitIntoRows(count: number) {
  const rowCount = 3;
  const base = Math.floor(count / rowCount);
  const extra = count % rowCount;
  const sizes: number[] = [];
  for (let i = 0; i < rowCount; i++) {
    sizes.push(base + (i < extra ? 1 : 0));
  }
  return sizes;
}

/** 読手の欄。競技かるたの読み上げを再現します。 */
function ReaderPanel({ readText, readFinished, readProgress, readingNo }: {
  readText: string;
  readFinished: boolean;
  readProgress: number;
  readingNo: number | null;
}) {
  return (
    // role="status" で、文字が増えるたびに読み上げソフトへ伝えます
    <div className={'karuta-reader' + (readFinished ? ' is-finished' : '')} role="status">
      <div className="karuta-reader-head">
        <span className="karuta-reader-label">読手</span>
        {readingNo !== null && <span className="karuta-reader-no">第 {readingNo} 首</span>}
      </div>

      {/* 読み上げている文字。一文字ずつ増えていきます */}
      <p className="karuta-reader-text">{readText || '\u00a0'}</p>

      {/* 読唱の進み具合 */}
      <span className="karuta-reader-track" aria-hidden="true">
        <i style={{ width: Math.round(readProgress * 100) + '%' }} />
      </span>
    </div>
  );
}

/** 競技かるたモードの盤面全体。 */
export function KarutaBoard(props: Props) {
  const { cards, display, selectedIndex, takenNos } = props;
  const rowSizes = splitIntoRows(cards.length);

  // 3段に分けるため、上段から順に切り出します。
  let cursor = 0;
  const rows = rowSizes.map(size => {
    const row = cards.slice(cursor, cursor + size);
    cursor += size;
    return row;
  });

  return (
    <div className="karuta-board">
      <ReaderPanel readText={props.readText} readFinished={props.readFinished}
                   readProgress={props.readProgress} readingNo={props.readingNo} />

      {/* 3段の札。実際の競技かるたと同じく、上段が一番少なくなるように並びます */}
      <div className={'karuta-field display-' + display} data-count={cards.length}>
        {rows.map((row, rowIndex) => (
          <div key={rowIndex} className="karuta-row">
            {row.map((poem, columnIndex) => {
              // 盤面全体での通し番号（選択状態の判定に使います）
              const offset = rowSizes.slice(0, rowIndex).reduce((sum, n) => sum + n, 0);
              const position = offset + columnIndex;
              return (
                <KarutaFuda key={poem.no} poem={poem} display={display}
                            selected={position === selectedIndex}
                            taken={takenNos.includes(poem.no)} />
              );
            })}
          </div>
        ))}
      </div>
    </div>
  );
}
