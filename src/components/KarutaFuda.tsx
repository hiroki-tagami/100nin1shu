// 競技かるたの「取り札」を表示する部品です。
//
// 取り札には下の句だけが書かれています（上の句や歌人名は書かれません）。
// 見た目は2つから選べます。
//   1. 縦書き     … 実際の取り札に一番近い。画像の上に下の句を縦書きで重ねる
//   2. 札の画像   … 読み札の画像だけを見せる（文字は重ねない）
//
// 打ち進めると、札の文字も打った地点まで色が変わります。
// 「いまどの札に打っているか」が盤面を見ただけで分かるようにするためです。

import { useEffect, useMemo, useState } from 'react';
import { acquireCardImage, cardArtwork } from '../poem-cards';
import { lowerReadingOf } from '../karuta-reader';
import type { KarutaDisplayMode } from '../game-rules';
import type { Poem } from '../poem-text';

/** 下の句を2列に割った結果。 */
type SplitLower = { first: string; second: string };

/** 文字の表示状態。打ち終わった・いま打つ・まだ打たない、の3つです。 */
type CharState = 'done' | 'current' | 'ahead';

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

/** 1文字ぶんの状態を決めます。 */
function stateAt(position: number, completed: number): CharState {
  if (position < completed) return 'done';
  if (position === completed) return 'current';
  return 'ahead';
}

/**
 * 札の文字を1文字ずつ並べます。
 * 打ち終えたかなの数（completed）までを色分けし、いま打つ文字を強調します。
 * かなは「きゃ」のように2文字で1音のこともあるため、文字数ではなく音数で数えます。
 */
function Columns({ lower, completed }: { lower: SplitLower; completed: number }) {
  /** 後半の列が始まる位置。前半の文字数を足した場所です。 */
  const secondStart = Array.from(lower.first).length;

  /** 1列ぶんを、1文字ずつ色分けして描きます。 */
  function column(text: string, startAt: number) {
    return (
      <span className="karuta-column">
        {Array.from(text).map((char, i) => {
          const state = stateAt(startAt + i, completed);
          return (
            <span key={i} className={'karuta-char is-' + state}>{char}</span>
          );
        })}
      </span>
    );
  }

  return (
    <>
      {/* 右から左へ読むので、1列目（前半）を右側に置きます */}
      {column(lower.first, 0)}
      {column(lower.second, secondStart)}
    </>
  );
}

/** 札の文字を縦書きで表示します（一番かるたらしい見た目）。 */
function VerticalText({ lower, completed }: { lower: SplitLower; completed: number }) {
  return (
    <div className="karuta-fuda karuta-fuda-text">
      <Columns lower={lower} completed={completed} />
    </div>
  );
}

/** 読み札の画像を紙として使い、下の句を重ねて表示します。 */
function ImageFuda({ poem, lower, display, completed }: {
  poem: Poem;
  lower: SplitLower;
  display: KarutaDisplayMode;
  completed: number;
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

  return (
    <div className={'karuta-fuda karuta-fuda-image' + (display === 'fuda' ? ' is-art-only' : '')}>
      {/* 読み札の画像。上の句が書かれているので、下半分は紙で覆って隠します */}
      {src && <img src={src} alt="" aria-hidden="true" className="karuta-card-art" />}

      {/* 縦書きモードのときだけ、下の句を紙の上に重ねます。
          札の画像モードでは、下の句を書かずに画像だけを見せます。 */}
      {display === 'tategaki' && (
        <div className="karuta-card-paper">
          <div className="karuta-fuda-text"><Columns lower={lower} completed={completed} /></div>
        </div>
      )}
    </div>
  );
}

type Props = {
  /** この札の歌。 */
  poem: Poem;
  /** 盤面の描き方。 */
  display: KarutaDisplayMode;
  /** すでに取られた札か。 */
  taken: boolean;
  /**
   * 入力が合っている札か。
   * false の札は、打っている札が分かるよう薄く表示します。
   */
  matched: boolean;
  /** 打ち終えたかなの数。文字の色分けに使います。 */
  completed: number;
  /** 入力がまだ空か。true の間は全札を普通に表示します。 */
  idleBoard: boolean;
};

/** 競技かるたの取り札1枚。 */
export function KarutaFuda({ poem, display, taken, matched, completed, idleBoard }: Props) {
  /** 下の句を2列に割ったもの。 */
  const lower = useMemo(() => splitLower(lowerReadingOf(poem.no)), [poem.no]);

  // まだ何も打っていないときは、どの札も薄くしません。
  const dimmed = !idleBoard && !matched;
  const className = 'karuta-slot'
    + (taken ? ' is-taken' : '')
    + (dimmed ? ' is-idle' : '')
    + (matched && !idleBoard ? ' is-matched' : '');

  return (
    // 取られた札は「空席」として消します（本物では札が消えて空間ができます）
    <div className={className}>
      {/* どちらのモードも読み札の画像を使います。
          縦書きのときだけ下の句を重ね、札の画像のときは画像だけを見せます。
          画像が用意されていない札だけ、文字だけの札に切り替えます。 */}
      {!taken && (cardArtwork(poem.no)
        ? <ImageFuda poem={poem} lower={lower} display={display} completed={completed} />
        : <VerticalText lower={lower} completed={completed} />)}
    </div>
  );
}
