// 札の本文を、ルビ付きで表示する部品です。
//
// 「打ち終わった文字」「今打つ文字」「これから打つ文字」で色を変えるため、
// 読みの位置（position）と照らし合わせてスタイルを決めています。
// ルビは <ruby> タグで、漢字の上に読みがなを出す仕組みです。

import type { PoemUnit } from '../types';

/** 画面に渡す値。 */
type Props = {
  /** この行の文字と読みの対応。1要素が漢字1つ（またはひらがな1つ）です。 */
  units: PoemUnit[];
  /** 今打っている読みの位置（何文字目か）。文字の色分けに使います。 */
  position: number;
  /** 札全体の読み。ルビに出す文字を切り出すのに使います。 */
  reading: string;
};

/**
 * 1文字ぶんの表示状態を決めます。
 * 'done'＝打ち終わった、'current'＝いま打つ、null＝まだ・読みなし。
 */
function stateOf(unit: PoemUnit, position: number) {
  // 読みがない文字（句読点や空白）は色分けしません。
  if (unit.start === unit.end) return null;
  // いまの位置がこの文字の読みの範囲に入っていれば「いま打つ」です。
  if (unit.start <= position && position < unit.end) return 'current';
  if (unit.end <= position) return 'done';
  return null;
}

/** 札の1行（上の句または下の句）を、ルビ付きで表示します。 */
export function PoemLine({ units, position, reading }: Props) {
  return (
    <>
      {units.map((unit, i) => {
        const state = stateOf(unit, position);

        // 読みがない文字（句読点や空白）はそのまま表示します。
        if (state === null && unit.start === unit.end) return unit.text;

        // 状態に応じて色を変えるクラス名を決めます。
        const className = state === 'current' ? 'verse-current' : state === 'done' ? 'verse-done' : undefined;
        return (
          // aria-current="step" は「いま操作している場所」を読み上げソフトに伝えます
          <ruby key={i} className={className} aria-current={state === 'current' ? 'step' : undefined}>
            {/* 本文の漢字 */}
            {unit.text}
            {/* その上（または下）に出る読みがな。読みの範囲を切り出します */}
            <rt>{reading.slice(unit.start, unit.end)}</rt>
          </ruby>
        );
      })}
    </>
  );
}
