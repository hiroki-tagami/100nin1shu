// 競技かるたモードの盤面です。
//
// 実際の競技かるたでは、自分の札25枚を3段（上・中・下）に並べます。
// ここでも同じように3段に並べ、並び順は毎回無作為にします。
//
// 盤面の上には「読手」の欄を置き、上の句を一文字ずつ表示します。

import { useEffect, useRef, useState } from 'react';
import type React from 'react';
import { KarutaFuda } from './KarutaFuda';
import { karutaCardScale } from '../game-rules';
import type { KarutaCardSize, KarutaDisplayMode } from '../game-rules';
import type { LowerUnit } from '../karuta-reader';
import type { Poem } from '../poem-text';

type Props = {
  /** 盤面に並べる札（最大25枚）。 */
  cards: Poem[];
  /** 盤面の描き方。 */
  display: KarutaDisplayMode;
  /** 札の大きさ（小さめ・標準・大きめ）。 */
  cardSize: KarutaCardSize;
  /** すでに取った札の番号。 */
  takenNos: number[];
  /** いまの入力に合っている札の番号。 */
  matchedNos: number[];
  /** 打ち終えたかなの数（合っている札ごとに色分けします）。 */
  doneKanaOf: (no: number) => number;
  /** 入力がまだ空か。true の間は全札を普通に表示します。 */
  idleBoard: boolean;
  /** 読手が読み終えた区切り（漢字とその読み）。 */
  readUnits: LowerUnit[];
  /** ミスした回数。 */
  mistakes: number;
  /** ミス率（%）。「3.2」のような文字列で受け取ります。 */
  missRate: string;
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
 * 盤面より下に並ぶもの（入力欄・成績・フッター）の高さを合計します。
 * まだ描かれていないときは、おおよその値で見積もります。
 */
function heightBelowBoard() {
  /**
   * 盤面の下に置く要素と、その間隔の目安。
   * 入力欄は打ち始めると下の句とローマ字ガイドが増えて高くなるため、
   * 増えたあとの高さで見積もります（足りないと画面からはみ出します）。
   */
  const parts: [selector: string, fallback: number][] = [
    ['.karuta-answer', 250],
    ['footer', 40],
  ];
  return parts.reduce((total, [selector, fallback]) => {
    const element = document.querySelector(selector);
    const height = element?.getBoundingClientRect().height ?? fallback;
    // 要素どうしの余白（8px 程度）も足しておきます。
    return total + height + 8;
  }, 0);
}

/**
 * 札1枚の幅の上限。
 * 大きくしすぎると画面に収まらないので、これ以上は広げません。
 */
const CARD_MAX_WIDTH = 150;

/**
 * 札を並べる段数の上限。
 *
 * 実際の競技かるたも3段に並べます。4段以上にすると1枚が小さくなりすぎて
 * 縦書きの文字が読めず、札の形も崩れて見えます。
 * そのため、段は最大3段までとし、入りきらないときは札のほうを小さくします。
 */
const MAX_ROWS = 3;

/**
 * 盤面の大きさから、段数と1枚の寸法を決めます。
 *
 * 札は縦長なので、段を増やすほど1枚が小さくなり、文字が読めなくなります。
 * 逆に段が少ないと、1枚が大きくなりすぎて画面の下にはみ出します。
 * 「その段数で最大の札を作ったとき、縦横ともに収まるか」を確かめ、
 * いちばん大きく表示できる段数を選びます。
 *
 * 収まる段数が1つも無いとき（画面が低い）は、3段のまま札を縮めます。
 * 段を増やすより、形を保ったまま小さくするほうが読みやすいためです。
 */
/** 札と札のあいだの余白（CSS の gap と同じ値）。 */
const ROW_GAP = 8;

/**
 * 1つの段数のときに、札1枚の幅を求めます。
 *
 * 段のあいだの余白（ROW_GAP）も場所を取るので、その分を引いた高さで計算します。
 * 余白を考えないと、実際には入りきらないのに「収まる」と判断してしまい、
 * 数ピクセルはみ出します。
 */
function fitCard(count: number, width: number, height: number, rows: number) {
  const columns = Math.ceil(count / rows);
  /** 段のあいだの余白を除いた、1段あたりの高さ。 */
  const usableHeight = Math.max(0, height - (rows - 1) * ROW_GAP);
  const cardWidth = Math.min(
    (width - (columns - 1) * ROW_GAP) / columns,
    usableHeight / rows / CARD_RATIO,
    CARD_MAX_WIDTH,
  );
  return { rows, columns, cardWidth, cardHeight: cardWidth * CARD_RATIO };
}

export function layoutBoard(count: number, width: number, height: number) {
  let best = { rows: 1, columns: count, cardWidth: 0, cardHeight: 0 };

  for (let rows = 1; rows <= Math.min(MAX_ROWS, count); rows++) {
    const layout = fitCard(count, width, height, rows);
    // その段数では収まらないなら、この段数は使えません。
    if (layout.cardHeight * rows + (rows - 1) * ROW_GAP > height) continue;
    // より大きい札を表示できる段数を、よい段数とします。
    if (layout.cardWidth > best.cardWidth) best = layout;
  }

  // どの段数でも収まらない（画面が低い）ときは、3段のまま高さに合わせて縮めます。
  if (best.cardWidth === 0) {
    return fitCard(count, width, height, Math.min(MAX_ROWS, count));
  }

  return best;
}

/**
 * 読手の欄。競技かるたの読み上げを再現します。
 *
 * 実際の読唱は耳で聞きますが、このゲームでは文字で出します。
 * ひらがなだけだと歌が見つけにくいので、漢字の上に読み（ルビ）を添えます。
 * ミス・ミス率は、右側の余白にまとめて出します。
 */
function ReaderPanel({ readUnits, readFinished, readProgress, readingNo, mistakes, missRate }: {
  /** 読み終えた区切り（漢字とその読み）。 */
  readUnits: LowerUnit[];
  readFinished: boolean;
  readProgress: number;
  readingNo: number | null;
  /** ミスした回数。 */
  mistakes: number;
  /** ミス率（%）。「3.2」のような文字列で受け取ります。 */
  missRate: string;
}) {
  return (
    // role="status" で、文字が増えるたびに読み上げソフトへ伝えます
    <div className={'karuta-reader' + (readFinished ? ' is-finished' : '')} role="status">
      <div className="karuta-reader-head">
        <span className="karuta-reader-label">読手</span>
        {readingNo !== null && <span className="karuta-reader-no">第 {readingNo} 首</span>}
      </div>

      <div className="karuta-reader-body">
        {/* 読み上げている文字。一文字ずつ増えていきます */}
        <p className="karuta-reader-text">
          {readUnits.length === 0
            ? '\u00a0'
            : readUnits.map((unit, index) => (
                // 漢字にはルビを添えます。ひらがなだけの区切りはそのまま出します。
                <ruby key={index}>
                  {unit.text}
                  {unit.text !== unit.kana && <rt>{unit.kana}</rt>}
                </ruby>
              ))}
        </p>

        {/* ミス・ミス率。読み手の文字が短く、右側が空くのでそこへ置きます */}
        <dl className="karuta-miss-stats">
          <div><dt>ミス</dt><dd>{mistakes}</dd></div>
          <div><dt>ミス率</dt><dd>{missRate}%</dd></div>
        </dl>
      </div>

      {/* 読唱の進み具合 */}
      <span className="karuta-reader-track" aria-hidden="true">
        <i style={{ width: Math.round(readProgress * 100) + '%' }} />
      </span>
    </div>
  );
}

/** 競技かるたモードの盤面全体。 */
export function KarutaBoard(props: Props) {
  const { cards, display, cardSize, takenNos, matchedNos, doneKanaOf, idleBoard } = props;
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
      //
      // ただし盤面の下には「下の句を打つ欄」「成績」「フッター」が並びます。
      // その高さぶんを引いておかないと、画面からはみ出して
      // スクロールしないと全体が見えなくなります。
      const top = rect.top;
      const height = Math.max(180, window.innerHeight - top - heightBelowBoard());
      const width = Math.max(160, Math.min(rect.width || window.innerWidth, 1120) - 24);
      const scale = karutaCardScale(cardSize);
      const layout = layoutBoard(cards.length, width, height);
      setRowCount(layout.rows);
      setCardWidth(layout.cardWidth * scale);

      /*
       * 段数が決まると、札の高さが変わって盤面の下の要素が上下に動きます。
       * その結果、使える高さも変わるので、描き直したあとにもう一度だけ測ります。
       * 収まらないままになるのを防ぐため、高さは少し余裕を残します。
       */
      requestAnimationFrame(() => {
        const refitHeight = Math.max(180,
          window.innerHeight - element.getBoundingClientRect().top - heightBelowBoard() - 14);
        const next = layoutBoard(cards.length, width, refitHeight);
        if (next.rows === layout.rows && next.cardWidth === layout.cardWidth) return;
        setRowCount(next.rows);
        setCardWidth(next.cardWidth * scale);
      });
    }

    measure();
    window.addEventListener('resize', measure);
    return () => window.removeEventListener('resize', measure);
  }, [cards.length, cardSize]);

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
      <ReaderPanel readUnits={props.readUnits} readFinished={props.readFinished}
                   readProgress={props.readProgress} readingNo={props.readingNo}
                   mistakes={props.mistakes} missRate={props.missRate} />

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
