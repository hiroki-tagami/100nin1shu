// プレイ開始前の確認画面です。
// 条件を確認してもらい、Enter か Space でプレイを始めます。

/** 画面に渡す値（App.tsx から受け取ります）。 */
type Props = {
  /** 「100首モード・10枚」のような競技名。 */
  matchLabel: string;
  /** 「初級・上の句のみ」のような難易度名。 */
  levelLabel: string;
  /** 「持ち時間 60秒」のような条件の説明。 */
  conditionText: string;
  /** 開始が選ばれたとき。 */
  onBegin: () => void;
  /** 設定に戻るとき。 */
  onBack: () => void;
};

/** 開始待ち画面。条件を1枚の紙のように見せています。 */
export function ReadyScreen({ matchLabel, levelLabel, conditionText, onBegin, onBack }: Props) {
  return (
    // aria-labelledby で、この画面の見出しを読み上げソフトに伝えます
    <section className="ready-stage" aria-labelledby="ready-title">
      <div className="ready-slip">
        {/* 左側の挿絵。「歌」の札を飾りとして置いています（読み上げ対象外） */}
        <div className="ready-landscape" aria-hidden="true"><span>歌</span></div>

        {/* 右側の文章：条件・見出し・開始ボタン */}
        <div className="ready-message">
          <p>{matchLabel}　{levelLabel}</p>
          <h1 id="ready-title">いざ、第一首。</h1>
          <p>{conditionText}</p>

          {/* 主な操作：Enter / Space で開始 */}
          <button type="button" className="ready-launch" onClick={onBegin}>
            <kbd>Enter</kbd> または <kbd>Space</kbd> で開始
          </button>

          {/* 補助の操作：Esc で設定に戻る */}
          <button type="button" className="ready-back" onClick={onBack}>Esc で設定に戻る</button>
        </div>
      </div>
    </section>
  );
}
