// ローマ字ガイドの表示部品です。
//
// 打った文字・今打つ文字・これからの文字を色分けして表示し、
// 入力が進むと行が左へ流れていきます。

import type { GuidePart } from '../types';

/** 画面に渡す値。 */
type Props = {
  /** ガイドの区切り（かなとキー）。ここからローマ字を組み立てます。 */
  parts: GuidePart[];
  /** ここまで打った文字列。 */
  typed: string;
  /** ミスした直後かどうか。true なら枠を赤くします。 */
  showMiss: boolean;
};

/**
 * 1文字ぶんの状態を決めます。
 * 打ち終わった文字は 'past'、次に打つ文字は 'next'、それ以降は 'ahead' です。
 */
function stateOf(index: number, typedLength: number) {
  if (index < typedLength) return 'past';
  if (index === typedLength) return 'next';
  return 'ahead';
}

/** ローマ字のガイド（お手本）を横一列で表示します。 */
export function ReadingLane({ parts, typed, showMiss }: Props) {
  /** ガイド全体のローマ字。 */
  const keys = parts.map(part => part.keys).join('');
  /** 1文字ずつに分けた配列（色分けのため）。 */
  const glyphs = Array.from(keys);
  /** ミスしたときは赤枠を付けるためのクラス名。 */
  const classes = showMiss ? 'reading-lane has-miss' : 'reading-lane';

  return (
    // role="group" と aria-label で、読み上げソフトにローマ字全体を伝えます
    <div className={classes} role="group" aria-label={keys}>
      {/* ミスしたときだけ「ミス」の札を出します */}
      {showMiss && <span className="miss-badge">ミス</span>}

      {/* 文字の並びは装飾なので、読み上げ対象から外します（aria-label で伝えています） */}
      <div className="lane-enter" aria-hidden="true">
        {/* 打った文字数ぶん左へずらすと、次の文字が同じ位置に来ます */}
        <div className="lane-strip" style={{ transform: `translateX(-${typed.length}ch)` }}>
          {glyphs.map((key, i) => (
            <span key={i} className={'glyph lane-' + stateOf(i, typed.length)}>{key}</span>
          ))}
        </div>
      </div>
    </div>
  );
}
