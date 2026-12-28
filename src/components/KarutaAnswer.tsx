// 競技かるたモードで、下の句を打つ欄です。
//
// ここがこのモードの肝です。打っている間は正誤が分からず、
// 最後まで打ち切って初めて合っているかどうかが分かります。
// どの札に打っているかは盤面の色で分かるので、ここでは文字とヒントだけを出します。
//
// ローマ字のお手本は最初から出しません。出してしまうと、読まれた歌の下の句が
// そのまま分かってしまい、札を探す遊びがなくなるためです。
// 分からないときは Enter を押すと、次の1音だけをヒントとして出します。

type Props = {
  /** 打っている文字列。 */
  typed: string;
  /** 次に打つ1音のローマ字（Enter で表示します）。 */
  nextKeys: string;
  /** ヒントを表示しているか。 */
  hintOn: boolean;
  /** 進み具合（%）。 */
  progress: number;
  /** ミスの表示を出すか。 */
  showMiss: boolean;
  /** 直前の判定結果。 */
  judgement: 'correct' | 'miss' | null;
  /** いま入力に合っている札の枚数。 */
  matchCount: number;
};

/** 下の句を打つ欄。 */
export function KarutaAnswer({ typed, nextKeys, hintOn, progress, showMiss, judgement, matchCount }: Props) {
  return (
    <div className="karuta-answer">
      <div className="karuta-answer-head">
        <span>
          {matchCount > 1
            ? `下の句を打つ（候補 ${matchCount} 枚）`
            : '下の句を打つ'}
        </span>
        <span>{progress}%</span>
      </div>

      {/* 打った文字。候補が絞られていく様子は盤面の色で分かります */}
      <span className={'karuta-typed' + (showMiss ? ' is-miss' : '')}>
        {typed || <span className="karuta-typed-empty">下の句をローマ字で打ってください</span>}
      </span>

      {/* ヒント。Enter を押している間だけ、次の1音を出します */}
      <p className={'karuta-hint' + (hintOn ? ' is-on' : '')}>
        {hintOn
          ? <>次の1音：<b>{nextKeys || '—'}</b></>
          : <><kbd>Enter</kbd> で次の1音のヒント</>}
      </p>

      {/* 判定の表示 */}
      {judgement === 'correct' && <p className="karuta-judge correct">正解！ 札を取れました</p>}
      {judgement === 'miss' && (
        <p className="karuta-judge wrong">
          ミス。Backspace で入力を取り消して、別の札を打ち直せます
        </p>
      )}

      {judgement === null && (
        <p className="karuta-answer-hint">
          読み終わりを待たずに打てます。<kbd>Backspace</kbd> で取消　<kbd>Esc</kbd> で開始待ちに戻る
        </p>
      )}
    </div>
  );
}
