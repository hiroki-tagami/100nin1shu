// ローマ字ガイドの表示部品です。
//
// 打った文字・今打つ文字・これからの文字を色分けして表示し、
// 入力が進むと行が左へ流れていきます。

import type { GuidePart } from '../types';

type Props = {
  /** ガイドの区切り（かなとキー）。 */
  parts: GuidePart[];
  /** ここまで打った文字列。 */
  typed: string;
  /** ミスした直後かどうか。 */
  showMiss: boolean;
};

/** 1文字ぶんの状態を決めます。 */
function stateOf(index: number, typedLength: number) {
  if (index < typedLength) return 'past';
  if (index === typedLength) return 'next';
  return 'ahead';
}

export function ReadingLane({ parts, typed, showMiss }: Props) {
  const keys = parts.map(part => part.keys).join('');
  const glyphs = Array.from(keys);
  const classes = showMiss ? 'reading-lane has-miss' : 'reading-lane';

  return (
    <div className={classes} role="group" aria-label={keys}>
      {showMiss && <span className="miss-badge">ミス</span>}
      <div className="lane-enter" aria-hidden="true">
        <div className="lane-strip" style={{ transform: `translateX(-${typed.length}ch)` }}>
          {glyphs.map((key, i) => (
            <span key={i} className={'glyph lane-' + stateOf(i, typed.length)}>{key}</span>
          ))}
        </div>
      </div>
    </div>
  );
}
