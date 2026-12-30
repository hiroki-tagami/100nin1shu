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
import { lowerUnitsOf } from '../karuta-reader';
import type { LowerUnit } from '../karuta-reader';
import type { KarutaDisplayMode } from '../game-rules';
import type { Poem } from '../poem-text';

/** 文字の表示状態。打ち終わった・いま打つ・まだ打たない、の3つです。 */
type CharState = 'done' | 'current' | 'ahead';

/** 下の句を2列に割った結果。 */
type SplitLower = { first: LowerUnit[]; second: LowerUnit[] };

/**
 * 下の句を2列に分けます。
 *
 * 本物の取り札は下の句（七・七の14音）を2行に組んでいます。
 * 1文字が1音とは限らない（「衣」は「ころも」の3音）ため、
 * 音数が半分に近づく位置で切ります。
 */
export function splitLower(units: LowerUnit[]): SplitLower {
  if (!units.length) return { first: [], second: [] };

  /** 下の句の音数。 */
  const totalKana = units.reduce((sum, unit) => sum + unit.kana.length, 0);
  /** 半分の音数。ここを目安に2列へ分けます。 */
  const half = totalKana / 2;

  /** いま数えている音数。 */
  let counted = 0;
  /** 半分に一番近い切れ目。 */
  let splitAt = 1;
  let closest = Infinity;
  units.forEach((unit, index) => {
    counted += unit.kana.length;
    const distance = Math.abs(counted - half);
    if (distance < closest) {
      closest = distance;
      splitAt = index + 1;
    }
  });

  return { first: units.slice(0, splitAt), second: units.slice(splitAt) };
}

/** 1文字ぶんの状態を決めます。 */
function stateAt(position: number, completed: number): CharState {
  if (position < completed) return 'done';
  if (position === completed) return 'current';
  return 'ahead';
}

/**
 * 札の文字を1文字ずつ並べます。
 *
 * 打ち終えた音の数（completed）までを色分けし、いま打つ文字を強調します。
 * 漢字には読み（ルビ）を下に添えます。
 */
function Columns({ lower, completed }: { lower: SplitLower; completed: number }) {
  /** 後半の列の先頭が、下の句の何音目から始まるか。 */
  const secondStart = lower.first.reduce((sum, unit) => sum + unit.kana.length, 0);

  /** 1列ぶんを、1文字ずつ色分けして描きます。 */
  function column(units: LowerUnit[], startAt: number) {
    /** この列のなかで、いま何音目まで打ち終えたか。 */
    let counted = startAt;
    return (
      <span className="karuta-column">
        {units.map((unit, index) => {
          const state = stateAt(counted, completed);
          counted += unit.kana.length;
          return (
            // 漢字にはルビを添えます。かなだけの文字はルビを出しません。
            <ruby key={index} className={'karuta-char is-' + state}>
              {unit.text}
              {unit.text !== unit.kana && <rt>{unit.kana}</rt>}
            </ruby>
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
  const lower = useMemo(() => splitLower(lowerUnitsOf(poem.no)), [poem.no]);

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
