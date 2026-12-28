// 札の本文を、ルビ付きで表示する部品です。
//
// 「打ち終わった文字」「今打つ文字」「これから打つ文字」で色を変えるため、
// 読みの位置（position）と照らし合わせてスタイルを決めています。

import type { PoemUnit } from '../types';

type Props = {
  /** この行の文字と読みの対応。 */
  units: PoemUnit[];
  /** 今打っている読みの位置（何文字目か）。 */
  position: number;
  /** 札全体の読み。ルビの文字を切り出すのに使います。 */
  reading: string;
};

/** 1文字ぶんの状態を決めます。 */
function stateOf(unit: PoemUnit, position: number) {
  if (unit.start === unit.end) return null;
  if (unit.start <= position && position < unit.end) return 'current';
  if (unit.end <= position) return 'done';
  return null;
}

export function PoemLine({ units, position, reading }: Props) {
  return (
    <>
      {units.map((unit, i) => {
        const state = stateOf(unit, position);

        // 読みがない文字（句読点や空白）はそのまま表示します。
        if (state === null && unit.start === unit.end) return unit.text;

        const className = state === 'current' ? 'verse-current' : state === 'done' ? 'verse-done' : undefined;
        return (
          <ruby key={i} className={className} aria-current={state === 'current' ? 'step' : undefined}>
            {unit.text}
            <rt>{reading.slice(unit.start, unit.end)}</rt>
          </ruby>
        );
      })}
    </>
  );
}
