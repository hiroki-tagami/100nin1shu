// 競技かるたの「取り札」を表示する部品です。
//
// 取り札には下の句だけが書かれています（上の句や歌人名は書かれません）。
// 3つの見た目を切り替えられます。
//   1. 縦書きテキスト … 実際の取り札に一番近い。文字だけなので軽い
//   2. 札（絵札）     … 読み札の画像を紙として使い、下の句を重ねる
//   3. 札＋横書き     … 画像＋横書き。横書きのほうが読みやすい人向け

import { useEffect, useMemo, useState } from 'react';
import { acquireCardImage, cardArtwork } from '../poem-cards';
import { lowerReadingOf } from '../karuta-reader';
import type { KarutaDisplayMode } from '../game-rules';
import type { Poem } from '../poem-text';

/** 下の句を2列に割った結果。 */
type SplitLower = { first: string; second: string };

/**
 * 下の句を2列に分けます。
 *
 * 本物の取り札は下の句（七・七の14音）を2行に組んでいます。
 * 歌によって音数が多少前後するため、7音に一番近い位置で切ります。
 */
export function splitLower(lowerReading: string): SplitLower {
  const text = lowerReading.replace(/\s+/gu, '');
  if (!text) return { first: '', second: '' };

  // 7音を目安に、文字数の半分と7音のうち短いほうを採用します。
  const target = Math.min(7, Math.floor(text.length / 2));
  const splitAt = Math.max(1, Math.min(target, text.length - 1));

  return { first: text.slice(0, splitAt), second: text.slice(splitAt) };
}

/** 札の文字を縦書きで表示します（一番かるたらしい見た目）。 */
function VerticalText({ lower, selected }: { lower: SplitLower; selected: boolean }) {
  return (
    <div className={'karuta-fuda karuta-fuda-text' + (selected ? ' is-selected' : '')}>
      {/* 右から左へ読むので、1列目（前半）を右側に置きます */}
      <span className="karuta-column">{lower.first}</span>
      <span className="karuta-column">{lower.second}</span>
    </div>
  );
}

/** 読み札の画像を紙として使い、下の句を重ねて表示します。 */
function ImageFuda({ poem, lower, display, selected }: {
  poem: Poem;
  lower: SplitLower;
  display: KarutaDisplayMode;
  selected: boolean;
}) {
  const [src, setSrc] = useState<string>();
  const artwork = useMemo(() => cardArtwork(poem.no), [poem.no]);

  useEffect(() => {
    if (!artwork) return;
    let visible = true;
    const card = acquireCardImage(artwork);
    void card.ready.then(image => {
      if (visible) setSrc(image.src);
    });
    return () => {
      visible = false;
      card.release();
    };
  }, [artwork]);

  const isVertical = display === 'fuda';
  return (
    <div className={'karuta-fuda karuta-fuda-image' + (selected ? ' is-selected' : '')}>
      {/* 読み札の画像。上の句が書かれているので、下半分は紙で覆って隠します */}
      {src && <img src={src} alt="" aria-hidden="true" className="karuta-card-art" />}
      {/* 下の句を置くための紙。画像の文字を隠す役目も兼ねます */}
      <div className="karuta-card-paper">
        {isVertical
          ? <VerticalText lower={lower} selected={false} />
          : <span className="karuta-yoko">{lower.first}{lower.second}</span>}
      </div>
    </div>
  );
}

type Props = {
  /** この札の歌。 */
  poem: Poem;
  /** 盤面の描き方。 */
  display: KarutaDisplayMode;
  /** いま選んでいる札か。 */
  selected: boolean;
  /** すでに取られた札か。 */
  taken: boolean;
};

/** 競技かるたの取り札1枚。 */
export function KarutaFuda({ poem, display, selected, taken }: Props) {
  /** 下の句を2列に割ったもの。 */
  const lower = useMemo(() => splitLower(lowerReadingOf(poem.no)), [poem.no]);

  const className = 'karuta-slot' + (taken ? ' is-taken' : '') + (selected ? ' is-current' : '');

  return (
    // 取られた札は「空席」として薄く残します（本物では札が消えて空間ができます）
    <div className={className}>
      {!taken && (
        display === 'tategaki'
          ? <VerticalText lower={lower} selected={selected} />
          : <ImageFuda poem={poem} lower={lower} display={display} selected={selected} />
      )}
    </div>
  );
}
