// 競技かるたモードの盤面です。
//
// 実際の競技かるたでは、自分の札25枚を3段（上・中・下）に並べます。
// ここでも同じように3段に並べ、並び順は毎回無作為にします。
//
// 盤面の上には「読手」の欄を置き、上の句を一文字ずつ表示します。

import { useEffect, useRef, useState } from 'react';
import type React from 'react';
import { KarutaFuda } from './KarutaFuda';
import type { KarutaDisplayMode } from '../game-rules';
import type { Poem } from '../poem-text';

type Props = {
  /** 盤面に並べる札（最大25枚）。 */
  cards: Poem[];
  /** 盤面の描き方。 */
  display: KarutaDisplayMode;
  /** すでに取った札の番号。 */
  takenNos: number[];
  /** いまの入力に合っている札の番号。 */
  matchedNos: number[];
  /** 打ち終えたかなの数（合っている札ごとに色分けします）。 */
  doneKanaOf: (no: number) => number;
  /** 入力がまだ空か。true の間は全札を普通に表示します。 */
  idleBoard: boolean;
  /** 読手がいま表示している文字列。 */
  readText: string;
  /** 読唱が終わったか。 */
  readFinished: boolean;
  /** 読唱の進み具合（0〜1）。 */
  readProgress: number;
  /** いま読んでいる札の番号（読手の欄に出す「第n首」）。 */
  readingNo: number | null;
};

/**
 * 札を決めた段数に分けます。
 * 25枚を3段にするなら 9・8・8 のように、上段から順に多くなるよう配分します。
 */
export function splitIntoRows(count: number, rowCount = 3) {
  const rows = Math.max(1, Math.min(rowCount, count));
  const base = Math.floor(count / rows);
  const extra = count % rows;
  const sizes: number[] = [];
  for (let i = 0; i < rows; i++) {
    sizes.push(base + (i < extra ? 1 : 0));
  }
  return sizes;
}

/** 札の縦横比（実物の取り札と同じ 53mm × 74mm）。 */
const CARD_RATIO = 74 / 53;

/**
 * 盤面の大きさから、段数と1枚の寸法を決めます。
 *
 * 札は縦長なので、段を増やすほど1枚が小さくなり、文字が読めなくなります。
 * 逆に段が少ないと、1枚が大きくなりすぎて画面の下にはみ出します。
 * 「その段数で最大の札を作ったとき、縦横ともに収まるか」を確かめ、
 * いちばん大きく表示できる段数を選びます。
 */
export function layoutBoard(count: number, width: number, height: number) {
  let best = { rows: 1, columns: count, cardWidth: 0, cardHeight: 0 };

  for (let rows = 1; rows <= Math.min(5, count); rows++) {
    const columns = Math.ceil(count / rows);
    // 一段に並ぶ枚数と段数から、札1枚の幅を決めます。
    const cardWidth = Math.min(width / columns, height / rows / CARD_RATIO);
    const cardHeight = cardWidth * CARD_RATIO;
    // その段数では収まらないなら、この段数は使えません。
    if (cardHeight * rows > height) continue;
    // より大きい札を表示できる段数を、よい段数とします。
    if (cardWidth > best.cardWidth) best = { rows, columns, cardWidth, cardHeight };
  }

  // 幅が極端に小さくなる場合（枚数が多く画面が低い）は、下限を設けます。
  return { ...best, cardWidth: Math.max(34, Math.min(150, best.cardWidth)) };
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
  const { cards, display, takenNos, matchedNos, doneKanaOf, idleBoard } = props;
  const fieldRef = useRef<HTMLDivElement>(null);
  /** 画面の高さに合わせた段数。描画してから実測して決めます。 */
  const [rowCount, setRowCount] = useState(3);
  /** 札1枚の幅（px）。段数とともに、盤面の大きさから決めます。 */
  const [cardWidth, setCardWidth] = useState(96);

  useEffect(() => {
    /** いまの盤面の大きさから段数と札の寸法を計算し直します。 */
    function measure() {
      const element = fieldRef.current;
      if (!element) return;
      const rect = element.getBoundingClientRect();
      // 盤面の上端から画面の下端までを、札を並べられる高さとします。
      const top = rect.top;
      const height = Math.max(200, window.innerHeight - top - 8);
      const width = Math.max(160, Math.min(rect.width || window.innerWidth, 1120) - 24);
      const layout = layoutBoard(cards.length, width, height);
      setRowCount(layout.rows);
      setCardWidth(layout.cardWidth);
    }

    measure();
    window.addEventListener('resize', measure);
    return () => window.removeEventListener('resize', measure);
  }, [cards.length]);

  const rowSizes = splitIntoRows(cards.length, rowCount);
  /** 一段に並ぶ最大枚数。1枚の幅の計算に使います。 */
  const columns = Math.max(...rowSizes);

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

      {/* 画面の高さに合わせた段の札。並び順は prepareRound で無作為に決めています */}
      <div ref={fieldRef} className={'karuta-field display-' + display}
           data-count={cards.length} data-rows={rowCount}
           style={{
             '--karuta-cols': columns,
             '--karuta-rows': rowCount,
             '--karuta-card-width': cardWidth + 'px',
           } as React.CSSProperties}>
        {rows.map((row, rowIndex) => (
          <div key={rowIndex} className="karuta-row">
            {row.map(poem => (
              <KarutaFuda key={poem.no} poem={poem} display={display}
                          taken={takenNos.includes(poem.no)}
                          matched={matchedNos.includes(poem.no)}
                          completed={doneKanaOf(poem.no)}
                          idleBoard={idleBoard} />
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}
